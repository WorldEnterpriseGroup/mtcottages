"""Unit tests for scripts/check-main-publish.py (WorldEnterpriseGroup/mtcottages#96).

main stays green by design: on main, the gate passes when mtcottages.com serves
the gh-pages head, and turns "main is ahead of gh-pages" into one open publish
MR (or a warning when no token can open it). It never merges.
"""

import importlib.util
import pathlib
import unittest

SCRIPT = pathlib.Path(__file__).resolve().parent.parent / "check-main-publish.py"
spec = importlib.util.spec_from_file_location("check_main_publish", SCRIPT)
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)

MAIN = "1" * 40
GH = "2" * 40


def mr(iid, source="main", target="gh-pages", state="opened", title="Publish: main into gh-pages"):
    return {
        "iid": iid,
        "source_branch": source,
        "target_branch": target,
        "state": state,
        "title": title,
        "web_url": f"https://git.example/mr/{iid}",
    }


class MainAheadTest(unittest.TestCase):
    def test_main_ahead_when_gh_pages_is_not_containing_main(self):
        # is_ancestor(main, gh) is False: main holds commits gh-pages lacks.
        self.assertTrue(gate.main_is_ahead(lambda a, d: False, MAIN, GH))

    def test_main_not_ahead_when_main_is_contained_in_gh_pages(self):
        self.assertFalse(gate.main_is_ahead(lambda a, d: (a, d) == (MAIN, GH), MAIN, GH))


class DecideTest(unittest.TestCase):
    def test_site_not_serving_gh_pages_fails_even_when_main_is_not_ahead(self):
        d = gate.decide(main_ahead=False, site_ok=False, open_mr=None, can_open_mr=False)
        self.assertFalse(d.ok)
        self.assertEqual(d.action, "fail")

    def test_site_not_serving_gh_pages_fails_when_main_is_ahead(self):
        d = gate.decide(main_ahead=True, site_ok=False, open_mr=mr(7), can_open_mr=True)
        self.assertFalse(d.ok)
        self.assertEqual(d.action, "fail")

    def test_main_not_ahead_and_site_live_passes_with_nothing_to_do(self):
        d = gate.decide(main_ahead=False, site_ok=True, open_mr=None, can_open_mr=False)
        self.assertTrue(d.ok)
        self.assertEqual(d.action, "none")

    def test_main_ahead_with_open_publish_mr_reuses_it(self):
        d = gate.decide(main_ahead=True, site_ok=True, open_mr=mr(7), can_open_mr=False)
        self.assertTrue(d.ok)
        self.assertEqual(d.action, "reuse")
        self.assertIn("!7", d.message)

    def test_main_ahead_without_mr_opens_one_when_a_token_can_open_it(self):
        d = gate.decide(main_ahead=True, site_ok=True, open_mr=None, can_open_mr=True)
        self.assertTrue(d.ok)
        self.assertEqual(d.action, "open")

    def test_main_ahead_without_mr_and_no_token_warns_and_passes(self):
        unpublished = ["0ff7d0c Merge branch 'x' into 'main'", "418cab0 ci: hourly watch"]
        d = gate.decide(
            main_ahead=True, site_ok=True, open_mr=None, can_open_mr=False, unpublished=unpublished
        )
        self.assertTrue(d.ok)
        self.assertEqual(d.action, "warn")
        self.assertIn("WARNING", d.message)
        for line in unpublished:
            self.assertIn(line, d.message)


class FindPublishMrTest(unittest.TestCase):
    def test_picks_the_open_main_to_gh_pages_mr(self):
        found = gate.find_publish_mr([mr(3, source="feature"), mr(5)])
        self.assertEqual(found["iid"], 5)

    def test_picks_a_publish_branch_mr_when_main_conflicts_with_gh_pages(self):
        found = gate.find_publish_mr([mr(3, source="feature"), mr(6, source="publish/main-into-gh-pages")])
        self.assertEqual(found["iid"], 6)

    def test_ignores_other_targets_and_closed_mrs(self):
        self.assertIsNone(gate.find_publish_mr([mr(3, target="main"), mr(4, state="closed")]))

    def test_none_when_list_is_empty(self):
        self.assertIsNone(gate.find_publish_mr([]))


class UnpublishedTest(unittest.TestCase):
    def test_parses_git_log_lines_and_keeps_order(self):
        out = "0ff7d0c Merge branch 'x'\n418cab0 ci: hourly watch\n"
        self.assertEqual(
            gate.parse_log(out),
            ["0ff7d0c Merge branch 'x'", "418cab0 ci: hourly watch"],
        )

    def test_empty_log_is_empty_list(self):
        self.assertEqual(gate.parse_log(""), [])


if __name__ == "__main__":
    unittest.main()
