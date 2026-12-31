#!/usr/bin/env bash
# Index only the browser output. Never include the source checkout or its parents.
set -euo pipefail
out=$(cd "$1" && pwd -P)
test -s "$out/index.html"
if find "$out" \( -name '.*' -o -name '*.map' -o -type l \) -print -quit | grep -q .; then
  echo 'Unexpected hidden file, source map or symlink in staging output' >&2
  exit 1
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
export GIT_INDEX_FILE="$tmp/index"
export GIT_DIR="$(git rev-parse --absolute-git-dir)"
export GIT_WORK_TREE="$out"
cd "$out"
git add -f --chmod=-x -- .
git write-tree
