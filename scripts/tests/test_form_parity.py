"""Unit tests for the waitlist rules in scripts/check-form-parity.py (WorldEnterpriseGroup/mtcottages#63).

The waitlist is the stay form in a short mode: controls marked `data-inquiry-only`
are hidden and disabled, so what is left is the waitlist's field set. That set must
stay inside the Logic App schema and must never include a sensitive or free-text field.
"""

import importlib.util
import json
import pathlib
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent.parent
SCRIPT = ROOT / "scripts" / "check-form-parity.py"
spec = importlib.util.spec_from_file_location("check_form_parity", SCRIPT)
parity = importlib.util.module_from_spec(spec)
spec.loader.exec_module(parity)

PROXY_HTML = (ROOT / "infra" / "azure" / "apply-proxy" / "index.html").read_text(encoding="utf-8")
SCHEMA = json.loads((ROOT / "infra" / "azure" / "mtcottages-intake.definition.json").read_text(encoding="utf-8"))[
    "triggers"
]["manual"]["inputs"]["schema"]["properties"]


def errors_for(html):
    return parity.waitlist_errors(parity.extract_text(html), SCHEMA)


class WaitlistFieldsTest(unittest.TestCase):
    def test_the_checked_in_form_has_a_clean_waitlist_mode(self):
        self.assertEqual(errors_for(PROXY_HTML), [])

    def test_waitlist_mode_keeps_exactly_the_short_field_set(self):
        names = {field["name"] for field in parity.extract_text(PROXY_HTML).fields if not field["inquiry_only"]}
        self.assertEqual(
            names,
            {
                "firstName", "lastName", "email", "phone", "moveInDate", "preferredLocation", "audience",
                "stayLength", "waitlistConsent", "intent", "website", "sourceUrl", "propertyId",
                "submissionId", "attribution",
            },
        )

    def test_every_sensitive_field_is_inquiry_only(self):
        fields = {field["name"]: field for field in parity.extract_text(PROXY_HTML).fields}
        for name in ("employment", "monthlyBudget", "furnishedNeeds", "pets", "screeningConsent", "message", "homeSize"):
            self.assertTrue(fields[name]["inquiry_only"], name)

    def test_a_sensitive_field_shown_in_waitlist_mode_is_reported(self):
        html = PROXY_HTML.replace(
            '<label data-inquiry-only>Approximate monthly budget',
            "<label>Approximate monthly budget",
        ).replace('<fieldset class="form-stage" data-inquiry-only>', '<fieldset class="form-stage">')
        self.assertNotEqual(html, PROXY_HTML, "fixture drifted: the budget label is no longer marked")
        self.assertTrue(any("monthlyBudget" in error for error in errors_for(html)))

    def test_a_free_text_field_in_waitlist_mode_is_reported(self):
        html = PROXY_HTML.replace('<label class="full" data-inquiry-only>', '<label class="full">').replace(
            '<fieldset class="form-stage" data-inquiry-only>', '<fieldset class="form-stage">'
        )
        self.assertTrue(any("message" in error for error in errors_for(html)))

    def test_a_missing_consent_box_is_reported(self):
        html = PROXY_HTML.replace('name="waitlistConsent"', 'name="somethingElse"')
        self.assertTrue(any("waitlistConsent" in error for error in errors_for(html)))

    def test_a_waitlist_field_outside_the_schema_is_reported(self):
        html = PROXY_HTML.replace('<input type="hidden" name="attribution" value="">', '<input type="hidden" name="attribution" value=""><input type="text" name="nickname">')
        self.assertTrue(any("nickname" in error for error in errors_for(html)))

    def test_waitlist_text_names_unsubscribe_and_consent(self):
        for marker in ("data-waitlist-consent", "unsubscribe", "stay@mtcottages.com"):
            self.assertIn(marker, PROXY_HTML, marker)


if __name__ == "__main__":
    unittest.main()
