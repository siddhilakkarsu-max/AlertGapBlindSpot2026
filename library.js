// Community translation library with peer review.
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
//
// Saved in this browser (localStorage). Export / Import moves records between browsers.

const store = window.AlertGapReviews;
const tr = window.AlertLocale.t;
const status = store.status;
const APPROVALS_NEEDED = 2;

// Suggested languages: ones the FCC's 2028 alerts don't cover.
const SUGGESTED_LANGUAGES = [
  "Ilocano", "Samoan", "Hawaiian", "Chamorro", "Marshallese", "Japanese", "Hmong",
  "Khmer", "Lao", "Thai", "Persian (Farsi)", "Dari", "Armenian", "Punjabi", "Urdu",
  "Bengali", "Gujarati", "Nepali", "Telugu", "Tamil", "Polish", "Ukrainian", "Greek",
  "Yiddish", "Hebrew", "Amharic", "Somali", "Tigrinya", "Yoruba", "Swahili", "Navajo",
  "Mixteco", "Burmese", "Karen",
];

let templates = [];          // the 18 official FCC templates, from data/fcc_templates.json

// Arriving from a county on the map: ?county=15009&name=Maui%20County,%20Hawaii&lang=Ilocano
const params = new URLSearchParams(location.search);
let savedArea = {};
try { savedArea = JSON.parse(localStorage.getItem("alertgap-check-preferences")) || {}; } catch { /* New session. */ }
const country = params.get("country") || (params.get("county") ? "US" : savedArea.country) || "US";
const canadian = country === "CA";
const demoCatalog = country === "US" ? null : canadian ? window.AlertGapCanada : window.AlertGapWorld;
const city = params.has("city") ? params.get("city") : (params.get("county") ? "" : savedArea.city || "");
const region = params.get("region") || (city === savedArea.city ? savedArea.region : "") || "";
const fromCounty = params.get("county") ? { fips: params.get("county"), name: params.get("name") || params.get("county") } : null;
let startLang = (params.get("lang") || "").trim();
let items = [];
function reload() {
  try { items = store.list().filter(item => (item.country || "US") === country); }
  catch { message(document.getElementById("io-msg"), "This browser could not load your saved translations."); }
}
reload();

const now = () => new Date().toISOString();
const $ = id => document.getElementById(id);

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

// Mark rendered labels, so switching languages updates the existing nodes.
// Form controls, selections, open editors, and the user's wording stay intact.
function message(el, key, vars = {}) {
  el.dataset.i18n = key;
  el.dataset.i18nVars = JSON.stringify(vars);
  el.textContent = tr(key, vars);
}

function labelHtml(key, vars = {}) {
  return `<span data-i18n="${escapeHtml(key)}" data-i18n-vars="${escapeHtml(JSON.stringify(vars))}">${escapeHtml(tr(key, vars))}</span>`;
}

function typeKey(type) { return type.charAt(0) + type.slice(1).toLowerCase(); }

function historyText(action) {
  if (action === "submitted") return labelHtml("Submitted");
  const matched = /^(approved|revised|checked|checked a phrase in|reported a problem with) version (\d+)$/.exec(action);
  if (!matched) return `<span dir="auto">${escapeHtml(action)}</span>`;
  const key = {approved:"Approved version {v}", revised:"Revised version {v}", checked:"Checked version {v}",
    "checked a phrase in":"Checked a phrase in version {v}", "reported a problem with":"Reported a problem in version {v}"}[matched[1]];
  return labelHtml(key, {v:matched[2]});
}

// ---------------------------------------------------------------- add form

const typeSelect = $("alert-type");
const englishBox = $("english");

SUGGESTED_LANGUAGES.forEach(l => $("language-list").appendChild(new Option(l)));

function showTemplate() {
  const t = templates.find(t => t.type === typeSelect.value);
  englishBox.value = t ? t.english : "";
  if (demoCatalog && t) $("library-source").href = demoCatalog.source(t.type).url;
}
typeSelect.addEventListener("change", showTemplate);

