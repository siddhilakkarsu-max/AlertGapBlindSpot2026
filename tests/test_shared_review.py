"""Review rules used by the GitHub Actions publisher. No GitHub account required."""
import copy
import json
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from build_translations import build_record, placeholder_problems


class SharedReviewTest(unittest.TestCase):
    # Loads the sample GitHub issue and the 18 templates for each test.
    def setUp(self):
        self.issue = json.loads((ROOT / "tests/fixture_issues.json").read_bytes())[0]
        rows = json.loads((ROOT / "data/fcc_templates.json").read_bytes())["templates"]
        self.templates = {row["type"]: row["english"] for row in rows}

    # Only reviewers who didn't write the wording count as approvals.
    def test_only_independent_reviewers_count(self):
        record = build_record(self.issue, self.templates)
        self.assertEqual(record["status"], "approved")
        self.assertEqual([r["name"] for r in record["approvals"]], ["ben", "dee"])

    # Editing an approved revision afterwards removes its approvals.
    def test_editing_an_approved_revision(self):
        for index, comment in enumerate(self.issue["comments_list"]):
            if comment["body"].startswith("/revise"):
                edited = copy.deepcopy(self.issue)
                edited["comments_list"][index]["body"] += " Changed."
                record = build_record(edited, self.templates)
                self.assertEqual(record["status"], "pending")
                self.assertEqual(record["approvals"], [])
                return
        self.fail("Missing revision fixture")

    # Changing the language on the issue clears the approvals.
    def test_changing_language_resets_approvals(self):
        self.issue["body"] = self.issue["body"].replace("Ilocano", "Somali")
        self.assertEqual(build_record(self.issue, self.templates)["approvals"], [])

    # Fill-in parts must appear the same number of times as in the English.
    def test_placeholder_counts(self):
        self.assertTrue(placeholder_problems("[TIME]", "[TIME] [TIME]"))
        self.assertTrue(placeholder_problems("[LOCATION] [LOCATION]", "[LOCATION]"))
        self.assertFalse(placeholder_problems("[TIME] [LOCATION]", "[LOCATION] [TIME]"))


if __name__ == "__main__":
    unittest.main()
