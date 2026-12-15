import { classify, validate } from "./vision.mjs";
import { audit, energy } from "./review.mjs";
import { scenarios } from "./scenarios.mjs";
const $ = (id) => document.getElementById(id);
function element(tag, text, cls = "") {
  const e = document.createElement(tag);
  e.textContent = text;
  e.className = cls;
  return e;
}
const pressed = (id, selected) =>
  $(id).setAttribute("aria-pressed", String(selected));
function tab(review) {
  $("vision").hidden = review;
  $("review").hidden = !review;
  pressed("visionTab", !review);
  pressed("reviewTab", review);
}
$("visionTab").onclick = () => tab(false);
$("reviewTab").onclick = () => tab(true);
$("goReview").onclick = () => {
  tab(true);
  scenario("keto");
  $("keto").focus();
};
const preview = $("preview"),
  identify = $("identify"),
  status = $("status"),
  ranking = $("ranking");
let token = 0,
  localURL = null,
  running = false,
  ready = false,
  hasModel = false;
async function select(key, file) {
  const id = ++token;
  ready = false;
  identify.disabled = true;
  ranking.replaceChildren();
  $("caution").hidden = true;
  $("tag").textContent = "Loading photo";
  status.textContent = "Decoding image…";
  for (const name of ["pizza", "sushi"]) pressed(name, key === name);
  if (localURL) {
    URL.revokeObjectURL(localURL);
    localURL = null;
  }
  preview.removeAttribute("src");
  preview.alt = "";
  try {
    if (file) {
      validate(file);
      localURL = URL.createObjectURL(file);
    }
    preview.alt = file ? "Your selected dish" : "Sample photo of " + key;
    preview.src = localURL || `demo/assets/${key}.jpg`;
    await preview.decode();
    if (id !== token) return;
    $("tag").textContent = file
      ? "Your photo"
      : `Sample ${key === "sushi" ? "01" : "02"} / 02`;
    ready = true;
    identify.disabled = running;
    status.textContent = hasModel
      ? "Photo ready · model loaded."
      : "Photo ready · first run downloads about 21 MB.";
  } catch (e) {
    if (id !== token) return;
    if (localURL) {
      URL.revokeObjectURL(localURL);
      localURL = null;
    }
    preview.alt = "";
    preview.removeAttribute("src");
    $("tag").textContent = "No photo";
    status.textContent = e.message.startsWith("Choose")
      ? e.message
      : "Could not decode this photo. Choose another file or sample.";
  }
}
for (const name of ["pizza", "sushi"]) $(name).onclick = () => select(name);
$("photo").onchange = (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (file) select("local", file);
};
identify.onclick = async () => {
  if (!ready || running) return;
  const id = token;
  running = true;
  identify.disabled = true;
  ranking.replaceChildren();
  $("caution").hidden = true;
  status.textContent = hasModel
    ? "Identifying dish…"
    : "Loading and verifying the on-device model…";
  try {
    const { top, ms } = await classify(preview);
    hasModel = true;
    if (id !== token) return;
    for (const { name, score } of top) {
      const line = element("li", ""),
        bar = document.createElement("progress");
      bar.max = 1;
      bar.value = score;
      bar.setAttribute("aria-label", name);
      line.append(
        element("b", name),
        bar,
        element(
          "span",
          score < 0.0005 ? "<0.1%" : (score * 100).toFixed(1) + "%",
        ),
      );
      ranking.append(line);
    }
    status.textContent = `MobileNetV2 · ${ms} ms inference · top three scores`;
    const uncertain = top[0].score < 0.5 || top[0].score - top[1].score < 0.1;
    $("caution").textContent =
      (uncertain
        ? "Uncertain match. The top score is below 50% or the top two are within 10 percentage points. "
        : "") +
      "The model always guesses, even on non-food images. Scores do not establish ingredients, allergens or portion size.";
    $("caution").className = uncertain ? "issue" : "";
    $("caution").hidden = false;
  } catch {
    if (id === token)
      status.textContent =
        "Model unavailable. Check your connection and try again in a recent browser. Recipe review still works.";
  } finally {
    running = false;
    identify.disabled = !ready;
  }
};
select("sushi");
let current = "keto",
  pantry;
