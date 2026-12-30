#!/bin/sh
# Puts a built program and its files into dist/, ready to publish.  usage: install/pack.sh KIND PROGRAM
set -eu
cd "$(dirname "$0")/.."
kind="$1" program="$2"
to="dist/$kind/Deskmates"
rm -rf "dist/$kind"
mkdir -p "$to"
cp -R web team bench skills shared LICENSE NOTICES.txt install/READ-ME-FIRST.txt "$to/"
cp "$program" "$to/"
case "$kind" in
  mac) cp "install/Start Deskmates.command" "$to/" ;;
esac
case "$kind" in
  windows*) (cd "dist/$kind" && 7z a -bso0 "../deskmates-$kind.zip" Deskmates) ;;
  *) tar -C "dist/$kind" -czf "dist/deskmates-$kind.tar.gz" Deskmates ;;
esac
rm -rf "dist/$kind"
ls -l dist
