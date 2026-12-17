const preview = process.env.PLATE_PREVIEW === "1";
const base = preview ? "http://127.0.0.1:18780/" : "http://127.0.0.1:18779/";
const output = preview ? ".cache/recovery" : ".cache/agency";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 900 } });
  p.setDefaultTimeout(100000);
  const errors = [],
    external = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("request", (r) => {
    if (!r.url().startsWith(base) && !r.url().startsWith("blob:"))
      external.push(r.url().split("?")[0]);
  });
  const $ = (id) => p.locator("#" + id);
  assert.equal((await p.goto(base)).status(), 200);
  async function photo(f) {
    await $("file").setInputFiles(f);
    await $("scan").click();
    await $("desk").waitFor();
    console.log(
      "scan",
      await $("dish").inputValue(),
      await $("why").innerText(),
      await p.locator(".food").evaluateAll((a) => a.map((x) => x.value)),
    );
  }
  async function ask(q) {
    await $("question").fill(q);
    await $("ask").click();
    await p.waitForFunction(() => !document.getElementById("editor").disabled);
    const result = await p.locator("#answers article").first().innerText();
    console.log(result.slice(0, 560));
    return result;
  }
  const path = process.env.PLATE_TEST_IMAGE;
  if (path) {
    await photo(path);
    assert.match(await $("why").innerText(), /koshari/i);
    await $("why").locator("button").click();
    await $("diet").selectOption("vegetarian");
    assert.match(
      await ask("How much protein and energy is on the plate?"),
      /grams|amount/i,
    );
    assert.match(
      await ask(
        "I have eggs, chicken and Greek yogurt. Can I increase protein without adding many calories?",
      ),
      /excluded.*chicken/i,
    );
    await p.screenshot({ path: `${output}/review.png`, fullPage: true });
    await $("reset").click();
    assert.equal(await p.locator("article").count(), 0);
  }
  await photo("demo/assets/sushi.jpg");
  assert.match(await $("dish").inputValue(), /sushi|sashimi/i);
  assert.equal(await p.locator("article").count(), 0);
  await $("diet").selectOption("vegetarian");
  const flags = await ask(
    "Which ingredients here conflict with my vegetarian diet?",
  );
  assert.match(flags, /preference conflict:.*salmon/i);
  assert.doesNotMatch(flags, /withheld/i);
  for (const w of [390, 320]) {
    await p.setViewportSize({ width: w, height: 844 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await $("reset").click();
  await $("manual").click();
  await $("dish").fill("Test bowl");
  for (const item of ["rice", "lentils"]) {
    await $("add").click();
    await p.locator(".food").last().fill(item);
    await p.locator(".food").last().blur();
    await p
      .locator(".entry")
      .last()
      .locator("select option")
      .nth(1)
      .waitFor({ state: "attached" });
    await p
      .locator(".entry")
      .last()
      .locator("select")
      .selectOption({ index: 1 });
    await p.locator(".grams").last().fill("100");
  }
  const first = await ask("How many calories?");
  assert.match(first, /246 kcal/);
  assert.doesNotMatch(first, /withheld/i);
  await p
    .locator("#answers article")
    .first()
    .locator("summary")
    .first()
    .click();
  assert.match(await p.locator("#answers").innerText(), /FDC 168878/);
  await p.locator(".grams").first().fill("200");
  assert.match(await ask("How many calories now?"), /376 kcal/);
  await p.screenshot({ path: `${output}/mobile.png`, fullPage: true });
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    "PASS: changing input, USDA quantities, local requests, no stale answers.",
  );
} finally {
  await b.close();
}
