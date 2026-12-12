// Community translation library with peer review.
// Rule: a translation is "approved" after 2 approvals from 2 different people,
// neither of whom submitted it. Saved in localStorage for the demo.

const STORE_KEY = "alertgap-translations";
const APPROVALS_NEEDED = 2;

// The 18 official FCC alert templates (English) are loaded from data/fcc_templates.json.
let templates = [];

// Suggested languages: ones the FCC's 2028 alerts don't cover.
const SUGGESTED_LANGUAGES = [
  "Ilocano", "Samoan", "Hawaiian", "Chamorro", "Marshallese", "Japanese", "Hmong",
  "Khmer", "Lao", "Thai", "Persian (Farsi)", "Dari", "Armenian", "Punjabi", "Urdu",
  "Bengali", "Gujarati", "Nepali", "Telugu", "Tamil", "Polish", "Ukrainian", "Greek",
  "Yiddish", "Hebrew", "Amharic", "Somali", "Tigrinya", "Yoruba", "Swahili", "Navajo",
  "Mixteco", "Burmese", "Karen",
];

let items = load();

function load() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY)) || [];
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

const typeSelect = document.getElementById("alert-type");
const englishBox = document.getElementById("english");

const langList = document.getElementById("language-list");
SUGGESTED_LANGUAGES.forEach(l => langList.appendChild(new Option(l)));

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

// Add a new translation.
document.getElementById("add-form").addEventListener("submit", e => {
  e.preventDefault();
  items.push({
    id: Date.now(),
    type: typeSelect.value,
    language: document.getElementById("language").value.trim(),
    english: document.getElementById("english").value.trim(),
    translation: document.getElementById("translation").value.trim(),
    submitter: document.getElementById("submitter").value.trim(),
    approvals: [],
    flags: [],
  });
  save();
  document.getElementById("translation").value = "";
  render();
});

document.getElementById("filter").addEventListener("change", render);

// Approve / Flag buttons (one listener for the whole library).
document.getElementById("library").addEventListener("click", e => {
  const btn = e.target.closest("button[data-kind]");
  if (btn) review(Number(btn.dataset.id), btn.dataset.kind);
});

function review(id, kind) {
  const item = items.find(i => i.id === id);
  const nameBox = document.getElementById("rv-name-" + id);
  const reasonBox = document.getElementById("rv-reason-" + id);
  const msg = document.getElementById("rv-msg-" + id);
  const name = nameBox.value.trim();
  if (!name) { msg.textContent = "Type your name first."; return; }

  const lower = name.toLowerCase();
  if (lower === item.submitter.toLowerCase()) {
    msg.textContent = "You can't review your own translation.";
    return;
  }
  if (item.approvals.concat(item.flags).some(r => r.name.toLowerCase() === lower)) {
    msg.textContent = "You already reviewed this one.";
    return;
  }

  if (kind === "approve") {
    item.approvals.push({ name, at: new Date().toISOString() });
  } else {
    const reason = reasonBox.value.trim();
    if (!reason) { msg.textContent = "Say what's wrong so the translator can fix it."; return; }
    item.flags.push({ name, reason, at: new Date().toISOString() });
  }
  save();
  render();
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, ch => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[ch]));
}

function render() {
  // Language filter options.
  const filter = document.getElementById("filter");
  const chosen = filter.value;
  const langs = [...new Set(items.map(i => i.language))].sort();
  filter.innerHTML = '<option value="">All languages</option>' +
    langs.map(l => `<option ${l === chosen ? "selected" : ""}>${escapeHtml(l)}</option>`).join("");

  const prog = document.getElementById("progress");
  if (chosen) {
    const done = new Set(items.filter(i => i.language === chosen && status(i) === "approved").map(i => i.type));
    prog.innerHTML = `<p><strong>${escapeHtml(chosen)}: ${done.size} of 18 alerts approved</strong></p>`;
  } else {
    prog.innerHTML = "";
  }

  const shown = items.filter(i => !chosen || i.language === chosen);
  const box = document.getElementById("library");
  if (!shown.length) {
    box.innerHTML = "<p>No translations yet. Be the first to add one.</p>";
    return;
  }

  box.innerHTML = shown.map(i => {
    const st = status(i);
    const label = { approved: "Approved by community", pending: `Needs review (${i.approvals.length}/${APPROVALS_NEEDED})`, flagged: "Flagged: needs fixing" }[st];
    const flags = i.flags.map(f => `<li>${escapeHtml(f.name)}: ${escapeHtml(f.reason || "no reason given")}</li>`).join("");
    return `
      <article class="entry ${st}">
        <div class="entry-head">
          <strong>${escapeHtml(i.type)}</strong> · ${escapeHtml(i.language)}
          <span class="badge ${st}">${label}</span>
        </div>
        <p class="english">${escapeHtml(i.english)}</p>
        <p class="translation">${escapeHtml(i.translation)}</p>
        <p class="meta">By ${escapeHtml(i.submitter)}${i.approvals.length ? " · Approved by " + i.approvals.map(a => escapeHtml(a.name)).join(", ") : ""}</p>
        ${flags ? `<ul class="flags">${flags}</ul>` : ""}
        <div class="review">
          <label for="rv-name-${i.id}">Review as (you must speak ${escapeHtml(i.language)})</label>
          <input id="rv-name-${i.id}" placeholder="Your name">
          <label for="rv-reason-${i.id}">Problem (only if flagging)</label>
          <input id="rv-reason-${i.id}" placeholder="e.g. wrong word for 'flood'">
          <button data-id="${i.id}" data-kind="approve">Approve</button>
          <button class="secondary" data-id="${i.id}" data-kind="flag">Flag a problem</button>
          <p class="note" id="rv-msg-${i.id}" role="status"></p>
        </div>
      </article>`;
  }).join("");
}

render();
