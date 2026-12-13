// Community translation library with peer review.
// Record rules (approval, fill-in check, storage format) live in records.js.
// Export / Import moves records between browsers.

// ---------------------------------------------------------------- setup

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
// Opened with no county in the address: use the saved place and language, if any (prefs.js).
const savedPlace = params.get("county") ? null : loadPrefs();
const fromCounty = params.get("county") ? { fips: params.get("county"), name: params.get("name") || params.get("county") }
  : savedPlace ? { fips: savedPlace.fips, name: savedPlace.name } : null;
let startLang = (params.get("lang") || (savedPlace && savedPlace.lang) || "").trim();
if (startLang.toLowerCase() === "english") startLang = "";   // nothing to translate into
// All translation records saved in this browser (see records.js).
let items = load();
let shared = [];   // records from the shared library on GitHub (loaded below)

// Shared records first, then this browser's own.
const allItems = () => shared.concat(items);

// ---------------------------------------------------------------- storage

// Saves all records to this browser. If saving isn't allowed (some private modes), the page keeps working
// but records are lost on reload.
function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(items));
  } catch (e) {
    /* storage unavailable - keep working in memory */
  }
}

// Small helpers: the current time as text, and a short way to find an element by its id.
const now = () => new Date().toISOString();
const $ = id => document.getElementById(id);

// Makes text typed by people safe to put into the page.
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

// ---------------------------------------------------------------- add form

const typeSelect = $("alert-type");
const englishBox = $("english");

// Suggestions that appear as you type in the language box.
SUGGESTED_LANGUAGES.forEach(l => $("language-list").appendChild(new Option(l)));

// Shows the official English for the alert type picked in the form.
function showTemplate() {
  const t = templates.find(t => t.type === typeSelect.value);
  englishBox.value = t ? t.english : "";
}
typeSelect.addEventListener("change", () => { showTemplate(); showPlaceholderHint(); });

// Live checklist of fill-in parts under the translation box.
function showPlaceholderHint() {
  const want = Object.keys(countPlaceholders(englishBox.value));
  const text = $("translation").value;
  if (!want.length) { $("placeholder-hint").innerHTML = ""; return; }
  const have = countPlaceholders(text);
  const chips = want.map(p => `<span class="ph ${have[p] ? "ok" : "missing"}">${have[p] ? "✓" : "✗"} ${escapeHtml(p)}</span>`).join(" ");
  const problems = text.trim() ? placeholderProblems(englishBox.value, text) : [];
  $("placeholder-hint").innerHTML = `<span class="ph-label">Fill-in parts:</span> ${chips}` +
    (problems.length ? `<ul class="ph-problems">${problems.map(p => `<li>${escapeHtml(p)}</li>`).join("")}</ul>` : "");
}
$("translation").addEventListener("input", showPlaceholderHint);

// Load the 18 FCC templates into the alert-type dropdown, then draw the page.
fetch("data/fcc_templates.json")
  .then(r => r.json())
  .then(d => {
    templates = d.templates;
    templates.forEach(t => typeSelect.add(new Option(t.type, t.type)));
    // Arriving from a live alert: pre-select its FCC template.
    if (templates.some(t => t.type === params.get("template"))) typeSelect.value = params.get("template");
    showTemplate();
    showPlaceholderHint();
    render();
    // Then add the shared library and draw again.
    loadShared().then(r => { shared = r; render(); });
  })
  .catch(() => { englishBox.value = "Could not load the FCC templates."; });

// "Submit for review": checks the fill-in parts, then saves a new record as version 1 with no reviews.
$("add-form").addEventListener("submit", e => {
  e.preventDefault();
  const submitter = $("submitter").value.trim();
  const problems = placeholderProblems(englishBox.value, $("translation").value);
  if (problems.length) {
    showPlaceholderHint();
    $("add-msg").textContent = "Not submitted: fix the fill-in parts listed above.";
    $("translation").focus();
    return;
  }
  $("add-msg").textContent = "";
  items.push({
    id: Date.now(),
    type: typeSelect.value,
    templateVersion: TEMPLATE_VERSION,
    english: englishBox.value,
    language: $("language").value.trim(),
    dialect: $("dialect").value.trim(),
    translation: $("translation").value.trim(),
    sourceUrl: $("source-url").value.trim(),
    submitter,
    version: 1,
    approvals: [],
    flags: [],
    history: [{ at: now(), by: submitter, action: "submitted" }],
  });
  save();
  $("translation").value = "";
  showPlaceholderHint();
  render();
});

