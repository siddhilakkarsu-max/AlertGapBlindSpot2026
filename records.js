// Shared rules for community translation records used by the library and the practice alert and
// each record keeps the FCC message and the translation and who wrote and reviewed it

const STORE_KEY = "alertgap-translations";
const APPROVALS_NEEDED = 2;
const TEMPLATE_VERSION = "FCC Required Multilingual WEA Templates, January 8, 2025";

// Fills in fields older records do not have
function upgrade(i) {
  // Older records still load
  return {
    version: 1, dialect: "", sourceUrl: "", templateVersion: TEMPLATE_VERSION,
    history: [{ at: new Date(i.id).toISOString(), by: i.submitter, action: "submitted" }],
    ...i,
  };
}

// Reads all records saved in this browser or an empty list
function load() {
  try {
    return (JSON.parse(localStorage.getItem(STORE_KEY)) || []).map(upgrade);
  } catch (e) {
    return [];
  }
}

// Fill in part check

// Alert tools fill in the bracketed parts like location and time automatically so every bracketed
// part in the English must appear in the translation exactly the same number of times

// Counts each bracketed part in a text
function countPlaceholders(text) {
  const counts = {};
  for (const m of String(text).match(/\[[^\]\n]*\]/g) || []) counts[m] = (counts[m] || 0) + 1;
  return counts;
}

// Compares the bracketed parts in the English and the translation and lists any problems
function placeholderProblems(english, translation) {
  const want = countPlaceholders(english), have = countPlaceholders(translation);
  const problems = [];
  for (const [p, n] of Object.entries(want)) {
    const got = have[p] || 0;
    if (got === 0) problems.push(`${p} is missing. Copy it in exactly as written, in English.`);
    else if (got !== n) problems.push(`${p} appears ${n} times in the English but ${got} in the translation.`);
  }
  for (const p of Object.keys(have)) {
    if (!(p in want)) problems.push(`${p} is not one of this alert's fill-in parts. Keep fill-in parts in English, exactly as in the official wording.`);
  }
  // Full width brackets that some keyboards type
  if (/[［］【】〔〕「」]/.test(translation)) {
    problems.push("Use plain [ ] brackets for fill-in parts, not full-width or other brackets.");
  }
  return problems;
}

// The fill in check for a saved record
function itemProblems(item) {
  return placeholderProblems(item.english, item.translation);
}

// A record state of flagged or approved or in review
function status(item) {
  if (item.flags.length || itemProblems(item).length) return "flagged";
  return approvalCount(item) >= APPROVALS_NEEDED ? "approved" : "pending";
}

window.AlertGapRecordStatus = status;

// Counts approvals from people who did not write the current version with one per person
function approvalCount(item) {
  // Simple form of a reviewer name so the same person counts once
  const identity = name => String(name || "").trim().normalize("NFKC").replace(/\s+/g," ").toLowerCase();
  const lastEdit = item.history?.slice().reverse().find(h => h.action?.startsWith("revised"));
  const writer = item.editedBy || item.revisedBy || lastEdit?.by;
  const writers = new Set(["", identity(item.submitter), identity(writer)]);
  return new Set(item.approvals.map(r => identity(r.name)).filter(name => !writers.has(name))).size;
}

// Understanding checks

// Results of the picture understanding check on the practice alert saved in this browser

const CHECKS_KEY = "alertgap-understanding";

// Reads this browser understanding check results
function loadChecks() {
  try {
    const rows = JSON.parse(localStorage.getItem(CHECKS_KEY));
    return Array.isArray(rows) ? rows.filter(row => row && typeof row.lang === "string") : [];
  } catch { return []; }
}

// Saves one understanding check result and returns false if it could not
function saveCheck(result) {
  const all = loadChecks();
  all.push(result);
  try { localStorage.setItem(CHECKS_KEY, JSON.stringify(all)); return true; } catch { return false; }
}

// Summary for one alert and language and version of how many checks passed
function checkSummary(type, lang, version, recordId = null) {
  const mine = loadChecks().filter(c => c.type === type && c.lang.toLowerCase() === lang.toLowerCase()
    && String(c.version) === String(version) && (c.recordId ?? null) === recordId);
  return { total: mine.length, bothRight: mine.filter(c => c.danger && c.action && c.place !== false && c.deadline !== false).length };
}

// Shared library on GitHub

// Shared translations are GitHub issues and a GitHub Action turns them into the shared library
// file that every visitor loads

const REPO = "siddhilakkarsu-max/AlertGapBlindSpot2026";

// Loads the shared records or an empty list if the file is missing
async function loadShared(onUnavailable) {
  // Reads the library straight from the main branch because the published site can lag behind
  const deployed = location.hostname === "siddhilakkarsu-max.github.io" &&
    location.pathname.startsWith("/AlertGapBlindSpot2026/");
  const source = deployed ? "https://raw.githubusercontent.com/" + REPO + "/main/data/translations.json" : "data/translations.json";
  try {
    const r = await fetch(source, {cache:"no-cache", signal:AbortSignal.timeout(8000)});
    if (!r.ok) throw Error("Shared translations unavailable.");
    const data = await r.json();
    if (!Array.isArray(data.records)) throw Error("Invalid shared library.");
    return data.records.filter(i => i?.shared === true && /^gh-\d+$/.test(i.id) &&
      i.githubUrl === "https://github.com/" + REPO + "/issues/" + i.id.slice(3) &&
      typeof i.type === "string" && typeof i.english === "string" && typeof i.translation === "string" &&
      typeof i.language === "string" && Array.isArray(i.approvals) && Array.isArray(i.flags) && Array.isArray(i.history));
  } catch {
    onUnavailable?.();
    return [];
  }
}

// Link that opens the GitHub translation form already filled in
function githubSubmitUrl(f) {
  const q = new URLSearchParams({ template: "translation.yml", title: `[Translation] ${f.type} in ${f.language}`,
    alert: f.type, language: f.language, dialect: f.dialect || "", translation: f.translation || "", source: f.sourceUrl || "" });
  return `https://github.com/${REPO}/issues/new?${q}`;
}
