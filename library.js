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
const fromCounty = params.get("county") ? { fips: params.get("county"), name: params.get("name") || params.get("county") } : null;
let startLang = (params.get("lang") || "").trim();
let items = [];
function reload() {
  try { items = store.list(); }
  catch { document.getElementById("io-msg").textContent = "This browser could not load your saved translations."; }
}
reload();

const now = () => new Date().toISOString();
const $ = id => document.getElementById(id);

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

// ---------------------------------------------------------------- add form

const typeSelect = $("alert-type");
const englishBox = $("english");

SUGGESTED_LANGUAGES.forEach(l => $("language-list").appendChild(new Option(l)));

function showTemplate() {
  const t = templates.find(t => t.type === typeSelect.value);
  englishBox.value = t ? t.english : "";
}
typeSelect.addEventListener("change", showTemplate);

fetch("data/fcc_templates.json")
  .then(r => r.json())
  .then(d => {
    templates = d.templates;
    templates.forEach(t => typeSelect.add(new Option(t.type, t.type)));
    // Arriving from a live alert: pre-select its FCC template.
    if (templates.some(t => t.type === params.get("template"))) typeSelect.value = params.get("template");
    showTemplate();
    render();
  })
  .catch(() => { englishBox.value = "Could not load the FCC templates."; });

$("add-form").addEventListener("submit", e => {
  e.preventDefault();
  const submitter = $("submitter").value.trim();
  const message = $("add-msg");
  try {
    const item = store.submit({type: typeSelect.value, english: englishBox.value,
      language: $("language").value, dialect: $("dialect").value, translation: $("translation").value,
      sourceUrl: $("source-url").value, submitter});
    reload();
    $("translation").value = "";
    message.textContent = "Saved in this browser for review.";
    const query = new URLSearchParams({lang: item.language, template: item.type, record: String(item.id)});
    if (fromCounty) query.set("county", fromCounty.fips);
    $("back-check").href = "check.html?" + query;
    $("back-check").hidden = false;
    render();
  } catch (error) { message.textContent = error.message; }
});

// ---------------------------------------------------------------- reviews

function reviewerName(item) {
  const name = $("rv-name-" + item.id).value.trim();
  const msg = $("rv-msg-" + item.id);
  if (!name) { msg.textContent = "Type your name first."; return null; }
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
    $("io-msg").textContent = kind === "revise" ? "Revised wording saved. It needs two new reviews." : "Review saved in this browser.";
  } catch (error) { msg.textContent = error.message; }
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
    $("io-msg").textContent = `Imported: ${added} new, ${updated} updated.` +
      (conflicts ? ` Kept the local copy of ${conflicts} conflicting record(s). Compare the versions before importing again.` : "");
  } catch (err) {
    $("io-msg").textContent = "That file isn't an AlertGap export.";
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
  return `<p><strong>${escapeHtml(lang)}: ${done} of ${templates.length} alerts approved</strong></p>
    <ul class="checklist">${rows.map(r => `<li>
      <span class="badge ${r.st}">${r.label}</span> ${escapeHtml(r.type)}
      ${r.st !== "approved" ? `<button type="button" class="small secondary" data-type="${escapeHtml(r.type)}">${r.st === "none" ? "Translate" : "Work on it"}</button>` : ""}
    </li>`).join("")}</ul>
    ${done === templates.length ? "<p>All 18 alerts are approved for this language.</p>" : ""}`;
}

function render() {
  const filter = $("filter");
  let chosen = filter.value;
  // A language picked on the map (or typed in the form) leads, until the filter is changed.
  if (startLang && !filter.dataset.touched) chosen = startLang;
  const langs = [...new Set(items.map(i => i.language).concat(chosen ? [chosen] : []))].sort();
  filter.innerHTML = '<option value="">All languages</option>' +
    langs.map(l => `<option ${l === chosen ? "selected" : ""}>${escapeHtml(l)}</option>`).join("");

  $("progress").innerHTML = chosen ? checklist(chosen) : "";

  const shown = items.filter(i => !chosen || i.language === chosen);
  if (!shown.length) {
    $("library").innerHTML = "<p>No translations yet. Be the first to add one.</p>";
    return;
  }

  $("library").innerHTML = shown.map(i => {
    const st = status(i);
    const label = {
      approved: "Approved by community",
      pending: `Needs review (${i.approvals.length}/${APPROVALS_NEEDED})`,
      flagged: "Flagged: needs fixing",
    }[st];
    const lang = escapeHtml(i.language) + (i.dialect ? ` (${escapeHtml(i.dialect)})` : "");
    const flags = i.flags.map(f => {
      const phrase = f.phrase ? ` · “${escapeHtml(f.phrase)}”` : "";
      const correction = f.correction ? ` · Suggested wording: ${escapeHtml(f.correction)}` : "";
      return `<li>${escapeHtml(f.name)}${phrase}: ${escapeHtml(f.reason)}${correction}</li>`;
    }).join("");
    const history = i.history.map(h =>
      `<li>${escapeHtml(h.at.slice(0, 16).replace("T", " "))} UTC · ${escapeHtml(h.by)} ${escapeHtml(h.action)}</li>`).join("");
    return `
      <article class="entry ${st}" id="translation-${i.id}">
        <div class="entry-head">
          <strong>${escapeHtml(i.type)}</strong> · ${lang} · version ${i.version}
          <span class="badge ${st}">${label}</span>
        </div>
        <p class="english">${escapeHtml(i.english)}</p>
        <p class="translation">${escapeHtml(i.translation)}</p>
        <p class="meta">Translated by ${escapeHtml(i.submitter)}${i.approvals.length ? " · Approved by " + i.approvals.map(a => escapeHtml(a.name)).join(", ") : ""}
          ${i.sourceUrl ? ` · Adapted from <a href="${escapeHtml(i.sourceUrl)}">this source</a>` : ""}</p>
        ${flags ? `<ul class="flags">${flags}</ul>` : ""}
        <details>
          <summary>Review or revise</summary>
          <div class="review">
            <label for="rv-name-${i.id}">Your name</label>
            <input id="rv-name-${i.id}">
            <label for="rv-reason-${i.id}">Problem (only if flagging)</label>
            <input id="rv-reason-${i.id}" placeholder="e.g. wrong word for 'flood'">
            <button data-id="${i.id}" data-kind="approve">Approve</button>
            <button class="secondary" data-id="${i.id}" data-kind="flag">Flag a problem</button>
            <label for="rv-text-${i.id}">Revised wording (resets reviews)</label>
            <textarea id="rv-text-${i.id}" rows="3">${escapeHtml(i.translation)}</textarea>
            <button class="secondary" data-id="${i.id}" data-kind="revise">Save new version</button>
            <p class="note" id="rv-msg-${i.id}" role="status"></p>
          </div>
        </details>
        <details>
          <summary>Evidence record</summary>
          <ul class="history">${history}</ul>
          <p class="note">Template: ${escapeHtml(i.templateVersion)}</p>
        </details>
      </article>`;
  }).join("");
}

function showContext() {
  if (!fromCounty) return;
  $("context").innerHTML = `<div class="context-box">
      <p>Translating for <strong>${escapeHtml(fromCounty.name)}</strong>${startLang ? ` into <strong>${escapeHtml(startLang)}</strong>` : ""}.
      <a href="index.html">Back to the map</a></p>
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
