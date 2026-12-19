#!/usr/bin/env bash
# Build publish/main-into-gh-pages: gh-pages with main merged in (#103).
# An MR whose source is main can never resolve a conflict with gh-pages, so when
# they conflict the publish MR comes from this branch instead. Resolve conflicts
# in the working tree (keep gh-pages-only fixes, take main where main is newer),
# commit, then push the branch and open "Publish: main into gh-pages" from it.
# Never rewrites gh-pages history; never pushes to gh-pages.
set -euo pipefail
branch=publish/main-into-gh-pages
git fetch -q origin main gh-pages
git checkout -q -B "$branch" origin/gh-pages
if git merge --no-ff origin/main -m "merge main into gh-pages publish branch (#103)"; then
  echo "clean merge: push $branch and open the publish MR from it"
else
  echo "conflicts: resolve, 'git commit', then push $branch" >&2
  exit 1
fi
