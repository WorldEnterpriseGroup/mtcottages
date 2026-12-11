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

Option 2, in two MRs: (a) port the existing renderer to TypeScript with output-identical tests against `scripts/roadmap/fixtures`, then retire the Python job; (b) add the metrics block in TypeScript, with the "no data" fallback tested by an unreachable API stub.

## Open items for the CEO

- Approve the port as an exception to the p0 rule, or choose option 1.
- Name the Node image the roadmap job should use (the `harbor` mirror, as the Python job does now).

## Not in this doc

No code change, no metrics block, no MR closes #67.
