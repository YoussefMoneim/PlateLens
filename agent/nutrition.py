"""Local USDA SR Legacy snapshot. Suggestions are never portion estimates."""

import json
import re
from collections import defaultdict
from math import isfinite
from pathlib import Path

FIELDS = ("kcal", "protein", "carbs", "fat")
CATALOG = {
    int(k): dict(id=int(k), description=v[0], **dict(zip(FIELDS, v[2:], strict=True)))
    for k, v in json.loads(Path(__file__).with_name("foods.json").read_text()).items()
}
# Search defaults for ambiguous everyday names. All 7,793 records remain searchable.
PREFERRED = {
    "white rice|rice|cooked rice": 168878,
    "brown rice": 169704,
    "sushi rice": 168882,
    "lentils|brown lentils|cooked lentils": 172421,
    "macaroni|macaroni pasta|pasta|spaghetti|cooked pasta": 169737,
    "chickpeas|garbanzo beans|chickpea": 173757,
    "tomato sauce": 170054,
    "tomato|tomatoes": 170457,
    "onion|onions": 170000,
    "sauteed onions|sautéed onions": 170004,
    "garlic": 169230,
    "egg|eggs|boiled egg": 173424,
    "olive oil": 171413,
    "cooking oil|canola oil": 172336,
    "greek yogurt|nonfat greek yogurt": 170894,
    "plain yogurt|yogurt": 171284,
    "tofu|firm tofu": 172475,
    "chicken breast|roasted chicken breast": 171477,
    "salmon|grilled salmon|cooked salmon": 175168,
    "raw salmon": 175167,
    "tuna|raw tuna": 175159,
    "shrimp": 171971,
    "sesame|sesame seeds": 170150,
    "avocado": 171705,
    "quinoa": 168917,
    "bread|whole wheat bread": 172688,
    "black beans": 173735,
    "cucumber": 168409,
    "basil|basil leaves": 172232,
    "mozzarella|mozzarella cheese": 170845,
    "asparagus": 168390,
    "feta|feta cheese": 173420,
    "cheddar|cheddar cheese": 173414,
    "pita|pita bread": 172816,
    "hummus": 172454,
    "falafel": 172455,
    "spinach": 168462,
    "carrots|carrot": 170393,
    "mushrooms": 169251,
    "sesame seed": 170150,
    "soy sauce": 174277,
    "lemon juice": 167747,
    "broccoli": 170379,
    "apple": 171688,
    "banana": 173944,
    "salt": 173468,
    "cream cheese": 169079,
    "cheese pizza": 170317,
    "potato|potatoes": 170093,
    "almonds": 170567,
    "chicken": 171477,
    "peanuts": 173806,
    "peanut butter": 172470,
}
ALIASES = {key: i for names, i in PREFERRED.items() if i for key in names.split("|")}


def terms(s):
    return {
        x[:-1] if len(x) > 3 and x.endswith("s") and not x.endswith("ss") else x
        for x in re.findall("[a-z0-9]+", s.lower())
        if x not in ("of", "and", "the", "with")
    }


INDEX = defaultdict(set)
for key, item in CATALOG.items():
    for word in terms(item["description"]):
        INDEX[word].add(key)


def lookup(name, limit=6):
    q = " ".join(name.lower().split())
    tokens = terms(q)
    if not tokens:
        return []
    candidates = set.intersection(*(INDEX.get(t, set()) for t in tokens))
    best = ALIASES.get(q)
    if best:
        candidates.add(best)

    def order(k):
        desc = str(CATALOG[k]["description"]).lower()
        return (
            k != best,
            not desc.startswith(q),
            not bool(terms(desc.split(",")[0]) & tokens),
            len(desc),
            k,
        )

    return [CATALOG[k] for k in sorted(candidates, key=order)[:limit]]


def totals(items):
    if not items:
        raise ValueError("Select foods and confirm amounts first.")
    raw = dict.fromkeys(FIELDS, 0.0)
    for item in items:
        key, g = item.get("id"), item.get("grams")
        if (
            type(key) is not int
            or key not in CATALOG
            or type(g) not in (int, float)
            or not isfinite(g)
            or not 0 < g <= 3000
        ):
            raise ValueError("Check each USDA match and portion in grams.")
        for n in FIELDS:
            raw[n] += CATALOG[key][n] * g / 100
    return {k: round(v, 1) for k, v in raw.items()}
