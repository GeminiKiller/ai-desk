#!/bin/sh
# Puts Deskmates in a folder called Deskmates in your home folder, and opens it.
# Run it again to update: your team, skills, chats and files stay as they are.
set -eu

repo="${DESKMATES_REPO:-GeminiKiller/ai-desk}"
home="${DESKMATES_HOME:-$HOME/Deskmates}"

say() { printf '%s\n' "$@"; }
stop() { say "" "$@" "" >&2; exit 1; }

case "$(uname -s)-$(uname -m)" in
  Linux-x86_64 | Linux-amd64) kind=linux-x64 ;;
  Linux-aarch64 | Linux-arm64) kind=linux-arm64 ;;
  Darwin-arm64) kind=mac ;;
  Darwin-*) stop "Deskmates needs a Mac with an Apple chip (M1 or newer). This one has an Intel chip." ;;
  *) stop "This installer is for Mac and Linux. On Windows, use the line for Windows in the instructions." ;;
esac

if [ "$kind" = mac ]; then
  major="$(sw_vers -productVersion | cut -d. -f1)"
  [ "$major" -ge 15 ] || stop "Deskmates needs macOS 15 or newer. This Mac has version $(sw_vers -productVersion)."
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
file="deskmates-$kind.tar.gz"
from="${DESKMATES_FROM:-https://github.com/$repo/releases/latest/download}"

say "Getting Deskmates."
offline="The download did not work. Check that you are online, then try again."
get() { curl -fsSL "$from/$1" -o "$work/$1" 2>/dev/null; }
if ! get "$file"; then
  # A new version can be out before its file for this kind of computer is. Then take the newest one that has it.
  [ -z "${DESKMATES_FROM:-}" ] || stop "$offline"
  from="$(curl -fsSL "https://api.github.com/repos/$repo/releases?per_page=20" 2>/dev/null | tr ',' '\n' | sed -n "s#.*\"browser_download_url\": *\"\(.*\)/$file\".*#\1#p" | head -n 1)"
  if [ -z "$from" ] || ! get "$file"; then stop "$offline"; fi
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
new="$work/Deskmates"

if [ -d "$home" ] && [ ! -f "$home/web/index.html" ] && [ -n "$(ls -A "$home")" ]; then
  stop "There is already a folder at $home with other things in it." "Rename that folder, then run the same line again."
fi

mkdir -p "$home"
if [ -f "$home/web/index.html" ]; then
  say "Updating the office in $home. Your team, skills and files stay as they are."
  rm -rf "$home/web"
  # Moving the program into place works even while the old one is running.
  cp "$new/deskmates" "$home/deskmates.new" && mv -f "$home/deskmates.new" "$home/deskmates"
  cp -R "$new/web" "$home/web"
  for f in "$new"/*; do [ -f "$f" ] && [ "$(basename "$f")" != deskmates ] && cp "$f" "$home/"; done
  for s in "$new"/skills/*; do [ -e "$home/skills/$(basename "$s")" ] || cp -R "$s" "$home/skills/"; done
else
  cp -R "$new/." "$home/"
fi

if [ "$kind" != mac ]; then
  apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  if mkdir -p "$apps" 2>/dev/null; then
    cat > "$apps/deskmates.desktop" <<ENTRY
[Desktop Entry]
Type=Application
Name=Deskmates
Comment=A 3D office for AI co-workers
Exec="$home/deskmates"
Icon=$home/web/icon.svg
Terminal=true
Categories=Office;
ENTRY
  fi
fi

say "" "Deskmates is in $home"
if [ "$kind" = mac ]; then say "To open it another day, double-click \"Start Deskmates\" in that folder."
else say "To open it another day, choose Deskmates in your list of programs, or run $home/deskmates"; fi

[ "${DESKMATES_START:-yes}" = yes ] || exit 0
rm -rf "$work"
trap - EXIT
exec "$home/deskmates" </dev/null