if (demoCatalog) {
  message($("english-label"), canadian ? "Canadian example in English" : "AlertGap example in English");
  message($("field-note"), "Keep [LOCATION] for the selected area.");
  message($("library-source"), canadian ? "Canadian warning examples" : "IFRC preparedness guidance");
  $("us-library-sources").parentElement.hidden = true;
}
const templateData = demoCatalog ? Promise.resolve({templates: demoCatalog.templates}) :
  fetch("data/fcc_templates.json").then(r => { if (!r.ok) throw Error("Unavailable"); return r.json(); });
templateData
  .then(d => {
    templates = d.templates;
    templates.forEach(t => {
      const opt = new Option("", t.type);
      message(opt, typeKey(t.type));
      typeSelect.add(opt);
    });
    // Arriving from a live alert: pre-select its FCC template.
    if (templates.some(t => t.type === params.get("template"))) typeSelect.value = params.get("template");
    showTemplate();
    render();
  })
  .catch(() => { message($("add-msg"), "Could not load the FCC templates."); });

$("add-form").addEventListener("submit", e => {
  e.preventDefault();
  const submitter = $("submitter").value.trim();
  const result = $("add-msg");
  try {
    const item = store.submit({country, type: typeSelect.value, english: englishBox.value,
      templateVersion: templates.find(entry => entry.type === typeSelect.value)?.version,
      language: $("language").value, dialect: $("dialect").value, translation: $("translation").value,
      sourceUrl: $("source-url").value, submitter});
    reload();
    $("translation").value = "";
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

// ---------------------------------------------------------------- reviews

function reviewerName(item) {
  const name = $("rv-name-" + item.id).value.trim();
  const msg = $("rv-msg-" + item.id);
  if (!name) { message(msg, "Type your name first."); return null; }
  return name;
}

function review(item, kind) {
  const msg = $("rv-msg-" + item.id);
  const name = reviewerName(item);
  if (!name) return;
  try {
    const options = {id: item.id, version: item.version, name, kind, county: fromCounty?.fips || ""};
    if (kind === "revise") store.revise({...options, translation: $("rv-text-" + item.id).value});
    else store.review({...options, reason: $("rv-reason-" + item.id).value});
    reload();
    render();
    message($("io-msg"), kind === "revise" ? "Revised wording saved. It needs two new reviews." : "Review saved in this browser.");
  } catch (error) { message(msg, error.message); }
}

$("library").addEventListener("click", e => {
  const btn = e.target.closest("button[data-kind]");
  if (!btn) return;
  const item = items.find(i => i.id === Number(btn.dataset.id));
  if (item) review(item, btn.dataset.kind);
});

// ---------------------------------------------------------------- export / import

$("export").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ exported: now(), records: items }, null, 1)],
                        { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "alertgap-translations.json";
  a.click();
});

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

// ---------------------------------------------------------------- render

$("filter").addEventListener("change", () => { $("filter").dataset.touched = "1"; render(); });

// The 18 FCC templates for one language: what's approved, in review, flagged or not started.
function checklist(lang) {
  if (!templates.length) return "";
  const mine = items.filter(i => i.language.toLowerCase() === lang.toLowerCase());
  const rank = { approved: 3, pending: 2, flagged: 1 };
  const rows = templates.map(t => {
    const best = mine.filter(i => i.type === t.type)
      .sort((a, b) => rank[status(b)] - rank[status(a)])[0];
    const st = best ? status(best) : "none";
    const label = { approved: "Approved", pending: "In review", flagged: "Needs fixing", none: "Not started" }[st];
    return { type: t.type, st, label };
  });
  const done = rows.filter(r => r.st === "approved").length;
  return `<p><strong>${labelHtml("{lang}: {done} of {total} alerts approved", {lang,done,total:templates.length})}</strong></p>
    <ul class="checklist">${rows.map(r => `<li>
      <span class="badge ${r.st}">${labelHtml(r.label)}</span> ${labelHtml(typeKey(r.type))}
      ${r.st !== "approved" ? `<button type="button" class="small secondary" data-type="${escapeHtml(r.type)}">${labelHtml(r.st === "none" ? "Translate" : "Work on it")}</button>` : ""}
    </li>`).join("")}</ul>
    ${done === templates.length ? "<p>" + labelHtml("All alerts are approved for this language.") + "</p>" : ""}`;
}

