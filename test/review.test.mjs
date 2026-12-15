import test from "node:test";
import assert from "node:assert/strict";
import { scenarios } from "../demo/scenarios.mjs";
import { audit, energy } from "../demo/review.mjs";
const { keto, vegan, analysis } = scenarios;
const pantry = (s) => s.stations[1].out.kept;
test("finds ungrounded garlic in the saved keto recipe, then clears it", () => {
  const before = audit(keto, pantry(keto));
  assert.deepEqual(
    before.map((r) => r.missing),
    [[], ["garlic"], []],
  );
  assert.deepEqual(audit(keto, [...pantry(keto), " Garlic "])[1].missing, []);
  assert.deepEqual(audit(keto, pantry(keto)), before);
});
test("checks cooking text as well as the ingredients list", () => {
  const initial = audit(vegan, pantry(vegan));
  assert.deepEqual(
    initial.map((r) => r.unlisted),
    [[], ["olive oil"], []],
  );
  const withoutOil = audit(
    vegan,
    pantry(vegan).filter((i) => i !== "olive oil"),
  );
  assert.ok(withoutOil.every((r) => r.missing.includes("olive oil")));
});
test("flags excluded ingredients and does not confuse eggs and eggplant", () => {
  const changed = structuredClone(keto);
  changed.recipes[0].steps = "Put eggplant on bread with rice.";
  changed.recipes[0].ings = ["cheddar"];
  const r = audit(changed, [...pantry(keto), "bread", "rice"])[0];
  assert.deepEqual(r.blocked.sort(), ["bread", "rice"]);
  assert.ok(!r.unlisted.includes("eggs"));
});
test("checks the archived estimate with 4/4/9 and rejects invalid quantities", () => {
  assert.deepEqual(energy([42, 38, 28], analysis.analysis.calories), {
    calculated: 572,
    difference: 48,
  });
  assert.equal(energy([42, 38, 28], 572).difference, 0);
  for (const x of [NaN, -1, Infinity, "", null, undefined])
    assert.throws(() => energy([x, 0, 2], 620));
  assert.throws(() => energy([4, 5], 200));
});
