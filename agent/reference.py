"""Optional local teaching index. An overlap is a hypothesis, never a diagnosis."""

import json
from pathlib import Path

from .nutrition import terms

INDEX = {}
for p in sorted(
    (Path(__file__).resolve().parents[1] / ".cache/agency/recipes").glob("*.json")
):
    for m in json.loads(p.read_bytes()).get("meals") or []:
        if not m["idMeal"].isdigit():
            continue
        entry = INDEX.setdefault(m["idMeal"], {"name": m["strMeal"], "staples": set()})
        entry["staples"].add(p.stem.replace("_", " "))


def identify(ingredients):
    hits = []
    for key, row in INDEX.items():
        matches = set()
        for ingredient in ingredients:
            words = terms(ingredient)
            if not words:
                continue
            candidates = [
                s for s in row["staples"] if terms(s) <= words or words <= terms(s)
            ]
            if candidates:
                matches.add(min(candidates, key=lambda s: (terms(s) != words, s)))
        if len(matches) >= 3:
            hits.append((len(matches), key, sorted(matches)))
    hits.sort(reverse=True)
    if not hits or (len(hits) > 1 and hits[0][0] == hits[1][0]):
        return None
    _, key, matched = hits[0]
    return {"id": key, "name": INDEX[key]["name"], "matched": matched}
