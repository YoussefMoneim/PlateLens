// Grounding check for this small set of recorded recipes, not a general diet classifier.
import { scenarios } from "./scenarios.mjs";
const clean = (s) => s.toLowerCase().trim().replace(/\s+/g, " ");
const vocabulary = new Set(
  Object.values(scenarios)
    .filter((s) => s.recipes)
    .flatMap((s) => [
      ...s.stations[0].out.items,
      ...s.recipes.flatMap((r) => r.ings),
    ]),
);
const aliases = {
  eggs: ["egg"],
  "red onion": ["onion"],
  "chicken breast": ["chicken"],
  tomatoes: ["tomato"],
  "bell pepper": ["pepper"],
  carrots: ["carrot"],
  chickpeas: ["chickpea"],
  cheddar: ["cheese"],
};

export function audit(scenario, pantry) {
  const have = new Set(pantry.map(clean));
  const banned = new Set(scenario.stations[1].out.removed.map(clean));
  return scenario.recipes.map((recipe) => {
    const listed = new Set(recipe.ings.map(clean));
    const steps = " " + clean(recipe.steps).replace(/[^a-z]+/g, " ") + " ";
    const unlisted = [...vocabulary].filter(
      (name) =>
        !listed.has(name) &&
        [name, ...(aliases[name] || [])].some((term) =>
          steps.includes(` ${term} `),
        ),
    );
    const required = [...new Set([...listed, ...unlisted])];
    return {
      required,
      unlisted,
      missing: required.filter((x) => !have.has(x) && !banned.has(x)),
      blocked: required.filter((x) => banned.has(x)),
    };
  });
}

export function energy(grams, estimate) {
  if (
    grams.length !== 3 ||
    ![...grams, estimate].every(
      (x) => Number.isFinite(x) && x >= 0 && x <= 10000,
    )
  ) {
    throw new RangeError("Use non-negative amounts up to 10,000.");
  }
  const [protein, carbs, fat] = grams;
  const calculated = 4 * protein + 4 * carbs + 9 * fat;
  return { calculated, difference: estimate - calculated };
}
