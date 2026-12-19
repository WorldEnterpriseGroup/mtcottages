#!/usr/bin/env python3
"""The main-branch publish gate (WorldEnterpriseGroup/mtcottages#96).

main is not published: only a person merges main into gh-pages. A red main
that only means "unpublished commits are waiting" hides real failures, so on
main this gate measures health instead:

* FAIL when mtcottages.com does not serve the current gh-pages head (the same
  live-build check as site-live-watch, via scripts/check-live-build.py).
* PASS when main is contained in gh-pages (nothing to publish).
* PASS when main is ahead and one open MR main -> gh-pages already exists
  (reuse it and say which one).
* PASS with a WARNING listing the unpublished commits when main is ahead and
  no publish MR is open. No project token is provisioned for this job, so the
  gate cannot open one; a person or an agent with glab opens it once.

The gate never merges and never pushes. It reads the public site, fetches from
this project, and lists open MRs with the CI job token (read only).

Usage (CI, on main):
    check-main-publish.py --main-sha "$CI_COMMIT_SHA" --project-id "$CI_PROJECT_ID"

Exit codes: 0 pass (none, reuse, warn), 1 fail (site not serving gh-pages),
2 usage or git/API error.
"""
import argparse
import importlib.util
import json
import os
import pathlib
import subprocess
import sys
import urllib.error
import urllib.request
from collections import namedtuple

HERE = pathlib.Path(__file__).resolve().parent
PUBLISH_TITLE = "Publish: main into gh-pages"
SOURCE = "main"
PUBLISH_BRANCH = "publish/main-into-gh-pages"  # main merged with gh-pages, conflicts resolved (#103)
TARGET = "gh-pages"
DEADLINE_SECONDS = 5100  # a gh-pages deploy takes ~25 min plus a queue; nothing waits on main
POLL_SECONDS = 60

Decision = namedtuple("Decision", "ok action message")


def _load_live_build():
    spec = importlib.util.spec_from_file_location("check_live_build", HERE / "check-live-build.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def main_is_ahead(is_ancestor, main_sha, gh_sha):
    """True when main holds a commit gh-pages lacks, i.e. main is not inside gh-pages."""
    return not is_ancestor(main_sha, gh_sha)


def parse_log(text):
    """Split `git log --oneline` output into lines, dropping blanks."""
    return [line for line in text.splitlines() if line.strip()]


def find_publish_mr(mrs):
    """The open main -> gh-pages MR from a GitLab list response, or None."""
    for item in mrs:
        if (
            item.get("state") == "opened"
            and item.get("source_branch") in (SOURCE, PUBLISH_BRANCH)
            and item.get("target_branch") == TARGET
        ):
            return item
    return None


def decide(main_ahead, site_ok, open_mr, can_open_mr, unpublished=()):
    """Turn the three facts into the job result. Pure: no git, no network."""
    if not site_ok:
        return Decision(False, "fail", "mtcottages.com does not serve the current gh-pages head.")
    if not main_ahead:
        return Decision(True, "none", "main is contained in gh-pages; nothing to publish.")
    if open_mr is not None:
        return Decision(
            True,
            "reuse",
            f"publish MR !{open_mr['iid']} is open: {open_mr.get('web_url', '')}. A person merges it.",
        )
    if can_open_mr:
        return Decision(True, "open", "no publish MR is open; opening one with the project token.")
    lines = "\n".join(f"  {line}" for line in unpublished)
    return Decision(
        True,
        "warn",
        "WARNING: main holds commits gh-pages lacks and no publish MR is open. "
        "This job has no token to open one; open '" + PUBLISH_TITLE + "' (merge commit, not "
        "squash) into gh-pages: from main when they merge cleanly, otherwise from "
        "the branch " + PUBLISH_BRANCH + " that scripts/make-publish-branch.sh builds "
        "(main merged with gh-pages, conflicts resolved there; never from main itself).\nUnpublished commits:\n" + lines,
    )


def list_open_mrs(api, project_id, job_token, opener=urllib.request.urlopen):
    """Open MRs from main to gh-pages, read with the CI job token (never printed)."""
    url = (
        f"{api}/projects/{project_id}/merge_requests"
        f"?state=opened&target_branch={TARGET}&per_page=50"
    )
    request = urllib.request.Request(url, headers={"JOB-TOKEN": job_token, "Accept": "application/json"})
    with opener(request, timeout=20) as response:
        return json.loads(response.read())


def run_git(args):
    return subprocess.run(["git", *args], capture_output=True, text=True, check=False)


def unpublished_commits(gh_sha, main_sha):
    result = run_git(["log", "--oneline", f"{gh_sha}..{main_sha}"])
    if result.returncode != 0:
        raise RuntimeError(f"git log failed: {result.stderr.strip()}")
    return parse_log(result.stdout)


def parse_args(argv):
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--main-sha", required=True)
    parser.add_argument("--project-id", default=os.environ.get("CI_PROJECT_ID", ""))
    parser.add_argument("--api", default=os.environ.get("CI_API_V4_URL", ""))
    parser.add_argument("--url", default="https://mtcottages.com/build.json")
    parser.add_argument("--timeout", type=int, default=DEADLINE_SECONDS)
    parser.add_argument("--interval", type=int, default=POLL_SECONDS)
    return parser.parse_args(argv)


def main(argv=None):
    args = parse_args(sys.argv[1:] if argv is None else argv)
    live_build = _load_live_build()
    git = live_build.Git(remote="origin")
    try:
        gh_head = git.resolve_remote_branch(TARGET)
        ahead = main_is_ahead(lambda a, d: git.is_ancestor(a, d), args.main_sha, gh_head)
        site_ok, live = live_build.wait_for_live(
            gh_head, args.url, args.timeout, args.interval, git=git
        )
        open_mr = None
        unpublished = []
        if ahead:
            if not (args.api and args.project_id and os.environ.get("CI_JOB_TOKEN")):
                raise RuntimeError("CI_API_V4_URL, CI_PROJECT_ID and CI_JOB_TOKEN are required")
            open_mr = find_publish_mr(list_open_mrs(args.api, args.project_id, os.environ["CI_JOB_TOKEN"]))
            unpublished = unpublished_commits(gh_head, args.main_sha)
    except (live_build.GitError, RuntimeError, urllib.error.URLError, OSError) as error:
        print(f"ERROR: {error}", file=sys.stderr)
        return 2
    decision = decide(ahead, site_ok, open_mr, can_open_mr=False, unpublished=unpublished)
    print(f"{decision.action.upper()}: gh-pages {gh_head[:12]}, main {args.main_sha[:12]}, "
          f"live {(live or 'unreadable')[:12]}. {decision.message}")
    return 0 if decision.ok else 1


if __name__ == "__main__":
    sys.exit(main())
