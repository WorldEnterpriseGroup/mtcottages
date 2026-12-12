# Roadmap renderer: TypeScript home for the metrics block (design, #67)

Status: proposal, for CEO decision. Refs WorldEnterpriseGroup/mtcottages#67, epic WorldEnterpriseGroup&10.

## Problem

The roadmap page is built only by `scripts/roadmap/render_roadmap.py` (CI jobs `roadmap:test` and `roadmap`, `.gitlab-ci.yml`). Item #67 asks for a metrics block (last week's visits, CTA clicks and inquiries by audience) from the analytics API, showing "no data" when the API is unreachable. The CEO's p0 rule forbids new Python or Go feature work, so the block cannot be added to the current renderer.

## Facts checked

- The analytics source exists: `GET https://stay.mtcottages.com/api/stats?format=json&days=7` (see `docs/marketing/analytics-adr.md`). It answers 403 without the function key, so the key must come from a masked CI variable.
- The renderer is Python standard library only and reads GitLab issues and epics JSON.
- The 2026-11-23 and 2026-12-01 item notes say the skip stands until the renderer has a TypeScript or Rust home.

## Options

1. **Keep Python, lift the p0 rule for this renderer.** Smallest change: add a fetch and a block to `render_roadmap.py`, with tests in `scripts/roadmap`. Needs a CEO decision that this is an exception.
2. **Port the renderer to TypeScript (recommended).** Same inputs and output (`roadmap/index.html`), run under Node in CI. The port is a stack change, so it needs CEO sign-off to start, and it must not add features on the way. The metrics block lands in the port.
3. **Render the block from Astro at build time.** Rejected: the roadmap is a CI artifact of its own job, not an Astro page, and moving it would change the publish path.

## Recommendation

**Decided (Commander, #67 note 811535): option 2, built in this one MR (!131).** The port and the metrics block land together: `scripts/roadmap/render_roadmap.mjs` replaces the Python renderer, which is removed. The port is output-identical to the Python render on the fixtures except for the added `.stats` CSS rules; the metrics block is the only other addition. The "no data" fallback is tested by an unreachable-API stub. The stats key is the masked CI variable `ANALYTICS_FUNCTION_KEY`, sent as a header and never printed. The Node image is the playwright mirror the site jobs already use.

## Open items

- Add the masked CI variable `ANALYTICS_FUNCTION_KEY` to the project before the metrics show live numbers; until then the block reads "no data".

## Not in this doc

The code is in !131. It does not close #67; that happens only after the page is deployed and checked live.
