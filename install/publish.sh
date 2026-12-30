#!/bin/sh
# Adds the download that pack.sh made to the release for this tag.  usage: install/publish.sh KIND
set -eu
cd "$(dirname "$0")/../dist"
tag="$GITHUB_REF_NAME" repo="$GITHUB_REPOSITORY"
sum="$(ls deskmates-"$1".*.sha256)"

# If only the tag was made, the first system to get here makes the release. Two can try at once.
there() { gh release view "$tag" --repo "$repo" > /dev/null 2>&1; }
there || gh release create "$tag" --repo "$repo" --title "Deskmates ${tag#v}" --generate-notes || there

# The checksum goes first, so a download that can be seen can also be checked.
gh release upload "$tag" --repo "$repo" --clobber "$sum"
gh release upload "$tag" --repo "$repo" --clobber "${sum%.sha256}"
