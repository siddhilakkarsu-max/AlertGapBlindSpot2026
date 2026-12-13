// Shared rules for community translation records, used by the translation
// library (library.js) and the practice alert (practice.js).
//
// Each translation is an evidence record:
//   which FCC template (and template version) it translates, the exact English,
//   the language and dialect, the translation, who wrote it, where it was adapted
//   from (if anywhere), who reviewed it and when, and a history of every change.
//
// Rules:
//   - Approved = 2 approvals from 2 different people, neither of them the translator.
//   - Any flag puts it back to "needs fixing".
//   - Revising the wording makes a new version and clears all reviews.
//   - A record whose fill-in parts don't match the English is never approved.
//
// Saved in this browser (localStorage).

const STORE_KEY = "alertgap-translations";
const APPROVALS_NEEDED = 2;
const TEMPLATE_VERSION = "FCC Required Multilingual WEA Templates, January 8, 2025";

// Fills in fields that older records don't have, so they still work.
function upgrade(i) {
  // Older records (before evidence fields) still load.
  return {
    version: 1, dialect: "", sourceUrl: "", templateVersion: TEMPLATE_VERSION,
    history: [{ at: new Date(i.id).toISOString(), by: i.submitter, action: "submitted" }],
    ...i,
  };
}

// Reads all records saved in this browser. Returns an empty list if there are none or storage is blocked.
function load() {
  try {
    return (JSON.parse(localStorage.getItem(STORE_KEY)) || []).map(upgrade);
  } catch (e) {
    return [];
  }
}

// ------------------------------------------------------- placeholder check
// Officials' alert tools fill [LOCATION], [TIME], [SENDING AGENCY] and [URL] in
// automatically. If a translation drops, translates or mangles one, the sent
// alert would be missing where, when or who. So each placeholder in the English
// must appear in the translation, exactly as written, the same number of times,
// and no other bracketed text is allowed.

// Counts each bracketed part in a text, e.g. {"[LOCATION]": 2, "[TIME]": 1}.
function countPlaceholders(text) {
  const counts = {};
  for (const m of String(text).match(/\[[^\]\n]*\]/g) || []) counts[m] = (counts[m] || 0) + 1;
  return counts;
}

// Compares the bracketed parts in the English and the translation. Returns a list of problems
// in plain words; an empty list means the translation passes.
function placeholderProblems(english, translation) {
  const want = countPlaceholders(english), have = countPlaceholders(translation);
  const problems = [];
  for (const [p, n] of Object.entries(want)) {
    const got = have[p] || 0;
    if (got === 0) problems.push(`${p} is missing. Copy it in exactly as written, in English.`);
    else if (got < n) problems.push(`${p} appears ${n} times in the English but ${got} in the translation.`);
  }
  for (const p of Object.keys(have)) {
    if (!(p in want)) problems.push(`${p} is not one of this alert's fill-in parts. Keep fill-in parts in English, exactly as in the official wording.`);
  }
  // Full-width or other brackets typed by some keyboards (common with CJK input).
  if (/[［］【】〔〕「」]/.test(translation)) {
    problems.push("Use plain [ ] brackets for fill-in parts, not full-width or other brackets.");
  }
  return problems;
}

// The fill-in check for a saved record.
function itemProblems(item) {
  return placeholderProblems(item.english, item.translation);
}

// A record's state: "flagged" (needs fixing), "approved" or "pending" (in review).
function status(item) {
  if (item.flags.length || itemProblems(item).length) return "flagged";
  return item.approvals.length >= APPROVALS_NEEDED ? "approved" : "pending";
}

// ------------------------------------------------------- understanding checks
// Results of the picture-based understanding check on the practice alert. Each result:
// {type, lang, version, danger: true/false, action: true/false, at}. "version" is the
// translation version tested, or "official" for the FCC's English. Saved in this browser.

const CHECKS_KEY = "alertgap-understanding";

function loadChecks() {
  try { return JSON.parse(localStorage.getItem(CHECKS_KEY)) || []; } catch (e) { return []; }
}

function saveCheck(result) {
  const all = loadChecks();
  all.push(result);
  try { localStorage.setItem(CHECKS_KEY, JSON.stringify(all)); } catch (e) { /* storage blocked */ }
}

// Summary for one alert, language and version: how many checks, and how many got both questions right.
function checkSummary(type, lang, version) {
  const mine = loadChecks().filter(c => c.type === type && c.lang.toLowerCase() === lang.toLowerCase()
    && String(c.version) === String(version));
  return { total: mine.length, bothRight: mine.filter(c => c.danger && c.action).length };
}

// ------------------------------------------------------- shared library (GitHub)
// Shared translations are GitHub issues reviewed by GitHub accounts. A GitHub Action turns them
// into data/translations.json (scripts/build_translations.py), which every visitor loads.
// Shared records look like local ones, plus shared: true, githubUrl and a string id like "gh-12".

const REPO = "siddhilakkarsu-max/AlertGapBlindSpot2026";

// Loads the shared records. Returns an empty list if the file is missing or can't be read.
function loadShared() {
  return fetch("data/translations.json").then(r => r.json()).then(d => d.records || []).catch(() => []);
}

// Link that opens GitHub's translation form with the given fields filled in.
function githubSubmitUrl(f) {
  const q = new URLSearchParams({ template: "translation.yml", title: `[Translation] ${f.type} in ${f.language}`,
    alert: f.type, language: f.language, dialect: f.dialect || "", translation: f.translation || "", source: f.sourceUrl || "" });
  return `https://github.com/${REPO}/issues/new?${q}`;
}
