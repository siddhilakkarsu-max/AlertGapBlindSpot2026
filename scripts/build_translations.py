"""
Build data/translations.json, the shared translation library, from GitHub issues.

How the shared library works
  - Each translation is a GitHub issue made with the "Translation of an FCC alert" form
    (.github/ISSUE_TEMPLATE/translation.yml). The issue author is the translator.
  - Reviewers are GitHub accounts, so every reviewer is a real, signed-in person.
    They comment:
        /approve <review code shown in the library>
        /flag <what is wrong>
  - To change the wording, someone comments /revise with the new text on the lines below.
    That makes a new version and clears all earlier approvals and flags.
  - Approved = 2 approvals of the current version from 2 different accounts, neither of which
    wrote the current version (the issue author, or whoever made the latest revision).
  - Any flag on the current version, or broken fill-in parts ([LOCATION], [TIME], ...), means
    "flagged" (needs fixing). Closed issues are left out (withdrawn).
These are the same rules as records.js uses for translations kept in one browser.

Run by .github/workflows/translations.yml whenever an issue or comment changes. To test without
GitHub:  python scripts/build_translations.py --fixture tests/fixture_issues.json
"""

import hashlib
import json
import os
import re
import sys
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")
OUT = os.path.join(DATA, "translations.json")
APPROVALS_NEEDED = 2
TEMPLATE_VERSION = "FCC Required Multilingual WEA Templates, January 8, 2025"
FIELDS = {"Alert type": "type", "Language": "language", "Dialect or variety (optional)": "dialect",
          "Translation": "translation", "Adapted from (link, optional)": "sourceUrl"}
FULL_WIDTH = re.compile("[［］【】〔〕「」]")


# GitHub API

def api(path, token):
    """GET every page of a GitHub REST API list."""
    out, url = [], f"https://api.github.com{path}{'&' if '?' in path else '?'}per_page=100"
    while url:
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}",
                                                   "Accept": "application/vnd.github+json"})
        with urllib.request.urlopen(req) as r:
            out += json.load(r)
            links = r.headers.get("Link", "")
        m = re.search(r'<([^>]+)>;\s*rel="next"', links)
        url = m.group(1) if m else None
    return out


def fetch_issues(repo, token):
    """Open translation issues, each with its comments in order."""
    issues = [i for i in api(f"/repos/{repo}/issues?state=open", token)
              if "pull_request" not in i and i["title"].startswith("[Translation]")]
    for i in issues:
        i["comments_list"] = api(f"/repos/{repo}/issues/{i['number']}/comments", token)
    return issues


# Review rules (the same as records.js)

def parse_form(body):
    """Issue form bodies look like '### Alert type\\n\\nFire Warning\\n\\n### Language ...'."""
    fields = {}
    for part in re.split(r"^### ", body or "", flags=re.M)[1:]:
        label, _, value = part.partition("\n")
        value = value.strip()
        if label.strip() in FIELDS:
            fields[FIELDS[label.strip()]] = "" if value == "_No response_" else value
    return fields


# Counts each bracketed part in a text, e.g. {"[LOCATION]": 2}.
def count_placeholders(text):
    counts = {}
    for m in re.findall(r"\[[^\]\n]*\]", text or ""):
        counts[m] = counts.get(m, 0) + 1
    return counts


def placeholder_problems(english, translation):
    """Same check as placeholderProblems() in records.js."""
    want, have = count_placeholders(english), count_placeholders(translation)
    problems = []
    for p, n in want.items():
        got = have.get(p, 0)
        if got == 0:
            problems.append(f"{p} is missing. Copy it in exactly as written, in English.")
        elif got != n:
            problems.append(f"{p} appears {n} times in the English but {got} in the translation.")
    for p in have:
        if p not in want:
            problems.append(f"{p} is not one of this alert's fill-in parts. Keep fill-in parts in English, "
                            "exactly as in the official wording.")
    if FULL_WIDTH.search(translation or ""):
        problems.append("Use plain [ ] brackets for fill-in parts, not full-width or other brackets.")
    return problems


