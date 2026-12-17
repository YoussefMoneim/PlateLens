const $ = (id) => document.getElementById(id);
const node = (type, txt, cls = "") => {
  const e = document.createElement(type);
  e.className = cls;
  e.textContent = txt;
  return e;
};
let uri,
  historyLog = [];
function note(s) {
  $("status").textContent = s;
}
async function request(path, data) {
  const photo = data instanceof File;
  const res = await fetch("/" + path, {
    method: "POST",
    headers: { "Content-Type": photo ? data.type : "application/json" },
    body: photo ? data : JSON.stringify(data),
    signal: AbortSignal.timeout(115000),
  });
  const result = await res.json();
  if (!res.ok) throw Error(result.detail || "Please try again.");
  return result;
}
async function busy(status, fn) {
  $("editor").disabled = true;
  note(status);
  try {
    await fn();
    note("");
  } catch (e) {
    note(e.message);
  } finally {
    $("editor").disabled = false;
  }
}
fetch("/health")
  .then((r) => r.json())
  .then(
    (d) =>
      ($("health").textContent = d.ready ? d.model : "Local model offline"),
  )
  .catch(() => ($("health").textContent = "Server offline"));
function clear() {
  historyLog = [];
  $("answers").replaceChildren();
  $("question").value = "";
}
$("clear").onclick = clear;
function photoClear() {
  if (uri) URL.revokeObjectURL(uri);
  uri = null;
  for (const id of ["image", "thumb"]) {
    $(id).hidden = true;
    $(id).removeAttribute("src");
  }
  $("pick").hidden = false;
  $("scan").disabled = true;
}
$("file").onchange = () => {
  photoClear();
  note("");
  const file = $("file").files[0];
  if (!file) return;
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 6291456
  ) {
    note("Choose a JPEG, PNG or WebP up to 6 MiB.");
    return;
  }
  uri = URL.createObjectURL(file);
  $("image").src = uri;
  $("image").hidden = false;
  $("pick").hidden = true;
  $("scan").disabled = false;
};
function add(name = "", matches = []) {
  if ($("items").children.length >= 16) {
    note("Up to 16 ingredients per meal.");
    return;
  }
  const item = node("div", "", "entry");
  const field = node("input", "", "food");
  field.value = name;
  field.placeholder = "Ingredient";
  field.maxLength = 64;
  field.setAttribute("aria-label", "Ingredient");
  const g = node("input", "", "grams");
  g.type = "number";
  g.placeholder = "grams";
  g.min = 0.1;
  g.max = 3000;
  g.step = 0.1;
  g.setAttribute("aria-label", "Weight in grams");
  const remove = node("button", "×");
  remove.setAttribute("aria-label", "Remove ingredient");
  remove.onclick = () => item.remove();
  const sel = node("select", "");
  sel.setAttribute("aria-label", "USDA match");
  function fill(arr) {
    sel.replaceChildren(
      new Option(
        arr.length
          ? "Choose USDA match for totals…"
          : "No match · try another name",
        "",
      ),
    );
    for (const x of arr) sel.add(new Option(x.description, x.id));
  }
  fill(matches);
  let timer;
  async function change() {
    const val = field.value.trim();
    if (!val) return;
    try {
      const list = await request("lookup", { name: val });
      if (field.value.trim() === val) fill(list);
    } catch {
      note("USDA search unavailable.");
    }
  }
  field.oninput = () => {
    sel.replaceChildren(new Option("Searching…", ""));
    clearTimeout(timer);
    timer = setTimeout(change, 320);
  };
  field.onblur = () => {
    clearTimeout(timer);
    if (sel.options[0].text === "Searching…") change();
  };
  item.append(field, g, remove, sel);
  $("items").append(item);
  if (!name) field.focus();
}
$("add").onclick = () => add();
function openDesk(data) {
  clear();
  $("items").replaceChildren();
  $("desk").hidden = false;
  $("start").hidden = true;
  $("why").replaceChildren();
  $("dish").value = "";
  $("clarification").textContent = "";
  if (data) {
    $("thumb").src = uri;
    $("thumb").hidden = false;
    const ref = data.reference;
    $("dish").value = data.dish;
    const vision = node("details", "");
    vision.append(
      node(
        "summary",
        `Vision model · ${data.ingredients.length} ingredients · ${data.elapsed}s`,
      ),
      node("p", `Unverified model guess: ${data.dish}`),
    );
    for (const event of data.events || []) vision.append(node("div", event));
    $("why").append(vision);
    if (ref) {
      const link = node("a", `Possible recipe: ${ref.name} ↗`);
      link.href = "https://www.themealdb.com/meal/" + ref.id;
      link.target = "_blank";
      link.rel = "noreferrer";
      const use = node("button", "Use suggested name");
      use.type = "button";
      use.onclick = () => { $("dish").value = ref.name; };
      $("why").append(
        link, use,
        node(
          "p",
          `Matched ${ref.matched.join(", ")} against ${data.index_size} indexed recipes. This is a suggestion, not a confirmed identity.`,
        ),
      );
    }
    data.ingredients.forEach((x, i) => add(x, data.matches[i]));
    $("clarification").textContent = data.question;
  }
  window.scrollTo(0, 0);
}
const readPhoto = async (file) => {
  const data = await request("scan", file);
  if (data.food_detected === false) throw Error("I couldn’t identify food confidently. Try a closer meal photo or start with ingredients instead.");
  openDesk(data);
};
$("scan").onclick = () =>
  busy("Reading your photo and checking recipe matches…", () =>
    readPhoto($("file").files[0]),
  );
