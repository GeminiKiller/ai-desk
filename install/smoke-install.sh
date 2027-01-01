#!/bin/sh
# Installs from dist/ into a home folder made for this, opens the office, and updates it while it
# is open.  usage: install/smoke-install.sh KIND
set -eu
cd "$(dirname "$0")/.."
kind="$1" here="$PWD" port=4796
home="$(mktemp -d)"
home="$(cd "$home" && pwd -P)"
office="$home/AI Desk"
python3 -m http.server 4795 --bind 127.0.0.1 --directory dist > "$home/files.txt" 2>&1 &
files=$! office_id=
trap 'kill "$files" $office_id 2>/dev/null || true; say="$(cat "$home/office.txt" 2>/dev/null || true)"; echo "$say"' EXIT
at="http://127.0.0.1:$port"
ask() { curl -s --noproxy '*' -m 5 "$@"; }
wait_for() { n=0; until ask "$at/api/state" | grep -q "$1"; do n=$((n + 1)); [ "$n" -lt 40 ] || { echo "Never saw: $1"; exit 1; }; sleep 0.5; done; }
install() { HOME="$home" AI_DESK_FROM=http://127.0.0.1:4795 AI_DESK_START=no sh "$here/install.sh"; }
# As on a computer with a desktop, and with nothing from the one this runs on. Without a folder
# it opens the one it is started in, so it starts in its own.
open_it() { cd "$office"; HOME="$home" XDG_CURRENT_DESKTOP=Test XDG_CONFIG_HOME="" ./ai-desk --no-open --port "$port" > "$home/office.txt" 2>&1 & office_id=$!; cd "$here"; wait_for '"name":"Marlo"'; }
until ask -o /dev/null http://127.0.0.1:4795/; do sleep 0.2; done

install
open_it
# The installer finds this office by itself, so the line on the page does not have to say where it is.
wait_for '"place":""'
wait_for '"starts":"no"'
echo "Something of mine" > "$office/shared/mine.txt"
ask -X POST -H 'X-Office: 1' -d '{"names":[{"id":"bex","name":"Nina"}]}' "$at/api/names"

# It opens when somebody signs in, and the entry for that is one that the system can read.
ask -X POST -H 'X-Office: 1' -d '{"how":"quiet"}' "$at/api/start"
wait_for '"starts":"quiet"'
case "$kind" in
  mac) entry="$home/Library/LaunchAgents/com.github.geminikiller.ai-desk.plist"; plutil -lint "$entry" ;;
  *) entry="$home/.config/autostart/ai-desk.desktop"; grep -q '^Exec=env "PATH=' "$entry" ;;
esac

# An update closes the open office, and leaves what is mine alone.
install | tee "$home/said.txt"
grep -q "Closing your office" "$home/said.txt"
wait "$office_id"
grep -q "Something of mine" "$office/shared/mine.txt"
open_it
wait_for '"name":"Nina"'
wait_for '"starts":"quiet"'
ask -X POST -H 'X-Office: 1' -d '{"office":"/somewhere/else"}' "$at/api/close" | grep -q "another office"
ask -X POST -H 'X-Office: 1' -d '{}' "$at/api/close"
wait "$office_id"

# What the system would start by itself.
if [ "$kind" = mac ]; then
  rm "$office/.office/address"
  for place in "gui/$(id -u)" "user/$(id -u)"; do
    if launchctl bootstrap "$place" "$entry"; then
      echo "Started by $place"
      n=0; until [ -f "$office/.office/address" ] && ask "$(cat "$office/.office/address")/api/state" | grep -q '"name":"Nina"'; do n=$((n + 1)); [ "$n" -lt 40 ] || { echo "The Mac did not open it"; exit 1; }; sleep 0.5; done
      ask -X POST -H 'X-Office: 1' -d '{}' "$(cat "$office/.office/address")/api/close"
      launchctl bootout "$place/com.github.geminikiller.ai-desk" || true
      break
    fi
  done
elif command -v gio > /dev/null; then
  rm "$office/.office/address"
  HOME="$home" gio launch "$entry"
  n=0; until [ -f "$office/.office/address" ] && ask "$(cat "$office/.office/address")/api/state" | grep -q '"name":"Nina"'; do n=$((n + 1)); [ "$n" -lt 40 ] || { echo "It did not open"; exit 1; }; sleep 0.5; done
  echo "Started by the desktop entry"
  ask -X POST -H 'X-Office: 1' -d '{}' "$(cat "$office/.office/address")/api/close"
fi
echo "Installed, updated while open, and opened by itself."
