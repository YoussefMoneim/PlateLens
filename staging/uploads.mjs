import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { validPhoto } from "./jpeg.mjs";

const live = process.argv.includes("--live");
const base = live
  ? "https://platelens-staging.platelens-dist.workers.dev"
  : "https://preview.invalid";
const hashes = [
  "3de2233c1fc57558e62364a3ca50db7001c7df499b7d70dd9004d1bf3fab84d1",
  "22922c102abbaca0a68491b36c6606199c7ccea9727d698a0dd4a97e6b333f64",
  "a4171c71d94961768eba408d463481f9ed74b725d0eeacaac9ef0e717f145c79",
];
const fixtures = await Promise.all(
  hashes.map(async (hash, i) => {
    const buffer = await readFile(".cache/new-public/" + i + ".jpg");
    assert.equal(createHash("sha256").update(buffer).digest("hex"), hash);
    return { buffer, mimeType: "image/jpeg", name: "unrelated-" + i + ".jpg" };
  }),
);
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(15000);
  const errors = [],
    posts = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.method() === "POST") posts.push(r.url());
  });
  await page.route("**/*", async (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (u.protocol === "blob:") return route.continue();
    if (u.origin !== base) {
      errors.push(u.origin);
      return route.abort();
    }
    if (live) return route.continue();
    if (u.pathname === "/health")
      return route.fulfill({ json: { ready: false } });
    if (r.method() === "POST")
      return route.fulfill({
        status: 503,
        json: { detail: "Local transport test" },
      });
    return route.fulfill({
      path:
        process.env.DIST +
        "/public" +
        (u.pathname === "/" ? "/index.html" : u.pathname),
    });
  });
  await page.addInitScript(() => {
    const send = window.fetch.bind(window);
    window.checks = [];
    window.fetch = async (path, args) => {
      if (path === "/scan" && args.body instanceof Blob) {
        const bytes = new Uint8Array(await args.body.arrayBuffer());
        const meta = {
          type: args.body.type,
          size: bytes.length,
          consent: args.headers["X-PlateLens-Consent"],
          file: args.body instanceof File,
        };
        let data = "";
        for (let i = 0; i < bytes.length; i += 8192)
          data += String.fromCharCode(...bytes.subarray(i, i + 8192));
        window.checks.push({ ...meta, data: btoa(data) });
      }
      return send(path, args);
    };
  });
  await page.goto(base);
  const file = page.locator("#file"),
    scan = page.locator("#scan"),
    consent = page.locator("#consent");
  await file.setInputFiles({
    name: "broken.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("invalid"),
  });
  await page
    .locator("#status")
    .filter({ hasText: "couldn't prepare" })
    .waitFor();
  assert(await scan.isDisabled());
  await file.setInputFiles(fixtures[1]);
  await page.locator("#image").waitFor();
  await consent.check();
  await file.setInputFiles(fixtures[0]);
  await page.waitForFunction(
    () => document.querySelector("#scope").textContent === "this resized photo",
  );
  assert(!(await consent.isChecked()));
  assert(await scan.isDisabled());
  await page.click("#removePhoto");
  assert.equal(posts.length, 0);
  for (const [i, fixture] of fixtures.entries()) {
    if (process.argv.includes("--remaining") && i === 0) continue;
    const count = posts.length;
    await file.setInputFiles(fixture);
    await page.locator("#image").waitFor();
    assert(await scan.isDisabled());
    assert(!(await consent.isChecked()));
    assert.equal(await page.locator("#examples button:disabled").count(), 6);
    await consent.check();
    assert.equal(posts.length, count);
    const response = page.waitForResponse((r) => r.url() === base + "/scan", {
      timeout: 65000,
    });
    await scan.click();
    const r = await response,
      obj = await r.json();
    const meta = await page.evaluate(() => window.checks.at(-1));
    const bytes = Buffer.from(meta.data, "base64");
    console.log(
      i,
      meta.size,
      r.status(),
      obj.dish,
      obj.ingredients,
      obj.question,
      obj.elapsed,
      obj.detail,
    );
    assert.equal(meta.type, "image/jpeg");
    assert.equal(meta.file, false);
    assert.equal(meta.consent, "custom-photo-v1");
    assert(!bytes.equals(fixture.buffer));
    assert(!bytes.includes(Buffer.from("Exif\0\0")));
    assert(validPhoto(bytes), bytes.subarray(0, 36).toString("hex"));
    assert.equal(posts.length, count + 1);
    assert(!validPhoto(Buffer.concat([bytes, Buffer.from("extra")])));
    if (live) {
      assert.equal(r.status(), 200);
      assert(obj.events.includes("Resized JPEG validated"));
      await page.waitForSelector("#desk");
      assert.equal(await page.inputValue("#dish"), obj.dish);
      assert.deepEqual(
        await page.locator(".food").evaluateAll((xs) => xs.map((x) => x.value)),
        obj.ingredients,
      );
      if (i === 0) {
        const answer = page.waitForResponse(
          (res) => res.url() === base + "/ask",
          { timeout: 65000 },
        );
        await page.fill(
          "#question",
          "What texture contrast would complement this bowl? Use a single topping and explain why.",
        );
        await page.click("#ask");
        const turn = await (await answer).json();
        console.log(turn.answer, turn.events);
        assert(
          turn.answer &&
            turn.events.some((x) => x.includes("generated follow-up")),
        );
      }
      await page.click("#reset");
    } else {
      assert.equal(r.status(), 503);
      await page.click("#removePhoto");
    }
    assert(!(await consent.isChecked()));
    assert.equal(await page.locator("#image[src],#thumb[src]").count(), 0);
  }
  assert.deepEqual(errors, []);
  console.log(
    "PASS",
    live ? "public staging" : "local only",
    "consent, replacement, removal, JPEG bytes, reset",
  );
} finally {
  await browser.close();
}
