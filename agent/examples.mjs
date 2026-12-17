const preview = process.env.PLATE_PREVIEW === "1";
const base = preview ? "http://127.0.0.1:18780/" : "http://127.0.0.1:18779/";
const output = preview ? ".cache/recovery" : ".cache/agency";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
const browser = await chromium.launch({ channel: "chrome" });
const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
try {
  const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const external = [],
    errors = [],
    scans = [];
  p.on("pageerror", (err) => errors.push(err.message));
  p.on("request", (r) => {
    if (!r.url().startsWith(base) && !r.url().startsWith("blob:"))
      external.push(r.url());
    if (r.url().endsWith("/scan")) scans.push(r.method());
  });
  // Chrome does not expose File bodies through postDataBuffer. Hash before transport.
  await p.addInitScript(() => {
    const original = window.fetch.bind(window);
    window.hashes = [];
    window.fetch = async (url, args) => {
      if (url === "/scan") {
        const bytes = await args.body.arrayBuffer();
        const digest = await crypto.subtle.digest("SHA-256", bytes);
        window.hashes.push(
          Array.from(new Uint8Array(digest), (b) =>
            b.toString(16).padStart(2, "0"),
          ).join(""),
        );
      }
      return original(url, args);
    };
  });
  await p.goto(base);
  const buttons = p.locator("#examples button");
  assert.equal(await buttons.count(), 6);
  assert.equal(scans.length, 0);
  for (const width of [1280, 320, 390]) {
    await p.setViewportSize({ width, height: 900 });
    assert(
      await p.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          [...document.querySelectorAll("#examples img")].every(
            (i) => i.naturalWidth > 0,
          ),
      ),
    );
    await p.screenshot({
      path: `${output}/gallery-${width}.png`,
      fullPage: true,
    });
  }
  const input = [];
  for (let i = 0; i < 6; i++) {
    const button = buttons.nth(i),
      url = new URL(await button.locator("img").getAttribute("src"), p.url());
    input.push(digest(await (await p.request.get(url.href)).body()));
    const res = p.waitForResponse((r) => r.url().endsWith("/scan"), {
      timeout: 70000,
    });
    await button.click();
    const r = await res,
      obj = await r.json();
    console.log(
      i + 1,
      r.status(),
      obj.reference?.name || obj.dish,
      obj.ingredients || obj.detail,
    );
    assert.equal(r.status(), 200);
    await p.locator("#desk").waitFor();
    assert.equal(
      await p.locator("#dish").inputValue(),
      obj.dish,
    );
    assert.deepEqual(
      await p.locator(".food").evaluateAll((a) => a.map((x) => x.value)),
      obj.ingredients,
    );
    assert.equal(await p.locator("#answers article").count(), 0);
    await p.click("#reset");
    assert(await p.locator("#scan").isDisabled());
  }
  assert.deepEqual(scans, Array(6).fill("POST"));
  assert.deepEqual(await p.evaluate(() => window.hashes), input);
  assert.equal(new Set(input).size, 6);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    "PASS: six different JPEGs posted unchanged to /scan; results come from actual responses. No external requests.",
  );
} finally {
  await browser.close();
}