# A short code that ties a review to one exact wording, so editing the text later doesn't keep old approvals.
def review_code(rec, revision):
    # Bind a review to this issue, wording, language and revision, even when a
    # GitHub user edits the issue or an existing revision comment in place.
    fields = [rec[k] for k in ("id", "type", "english", "language", "dialect",
                               "translation", "version")]
    message = json.dumps([fields, revision], ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(message).hexdigest()[:12]


def build_record(issue, templates):
    """One shared record from one issue and its comments, or None if the form is unusable."""
    f = parse_form(issue.get("body"))
    english = templates.get(f.get("type", ""))
    if not english or not f.get("language") or not f.get("translation"):
        return None
    author = issue["user"]["login"]
    rec = {
        "id": f"gh-{issue['number']}", "shared": True, "githubUrl": issue["html_url"],
        "type": f["type"], "templateVersion": TEMPLATE_VERSION, "english": english,
        "language": f["language"], "dialect": f.get("dialect", ""), "translation": f["translation"],
        # Only plain web links: issue text is public input, and a javascript: link could run code.
        "sourceUrl": f.get("sourceUrl", "") if re.match(r"https?://", f.get("sourceUrl", "")) else "",
        "submitter": author, "version": 1,
        "approvals": [], "flags": [],
        "history": [{"at": issue["created_at"], "by": author, "action": "submitted"}],
    }
    writer = author                      # who wrote the current version
    rec["reviewCode"] = review_code(rec, issue["created_at"])
    for c in issue.get("comments_list", []):
        who, text, at = c["user"]["login"], (c.get("body") or "").strip(), c["created_at"]
        if c["user"].get("type") == "Bot":
            continue
        command = text.split(maxsplit=1)[0] if text else ""
        if command == "/revise":
            new = text[len("/revise"):].strip()
            if not new:
                continue
            rec["translation"], writer = new, who
            rec["version"] += 1
            rec["reviewCode"] = review_code(rec, c.get("id", at))
            rec["approvals"], rec["flags"] = [], []
            rec["history"].append({"at": at, "by": who, "action": f"revised to version {rec['version']}; reviews reset"})
        elif text == f"/approve {rec['reviewCode']}":
            done = {r["name"] for r in rec["approvals"] + rec["flags"]}
            if who in (writer, author) or who in done:
                continue                 # no self-review, no reviewing the same version twice
            rec["approvals"].append({"name": who, "at": at})
            rec["history"].append({"at": at, "by": who, "action": f"approved version {rec['version']}"})
        elif command == "/flag":
            reason = text[len("/flag"):].strip() or "no reason given"
            if who in {r["name"] for r in rec["flags"]}:
                continue
            rec["flags"].append({"name": who, "reason": reason, "at": at})
            rec["history"].append({"at": at, "by": who, "action": f"flagged version {rec['version']}: {reason}"})
    if writer != author:
        rec["revisedBy"] = writer
    problems = placeholder_problems(english, rec["translation"])
    rec["status"] = ("flagged" if rec["flags"] or problems
                     else "approved" if len(rec["approvals"]) >= APPROVALS_NEEDED else "pending")
    rec["problems"] = problems
    return rec


# Reads the issues (or a test file), builds the shared records and saves data/translations.json if it changed.
def main():
    templates = {t["type"]: t["english"]
                 for t in json.load(open(os.path.join(DATA, "fcc_templates.json"), encoding="utf-8"))["templates"]}
    if len(sys.argv) > 2 and sys.argv[1] == "--fixture":
        issues = json.load(open(sys.argv[2], encoding="utf-8"))
    else:
        issues = fetch_issues(os.environ["GITHUB_REPOSITORY"], os.environ["GITHUB_TOKEN"])
    records = [r for r in (build_record(i, templates) for i in issues) if r]
    records.sort(key=lambda r: (r["language"].lower(), r["type"]))
    old = None
    if os.path.exists(OUT):
        old = json.load(open(OUT, encoding="utf-8")).get("records")
    if old == records:
        print("No change.")
        return
    json.dump({"note": "Built from GitHub issues by scripts/build_translations.py. Do not edit by hand.",
               "records": records}, open(OUT, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print(f"Wrote {len(records)} shared records: "
          f"{sum(r['status'] == 'approved' for r in records)} approved.")


if __name__ == "__main__":
    main()
