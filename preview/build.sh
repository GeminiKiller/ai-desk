#!/bin/sh
# Makes dist/preview: the office as plain web files that need no server.  usage: preview/build.sh PROGRAM
set -eu
cd "$(dirname "$0")/.."
program="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
out="$PWD/dist/preview"
rm -rf "$out"
mkdir -p "$out"
cp -R web/. "$out/"
cp preview/office.js "$out/"

# The team as the real server reads it from the files.
place="$(mktemp -d)"
cp -R web team bench skills shared "$place/"
"$program" --dir "$place" --no-open --port 4798 2>/dev/null &
office=$!
trap 'kill "$office" 2>/dev/null || true' EXIT
n=0
until curl -fsS http://127.0.0.1:4798/api/state -o "$place/state.json" 2>/dev/null; do
  n=$((n + 1)); [ "$n" -lt 50 ] || { echo "The office did not start."; exit 1; }
  sleep 0.2
done
python3 - "$place/state.json" "$out" <<'PY'
import json, sys
state, out = json.load(open(sys.argv[1])), sys.argv[2]
json.dump({k: state[k] for k in ("team", "bench", "skills")}, open(f"{out}/office.json", "w"), ensure_ascii=False, indent=1)
page = open(f"{out}/index.html").read()
page = page.replace("<title>AI Desk</title>", '<title>AI Desk</title>\n<meta name="claude:search" content="A 3D office with AI co-workers at their desks. Click one to talk, call the team into the meeting room to talk something through, or add a co-worker with their own personality, skills and looks. A virtual office or agent team simulator, in warm modernist colours. This is a preview of a program that runs on your own computer.">')
page = page.replace('<script type="module" src="app.js">', '<script src="office.js"></script>\n<script type="module" src="app.js">')
# On claude.ai this is the share button. Elsewhere the browser does not know it and shows nothing.
page = page.replace('Settings</button>\n</div>', 'Settings</button>\n  <claude-share style="--claude-color:#fff;--claude-background:#1d4a40;--claude-radius:6px;--claude-height:44px"></claude-share>\n</div>')
open(f"{out}/index.html", "w").write(page)
PY
echo "Made dist/preview"