function scenario(key) {
  current = key;
  for (const n of ["vegan", "keto", "dish"]) pressed(n, n === key);
  $("work").hidden = key === "dish";
  $("nutrition").hidden = key !== "dish";
  if (key === "dish") {
    restore();
    return;
  }
  const initial = scenarios[key].stations[1].out;
  pantry = new Set(initial.kept);
  $("prompt").textContent =
    key === "keto"
      ? "The chicken recipe asks for garlic. Confirm you have it, or tap an ingredient to remove it."
      : "The tofu bowl uses olive oil only in its instructions. Remove olive oil to see which recipes depend on it.";
  $("excluded").textContent = initial.removed.length
    ? "Removed by the recorded filter: " + initial.removed.join(", ") + "."
    : "No items were removed by the recorded filter.";
  $("available").replaceChildren();
  for (const item of initial.kept) {
    const button = element("button", item);
    button.dataset.ingredient = item;
    button.setAttribute("aria-pressed", "true");
    button.onclick = () => {
      if (pantry.has(item)) pantry.delete(item);
      else pantry.add(item);
      button.setAttribute("aria-pressed", String(pantry.has(item)));
      render();
    };
    $("available").append(button);
  }
  $("addGarlic").hidden = key !== "keto";
  render();
}
function render() {
  const s = scenarios[current],
    checks = audit(s, [...pantry]);
  $("addGarlic").textContent = pantry.has("garlic")
    ? "Remove garlic −"
    : "I have garlic +";
  $("reviews").replaceChildren();
  let clear = 0;
  checks.forEach(({ missing, blocked, unlisted }, i) => {
    const recipe = s.recipes[i],
      card = element("article", "");
    card.append(element("h3", recipe.name));
    if (missing.length)
      card.append(element("p", "Missing: " + missing.join(", "), "issue"));
    if (blocked.length)
      card.append(element("p", "Excluded: " + blocked.join(", "), "issue"));
    if (!missing.length && !blocked.length) {
      card.append(element("p", "Pantry match", "match"));
      clear++;
    }
    if (unlisted.length)
      card.append(element("p", "Steps only: " + unlisted.join(", "), "issue"));
    const details = element("details", "");
    details.append(
      element("summary", "View original recipe"),
      element("p", recipe.ings.join(" · ")),
      element("p", recipe.steps),
    );
    card.append(details);
    $("reviews").append(card);
  });
  $("count").textContent = `${clear} of ${checks.length} pantry matches`;
}
$("addGarlic").onclick = () => {
  if (pantry.has("garlic")) pantry.delete("garlic");
  else pantry.add("garlic");
  render();
};
for (const n of ["vegan", "keto", "dish"]) $(n).onclick = () => scenario(n);
$("reset").onclick = () => scenario(current);
const macro = scenarios.analysis.analysis;
function recalc() {
  const fields = [...$("numbers").querySelectorAll("input")];
  if (!fields.every((i) => i.validity.valid)) {
    $("energy").textContent =
      "Enter a value from 0 to 1,000 g per macro and 0 to 10,000 kcal.";
    return;
  }
  const [p, c, f, k] = fields.map((i) => i.valueAsNumber);
  const result = energy([p, c, f], k),
    gap = Number(result.difference.toFixed(1));
  $("energy").textContent =
    `${p} × 4 + ${c} × 4 + ${f} × 9 = ${Number(result.calculated.toFixed(1))} kcal. ` +
    (gap === 0
      ? "The estimates agree."
      : `The stated estimate is ${Math.abs(gap)} kcal ${gap > 0 ? "higher" : "lower"}.`);
}
function restore() {
  $("numbers").replaceChildren();
  for (const { l, v } of [
    ...macro.macros,
    { l: "Stated energy", v: macro.calories },
  ]) {
    const kcal = l === "Stated energy";
    const field = element("label", l + (kcal ? " (kcal)" : " (g)")),
      input = document.createElement("input");
    input.type = "number";
    input.min = "0";
    input.max = kcal ? "10000" : "1000";
    input.step = "0.1";
    input.required = true;
    input.id = kcal ? "estimate" : l.toLowerCase();
    input.value = parseFloat(v);
    input.oninput = recalc;
    field.append(input);
    $("numbers").append(field);
  }
  recalc();
}
$("restore").onclick = restore;
scenario("keto");
