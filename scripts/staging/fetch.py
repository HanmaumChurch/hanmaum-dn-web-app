#!/usr/bin/python3
"""Fetch the static dashboard into the publisher's fresh temporary directory."""
import json
import re
import subprocess
import sys
from pathlib import Path
from urllib.request import urlopen

REPO = "HanmaumChurch/hanmaum-dn-web-app"
API = f"https://api.github.com/repos/{REPO}/actions"


def get(path):
    with urlopen(API + path, timeout=20) as response:
        return json.load(response)


def approved_tree(sha):
    runs = get("/workflows/ci.yml/runs?branch=dev&event=push&per_page=1")["workflow_runs"]
    if not runs or runs[0]["head_sha"] != sha or runs[0]["conclusion"] != "success":
        raise ValueError("No successful dev run for this revision")
    # Include previous attempts when only failed jobs were re-run.
    jobs = get(f"/runs/{runs[0]['id']}/jobs?filter=latest&per_page=100")["jobs"]
    trees = [job["name"][6:] for job in jobs if job["conclusion"] == "success"
             and re.fullmatch(r"Stage [0-9a-f]{40}", job["name"])]
    if len(trees) != 1:
        raise ValueError("Missing or ambiguous staging tree in CI")
    return trees[0]


def fetch(remote, sha, tree):
    subprocess.run(["git", "clone", "--quiet", "--bare", "--no-tags", "--depth=1",
                    "--single-branch", "--branch=staging-dist", remote, "bundle.git"], check=True)

    def git(*args):
        return subprocess.check_output(["git", "--git-dir=bundle.git", *args])

    if git("log", "-1", "--format=%s%n%T").decode().splitlines() != [f"Staging {sha}", tree]:
        raise ValueError("Bundle does not match approved dev revision and tree")
    entries = git("ls-tree", "-r", "-z", "HEAD").split(b"\0")
    if any(entry and not entry.startswith(b"100644 blob ") for entry in entries):
        raise ValueError("Only regular browser files are allowed")
    out = Path("work/dist/dn-app-dashboard/browser").absolute()
    out.mkdir(parents=True)
    git("read-tree", "HEAD")
    git("--work-tree=" + str(out), "checkout-index", "--all", "--prefix=" + str(out) + "/")


if __name__ == "__main__":
    revision = sys.argv[1]
    fetch(f"https://github.com/{REPO}.git", revision, approved_tree(revision))
