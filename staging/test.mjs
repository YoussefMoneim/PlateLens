import test from "node:test";
import assert from "node:assert/strict";
import worker, { Budget } from "./worker.mjs";
import { measure, compare, turn, options, lookup } from "./tools.mjs";
const origin = "https://platelens.test";
function post(path, body, consent = true) {
  const data = JSON.stringify(body);
  return new Request(origin + path, {
    method: "POST",
    headers: {
      origin,
      "content-length": String(data.length),
      "content-type": "application/json",
      "x-platelens-consent": consent ? "synthetic-v1" : "",
    },
    body: data,
  });
}
test("no upload, invalid photo and consent fail before inference", async () => {
  for (const [obj, consent, status] of [
    [{ sample: 1 }, false, 403],
    [{ sample: 7 }, true, 422],
    [{ sample: 2, url: "arbitrary" }, true, 422],
    [{ image: "a".repeat(50) }, true, 413],
  ]) {
    assert.equal(
      (await worker.fetch(post("/scan", obj, consent), {})).status,
      status,
    );
  }
});
test("confirmed USDA matches only", () => {
  const items = [
    { review: "confirmed", name: "rice", id: 168878, grams: 100 },
    { review: "confirmed", name: "lentils", id: 172421, grams: 100 },
  ];
  const q = { diet: "none", dish: "", items, question: "Total?", history: [] };
  assert.equal(measure(turn(q).items).totals.kcal, 246);
  items[0].grams = 200;
  assert.equal(measure(turn(q).items).totals.kcal, 376);
  items[0].grams = null;
  assert.deepEqual(measure(turn(q).items).missing, ["rice"]);
  items[0].id = 172421;
  assert.throws(() => turn(q));
  assert.equal(lookup("macaroni")[0].id, 169737);
});
test("selected preference overrides history", () => {
  const question = "Compare protein in eggs, Greek yogurt and chicken";
  const t = turn({
    diet: "vegetarian",
    dish: "",
    items: [],
    question,
    history: [],
  });
  assert.equal(compare(t, options(t)).protein_density_leader, "greek yogurt");
  const u = turn({
    diet: "vegan",
    dish: "",
    items: [],
    question: "Which of those three?",
    history: [{ question, answer: "See matches." }],
  });
  assert.equal(compare(u, options(u)).excluded.length, 3);
});
test("one shared daily budget with an atomic per-client burst limit", async () => {
  let current;
  const budget = new Budget({
    storage: {
      transaction: (f) =>
        f({
          get: async () => structuredClone(current),
          put: async (k, v) => {
            current = v;
          },
        }),
    },
  });
  const consume = async (key) =>
    (await budget.fetch(new Request(origin, { method: "POST", body: key })))
      .status;
  for (let i = 0; i < 12; i++) assert.equal(await consume("A"), 204);
  assert.equal(await consume("A"), 429);
  for (let i = 0; i < 68; i++) assert.equal(await consume("k" + i), 204);
  assert.equal(await consume("fresh"), 429);
});
test("no model fallback if quota denied", async () => {
  const env = {
    BUDGET: {
      idFromName: (x) => x,
      get: () => ({ fetch: async () => new Response(null, { status: 429 }) }),
    },
  };
  const r = await worker.fetch(
    post("/ask", {
      diet: "none",
      dish: "",
      items: [],
      question: "How can I plate it?",
      history: [],
    }),
    env,
  );
  assert.equal(r.status, 429);
});

