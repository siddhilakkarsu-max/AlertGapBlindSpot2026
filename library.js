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

const STORE_KEY = "alertgap-translations";
const APPROVALS_NEEDED = 2;
const TEMPLATE_VERSION = "FCC Required Multilingual WEA Templates, January 8, 2025";

// Suggested languages: ones the FCC's 2028 alerts don't cover.
const SUGGESTED_LANGUAGES = [
  "Ilocano", "Samoan", "Hawaiian", "Chamorro", "Marshallese", "Japanese", "Hmong",
  "Khmer", "Lao", "Thai", "Persian (Farsi)", "Dari", "Armenian", "Punjabi", "Urdu",
  "Bengali", "Gujarati", "Nepali", "Telugu", "Tamil", "Polish", "Ukrainian", "Greek",
  "Yiddish", "Hebrew", "Amharic", "Somali", "Tigrinya", "Yoruba", "Swahili", "Navajo",
  "Mixteco", "Burmese", "Karen",
];

let templates = [];          // the 18 official FCC templates, from data/fcc_templates.json
let items = load();

// ---------------------------------------------------------------- storage

function upgrade(i) {
  // Older records (before evidence fields) still load.
  return {
    version: 1, dialect: "", sourceUrl: "", templateVersion: TEMPLATE_VERSION,
    history: [{ at: new Date(i.id).toISOString(), by: i.submitter, action: "submitted" }],
    ...i,
  };
}

function load() {
  try {
    return (JSON.parse(localStorage.getItem(STORE_KEY)) || []).map(upgrade);
  } catch (e) {
    return [];
  }
}

function save() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(items));
  } catch (e) {
    /* storage unavailable - keep working in memory */
  }
}

function status(item) {
  if (item.flags.length) return "flagged";
  return item.approvals.length >= APPROVALS_NEEDED ? "approved" : "pending";
}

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
    showTemplate();
  })
  .catch(() => { englishBox.value = "Could not load the FCC templates."; });

$("add-form").addEventListener("submit", e => {
  e.preventDefault();
  const submitter = $("submitter").value.trim();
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
  render();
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
  const lower = name.toLowerCase();

  if (kind === "revise") {
    const text = $("rv-text-" + item.id).value.trim();
    if (!text || text === item.translation) { msg.textContent = "Change the wording in the box first."; return; }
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

$("filter").addEventListener("change", render);

function render() {
  const filter = $("filter");
  const chosen = filter.value;
  const langs = [...new Set(items.map(i => i.language))].sort();
  filter.innerHTML = '<option value="">All languages</option>' +
    langs.map(l => `<option ${l === chosen ? "selected" : ""}>${escapeHtml(l)}</option>`).join("");

  if (chosen) {
    const done = new Set(items.filter(i => i.language === chosen && status(i) === "approved").map(i => i.type));
    $("progress").innerHTML = `<p><strong>${escapeHtml(chosen)}: ${done.size} of 18 alerts approved</strong></p>`;
  } else {
    $("progress").innerHTML = "";
  }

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
    const flags = i.flags.map(f => `<li>${escapeHtml(f.name)}: ${escapeHtml(f.reason)}</li>`).join("");
    const history = i.history.map(h =>
      `<li>${escapeHtml(h.at.slice(0, 16).replace("T", " "))} UTC · ${escapeHtml(h.by)} ${escapeHtml(h.action)}</li>`).join("");
    return `
      <article class="entry ${st}">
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

render();
