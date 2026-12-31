#!/usr/bin/env bash
set -euo pipefail
tree=$(bash scripts/staging-tree.sh "$1")
test "$tree" = "$EXPECTED_TREE"
ref=refs/heads/staging-dist
previous=$(git ls-remote origin "$ref" | cut -f1)
# A slower, superseded run must never replace a newer build.
test "$(git ls-remote origin refs/heads/dev | cut -f1)" = "$GITHUB_SHA"
commit=$(git -c user.name=github-actions -c user.email=github-actions@users.noreply.github.com \
  commit-tree "$tree" -m "Staging $GITHUB_SHA")
git push --force-with-lease="$ref:$previous" origin "$commit:$ref"