test("custom scans require separate consent, small bodies and a valid JPEG", async () => {
  for (const [consent, size, status] of [
    ["", 20, 403],
    ["synthetic-v1", 20, 403],
    ["custom-photo-v1", 300001, 413],
    ["custom-photo-v1", 100, 400],
  ]) {
    const req = new Request(origin + "/scan", {
      method: "POST",
      headers: {
        origin,
        "content-type": "image/jpeg",
        "content-length": String(size),
        "x-platelens-consent": consent,
      },
      body: new Uint8Array(size),
    });
    assert.equal((await worker.fetch(req, {})).status, status);
  }
});
test("neither chat nor direct estimates accept unreviewed guesses", async () => {
  const x = { name: "rice", id: 168878, grams: 100 };
  const body = {
    diet: "none",
    dish: "",
    items: [x],
    complete: true,
    question: "How many calories?",
    history: [],
  };
  for (const path of ["/estimate", "/ask"]) {
    const r = await worker.fetch(post(path, body), {});
    assert.deepEqual((await r.json()).evidence.measure_plate, {
      pending: ["rice"],
    });
  }
  x.review = "unsure";
  assert.ok(measure([x]).missing);
  body.items.push({
    name: "lentils",
    id: 172421,
    grams: 100,
    review: "confirmed",
  });
  const r = await worker.fetch(post("/estimate", body), {});
  const m = (await r.json()).evidence.measure_plate;
  assert.equal(m.totals.kcal, 116);
  assert.deepEqual(m.excluded, ["rice"]);
  assert.equal(m.sources.length, 1);
  x.review = "ok";
  assert.equal((await worker.fetch(post("/estimate", body), {})).status, 422);
});
test("reconsider sends only confirmed names and uses a single reserved call", async () => {
  const items = ["rice", "lentils", "sauce", "oil"].map((name, i) => ({
    name,
    id: null,
    grams: null,
    review: ["confirmed", "confirmed", "pending", "unsure"][i],
  }));
  let calls = 0,
    reserves = 0;
  const env = {
    BUDGET: {
      idFromName: (x) => x,
      get: () => ({
        fetch: async () => {
          reserves++;
          return new Response();
        },
      }),
    },
    AI: {
      run: async (_, args) => {
        calls++;
        assert.deepEqual(JSON.parse(args.messages[1].content), {
          ingredients: ["rice", "lentils"],
        });
        assert.equal(args.max_tokens, 80);
        return { response: { dish: "Mixed grains", items: [{}] } };
      },
    },
  };
  for (const body of [
    { items: items.slice(1) },
    { items, dish: "supplied label" },
    { items: [items[0], items[0]] },
  ]) {
    assert.equal(
      (await worker.fetch(post("/reconsider", body), env)).status,
      422,
    );
  }
  assert.equal(
    (await worker.fetch(post("/reconsider", { items }, false), env)).status,
    403,
  );
  const r = await (
    await worker.fetch(post("/reconsider", { items }), env)
  ).json();
  assert.equal(r.dish, "Mixed grains");
  assert.equal(r.items, undefined);
  assert.equal(calls, 1);
  assert.equal(reserves, 1);
});
test("unresolved omissions force a partial estimate without changing arithmetic", async () => {
  const t = {
    items: [{ name: "rice", grams: 100, id: 168878, review: "confirmed" }],
    dish: "",
    question: "Total?",
    diet: "none",
    history: [],
  };
  for (const complete of [undefined, false, "true", true]) {
    const r = await (
      await worker.fetch(post("/estimate", { ...t, complete }), {})
    ).json();
    assert.equal(r.evidence.measure_plate.totals.kcal, 130);
    assert.equal(r.answer.startsWith("Partial"), complete !== true);
  }
});
test("preparation is optional, bounded and isolated from nutrition", async () => {
  const items = ["rice", "lentils"].map((name, i) => ({
    name,
    grams: 100,
    id: i ? 172421 : 168878,
    review: "confirmed",
  }));
  const run = (preparation, env = {}) =>
    worker.fetch(post("/reconsider", { items, preparation }), env);
  for (const bad of [null, {}, ["x"], 12, "a".repeat(161), "<test>", "a\nb"])
    assert.equal((await run(bad)).status, 422);
  const env = {
    BUDGET: {
      idFromName: (x) => x,
      get: () => ({ fetch: async () => new Response() }),
    },
    AI: {
      run: async (_, args) => {
        assert.deepEqual(JSON.parse(args.messages[1].content), {
          ingredients: ["rice", "lentils"],
          preparation: "slowly cooked together",
        });
        return { response: { dish: "Mixed grains" } };
      },
    },
  };
  const result = await (await run(" slowly cooked together ", env)).json();
  assert.match(result.events[0], /preparation/);
  const t = { items, dish: "", diet: "none", question: "Total?", history: [] };
  assert.deepEqual(
    measure(turn({ ...t, preparation: "deep fried" }).items),
    measure(turn(t).items),
  );
});
