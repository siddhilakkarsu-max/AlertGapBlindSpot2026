// Translation library page that lists translations and handles adding and reviewing them
(() => {
// Community translation library with peer review while the record rules live in the records file

const store = window.AlertGapReviews;
const tr = window.AlertLocale.t;
// Keep the version on this summary so reviewers can tell which wording was tested.
const checkLabel = "On this device, {right} of {total} checks got every answer right.";
// A translation status of approved or in review or needs fixing
function recordStatus(item) {
  return store.status(item);
}

// Suggested languages are ones the twenty twenty eight FCC alerts do not cover
const SUGGESTED_LANGUAGES = [
  "Ilocano", "Samoan", "Hawaiian", "Chamorro", "Marshallese", "Japanese", "Hmong",
  "Khmer", "Lao", "Thai", "Persian (Farsi)", "Dari", "Armenian", "Punjabi", "Urdu",
  "Bengali", "Gujarati", "Nepali", "Telugu", "Tamil", "Polish", "Ukrainian", "Greek",
  "Yiddish", "Hebrew", "Amharic", "Somali", "Tigrinya", "Yoruba", "Swahili", "Navajo",
  "Mixteco", "Burmese", "Karen",
];

let templates = [];  // The eighteen official FCC alert messages

// Opened from a county on the map with the county and language in the link
const params = new URLSearchParams(location.search);
let savedArea = {};
try { savedArea = JSON.parse(localStorage.getItem("alertgap-check-preferences")) || {}; } catch { /* New session. */ }
const savedPlace = loadPrefs();
const country = params.get("country") || (params.get("county") ? "US" : savedArea.country) || "US";
const canadian = country === "CA";
const demoCatalog = country === "US" ? null : canadian ? window.AlertGapCanada : window.AlertGapWorld;
const sameSavedArea = country === (savedArea.country || "US") && (!params.has("county") || params.get("county") === savedArea.county);
const city = params.get("city") ?? (sameSavedArea ? savedArea.city || "" : "");
const region = params.get("region") ?? (sameSavedArea ? savedArea.region || "" : "");
const fromCounty = country === "US" && /^\d{5}$/.test(params.get("county") || "") ? { fips: params.get("county"), name: params.get("name") } :
  country === "US" && savedPlace && (!savedArea.country || savedArea.county === savedPlace.fips) ? savedPlace : null;
// Start with the alert language. A contributor can still write for someone else.
let startLang = (params.get("lang") || AlertLocale.language()).trim();
if (startLang.toLowerCase() === "english") startLang = "";
let shared = [];
// Shared records and this browser records together
const allItems = () => shared.concat(items);
let items = [];
// Reloads this browser translations for the current country
function reload() {
  try { items = store.list().filter(item => (item.country || "US") === country).map(item => ({...item, shared:false})); }
  catch { message(document.getElementById("io-msg"), "This browser could not load your saved translations."); }
}
reload();

// The current time as text
const now = () => new Date().toISOString();
const $ = id => document.getElementById(id);

// Makes text typed by people safe to put into the page
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

// Marks labels so switching languages updates them without touching forms or the user wording
function message(el, key, vars = {}) {
  el.dataset.i18n = key;
  el.dataset.i18nVars = JSON.stringify(vars);
  el.textContent = tr(key, vars);
}

// A label the language module can translate with values filled in
function labelHtml(key, vars = {}) {
  return `<span data-i18n="${escapeHtml(key)}" data-i18n-vars="${escapeHtml(JSON.stringify(vars))}">${escapeHtml(tr(key, vars))}</span>`;
}

// Turns an alert name into sentence case for display
function typeKey(type) { return type.charAt(0) + type.slice(1).toLowerCase(); }

// Turns a history entry into a translated label
function historyText(action) {
  if (action === "submitted") return labelHtml("Submitted");
  const matched = /^(approved|revised|checked|checked a phrase in|reported a problem with) version (\d+)$/.exec(action);
  if (!matched) return `<span dir="auto">${escapeHtml(action)}</span>`;
  const key = {approved:"Approved version {v}", revised:"Revised version {v}", checked:"Checked version {v}",
    "checked a phrase in":"Checked a phrase in version {v}", "reported a problem with":"Reported a problem in version {v}"}[matched[1]];
  return labelHtml(key, {v:matched[2]});
}

// The add a translation form

const typeSelect = $("alert-type");
const englishBox = $("english");

// Suggestions that appear while typing in the language box
const suggestions = new Set([...SUGGESTED_LANGUAGES, ...AlertLocale.languages.map(l => l.name)]);
suggestions.forEach(l => $("language-list").appendChild(new Option(l)));

// Shows the official English for the alert picked in the form
function showTemplate() {
  const t = templates.find(t => t.type === typeSelect.value);
  englishBox.value = t ? t.english : "";
  if (demoCatalog && t) $("library-source").href = demoCatalog.source(t.type).url;
}
typeSelect.addEventListener("change", () => { showTemplate(); showPlaceholderHint(); });

// Live checklist of fill in parts under the translation box
function showPlaceholderHint() {
  const expected = countPlaceholders(englishBox.value);
  const want = Object.keys(expected);
  const text = $("translation").value;
  if (!want.length) { $("placeholder-hint").innerHTML = ""; return; }
  const have = countPlaceholders(text);
  const chips = want.map(p => `<span class="ph ${have[p] === expected[p] ? "ok" : "missing"}">${have[p] === expected[p] ? "✓" : "✗"} ${escapeHtml(p)}</span>`).join(" ");
  const problems = text.trim() ? placeholderProblems(englishBox.value, text) : [];
  $("placeholder-hint").innerHTML = `<span class="ph-label">${labelHtml("Fill-in parts")}</span> ${chips}` +
    (problems.length ? `<ul class="ph-problems">${problems.map(p => `<li>${escapeHtml(p)}</li>`).join("")}</ul>` : "");
}
$("translation").addEventListener("input", showPlaceholderHint);

if (demoCatalog) {
  $("submit-github").hidden = true;
  $("shared-note").hidden = true;
  message($("english-label"), canadian ? "Canadian example in English" : "AlertGap example in English");
  message($("field-note"), "Keep [LOCATION] for the selected area.");
  message($("library-source"), canadian ? "Canadian warning examples" : "IFRC preparedness guidance");
  $("us-library-sources").parentElement.hidden = true;
}
// Loads the eighteen FCC messages and shows a retry button if that fails
async function loadTemplates() {
  $("template-error").hidden = true;
  $("retry-templates").hidden = true;
  try {
    if (demoCatalog) {
      templates = demoCatalog.templates;
    } else {
      const response = await fetch("data/fcc_templates.json");
      if (!response.ok) throw Error("Unavailable");
      templates = (await response.json()).templates;
    }
    templates.forEach(t => {
      const opt = new Option("", t.type);
      message(opt, typeKey(t.type));
      typeSelect.add(opt);
    });
    // Opened from a live alert so it picks the matching FCC message
    if (templates.some(t => t.type === params.get("template"))) typeSelect.value = params.get("template");
    showTemplate();
    showPlaceholderHint();
    typeSelect.disabled = false;
    $("submit-local").disabled = false;
    $("submit-github").disabled = false;
    render();
    // Then adds the shared library and draws again
    if (!demoCatalog) loadShared(() => message($("shared-note"), "Could not load shared translations."))
      .then(r => { shared = r.filter(item => (item.country || "US") === country); if (shared.length) render(); });
  } catch {
    $("template-error").hidden = false;
    $("retry-templates").hidden = false;
  }
}
$("retry-templates").addEventListener("click", loadTemplates);
loadTemplates();

// Submit for review checks the fill in parts and saves a new record as version one with no reviews
$("add-form").addEventListener("submit", e => {
  e.preventDefault();
  const submitter = $("submitter").value.trim();
  const problems = placeholderProblems(englishBox.value, $("translation").value);
  if (problems.length) {
    showPlaceholderHint();
    message($("add-msg"), "Fix the fill-in parts listed above.");
    $("translation").focus();
    return;
  }
  const result = $("add-msg");
  try {
    const item = store.submit({country, type: typeSelect.value, english: englishBox.value,
      templateVersion: templates.find(entry => entry.type === typeSelect.value)?.version,
      language: $("language").value, dialect: $("dialect").value, translation: $("translation").value,
      sourceUrl: $("source-url").value, submitter});
    reload();
    $("translation").value = "";
    showPlaceholderHint();
    message(result, "Saved in this browser for review.");
    const query = new URLSearchParams({country, lang: item.language, template: item.type, record: String(item.id)});
    if (region) query.set("region", region);
    if (city) query.set("city", city);
    if (fromCounty) query.set("county", fromCounty.fips);
    $("back-check").href = "check.html?" + query;
    $("back-check").hidden = false;
    render();
  } catch (error) { message(result, error.message); }
});

// Submit to the shared library opens a filled in GitHub form and reviews then happen on GitHub
$("submit-github").addEventListener("click", () => {
  const problems = placeholderProblems(englishBox.value, $("translation").value);
  if (!$("language").value.trim() || !$("translation").value.trim() || problems.length) {
    showPlaceholderHint();
    message($("add-msg"), problems.length ? "Fix the fill-in parts listed above."
      : "Fill in the language and your translation first.");
    return;
  }
  window.open(githubSubmitUrl({ type: typeSelect.value, language: $("language").value.trim(),
    dialect: $("dialect").value.trim(), translation: $("translation").value.trim(),
    sourceUrl: $("source-url").value.trim() }), "_blank", "noopener");
});

// Reviewing a translation

// Reads the reviewer name from the review box and asks for it if it is empty
function reviewerName(item) {
  const name = $("rv-name-" + item.id).value.trim();
  const msg = $("rv-msg-" + item.id);
  if (!name) { message(msg, "Type your name first."); return null; }
  return name;
}

// Handles the approve and flag and revise buttons and adds every action to the record history
function review(item, kind) {
  const msg = $("rv-msg-" + item.id);
  const name = reviewerName(item);
  if (!name) return;
  const problems = kind === "revise" ? placeholderProblems(item.english, $("rv-text-" + item.id).value)
    : kind === "approve" ? itemProblems(item) : [];
  if (problems.length) { message(msg, "Fix the fill-in parts: {problems}", {problems:problems.join(" ")}); return; }
  try {
    const options = {id: item.id, version: item.version, name, kind, county: fromCounty?.fips || ""};
    if (kind === "revise") store.revise({...options, translation: $("rv-text-" + item.id).value});
    else store.review({...options, reason: $("rv-reason-" + item.id).value});
    reload();
    render();
    message($("io-msg"), kind === "revise" ? "Revised wording saved. It needs two new reviews." : "Review saved in this browser.");
  } catch (error) { message(msg, error.message); }
}

// One click handler for every review button that finds which record and which button
$("library").addEventListener("click", e => {
  const btn = e.target.closest("button[data-kind]");
  if (!btn) return;
  const item = items.find(i => i.id === Number(btn.dataset.id));
  if (item) review(item, btn.dataset.kind);
});

// Moving translations between browsers

// Export downloads every record in this browser as a file
$("export").addEventListener("click", () => {
  let records;
  try { records = store.list(); }
  catch { message($("io-msg"), "This browser could not load your saved translations."); return; }
  const blob = new Blob([JSON.stringify({ exported: now(), records }, null, 1)],
                        { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "alertgap-translations.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

// Import reads an exported file and adds new records and keeps the longer history for ones that
// already exist
$("import").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const {added, updated, conflicts} = store.importRecords(JSON.parse(await file.text()).records);
    reload();
    render();
    message($("io-msg"), conflicts ? "Imported: {added} new, {updated} updated. Kept {conflicts} conflicting local records." :
      "Imported: {added} new, {updated} updated.", {added,updated,conflicts});
  } catch (err) {
    message($("io-msg"), "That file isn't an AlertGap export.");
  }
  e.target.value = "";
});

// Drawing the page

// Changing the language filter by hand stops the map language from taking over
$("filter").addEventListener("change", () => { $("filter").dataset.touched = "1"; render(); });

// The eighteen FCC messages for one language and which are approved or in review or flagged or not
// started
function checklist(lang) {
  if (!templates.length) return "";
  const mine = allItems().filter(i => i.language.toLowerCase() === lang.toLowerCase());
  const rank = { approved: 3, pending: 2, flagged: 1 };
  const rows = templates.map(t => {
    const best = mine.filter(i => i.type === t.type && i.english === t.english)
      .sort((a, b) => rank[recordStatus(b)] - rank[recordStatus(a)])[0];
    const st = best ? recordStatus(best) : "none";
    const label = { approved: "Approved", pending: "In review", flagged: "Needs fixing", none: "Not started" }[st];
    return { type: t.type, st, label, record:best };
  });
  const done = rows.filter(r => r.st === "approved").length;
  return `<p><strong>${labelHtml("{lang}: {done} of {total} alerts approved", {lang,done,total:templates.length})}</strong></p>
    <ul class="checklist">${rows.map(r => `<li>
      <span class="badge ${r.st}">${labelHtml(r.label)}</span> ${labelHtml(typeKey(r.type))}
      ${r.st !== "approved" ? `<button type="button" class="small secondary" data-type="${escapeHtml(r.type)}" data-record="${escapeHtml(r.record?.id || "")}">${labelHtml(r.st === "none" ? "Translate" : "Work on it")}</button>` : ""}
    </li>`).join("")}</ul>
    ${done === templates.length ? "<p>" + labelHtml("All alerts are approved for this language.") + "</p>" : ""}`;
}

// Redraws the language filter and the checklist and the list of records
function render() {
  const filter = $("filter");
  let chosen = filter.value;
  // A language picked on the map leads until the filter is changed
  if (startLang && !filter.dataset.touched) chosen = startLang;
  const langs = [...new Set(allItems().map(i => i.language).concat(chosen ? [chosen] : []))].sort();
  filter.innerHTML = '<option value="" data-i18n="All languages">' + escapeHtml(tr("All languages")) + '</option>' +
    langs.map(l => `<option ${l === chosen ? "selected" : ""}>${escapeHtml(l)}</option>`).join("");

  $("progress").innerHTML = chosen ? checklist(chosen) : "";

  const shown = allItems().filter(i => !chosen || i.language.toLowerCase() === chosen.toLowerCase());
  if (!shown.length) {
    $("library").innerHTML = "<p>" + labelHtml("No translations yet. Be the first to add one.") + "</p>";
    return;
  }

  $("library").innerHTML = shown.map(i => {
    const st = recordStatus(i);
    const label = {
      approved: "Approved by community",
      pending: "Needs review ({n}/{total})",
      flagged: "Flagged: needs fixing",
    }[st];
    const phProblems = itemProblems(i);
    const lang = escapeHtml(i.language) + (i.dialect ? ` (${escapeHtml(i.dialect)})` : "");
    const flags = i.flags.map(f => {
      const phrase = f.phrase ? ` · “${escapeHtml(f.phrase)}”` : "";
      const correction = f.correction ? " · " + labelHtml("Suggested wording: {text}", {text:f.correction}) : "";
      return `<li>${escapeHtml(f.name)}${phrase}: ${escapeHtml(f.reason)}${correction}</li>`;
    }).join("");
    const history = i.history.map(h =>
      `<li>${escapeHtml(h.at.slice(0, 16).replace("T", " "))} UTC · ${escapeHtml(h.by)} · ${historyText(h.action)}</li>`).join("");
    return `
      <article class="entry ${st}" id="translation-${i.id}">
        <div class="entry-head">
          <strong>${labelHtml(typeKey(i.type))}</strong> · ${lang} · ${labelHtml("version {v}", {v:i.version})}
          <span class="badge ${st}">${labelHtml(label, {n:approvalCount(i),total:APPROVALS_NEEDED})}</span>
          <span class="badge ${i.shared ? "shared" : "local"}">${labelHtml(i.shared ? "Shared · reviewed on GitHub" : "This browser only")}</span>
        </div>
        <p class="english" lang="en" dir="ltr" translate="no">${escapeHtml(i.english)}</p>
        <p class="translation" dir="auto" translate="no">${escapeHtml(i.translation)}</p>
        <p class="meta">${labelHtml("Translated by {name}",{name:i.submitter})}${i.approvals.length ? " · " + labelHtml("Approved by {name}",{name:i.approvals.map(a => a.name).join(", ")}) : ""}
          ${/^https?:\/\//i.test(i.sourceUrl || "") ? ` · <a href="${escapeHtml(i.sourceUrl)}">${labelHtml("Translation source")}</a>` : ""}</p>
        ${flags ? `<ul class="flags">${flags}</ul>` : ""}
        ${phProblems.length ? `<ul class="flags">${phProblems.map(p => `<li>Fill-in parts: ${escapeHtml(p)}</li>`).join("")}</ul>` : ""}
        ${i.shared ? `<p class="meta">Reviewers sign in with GitHub. <a class="shared-review-link" href="${escapeHtml(i.githubUrl)}">Review on GitHub</a>:
          comment ${i.reviewCode ? `<code>/approve ${escapeHtml(i.reviewCode)}</code>, ` : ""}<code>/flag what is wrong</code>, or <code>/revise</code> with new wording below it.</p>` : `
        <details>
          <summary>${labelHtml("Review or revise")}</summary>
          <div class="review">
            <label for="rv-name-${i.id}">${labelHtml("Your name")}</label>
            <input id="rv-name-${i.id}">
            <label for="rv-reason-${i.id}">${labelHtml("Problem (only if flagging)")}</label>
            <input id="rv-reason-${i.id}" dir="auto">
            <button data-id="${i.id}" data-kind="approve">${labelHtml("Approve")}</button>
            <button class="secondary" data-id="${i.id}" data-kind="flag">${labelHtml("Flag a problem")}</button>
            <label for="rv-text-${i.id}">${labelHtml("Revised wording (resets reviews)")}</label>
            <textarea id="rv-text-${i.id}" rows="3">${escapeHtml(i.translation)}</textarea>
            <button class="secondary" data-id="${i.id}" data-kind="revise">${labelHtml("Save new version")}</button>
            <p class="note" id="rv-msg-${i.id}" role="status"></p>
          </div>
        </details>
        ${demoCatalog ? "" : `<p class="meta"><a href="${escapeHtml(githubSubmitUrl(i))}">${labelHtml("Send to the shared library on GitHub")}</a></p>`}`}
        <details>
          <summary>${labelHtml("Evidence record")}</summary>
          <ul class="history">${history}</ul>
          <p class="note">${labelHtml("Template: {template}", {template:i.templateVersion})}</p>
          ${(() => { if (demoCatalog) return ""; const c = checkSummary(i.type, i.language, i.version, i.id);
            return c.total ? `<p class="note">${labelHtml("version {v}", {v:i.version})} · ${labelHtml(checkLabel, {right:c.bothRight,total:c.total})}</p>` : ""; })()}
        </details>
      </article>`;
  }).join("");
}

// When opened from the map it shows which county and language are being translated
async function showContext() {
  if (startLang) $("language").value = startLang;
  if (demoCatalog && (params.get("name") || city)) {
    message($("context"), startLang ? "Translating for {county} into {language}." : "Translating for {county}.", {county:params.get("name") || city,language:startLang});
    return;
  }
  if (!fromCounty) return;
  const name = fromCounty.name && fromCounty.name !== fromCounty.fips ? fromCounty.name : await countyDisplayName(fromCounty.fips);
  $("context").innerHTML = `<div class="context-box">
      <p>${name ? labelHtml(startLang ? "Translating for {county} into {language}." : "Translating for {county}.", {county:name,language:startLang}) : ""}
      <a href="map.html?${new URLSearchParams({county:fromCounty.fips})}">${labelHtml("Back to the map")}</a> ·
      <a href="practice.html?${new URLSearchParams({ county: fromCounty.fips, ...(startLang ? { lang: startLang } : {}) })}">${labelHtml("Preview a practice alert")}</a></p>
    </div>`;
}

// Typing a language also shows its checklist
$("language").addEventListener("change", () => {
  startLang = $("language").value.trim();
  $("language").dataset.touched = "1";
  if (!startLang) $("filter").value = "";
  delete $("filter").dataset.touched;
  showContext();
  render();
});

// Follow the shared choice until the contributor starts writing or selects a filter.
// The language of an existing draft or review belongs to that record.
window.addEventListener("alertgap:language", () => {
  if ($("language").dataset.touched || $("filter").dataset.touched ||
      $("language").value !== startLang || $("translation").value || $("dialect").value ||
      $("source-url").value || $("library").querySelector("details[open]")) return;
  startLang = AlertLocale.language() === "English" ? "" : AlertLocale.language();
  $("language").value = startLang;
  $("filter").value = "";
  showContext();
  render();
});

// Translate buttons in the checklist pick that message in the form
$("progress").addEventListener("click", e => {
  const b = e.target.closest("button[data-type]");
  if (!b) return;
  const existing = b.dataset.record && document.getElementById("translation-" + b.dataset.record);
  if (existing) {
    const editor = existing.querySelector("details");
    const local = existing.querySelector('button[data-kind="approve"]');
    if (local) editor.open = true;
    (local ? editor.querySelector("summary") : existing.querySelector(".shared-review-link")).focus();
    return;
  }
  $("language").value = $("filter").value;
  typeSelect.value = b.dataset.type;
  showTemplate();
  showPlaceholderHint();
  $("add-card").scrollIntoView({ behavior: "smooth" });
  $("translation").focus();
});

window.addEventListener("storage", event => {
  if (event.key === "alertgap-translations" || event.key === null) {
    // Leaves edits in progress alone
    if (document.activeElement?.closest("#library input, #library textarea")) return;
    reload();
    render();
  }
});
showContext();
render();
})();