// "Submit to the shared library": opens GitHub's translation form filled in from this form,
// after the same fill-in check. Reviews then happen on GitHub with signed-in accounts.
$("submit-github").addEventListener("click", () => {
  const problems = placeholderProblems(englishBox.value, $("translation").value);
  if (!$("language").value.trim() || !$("translation").value.trim() || problems.length) {
    showPlaceholderHint();
    $("add-msg").textContent = problems.length ? "Not sent: fix the fill-in parts listed above."
      : "Fill in the language and your translation first.";
    return;
  }
  window.open(githubSubmitUrl({ type: typeSelect.value, language: $("language").value.trim(),
    dialect: $("dialect").value.trim(), translation: $("translation").value.trim(),
    sourceUrl: $("source-url").value.trim() }), "_blank", "noopener");
});

// ---------------------------------------------------------------- reviews

// Reads the reviewer's name from a record's review box; asks for it if it's empty.
function reviewerName(item) {
  const name = $("rv-name-" + item.id).value.trim();
  const msg = $("rv-msg-" + item.id);
  if (!name) { msg.textContent = "Type your name first."; return null; }
  return name;
}

// Handles the three review buttons on a record: "approve", "flag" and "revise" (save a new version).
// Every action is added to the record's history.
function review(item, kind) {
  const msg = $("rv-msg-" + item.id);
  const name = reviewerName(item);
  if (!name) return;
  const lower = name.toLowerCase();

  if (kind === "revise") {
    const text = $("rv-text-" + item.id).value.trim();
    if (!text || text === item.translation) { msg.textContent = "Change the wording in the box first."; return; }
    const problems = placeholderProblems(item.english, text);
    if (problems.length) { msg.textContent = "Not saved: " + problems.join(" "); return; }
    item.translation = text;
    item.version += 1;
    item.approvals = [];
    item.flags = [];
    item.history.push({ at: now(), by: name, action: `revised to version ${item.version}; reviews reset` });
    save(); render();
    return;
  }

  if (lower === item.submitter.toLowerCase()) {
    msg.textContent = "The translator can't review their own translation.";
    return;
  }
  if (item.approvals.concat(item.flags).some(r => r.name.toLowerCase() === lower)) {
    msg.textContent = "You already reviewed this version.";
    return;
  }
  if (kind === "approve" && itemProblems(item).length) {
    msg.textContent = "Can't approve: the fill-in parts are wrong. Save a fixed version first.";
    return;
  }
  if (kind === "approve") {
    item.approvals.push({ name, at: now() });
    item.history.push({ at: now(), by: name, action: `approved version ${item.version}` });
  } else {
    const reason = $("rv-reason-" + item.id).value.trim();
    if (!reason) { msg.textContent = "Say what's wrong so the translator can fix it."; return; }
    item.flags.push({ name, reason, at: now() });
    item.history.push({ at: now(), by: name, action: `flagged version ${item.version}: ${reason}` });
  }
  save(); render();
}

// One click handler for every review button in the list; finds which record and which button.
$("library").addEventListener("click", e => {
  const btn = e.target.closest("button[data-kind]");
  if (!btn) return;
  const item = items.find(i => i.id === Number(btn.dataset.id));
  if (item) review(item, btn.dataset.kind);
});

// ---------------------------------------------------------------- export / import

// "Export records": downloads every record in this browser as a JSON file.
$("export").addEventListener("click", () => {
  const blob = new Blob([JSON.stringify({ exported: now(), records: items }, null, 1)],
                        { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "alertgap-translations.json";
  a.click();
});

// "Import records": reads an exported file. New records are added; for records that already exist,
// the copy with the longer history wins.
$("import").addEventListener("change", async e => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    const records = JSON.parse(await file.text()).records || [];
    let added = 0, updated = 0;
    for (const r of records.map(upgrade)) {
      const mine = items.find(i => i.id === r.id);
      if (!mine) { items.push(r); added++; }
      else if (r.history.length > mine.history.length) { Object.assign(mine, r); updated++; }
    }
    save(); render();
    $("io-msg").textContent = `Imported: ${added} new, ${updated} updated.`;
  } catch (err) {
    $("io-msg").textContent = "That file isn't an AlertGap export.";
  }
  e.target.value = "";
});