for (const btn of document.querySelectorAll("#examples button")) {
  btn.onclick = () =>
    busy("Reading the sample and checking recipe matches…", async () => {
      const res = await fetch(btn.querySelector("img").src);
      if (!res.ok)
        throw Error("That example could not be loaded. Try another image.");
      const file = new File([await res.blob()], "photo.jpg", {
        type: "image/jpeg",
      });
      photoClear();
      $("file").value = "";
      uri = URL.createObjectURL(file);
      await readPhoto(file);
    });
}
$("manual").onclick = () => {
  photoClear();
  openDesk(null);
  $("dish").focus();
  note("");
};
$("reset").onclick = () => {
  clear();
  photoClear();
  $("file").value = "";
  $("items").replaceChildren();
  $("desk").hidden = true;
  $("start").hidden = false;
  $("diet").value = "none";
  note("");
  window.scrollTo(0, 0);
};
function present(r, q) {
  const a = node("article", "");
  a.append(node("b", q), node("p", r.answer));
  const e = r.evidence;
  if (e.measure_plate?.totals) {
    const t = e.measure_plate.totals;
    a.append(
      node(
        "strong",
        `${t.kcal} kcal · ${t.protein} g protein · ${t.carbs} g carbs · ${t.fat} g fat`,
      ),
      node(
        "div",
        "USDA estimate for your selected records and amounts only.",
        "dim",
      ),
    );
  }
  if (e.measure_plate?.sources) {
    const receipt = node("details", "");
    receipt.append(node("summary", "Review portions and sources"));
    for (const food of e.measure_plate.sources) {
      const line = node("p", `${food.grams} g · ${food.description} `);
      const link = node("a", `FDC ${food.id} ↗`);
      link.href = `https://fdc.nal.usda.gov/food-details/${food.id}/nutrients`;
      link.target = "_blank";
      link.rel = "noreferrer";
      line.append(link);
      receipt.append(line);
    }
    a.append(receipt);
  }
  if (e.check_diet) {
    const c = e.check_diet;
    a.append(
      node(
        "aside",
        c.flagged.length
          ? "Preference conflict: " + c.flagged.join(", ")
          : c.limits,
      ),
    );
  }
  if (e.compare_foods) {
    const c = e.compare_foods;
    if (c.excluded.length)
      a.append(
        node(
          "aside",
          "Excluded for " + r.preference + ": " + c.excluded.join(", "),
        ),
      );
    if (c.unmatched.length)
      a.append(
        node(
          "div",
          "No exact reference used for: " + c.unmatched.join(", "),
          "dim",
        ),
      );
    if (c.protein_density_leader)
      a.append(
        node(
          "strong",
          "Most protein per calorie among " + (c.ranked || c.per_100g.map(row => row.food)).join(", ") + ": " + c.protein_density_leader,
        ),
      );
    if (c.per_100g.length) {
      const details = node("details", "");
      details.open = true;
      details.append(node("summary", "USDA comparison · per 100 g"));
      for (const row of c.per_100g) {
        const line = node(
          "div",
          `${row.food} (${row.description}): ${row.kcal} kcal · ${row.protein} g protein `,
          "dim",
        );
        const a = node("a", `FDC ${row.id} ↗`);
        a.href =
          "https://fdc.nal.usda.gov/food-details/" + row.id + "/nutrients";
        a.title = row.description;
        a.target = "_blank";
        a.rel = "noreferrer";
        line.append(a);
        details.append(line);
      }
      a.append(details);
    }
  }
  const trace = node("details", "");
  trace.append(node("summary", `Tool activity · ${r.elapsed}s`));
  for (const step of r.events) trace.append(node("div", step));
  a.append(trace);
  a.prepend(node("small", "Preference at the time · " + r.preference));
  $("answers").prepend(a);
}
$("chat").onsubmit = (e) => {
  e.preventDefault();
  const q = $("question").value.trim();
  if (!q) return;
  busy("Choosing tools and checking your meal…", async () => {
    const items = [...document.querySelectorAll(".entry")]
      .map((el) => ({
        name: el.querySelector(".food").value.trim(),
        id: +el.querySelector("select").value || null,
        grams:
          el.querySelector(".grams").value === ""
            ? null
            : Number(el.querySelector(".grams").value),
      }))
      .filter((s) => s.name);
    const result = await request("ask", {
      question: q,
      diet: $("diet").value,
      dish: $("dish").value,
      items,
      history: historyLog.slice(-4),
    });
    historyLog.push({ question: q, answer: result.answer.slice(0, 1200) });
    present(result, q);
    $("question").value = "";
    if ($("diet").value === "none" && result.preference !== "none")
      $("diet").value = result.preference;
  });
};
