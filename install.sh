#!/bin/sh
# Puts AI Desk in a folder called "AI Desk" in your home folder, and opens it.
# Run it again to update: your team, skills, chats and files stay as they are.
set -eu

repo="${AI_DESK_REPO:-GeminiKiller/ai-desk}"
home="${AI_DESK_HOME:-$HOME/AI Desk}"
# Version 1.0.0 was called Deskmates. An office from then is updated in the folder where it is,
# because Claude Code files conversations by folder, and people would forget theirs after a move.
if [ -z "${AI_DESK_HOME:-}" ] && [ ! -e "$home" ] && [ -f "$HOME/Deskmates/web/index.html" ]; then home="$HOME/Deskmates"; fi

say() { printf '%s\n' "$@"; }
stop() { say "" "$@" "" >&2; exit 1; }

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64 | Linux-amd64) kind=linux-x64 ;;
  Linux-aarch64 | Linux-arm64) kind=linux-arm64 ;;
  Darwin-arm64) kind=mac ;;
  Darwin-*) stop "AI Desk needs a Mac with an Apple chip (M1 or newer). This one has an Intel chip." ;;
  *) stop "This installer is for Mac and Linux. On Windows, use the line for Windows in the instructions." ;;
esac

if [ "$kind" = mac ]; then
  major="$(sw_vers -productVersion | cut -d. -f1)"
  [ "$major" -ge 15 ] || stop "AI Desk needs macOS 15 or newer. This Mac has version $(sw_vers -productVersion)."
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
file="ai-desk-$kind.tar.gz" old="deskmates-$kind.tar.gz"
from="${AI_DESK_FROM:-https://github.com/$repo/releases/latest/download}"

say "Getting AI Desk."
offline="The download did not work. Check that you are online, then try again."
get() { curl -fsSL "$from/$1" -o "$work/$1" 2>/dev/null; }
if ! get "$file" && ! { file="$old"; get "$file"; }; then
  # A new version can be out before its file for this kind of computer is. Then take the newest one that has it.
  [ -z "${AI_DESK_FROM:-}" ] || stop "$offline"
  link="$(curl -fsSL "https://api.github.com/repos/$repo/releases?per_page=20" 2>/dev/null | tr ',' '\n' | sed -nE "s#.*\"browser_download_url\": *\"([^\"]*/(ai-desk|deskmates)-$kind\.tar\.gz)\".*#\1#p" | head -n 1)"
  file="${link##*/}" from="${link%/*}"
  if [ -z "$link" ] || ! get "$file"; then stop "$offline"; fi
  say "The newest version is not ready for this kind of computer yet, so you get the one before it."
fi
# Version 1.0.0 has one list for all systems.
sums="$file.sha256"
get "$sums" || { sums=SHA256SUMS.txt; get "$sums"; } || stop "$offline"

# The file has to be the one that was published, or nothing is installed.
want="$(awk -v f="$file" '$2 == f { print $1 }' "$work/$sums")"
if command -v sha256sum >/dev/null 2>&1; then got="$(sha256sum "$work/$file" | cut -d' ' -f1)"; else got="$(shasum -a 256 "$work/$file" | cut -d' ' -f1)"; fi
[ -n "$want" ] && [ "$want" = "$got" ] || stop "The download is damaged, so nothing was installed. Please try again."

tar -xzf "$work/$file" -C "$work"
new="$work/AI Desk"
if [ ! -d "$new" ]; then
  mv "$work/Deskmates" "$new"
  mv "$new/deskmates" "$new/ai-desk"
  [ "$kind" != mac ] || mv "$new/Start Deskmates.command" "$new/Start AI Desk.command"
  for f in READ-ME-FIRST.txt "Start AI Desk.command"; do
    [ ! -f "$new/$f" ] || { sed 's/DESKMATES/AI DESK/; s/Deskmates/AI Desk/; s/deskmates/ai-desk/' "$new/$f" > "$work/text" && cat "$work/text" > "$new/$f"; }
  done
fi

if [ -d "$home" ] && [ ! -f "$home/web/index.html" ] && [ -n "$(ls -A "$home")" ]; then
  stop "There is already a folder at $home with other things in it." "Rename that folder, then run the same line again."
fi

# An open office would go on with the old version, so it has to close first. It can do that itself.
# One from before version 1.0.2 cannot.
ask() { curl -s --noproxy '*' -m 5 "$@" 2>/dev/null; }
is_open() { ask "$door/api/state" | grep -q '"seq":'; }
door="$(cat "$home/.office/address" 2>/dev/null || true)"
case "$door" in
  http://127.0.0.1:*)
    if is_open; then
      here="$(cd "$home" && pwd -P | sed 's/[\\"]/\\&/g')"
      said="$(ask -X POST -H 'X-Office: 1' -d "{\"office\":\"$here\"}" "$door/api/close" || true)"
      if [ "$said" != "This is another office." ]; then
        say "Closing your office, to put the new version in."
        n=0; while is_open && [ "$n" -lt 20 ]; do sleep 0.5; n=$((n + 1)); done
        ! is_open || stop "Your office is still open. Close the small window it runs in, then run the same line again." "Nothing was changed."
      fi
    fi ;;
esac

mkdir -p "$home"
if [ -f "$home/web/index.html" ]; then
  say "Updating the office in $home. Your team, skills and files stay as they are."
  rm -rf "$home/web"
  # Moving the program into place works even while the old one is running.
  cp "$new/ai-desk" "$home/ai-desk.new" && mv -f "$home/ai-desk.new" "$home/ai-desk"
  rm -f "$home/deskmates" "$home/Start Deskmates.command"
  cp -R "$new/web" "$home/web"
  for f in "$new"/*; do [ -f "$f" ] && [ "$(basename "$f")" != ai-desk ] && cp "$f" "$home/"; done
  if [ -d "$new/companies" ]; then mkdir -p "$home/companies"; cp -R "$new/companies/." "$home/companies/"; fi
  for s in "$new"/skills/*; do [ -e "$home/skills/$(basename "$s")" ] || cp -R "$s" "$home/skills/"; done
else
  cp -R "$new/." "$home/"
fi

if [ "$kind" != mac ]; then
  apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  if mkdir -p "$apps" 2>/dev/null; then
    rm -f "$apps/deskmates.desktop"
    cat > "$apps/ai-desk.desktop" <<ENTRY
[Desktop Entry]
Type=Application
Name=AI Desk
Comment=A 3D office for AI co-workers
Exec="$home/ai-desk"
Icon=$home/web/icon.svg
Terminal=true
Categories=Office;
ENTRY
  fi
fi

say "" "AI Desk is in $home"
if [ "$kind" = mac ]; then say "To open it another day, double-click \"Start AI Desk\" in that folder."
else say "To open it another day, choose AI Desk in your list of programs, or run \"$home/ai-desk\""; fi

[ "${AI_DESK_START:-yes}" = yes ] || exit 0
rm -rf "$work"
trap - EXIT
exec "$home/ai-desk" </dev/null
