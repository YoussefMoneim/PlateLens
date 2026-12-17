import csv
import hashlib
import io
import json
import zipfile
from pathlib import Path

src = Path(".cache/agency/usda.zip")
assert (
    hashlib.sha256(src.read_bytes()).hexdigest()
    == "b80817294b8850530aaedf2e515c02593b1824f763a0ff356e5c2081643e6fd0"
)
z = zipfile.ZipFile(src)


def table(f):
    return csv.DictReader(
        io.TextIOWrapper(
            z.open(next(p for p in z.namelist() if p.endswith("/" + f + ".csv"))),
            encoding="utf-8-sig",
        )
    )


wanted = ["1008", "1003", "1005", "1004"]
foods = {
    x["fdc_id"]: [x["description"], x["food_category_id"], {}] for x in table("food")
}
for x in table("food_nutrient"):
    if x["fdc_id"] in foods and x["nutrient_id"] in wanted and x["amount"]:
        foods[x["fdc_id"]][2][x["nutrient_id"]] = float(x["amount"])
full = {
    k: [a, g] + [d[t] for t in wanted]
    for k, (a, g, d) in foods.items()
    if all(t in d for t in wanted)
}
print(len(full), full["168878"], full["173757"])
Path("agent/foods.json").write_text(
    json.dumps(full, ensure_ascii=False, indent=None, separators=(",", ":")).replace(
        '],"', '],\n"'
    )
    + "\n"
)