// ---------------------------------------------------------------- render

// Changing the language filter by hand stops the map's language from taking over.
$("filter").addEventListener("change", () => { $("filter").dataset.touched = "1"; render(); });

// The 18 FCC templates for one language: what's approved, in review, flagged or not started.
function checklist(lang) {
  if (!templates.length) return "";
  const mine = allItems().filter(i => i.language.toLowerCase() === lang.toLowerCase());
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

// Redraws the language filter, the 18-alert checklist and the list of records.
function render() {
  const filter = $("filter");
  let chosen = filter.value;
  // A language picked on the map (or typed in the form) leads, until the filter is changed.
  if (startLang && !filter.dataset.touched) chosen = startLang;
  const langs = [...new Set(allItems().map(i => i.language).concat(chosen ? [chosen] : []))].sort();
  filter.innerHTML = '<option value="">All languages</option>' +
    langs.map(l => `<option ${l === chosen ? "selected" : ""}>${escapeHtml(l)}</option>`).join("");

  $("progress").innerHTML = chosen ? checklist(chosen) : "";

  const shown = allItems().filter(i => !chosen || i.language === chosen);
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
    const phProblems = itemProblems(i);
    const lang = escapeHtml(i.language) + (i.dialect ? ` (${escapeHtml(i.dialect)})` : "");
    const flags = i.flags.map(f => `<li>${escapeHtml(f.name)}: ${escapeHtml(f.reason)}</li>`).join("");
    const history = i.history.map(h =>
      `<li>${escapeHtml(h.at.slice(0, 16).replace("T", " "))} UTC · ${escapeHtml(h.by)} ${escapeHtml(h.action)}</li>`).join("");
    return `
      <article class="entry ${st}">
        <div class="entry-head">
          <strong>${escapeHtml(i.type)}</strong> · ${lang} · version ${i.version}
          <span class="badge ${st}">${label}</span>
          ${i.shared ? `<span class="badge shared">Shared · reviewed on GitHub</span>` : `<span class="badge local">This browser only</span>`}
        </div>
        <p class="english">${escapeHtml(i.english)}</p>
        <p class="translation">${escapeHtml(i.translation)}</p>
        <p class="meta">Translated by ${escapeHtml(i.submitter)}${i.approvals.length ? " · Approved by " + i.approvals.map(a => escapeHtml(a.name)).join(", ") : ""}
          ${/^https?:\/\//.test(i.sourceUrl || "") ? ` · Adapted from <a href="${escapeHtml(i.sourceUrl)}">this source</a>` : ""}</p>
        ${flags ? `<ul class="flags">${flags}</ul>` : ""}
        ${phProblems.length ? `<ul class="flags">${phProblems.map(p => `<li>Fill-in parts: ${escapeHtml(p)}</li>`).join("")}</ul>` : ""}
        ${i.shared ? `<p class="meta">Reviewers sign in with GitHub. <a href="${escapeHtml(i.githubUrl)}">Review on GitHub</a>:
          comment <code>/approve</code>, <code>/flag what is wrong</code>, or <code>/revise</code> with new wording below it.</p>` : `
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
        <p class="meta"><a href="${escapeHtml(githubSubmitUrl(i))}">Send to the shared library on GitHub</a></p>`}
        <details>
          <summary>Evidence record</summary>
          <ul class="history">${history}</ul>
          <p class="note">Template: ${escapeHtml(i.templateVersion)}</p>
          ${(() => { const c = checkSummary(i.type, i.language, i.version);
            return c.total ? `<p class="note">Understanding checks of version ${i.version} (this browser): ${c.bothRight} of ${c.total} got both answers right.</p>` : ""; })()}
        </details>
      </article>`;
  }).join("");
}

// When opened from the map, shows "Translating for <county> into <language>" and fills in the language.
function showContext() {
  if (!fromCounty) return;
  $("context").innerHTML = `<div class="context-box">
      <p>Translating for <strong>${escapeHtml(fromCounty.name)}</strong>${startLang ? ` into <strong>${escapeHtml(startLang)}</strong>` : ""}.
      <a href="index.html">Back to the map</a> ·
      <a href="practice.html?${new URLSearchParams({ county: fromCounty.fips, ...(startLang ? { lang: startLang } : {}) })}">Preview a practice alert</a></p>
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

showContext();
render();
