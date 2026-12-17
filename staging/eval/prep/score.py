"""Offline check. Only the evaluator sees dish labels."""
import json
from pathlib import Path
from statistics import median

root = Path(__file__).resolve().parent
cases = json.loads((root / "cases.json").read_text())
aliases = (("baba ghanoush", "baba ganoush"), ("hummus",), ("kabsa", "kabsah"), ("biryani",))
assert cases[2]["foods"] == cases[3]["foods"]
for model in ("scout", "qwen"):
    rows = list(map(json.loads,(root / (model + ".jsonl")).read_text().splitlines()))
    assert len(rows) == 12
    for variant in (None, False, True):
        batch = [r for r in rows if r.get("withNote") is variant]
        assert [r["i"] for r in batch] == list(range(4))
        times, hits = [], 0
        for i, row in enumerate(batch):
            prediction = row.get("result", row)
            if variant is not None:
                assert prediction["ingredients"] == cases[i]["foods"]
                assert ("preparation note" in prediction["events"][0]) == variant
            hits += any(a in prediction["dish"].casefold() for a in aliases[i])
            times.append(prediction["elapsed"])
        print(model, {None:"vision",False:"foods",True:"foods + note"}[variant],hits,"/ 4",median(times))
