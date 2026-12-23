# mtcottages
_Last verified: 2026-12-06._

Mt Cottages is a static Astro site for furnished stays in the Mid-Ohio Valley.
Product: Mt Cottages guest site; unit: WorldEnterpriseGroup, WEG portfolio.

## Build, test, run, ship
- GitLab CI `site-check` is the merge request gate; `validate` also runs on merge requests and `main`. Both run again on a `gh-pages` push, for the manual `publish:github-site` job (README, "Publishing the built site").
- CI builds, never build locally. `site-check` runs `npm run check`, `npm run build`, browser tests, address and claim checks, and Lighthouse.
- The repository declares `npm run preview` and `npm run test:e2e` for preview and E2E work.
- `main` does not deploy. The public site and the Azure Function deployment use `gh-pages` pipelines.
- Main stays green by design (#96). A `main` pipeline is healthy when `verify:main-publish` passes: it fails only when mtcottages.com does not serve the current gh-pages head. When `main` holds commits `gh-pages` lacks, it passes, reuses the open `Publish: main into gh-pages` MR (source `main`, or `publish/main-into-gh-pages` built by `scripts/make-publish-branch.sh` when main and gh-pages conflict; never open it from main then), or warns with the unpublished commits. Agents never merge into `gh-pages`; a person merges the publish MR (merge commit, not squash). Read `scripts/check-main-publish.py`; tests are in `scripts/tests/test_main_publish_gate.py`.
- The `gh-pages` gate, `verify:site-live`, runs only on `gh-pages`, where it proves the publish.

## Layout and traps
- `src/` holds Astro pages; `e2e/` holds Playwright tests; `infra/azure/` holds Azure definitions; `scripts/` holds checks.
- Launch Sequence includes are pinned by commit SHA in `.gitlab-ci.yml`; the publish job's file is on a newer release than the rest. GitLab owns validation; the GitHub mirror workflow only builds and publishes the static site.
- Never start `publish:github-site` without the go-ahead on the migration work item.
- `main` is the default branch and must stay an ancestor of `gh-pages` (`verify:site-live` checks it with `git merge-base --is-ancestor`). Land a change that reaches `main` first on `gh-pages` too, with a merge commit (never a squash) in a Draft MR a person merges; agents never merge to `gh-pages`.

Fleet standards: `~/.claude/CLAUDE.md`; ownership: `hypervoid/hyperharness/src/hyperharness/prompts/ownership.md`.

## Architecture

- Public pages live in `src/pages`; preserve the existing `.html` URLs through `build.format: "preserve"`.
- Shared layout, navigation, photo, property-card, guide, gallery, and detail components live in `src/components` and `src/layouts`. The canonical inquiry form lives in `infra/azure/apply-proxy/index.html`.
- Curated public photos are imported from `assets/images/cottages/<house-id>` and are emitted through `astro:assets` as AVIF/WebP with JPG fallbacks, dimensions, `srcset`, and loading metadata.
- The brand is option A, "River & Brick" (#59): the colour, shape and heading tokens in `src/styles/site.css` mirror `docs/marketing/brand-options/options.json` (`scripts/tests/brand-applied.test.mjs` fails on drift). Fonts are self-hosted Latin woff2 in `public/fonts`, copied from the Fontsource packages by `npm run fonts` (`npm run check` fails when they differ); the stay form host loads the same files from `https://mtcottages.com/fonts/`. Never load fonts from a CDN, and never change the logo SVG.
- Keep production free of jQuery, Bootstrap, Modernizr, legacy sliders, old theme CSS, and unused copied runtime assets. Native HTML and CSS are the default.
- The `infra/azure/apply-proxy` application host is the only application surface. The marketing site emits no `/apply.html` route; keep the stay form’s fields aligned with the Logic App trigger.

## Privacy and photo curation

- Never publish private inventory details, credentials, or sensitive application data, or the address of a home that is not listed on the site. Owner decision (Oct 2026): a cottage's own street address may be published on its microsite. Exactly four home addresses are approved: Frederick Cottage, 125 Frederick St, Marietta OH 45750 (Arrival & map and the walking-directions origin); Henrietta Cottage, 200 Henrietta St, Ravenswood WV 26164; Oak Cottage, 2712 Broad St, Parkersburg WV 26101; and Broad Cottage, 3113 Broad St, Parkersburg WV 26104 (address card, directions, structured data). Every other house number stays banned, and CI enforces this.
- Use opaque house IDs in public paths. Exact property maps and SharePoint staging remain ignored/private.
- Prefer recent, final, visually reviewed portfolio photos. A property hero should be a clear front-of-house image when one is available; otherwise use the strongest honest room or outdoor image and leave the gap visible for Wardah’s review.
- Exclude maintenance, construction, plumbing, tools, uncertain, duplicate, and address-revealing frames.
- Do not invent or generate property *photography*: photos must come from the real portfolio; ask Wardah to steer substitutions. AI-generated 3D or inspirational concept images of rooms (top-down and 45-degree cutaways, requested from Wardah) are permitted, but every one must carry a visible "AI-generated concept" label and AI-generated alt text, and must never be presented as a photo.

## Checks

```bash
npm ci
npm run check
npm run build
python3 scripts/check-form-parity.py
BASE_URL=http://127.0.0.1:4174 npm --prefix e2e test
```

Before publishing, run `git diff --check`, validate the Azure JSON with `jq empty`, verify `CNAME`/`.nojekyll`, scan generated HTML for legacy runtime markers and private addresses, and confirm the GitHub Pages source is `gh-pages` at `/`.

## Deployment

Merge the verified change to `gh-pages`; GitHub Actions only builds the static artifact and deploys GitHub Pages (#97). Every check runs in GitLab CI: `site-check` on the merge request, then `verify:site-live` and the in-cluster `e2e:site-live` suite (marketing pages, Lighthouse, safe application-edge checks) after publish. Never submit a valid application in tests. Do not enable Stripe or add sensitive identity/payment fields.
