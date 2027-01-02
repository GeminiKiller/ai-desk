#!/bin/sh
# Makes dist/preview: the office as plain web files that need no server.  usage: preview/build.sh PROGRAM
set -eu
cd "$(dirname "$0")/.."
program="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
out="$PWD/dist/preview"
rm -rf "$out"
mkdir -p "$out"
cp -R web/. "$out/"
for file in office.js papers.js trace.js work.js mentors.js account.js card.jpg; do
  [ ! -e "$out/$file" ] || { echo "web/$file and preview/$file have the same name."; exit 1; }
  cp "preview/$file" "$out/"
done

# The team as the real server reads it from the files.
place="$(mktemp -d)"
cp -R web team bench skills companies shared "$place/"
"$program" --dir "$place" --no-open --port 4798 2>/dev/null &
office=$!
trap 'kill "$office" 2>/dev/null || true' EXIT
n=0
until curl -fsS http://127.0.0.1:4798/api/state -o "$place/state.json" 2>/dev/null; do
  n=$((n + 1)); [ "$n" -lt 50 ] || { echo "The office did not start."; exit 1; }
  sleep 0.2
done
curl -fsS http://127.0.0.1:4798/api/companies -o "$place/companies.json"
python3 - "$place/state.json" "$out" "$place/companies.json" <<'PY'
import glob, json, re, sys
state, out = json.load(open(sys.argv[1])), sys.argv[2]
# The skills that come with someone from another company.
pool = []
for f in sorted(glob.glob("companies/skills/*/SKILL.md")):
    head, body = open(f).read().split("---\n", 2)[1:]
    line = lambda key: re.search(rf"^{key}: (.*)$", head, re.M).group(1).strip('"')
    pool.append({"id": line("name"), "name": line("title"), "about": line("description"), "body": body.strip()})
json.dump({**{k: state[k] for k in ("team", "bench", "skills")}, "companies": json.load(open(sys.argv[3])), "pool": pool}, open(f"{out}/office.json", "w"), ensure_ascii=False, indent=1)
page = open(f"{out}/index.html").read()
def change(page, old, new):
    if page.count(old) != 1: sys.exit(f"web/index.html has changed: {old!r} is not in it once.")
    return page.replace(old, new)
page = change(page, "<title>AI Desk</title>", '<title>AI Desk</title>\n<link rel="artifact-thumbnail" href="card.jpg">\n<meta name="claude:search" content="A 3D office with AI co-workers at their desks. Click one to talk, call the team into the meeting room to talk something through, or add a co-worker with their own personality, skills and looks. A virtual office or agent team simulator, in warm modernist colours. This is a preview of a program that runs on your own computer.">')
page = change(page, '<script type="module" src="app.js">', '<script src="papers.js"></script>\n<script src="trace.js"></script>\n<script src="work.js"></script>\n<script src="mentors.js"></script>\n<script src="office.js"></script>\n<script type="module" src="app.js">')
# On claude.ai this is the share button. Elsewhere the browser does not know it and shows nothing.
page = change(page, 'Settings</button>\n  </div>\n</div>', 'Settings</button>\n  </div>\n  <claude-share style="--claude-color:#fff;--claude-background:#1d4a40;--claude-radius:6px;--claude-height:44px"></claude-share>\n</div>')
open(f"{out}/index.html", "w").write(page)
PY
echo "Made dist/preview"
