import { chromium } from "playwright";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

const live = process.argv.includes("--live");
const base = live
  ? "https://platelens-staging.platelens-dist.workers.dev"
  : "https://preview.invalid";
const hashes = [
  "cc5a7d37d49c536bd134356cd6aaf4e6b70716af60a8001dee48ae1f8e4ffb93",
  "1038fa6f8d67d24ea1a35347614382ace1acd74029e90990ae2930f30bdca859",
  "3737ab2d8a06497dd80105dfd21c13b95d25ece45f8a39055a302d3bcf59d299",
  "0970bbf1e491011032fdf0ed1a4c8a7730b9254f7d1da9b5e228f704c025ef94",
];
const omission = process.argv.includes("--omission");
const prep = process.argv.includes("--prep")
  ? JSON.parse(await readFile("staging/eval/prep/cases.json", "utf8"))
  : null;
const fixtures = await Promise.all(
  (prep
    ? prep.map((c) => c.sha256)
    : omission
      ? [
          "b7570ead4a8b9d21ffa677e9e79546af5a1730b71a892ea71d1b2e21c07523d2",
          "9330ae0cac4c7814fd4e6d552a3d45952636cad8930c53e4e424676fa4ce67ad",
          ...hashes.slice(2),
        ]
      : hashes
  ).map(async (hash, i) => {
    const buffer = await readFile(
      prep
        ? ".cache/prep/" + i + ".jpg"
        : omission && i < 2
          ? ".cache/omission/" + i * 2 + ".jpg"
          : ".cache/clarify/" + i + ".jpg",
    );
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
  // Offline only: execute the built Worker with a real local vision model and a test budget.
  if (!live) {
    const dist = process.env.DIST;
    const worker = (await import(pathToFileURL(dist + "/worker.mjs"))).default;
    const env = {
      BUDGET: {
        idFromName: (x) => x,
        get: () => ({ fetch: async () => new Response(null, { status: 204 }) }),
      },
      AI: {
        async run(_, args) {
          const r = await fetch("http://127.0.0.1:18778/v1/chat/completions", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              ...args,
              model: "local",
              seed: 123,
              response_format: { type: "json_object" },
            }),
          });
          if (!r.ok) throw Error("Local inference failed");
          return r.json();
        },
      },
    };
    await page.route("**/*", async (route) => {
      const req = route.request(),
        u = new URL(req.url());
      if (u.protocol === "blob:") return route.continue();
      if (u.origin !== base) return route.abort();
      if (req.method() === "GET" && u.pathname !== "/health")
        return route.fulfill({
          path:
            dist +
            "/public" +
            (u.pathname === "/" ? "/index.html" : u.pathname),
        });
      const bytes = req.postDataBuffer(),
        headers = await req.allHeaders();
      if (bytes) headers["content-length"] = String(bytes.length);
      const r = await worker.fetch(
        new Request(req.url(), { method: req.method(), headers, body: bytes }),
        env,
      );
      return route.fulfill({ status: r.status, json: await r.json() });
    });
  } else
    await page.route("**/*", (route) => {
      const u = new URL(route.request().url());
      return u.origin === base || u.protocol === "blob:"
        ? route.continue()
        : route.abort();
    });
  page.setDefaultTimeout(65000);
  await page.goto(base);
  assert.equal(await page.locator("#estimate").count(), 1);
  for (const [i, fixture] of fixtures.entries()) {
    if (process.argv.includes("--retry") && i === 1) continue;
    const start = posts.length;
    await page.setInputFiles("#file", fixture);
    await page.locator("#image").waitFor();
    assert(await page.isDisabled("#scan"));
    await page.check("#consent");
    assert.equal(posts.length, start);
    async function send(button, path) {
      const promise = page.waitForResponse((r) => r.url() === base + path);
      await page.click(button);
      return (await promise).json();
    }
    const {
      dish,
      ingredients,
      focus,
      question,
      uncertain,
      elapsed,
      detail,
      stage,
      matches,
    } = await send("#scan", "/scan");
    console.log(
      JSON.stringify({
        i,
        dish,
        ingredients,
        focus,
        question,
        uncertain,
        elapsed,
        detail,
        stage,
      }),
    );
    if (!ingredients) {
      if (detail?.includes("quota")) throw Error("Staging budget reached");
      await page.reload();
      continue;
    }
    await page.waitForSelector(".current");
    assert.equal(await page.inputValue(".current .food"), focus);
    assert(await page.isDisabled(".current .grams"));
    await page.fill("#question", "How many calories?");
    const blocked = await send("#ask", "/ask");
    assert.deepEqual(blocked.evidence.measure_plate, { pending: ingredients });
    if (prep) {
      const { foods, note } = prep[i];
      assert.equal(await page.inputValue("#prep"), "");
      const rows = page.locator(".entry");
      while (await rows.count()) await rows.first().locator("button").click();
      for (const name of foods) {
        await page.click("#missing");
        await rows.last().locator(".food").fill(name);
        await rows.last().locator(".review").selectOption("confirmed");
      }
      for (const context of i % 2 ? [note, ""] : ["", note]) {
        await page.fill("#prep", context);
        assert.equal(await page.innerText("#suggestion"), "");
        const result = await send("#rethink", "/reconsider");
        console.log(JSON.stringify({ i, withNote: Boolean(context), result }));
        if (result.detail?.includes("quota")) throw Error("Quota reached");
        if (result.dish) {
          await page.waitForSelector("#suggestion button");
          assert.deepEqual(result.ingredients, foods);
          assert.equal(
            result.events[0].includes("preparation"),
            Boolean(context),
          );
          assert.equal(await page.inputValue("#dish"), dish);
        }
      }
      for (const width of [320, 390, 1280]) {
        await page.setViewportSize({ width, height: 840 });
        assert(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      }
      await page.setViewportSize({ width: 390, height: 844 });
      await page.click("#reset");
      continue;
    }
    if (omission) {
      // Synthetic reviewer only. No recipe names or answers are sent to vision.
      const rows = page.locator(".entry");
      const supported =
        i === 1 ? /tomato|salsa|tortilla|egg/i : /tomato|pepper|egg/i;
      for (const j of ingredients.keys())
        await rows
          .nth(j)
          .locator(".review")
          .selectOption(
            supported.test(ingredients[j]) ? "confirmed" : "unsure",
          );
      const added = !ingredients.some((x) => /\beggs?\b/i.test(x));
      if (added) {
        await page.click("#missing");
        await rows.last().locator(".food").fill("eggs");
        await rows.last().locator(".review").selectOption("confirmed");
      }
      const confirmed = await page
        .locator(".entry")
        .evaluateAll((rs) =>
          rs
            .filter((r) => r.querySelector(".review").value === "confirmed")
            .map((r) => r.querySelector(".food").value),
        );
      if (new Set(confirmed).size >= 2) {
        const before = await page.inputValue("#dish");
        const suggestion = await send("#rethink", "/reconsider");
        console.log(JSON.stringify({ i, added, confirmed, suggestion }));
        if (suggestion.detail?.includes("quota"))
          throw Error("Staging budget reached");
        if (suggestion.dish) {
          await page.waitForSelector("#suggestion button");
          assert.equal(await page.inputValue("#dish"), before);
          await page.click("#suggestion button");
          assert.equal(await page.inputValue("#dish"), suggestion.dish);
          await rows.last().locator(".food").fill("edited");
          assert.equal(await page.innerText("#suggestion"), "");
        }
      } else
        console.log(JSON.stringify({ i, added, confirmed, skipped: true }));
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      await page.click("#reset");
      continue;
    }
    const idx = matches.findIndex((group) => group.length);
    assert(idx >= 0);
    const row = page.locator(".entry").nth(idx);
    for (const j of ingredients.keys())
      await page
        .locator(".review")
        .nth(j)
        .selectOption(j === idx ? "confirmed" : "unsure");
    const missing = await send("#estimate", "/estimate");
    assert(missing.evidence.measure_plate.missing);
    await row.locator("select:not(.review)").selectOption({ index: 1 });
    await row.locator(".grams").fill("100");
    const partial = await send("#estimate", "/estimate");
    const m = partial.evidence.measure_plate;
    assert.equal(m.totals.kcal, matches[idx][0].kcal);
    assert.equal(m.sources.length, 1);
    assert.equal(m.excluded.length, ingredients.length);
    assert(m.excluded.includes("possible missing ingredients"));
    console.log(
      JSON.stringify({
        id: m.sources[0].id,
        food: m.sources[0].description,
        excluded: m.excluded,
        kcal: m.totals.kcal,
      }),
    );
    await page.locator(".estimate strong").waitFor();
    await row.locator(".food").fill("corrected item");
    assert.equal(await row.locator(".review").inputValue(), "pending");
    assert.equal(await page.locator(".estimate").count(), 0);
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await page.click("#reset");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
