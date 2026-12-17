"""Build a small local, education-only index. No visitor data used or sent."""

import json
import subprocess
import time
from pathlib import Path

ROOT = Path(".cache/agency/recipes")
ROOT.mkdir(parents=True, exist_ok=True)
STAPLES = [
    "rice",
    "pasta",
    "spaghetti",
    "macaroni",
    "potatoes",
    "bread",
    "chickpeas",
    "brown_lentils",
    "black_beans",
    "tofu",
    "eggs",
    "milk",
    "chicken_breast",
    "salmon",
    "prawns",
    "tuna",
    "avocado",
    "soy_sauce",
    "cucumber",
    "tomatoes",
    "onion",
    "mozzarella",
    "basil",
]
for key in STAPLES:
    path = ROOT / (key + ".json")
    if path.is_file():
        continue
    url = "https://www.themealdb.com/api/json/v1/1/filter.php?i=" + key
    result = subprocess.check_output(
        [
            "curl",
            "--fail",
            "--silent",
            "--show-error",
            "--retry",
            "1",
            "--max-time",
            "14",
            url,
        ]
    )
    rows = json.loads(result)["meals"] or []
    print(key, len(rows), flush=True)
    path.write_bytes(result)
    time.sleep(0.45)
