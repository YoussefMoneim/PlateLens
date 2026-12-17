// Each edit invalidates previous estimates. The server checks the submitted state again.
function refreshReview() {
  document
    .querySelectorAll("#answers article.estimate")
    .forEach((a) => a.remove());
  const rows = [...document.querySelectorAll(".entry")];
  const pending = rows.filter(
    (r) => r.querySelector(".review").value === "pending",
  );
  const next = pending.find((r) => r.dataset.focus === "yes") || pending[0];
  const skipped = rows.filter(
    (r) => r.querySelector(".review").value === "unsure",
  ).length;
  for (const r of rows) {
    r.classList.toggle("current", r === next);
    const enabled = r.querySelector(".review").value === "confirmed";
    r.querySelector(".grams").disabled = !enabled;
    r.querySelector("select:not(.review)").disabled = !enabled;
  }
  $("clarification").textContent = next
    ? (next.dataset.question ||
        "Does “" +
          (next.querySelector(".food").value.trim() || "this ingredient") +
          "” belong in this meal?") +
      " · " +
      pending.length +
      " to review"
    : $("complete").value !== "yes"
      ? "Partial estimate · Check for missing foods before marking the list complete."
      : skipped
        ? "Partial estimate only · " + skipped + " uncertain items excluded."
        : "Choose a USDA record and enter grams for each confirmed food.";
}
function attachReview(item, field, remove, uncertain, question) {
  resetOmission();
  const hint = node(
    "small",
    uncertain ? "Uncertain · check closely" : "Unverified ingredient",
  );
  const review = node("select", "", "review");
  review.setAttribute("aria-label", "Ingredient decision");
  for (const [value, text] of [
    ["pending", "Review ingredient…"],
    ["confirmed", "Confirm this ingredient"],
    ["unsure", "Unsure · exclude from totals"],
  ])
    review.add(new Option(text, value));
  item.dataset.focus = question ? "yes" : "no";
  item.dataset.question = question || "";
  item.prepend(hint);
  const initial = hint.textContent;
  review.addEventListener("change", () => {
    $("suggestion").replaceChildren();
    hint.textContent =
      review.value === "confirmed"
        ? "Confirmed · check preparation and weight"
        : review.value === "unsure"
          ? "Excluded from nutrition"
          : item.dataset.edited
            ? "Edited · confirm again"
            : initial;
  });
  item.insertBefore(review, item.querySelector("select"));
  field.addEventListener("input", () => {
    resetOmission();
    review.value = "pending";
    item.querySelector(".grams").value = "";
    item.dataset.question = "";
    item.dataset.edited = "yes";
    hint.textContent = "Edited · confirm again";
  });
  remove.onclick = () => {
    resetOmission();
    item.remove();
    refreshReview();
  };
  item.oninput = refreshReview;
  item.onchange = refreshReview;
  refreshReview();
}
$("estimate").onclick = () => {
  const first = document.querySelector(".current .review");
  if (first) {
    first.focus();
    first.scrollIntoView({ block: "center" });
    return;
  }
  busy("Checking confirmed portions…", async () => {
    const result = await request("estimate", mealInput("Estimate nutrition"));
    present(result, "Nutrition estimate");
    $("answers").firstElementChild.scrollIntoView({ block: "nearest" });
  });
};

$("prep").oninput = () => $("suggestion").replaceChildren();
function resetOmission() {
  $("complete").value = "unsure";
  $("suggestion").replaceChildren();
}
$("complete").onchange = refreshReview;
$("missing").onclick = () => add();
$("rethink").onclick = () =>
  busy("Checking confirmed foods…", async () => {
    const items = mealInput("Review")
      .items.filter((x) => x.review === "confirmed")
      .map(({ name, review }) => ({ name, review, id: null, grams: null }));
    const box = $("suggestion");
    box.replaceChildren();
    if (new Set(items.map((x) => x.name.toLowerCase())).size < 2)
      throw Error("Confirm at least two different ingredients first.");
    const preparation = $("prep").value.trim();
    const result = await request("reconsider", {
      items,
      ...(preparation ? { preparation } : {}),
    });
    const use = node("button", "Use suggested name");
    use.type = "button";
    use.onclick = () => {
      $("dish").value = result.dish;
      use.remove();
    };
    box.append(
      node("p", "Tentative suggestion · " + result.dish),
      node(
        "p",
        result.events.join(" · ") + " · " + result.elapsed + "s",
        "dim",
      ),
      node("p", result.ingredients.join(", "), "dim"),
      use,
    );
  });
