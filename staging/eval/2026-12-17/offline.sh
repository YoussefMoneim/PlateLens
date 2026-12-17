#!/bin/sh
# From repo root. The candidate only changes a temporary local build.
set -eu
export DIST="$(mktemp -d "$PWD/.cache/retry.XXXXXXXX")/platelens-dist"
.cache/agency/native/bin/python -B staging/build.py "$DIST"
python3 - "$DIST/worker.mjs" <<'PY'
import sys
from pathlib import Path
worker = Path(sys.argv[1])
text = worker.read_text()
old = "Give a tentative short dish name"
new = ("First describe the dominant food structure in a short visual field. "
       "Distinguish the main base or binder from the surrounding sauce and toppings. "
       "Look closely at mixed textures, including small contrasting pieces. "
       "If the base is ambiguous, prioritize it in the list and ask what binds the dish. "
       "Omit seasonings and cooking liquids unless visually distinct. "
       "Consider specific traditional dishes across cultures. " + old)
assert text.count(old) == 1
worker.write_text(text.replace(old,new).replace('Format {"dish":','Format {"visual":"...","dish":'))
PY
# Exercise the same UI and local inference adapter with manakish skipped.
sed 's/node staging\/clarify.mjs$/node staging\/clarify.mjs --retry/' staging/clarify-local.sh > "$DIST/offline.sh"
sh "$DIST/offline.sh"
