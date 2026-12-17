# UTM and source attribution

_Last verified: 2026-12-16. Issue: WorldEnterpriseGroup/mtcottages#40._

When a listing site, Google Business Profile or a flyer sends someone, the lead says so.
Attribution crosses from mtcottages.com to stay.mtcottages.com in the URL, then rides the
inquiry to the Logic App in one non-sensitive field, `attribution`.

## Naming rules

Lowercase letters, digits, `-`, `.` and `_`; 1 to 64 characters; no spaces, no personal data.

| Parameter | Meaning | Examples |
|---|---|---|
| `utm_source` | Who sent the visitor | `google`, `furnishedfinder`, `zillow`, `flyer`, `facebook` |
| `utm_medium` | The kind of channel | `gbp` (Google Business Profile), `listing`, `print`, `social`, `email`, `referral` |
| `utm_campaign` | The push, as `topic-yyyy` or `topic-yyyy-mm` | `healthcare-2027`, `hospital-flyer-2027-02` |
| `utm_term`, `utm_content` | Optional: keyword, or which flyer or button | `travel-nurse`, `qr-front` |

`src` is separate: it is set by our own CTAs (the page slug, see `stayLink` in
`src/data/stay-link.ts`) and is never written by hand in a campaign link.

Examples: `https://mtcottages.com/?utm_source=google&utm_medium=gbp&utm_campaign=healthcare-2027`,
`https://mtcottages.com/health-professionals.html?utm_source=flyer&utm_medium=print&utm_campaign=hospital-flyer-2027-02`.

## How it travels

1. `src/components/Attribution.astro` copies `utm_*` from the landing URL onto every link to
   stay.mtcottages.com. Nothing is stored in the browser. `gclid`, `fbclid` and any other
   parameter are dropped.
2. The stay form (`infra/azure/apply-proxy/index.html`) writes allow-listed `utm_*` and `src`
   values into the hidden `attribution` field, for example
   `utm_source=google&utm_medium=gbp&utm_campaign=healthcare-2027&src=home`.
3. The Function (`_clean_attribution` in `function_app.py`) rebuilds that value again from the
   same allow-list and slug rule before forwarding it. Anything else is dropped.
4. The Logic App schema accepts `attribution`; the whole trigger body is kept in the lead
   description, so the source is on the lead.

Tests: `infra/azure/apply-proxy/tests/test_function_app.py` (forwarded payload),
`e2e/tests/utm.spec.js` (link to form to body), `scripts/check-form-parity.py` (form and schema agree).

## Not yet done

The weekly count of inquiries by source in the analytics dashboard still needs a source
column in the first-party counts; it is tracked separately from this change.
