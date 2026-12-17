#!/bin/bash
# Local setup only. Run from Finder after installing the dependencies in README.md.
set -eu
cd "$(dirname "$0")/.."
D="$PWD/.cache/agency"
URL=http://127.0.0.1:18779/
if curl -fsS --max-time 3 "${URL}health" 2>/dev/null | /usr/bin/grep -q 'Qwen3.5 2B'; then
  open "$URL"
  exit 0
fi
if ! [ -x "$D/native/bin/python" ] || ! [ -f "$D/vision.gguf" ] || ! [ -f "$D/model.gguf" ]; then
  printf 'Missing local model or Python environment. See agent/README.md.\n'
  exit 1
fi
if curl -fsS --max-time 2 http://127.0.0.1:18778/health >/dev/null 2>&1; then
  printf 'Port 18778 is in use. Close the previous local model first.\n'
  exit 1
fi
"$D/llama-b13267/llama-server" --host 127.0.0.1 --port 18778 -m "$D/model.gguf" --mmproj "$D/vision.gguf" -t 2 -c 6144 --parallel 1 --alias vision --reasoning off --no-webui --no-warmup --log-disable &
model=$!
trap 'kill "$model" 2>/dev/null || true' EXIT
printf 'Starting PlateLens. Keep this window open; Control-C stops the local app.\n'
(sleep 3; open "$URL") &
"$D/native/bin/python" -m uvicorn agent.api:app --host 127.0.0.1 --port 18779 --no-access-log
