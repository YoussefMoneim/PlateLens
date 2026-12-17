import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = "https://platelens-staging.platelens-dist.workers.dev";
const browser = await chromium.launch({ channel: "chrome" });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [],
    outbound = [],
    posts = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (new URL(r.url()).origin !== base)
      outbound.push(new URL(r.url()).origin);
    if (r.method() === "POST") posts.push(r.postDataJSON());
  });
  page.setDefaultTimeout(65000);
  const home = await page.goto(base);
  assert.equal(home.status(), 200);
  assert.equal(await page.locator("input[type=file]").count(), 1);
  assert.equal(await page.locator("#examples button:disabled").count(), 6);
  assert.equal(posts.length, 0);
  await page.check("#consent");
  const response = page.waitForResponse((r) => r.url() === base + "/scan");
  await page.locator("#examples button").nth(4).click();
  const r = await response;
  const data = await r.json();
  console.log(r.status(), data.dish, data.ingredients, data.detail);
  assert.equal(r.status(), 200);
  assert.deepEqual(posts, [{ sample: 5 }]);
  await page.waitForSelector("#desk");
  assert.equal(await page.inputValue("#dish"), data.dish);
  await page.selectOption("#diet", "vegetarian");
  await page.fill(
    "#question",
    "Which ingredients conflict with this vegetarian preference?",
  );
  await page.click("#ask");
  await page.waitForSelector("article");
  console.log(await page.locator("article").innerText());
  for (const width of [320, 390, 1280]) {
    await page.setViewportSize({ width, height: 850 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  // Review the sample, then replace the rows with a known synthetic portion.
  await page.fill("#dish", "Test bowl");
  while ((await page.locator(".entry").count()) > 2)
    await page.locator(".entry button").last().click();
  for (const [i, name, id] of [
    [0, "rice", "168878"],
    [1, "lentils", "172421"],
  ]) {
    const row = page.locator(".entry").nth(i);
    await row.locator(".food").fill(name);
    await row.locator(".food").blur();
    await row.locator(".review").selectOption("confirmed");
    await row.locator("select:not(.review)").selectOption(id);
    await row.locator(".grams").fill("100");
  }
  for (const [grams, kcal] of [
    ["100", 246],
    ["200", 376],
  ]) {
    await page.locator(".grams").first().fill(grams);
    await page.fill("#question", "How many calories now?");
    await page.click("#ask");
    await page
      .getByText(kcal + " kcal", { exact: false })
      .first()
      .waitFor();
    console.log("Confirmed edited total", kcal);
  }
  await page.click("#reset");
  assert.equal(await page.isChecked("#consent"), false);
  assert.equal(await page.locator("article").count(), 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(outbound, []);
  console.log(
    "PASS consent, sample-only POST, live answer, layout, reset, no third-party browser requests",
  );
} finally {
  await browser.close();
}
