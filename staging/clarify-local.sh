#!/bin/sh
set -eu
D=.cache/agency
if lsof -nP -iTCP:18778 -sTCP:LISTEN >/dev/null; then
  echo 'Port occupied. Run second_pass.py only with the expected local text model.'
  exit 1
fi
"$D/llama-b13267/llama-server" --host 127.0.0.1 --port 18778 -m "$D/model.gguf" -t 2 --mmproj "$D/vision.gguf" -c 4096 --parallel 1 --alias local --reasoning off --no-webui --no-warmup --log-disable &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for i in $(seq 1 60); do
  if curl -fs http://127.0.0.1:18778/health >/dev/null; then
    node staging/clarify.mjs "$@"
    exit
  fi
  sleep 1
done
exit 1
