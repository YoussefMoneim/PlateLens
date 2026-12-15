import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import assert from "node:assert/strict";
const root = resolve("_site");
const server = createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  const file = resolve(
    root,
    "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""),
  );
  if (!file.startsWith(root + sep)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const data = await readFile(file);
    const types = {
      ".html": "text/html",
      ".mjs": "text/javascript",
      ".css": "text/css",
      ".wasm": "application/wasm",
      ".jpg": "image/jpeg",
    };
    res.writeHead(200, {
      "Content-Type": types[extname(file)] || "application/octet-stream",
    });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});
const publicURL = process.env.SITE_URL;
if (!publicURL) await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const base = publicURL || `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  page.setDefaultTimeout(10000);
  const requests = [],
    errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (!r.url().startsWith("blob:")) requests.push([r.method(), r.url()]);
  });
  assert.equal((await page.goto(base)).status(), 200);
  const q = (s) => page.locator(s);
  const snap = async (name) => {
    if (process.env.CAPTURES)
      await page.screenshot({ path: `.cache/${name}.png`, fullPage: true });
  };
  const fits = async () =>
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  await fits();
  assert(!requests.some((r) => r[1].endsWith(".onnx")));
  await q("#identify").click();
  await q("#ranking li").first().waitFor({ timeout: 100000 });
  console.log("Sample A", await q("#ranking").innerText());
  assert.match(await q("#ranking li").first().innerText(), /sushi/i);
  await snap("plate");
  await q("#pizza").click();
  assert.equal(await q("#ranking li").count(), 0);
  await q("#identify").click();
  await q("#ranking li").first().waitFor();
  console.log("Sample B", await q("#ranking").innerText());
  assert.equal(await q("#ranking li").count(), 3);
  assert.match(await q("#ranking").innerText(), /pizza/i);
  assert.match(await q("#caution").innerText(), /uncertain/i);
  await q("#photo").setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: Buffer.from("broken image"),
  });
  await q("#status").filter({ hasText: "decode" }).waitFor();
  assert.equal(await q("#ranking li").count(), 0);
  const before = requests.length;
  await q("#photo").setInputFiles("demo/assets/pizza.jpg");
  await q("#status").filter({ hasText: "ready" }).waitFor();
  await q("#identify").click();
  await q("#ranking li").first().waitFor();
  assert.match(await q("#ranking").innerText(), /pizza/i);
  assert.equal(requests.length, before);
  assert(
    requests.every(([method, url]) => method === "GET" && url.startsWith(base)),
  );
  await q("#reviewTab").click();
  assert.match(await q("#reviews").innerText(), /Missing: garlic/i);
  await q("#addGarlic").click();
  assert.doesNotMatch(await q("#reviews").innerText(), /Missing:/i);
  await q("#reset").click();
  assert.match(await q("#reviews").innerText(), /Missing: garlic/i);
  await q("#vegan").click();
  assert.match(await q("#reviews").innerText(), /steps only: olive oil/i);
  await q('button[data-ingredient="olive oil"]').click();
  assert.equal(
    await q("#reviews article")
      .filter({ hasText: "Missing: olive oil" })
      .count(),
    3,
  );
  await q("#dish").click();
  assert.match(await q("#energy").innerText(), /572/);
  await q("#estimate").fill("572");
  assert.match(await q("#energy").innerText(), /agree/i);
  await q("#estimate").fill("");
  assert.match(await q("#energy").innerText(), /Enter/);
  await q("#keto").click();
  await snap("review");
  for (const width of [390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await fits();
    if (width === 390) await snap("mobile-review");
    await q("#dish").click();
    await fits();
    await q("#vegan").click();
    await fits();
    await q("#visionTab").click();
    await fits();
    if (width === 390) await snap("mobile");
    await q("#reviewTab").click();
    await q("#keto").click();
  }
  assert.deepEqual(errors, []);
  // Start cold on a local file, then change photos while the real model is loading.
  const cold = await browser.newPage();
  const coldRequests = [];
  cold.on("request", (r) => {
    if (!r.url().startsWith("blob:")) coldRequests.push(r);
  });
  let resume;
  const paused = new Promise((resolve) => { resume = resolve; });
  await cold.route("**/food.onnx", async (route) => {
    await paused;
    await route.continue();
  });
  await cold.goto(base);
  await cold.setInputFiles("#photo", "demo/assets/pizza.jpg");
  await cold.locator("#tag").filter({ hasText: "Your photo" }).waitFor();
  const loading = cold.waitForRequest("**/food.onnx");
  await cold.click("#identify");
  await loading;
  await cold.click("#sushi");
  resume();
  await cold.waitForSelector("#identify:enabled", { timeout: 105000 });
  assert.equal(await cold.locator("#ranking li").count(), 0);
  await cold.click("#identify");
  await cold.locator("#ranking li").first().waitFor();
  assert.match(await cold.locator("#ranking li").first().innerText(), /sushi/i);
  assert(coldRequests.every((r) => r.method() === "GET" && r.url().startsWith(base) && !r.postData()));
  await cold.close();
  const offline = await browser.newPage();
  await offline.route("**/food.onnx", (r) => r.abort());
  await offline.goto(base);
  await offline.click("#identify");
  await offline.locator("#status").filter({ hasText: "unavailable" }).waitFor();
  assert.equal(await offline.locator("#ranking li").count(), 0);
  await offline.click("#reviewTab");
  assert.match(await offline.innerText("#reviews"), /Missing: garlic/i);
  await offline.goto(base + "demo/");
  await offline.click("#runBtn");
  await offline.locator(".results.show").waitFor();
  assert.match(await offline.innerText("#results"), /Chickpea/);
  console.log(
    "PASS: inference, upload privacy, corrupt file, missing model, recipes, nutrition arithmetic, reset, layout and replay",
  );
} finally {
  await browser.close();
  server.close();
}
