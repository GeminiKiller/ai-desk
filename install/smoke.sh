#!/bin/sh
# Starts a built program on a copy of the files, asks two people something, and checks the answers.
set -eu
cd "$(dirname "$0")/.."
program="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
port=4799
at="http://127.0.0.1:$port"
place="$(mktemp -d)"
cp -R web team bench skills shared "$place/"
cp "$program" "$place/"
cd "$place"
"./$(basename "$program")" --no-open --port "$port" > log.txt 2>&1 &
office=$!
trap 'kill "$office" 2>/dev/null || true; cat log.txt' EXIT

# The text goes in on standard input, because Windows changes letters such as "ë" on a command line.
post() {
  printf '%s' "$2" | curl -sS --fail-with-body -X POST -H 'X-Office: 1' -H 'Content-Type: application/json' --data-binary @- "$at/api/$1" || { echo " (while asking for: $1)"; exit 1; }
}
wait_for() {
  n=0
  until curl -fsS "$at/api/state" 2>/dev/null | grep -q "$1"; do
    n=$((n + 1)); [ "$n" -lt 60 ] || { echo "Never saw: $1"; exit 1; }
    sleep 0.5
  done
}

wait_for '"name":"Marlo"'
curl -fsS "$at/" | grep -q '<title>'
curl -fsS "$at/office.wasm" -o office.wasm && cmp office.wasm web/office.wasm
post settings '{"brain":"practice","boss":"Kim","welcomed":true}'
post say '{"to":"dot","text":"Hello"}'
wait_for 'practice mode'
post hire '{"person":{"id":"","name":"Zoë","role":"Tester","about":"Tests things.","brain":"","model":"","access":"read","web":false,"skills":["break-it"],"desk":99,"looks":{"hair":1,"hairColor":2826784,"skin":9067068,"top":14375490,"bottom":2375774,"wears":0,"wearColor":2306093,"keepsake":1},"pitch":1,"rate":1,"ask":[],"persona":"You test things."},"replacing":false}'
wait_for '"name":"Zoë"'
echo "The office works."
