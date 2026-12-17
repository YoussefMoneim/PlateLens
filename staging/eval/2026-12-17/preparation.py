"""Exploratory synthetic edits. Run once against staging with four free calls available."""
import json
from pathlib import Path

import httpx

base = "https://platelens-staging.platelens-dist.workers.dev"
headers = {"Origin": base, "X-PlateLens-Consent": "synthetic-v1"}
cases = [
    ["tomato sauce", "whole eggs poached in the sauce"],
    ["flat fried corn tortillas", "fried eggs", "red salsa"],
    ["tomatoes", "peppers", "eggs softly scrambled into the tomatoes"],
    ["tomato", "eggs softly scrambled into the tomatoes"],
]
with httpx.Client(base_url=base, headers=headers, trust_env=False, timeout=40) as c:
    with Path(__file__).with_suffix(".jsonl").open("x") as out:
        for i, names in enumerate(cases):
            items = [dict(name=s, review="confirmed", id=None, grams=None) for s in names]
            response = c.post("/reconsider", json={"items": items})
            record = dict(i=i, status=response.status_code, **response.json())
            print(json.dumps(record), file=out, flush=True)
            print(record)
            if not response.is_success:
                break
