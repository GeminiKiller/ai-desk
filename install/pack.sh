#!/bin/sh
# Puts a built program and its files into dist/, ready to publish.  usage: install/pack.sh KIND PROGRAM
set -eu
cd "$(dirname "$0")/.."
kind="$1" program="$2"
to="dist/$kind/AI Desk"
rm -rf "dist/$kind"
rm -f "dist/ai-desk-$kind".*
mkdir -p "$to"
cp -R web team bench skills companies shared LICENSE NOTICES.txt install/READ-ME-FIRST.txt "$to/"
cp "$program" "$to/"
# Only a version that is released knows its number, and so only that one looks for a newer one.
case "${GITHUB_REF:-}" in refs/tags/v*) echo "${GITHUB_REF#refs/tags/v}" > "$to/VERSION" ;; esac
case "$kind" in
  mac) cp "install/Start AI Desk.command" "$to/" ;;
esac
case "$kind" in
  windows*) (cd "dist/$kind" && 7z a -bso0 "../ai-desk-$kind.zip" "AI Desk") ;;
  *) tar -C "dist/$kind" -czf "dist/ai-desk-$kind.tar.gz" "AI Desk" ;;
esac
rm -rf "dist/$kind"

# The installers compare the download with this before they unpack it.
cd dist
file="$(ls ai-desk-"$kind".*)"
if command -v sha256sum >/dev/null 2>&1; then sum="$(sha256sum < "$file")"; else sum="$(shasum -a 256 < "$file")"; fi
printf '%s  %s\n' "${sum%% *}" "$file" | tee "$file.sha256"
ls -l