function render() {
  const filter = $("filter");
  let chosen = filter.value;
  // A language picked on the map (or typed in the form) leads, until the filter is changed.
  if (startLang && !filter.dataset.touched) chosen = startLang;
  const langs = [...new Set(items.map(i => i.language).concat(chosen ? [chosen] : []))].sort();
  filter.innerHTML = '<option value="" data-i18n="All languages">' + escapeHtml(tr("All languages")) + '</option>' +
    langs.map(l => `<option ${l === chosen ? "selected" : ""}>${escapeHtml(l)}</option>`).join("");

  $("progress").innerHTML = chosen ? checklist(chosen) : "";

  const shown = items.filter(i => !chosen || i.language === chosen);
  if (!shown.length) {
    $("library").innerHTML = "<p>" + labelHtml("No translations yet. Be the first to add one.") + "</p>";
    return;
  }

  $("library").innerHTML = shown.map(i => {
    const st = status(i);
    const label = {
      approved: "Approved by community",
      pending: "Needs review ({n}/{total})",
      flagged: "Flagged: needs fixing",
    }[st];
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
          <span class="badge ${st}">${labelHtml(label, {n:i.approvals.length,total:APPROVALS_NEEDED})}</span>
        </div>
        <p class="english" lang="en" dir="ltr" translate="no">${escapeHtml(i.english)}</p>
        <p class="translation" dir="auto" translate="no">${escapeHtml(i.translation)}</p>
        <p class="meta">${labelHtml("Translated by {name}",{name:i.submitter})}${i.approvals.length ? " · " + labelHtml("Approved by {name}",{name:i.approvals.map(a => a.name).join(", ")}) : ""}
          ${i.sourceUrl ? ` · <a href="${escapeHtml(i.sourceUrl)}">${labelHtml("Translation source")}</a>` : ""}</p>
        ${flags ? `<ul class="flags">${flags}</ul>` : ""}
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
        <details>
          <summary>${labelHtml("Evidence record")}</summary>
          <ul class="history">${history}</ul>
          <p class="note">${labelHtml("Template: {template}", {template:i.templateVersion})}</p>
        </details>
      </article>`;
  }).join("");
}

function showContext() {
  if (startLang) $("language").value = startLang;
  if (demoCatalog && (params.get("name") || city)) {
    message($("context"), startLang ? "Translating for {county} into {language}." : "Translating for {county}.", {county:params.get("name") || city,language:startLang});
    return;
  }
  if (!fromCounty) return;
  $("context").innerHTML = `<div class="context-box">
      <p>${labelHtml(startLang ? "Translating for {county} into {language}." : "Translating for {county}.", {county:fromCounty.name,language:startLang})}
      <a href="index.html">${labelHtml("Back to the map")}</a></p>
    </div>`;
  if (startLang) $("language").value = startLang;
  else $("language").focus();
}

// Typing a language also shows its checklist.
$("language").addEventListener("change", () => {
  const l = $("language").value.trim();
  if (l) { startLang = l; delete $("filter").dataset.touched; render(); }
});

// "Translate" buttons in the checklist pick that template in the form.
$("progress").addEventListener("click", e => {
  const b = e.target.closest("button[data-type]");
  if (!b) return;
  typeSelect.value = b.dataset.type;
  showTemplate();
  $("add-card").scrollIntoView({ behavior: "smooth" });
  $("translation").focus();
});

window.addEventListener("storage", event => {
  if (event.key === "alertgap-translations" || event.key === null) {
    // Leave any in-progress edits intact; store mutations always re-read the current version.
    if (document.activeElement?.closest("#library input, #library textarea")) return;
    reload();
    render();
  }
});
showContext();
render();
