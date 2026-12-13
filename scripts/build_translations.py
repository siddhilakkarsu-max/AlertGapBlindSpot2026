# Builds the shared translation library file from GitHub issues where each issue is one
# translation and reviewers approve it in comments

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

# Gets every page of a GitHub list
def api(path, token):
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


# Open translation issues each with its comments in order
def fetch_issues(repo, token):
    issues = [i for i in api(f"/repos/{repo}/issues?state=open", token)
              if "pull_request" not in i and i["title"].startswith("[Translation]")]
    for i in issues:
        i["comments_list"] = api(f"/repos/{repo}/issues/{i['number']}/comments", token)
    return issues


# Review rules which match the records file

# Reads the answers out of a GitHub issue form
def parse_form(body):
    fields = {}
    for part in re.split(r"^### ", body or "", flags=re.M)[1:]:
        label, _, value = part.partition("\n")
        value = value.strip()
        if label.strip() in FIELDS:
            fields[FIELDS[label.strip()]] = "" if value == "_No response_" else value
    return fields


# Counts each bracketed part in a text
def count_placeholders(text):
    counts = {}
    for m in re.findall(r"\[[^\]\n]*\]", text or ""):
        counts[m] = counts.get(m, 0) + 1
    return counts


# The same fill in check as the records file
def placeholder_problems(english, translation):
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


# A short code that ties a review to one exact wording so later edits drop old approvals
# Ties a review to this issue and wording and language and revision even if someone edits it
# later
def review_code(rec, revision):
    fields = [rec[k] for k in ("id", "type", "english", "language", "dialect",
                               "translation", "version")]
    message = json.dumps([fields, revision], ensure_ascii=False).encode("utf-8")
    return hashlib.sha256(message).hexdigest()[:12]


# One shared record from one issue and its comments or nothing if the form is unusable
def build_record(issue, templates):
    f = parse_form(issue.get("body"))
    english = templates.get(f.get("type", ""))
    if not english or not f.get("language") or not f.get("translation"):
        return None
    author = issue["user"]["login"]
    rec = {
        "id": f"gh-{issue['number']}", "shared": True, "githubUrl": issue["html_url"],
        "type": f["type"], "templateVersion": TEMPLATE_VERSION, "english": english,
        "language": f["language"], "dialect": f.get("dialect", ""), "translation": f["translation"],
        # Only plain web links because issue text is public and other links could run code
        "sourceUrl": f.get("sourceUrl", "") if re.match(r"https?://", f.get("sourceUrl", "")) else "",
        "submitter": author, "version": 1,
        "approvals": [], "flags": [],
        "history": [{"at": issue["created_at"], "by": author, "action": "submitted"}],
    }
    writer = author  # Who wrote the current version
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
                continue  # No reviewing your own work and no reviewing the same version twice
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


# Reads the issues and builds the records and saves the library file if it changed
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
