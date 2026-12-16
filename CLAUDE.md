# mtcottages
_Last verified: 2026-12-06._

Mt Cottages is a static Astro site for furnished stays in the Mid-Ohio Valley.
Product: Mt Cottages guest site; unit: WorldEnterpriseGroup, WEG portfolio.

## Build, test, run, ship
- GitLab CI `site-check` is the merge request gate; `validate` also runs on merge requests and `main`.
- CI builds, never build locally. `site-check` runs `npm run check`, `npm run build`, browser tests, address and claim checks, and Lighthouse.
- The repository declares `npm run preview` and `npm run test:e2e` for preview and E2E work.
- `main` does not deploy. The public site and the Azure Function deployment use `gh-pages` pipelines.
- Main stays green by design (#96). A `main` pipeline is healthy when `verify:main-publish` passes: it fails only when mtcottages.com does not serve the current gh-pages head. When `main` holds commits `gh-pages` lacks, it passes, reuses the open `Publish: main into gh-pages` MR (source `main`, or `publish/main-into-gh-pages` built by `scripts/make-publish-branch.sh` when main and gh-pages conflict; never open it from main then), or warns with the unpublished commits. Agents never merge into `gh-pages`; a person merges the publish MR (merge commit, not squash). Read `scripts/check-main-publish.py`; tests are in `scripts/tests/test_main_publish_gate.py`.
- The `gh-pages` gate, `verify:site-live`, runs only on `gh-pages`, where it proves the publish.

## Layout and traps
- `src/` holds Astro pages; `e2e/` holds Playwright tests; `infra/azure/` holds Azure definitions; `scripts/` holds checks.
- Launch Sequence includes are pinned to v0.9.2. GitLab owns validation; the GitHub mirror workflow only builds and publishes the static site.
- This documentation MR targets default branch `main`; never target the published branch.

Fleet standards: `~/.claude/CLAUDE.md`; ownership: `hypervoid/hyperharness/src/hyperharness/prompts/ownership.md`.
