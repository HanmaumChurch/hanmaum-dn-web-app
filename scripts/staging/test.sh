#!/usr/bin/env bash
# Exercise the CI + server handoff against an isolated Git remote.
set -euo pipefail
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
root=$PWD
git init -q --bare "$tmp/remote"
git init -q "$tmp/ci"
cp -R scripts "$tmp/ci/"
cd "$tmp/ci"
git remote add origin "file://$tmp/remote"
git -c user.name=test -c user.email=test@example.org commit -qm dev --allow-empty
GITHUB_SHA=$(git rev-parse HEAD)
export GITHUB_SHA
git push -q origin HEAD:dev
mkdir -p "$tmp/out/assets"
echo index >"$tmp/out/index.html"
echo image >"$tmp/out/assets/icon.png"
EXPECTED_TREE=$(bash scripts/staging-tree.sh "$tmp/out")
export EXPECTED_TREE
bash scripts/publish-staging.sh "$tmp/out"
echo tampered >>"$tmp/out/index.html"
if bash scripts/publish-staging.sh "$tmp/out"; then exit 1; fi
echo index >"$tmp/out/index.html"
touch "$tmp/out/main.js.map"
if bash scripts/staging-tree.sh "$tmp/out"; then exit 1; fi
rm "$tmp/out/main.js.map"
ln -s index.html "$tmp/out/link"
if bash scripts/staging-tree.sh "$tmp/out"; then exit 1; fi
rm "$tmp/out/link"
echo second >>"$tmp/out/index.html"
EXPECTED_TREE=$(bash scripts/staging-tree.sh "$tmp/out")
export EXPECTED_TREE
bash scripts/publish-staging.sh "$tmp/out"
test "$(git --git-dir="$tmp/remote" rev-list --count staging-dist)" = 1
export GITHUB_SHA=0000000000000000000000000000000000000000
if bash scripts/publish-staging.sh "$tmp/out"; then exit 1; fi
GITHUB_SHA=$(git rev-parse HEAD)
export GITHUB_SHA
cd "$tmp"
PYTHONDONTWRITEBYTECODE=1 PYTHONPATH="$root/scripts/staging" python3 - <<'PY'
import os
from pathlib import Path
import fetch

sha, tree = os.environ["GITHUB_SHA"], os.environ["EXPECTED_TREE"]
remote = Path("remote").resolve().as_uri()
fetch.get = lambda path: ({"workflow_runs": [{"id": 7, "head_sha": sha, "conclusion": "success"}]}
                          if "workflows" in path else {"jobs": [{"name": "Stage " + tree, "conclusion": "success"}]})
assert fetch.approved_tree(sha) == tree
for bad_sha, bad_tree in [("0"*40, tree), (sha, "0"*40)]:
    folder = Path(bad_sha)
    folder.mkdir()
    os.chdir(folder)
    try:
        fetch.fetch(remote, bad_sha, bad_tree)
    except ValueError:
        assert not Path("work").exists()
    else:
        raise AssertionError("mismatch accepted")
    os.chdir("..")
fetch.fetch(remote, sha, tree)
PY
diff -r out work/dist/dn-app-dashboard/browser
