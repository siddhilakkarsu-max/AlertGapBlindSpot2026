// Community translation library with peer review.
// Rule: a translation is "approved" after 2 approvals from 2 different people,
// neither of whom submitted it. Saved in localStorage for the demo.

const STORE_KEY = "alertgap-translations";
const APPROVALS_NEEDED = 2;

// Alert types from the FCC multilingual WEA rule (the FCC lists 18; these are
// the ones confirmed so far - add the rest from the FCC template PDF).
const ALERT_TYPES = [
  "Tornado emergency", "Tornado warning", "Flash flood emergency",
  "Flash flood warning", "Severe thunderstorm", "Snow squall", "Dust storm",
  "Hurricane", "Storm surge", "Extreme wind",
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

// Fill the alert type dropdown.
const typeSelect = document.getElementById("alert-type");
ALERT_TYPES.forEach(t => typeSelect.add(new Option(t, t)));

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
  e.target.reset();
  render();
});

document.getElementById("filter").addEventListener("change", render);

function review(id, kind) {
  const item = items.find(i => i.id === id);
  const name = (prompt("Your name (you must speak this language):") || "").trim();
  if (!name) return;

  const lower = name.toLowerCase();
  if (lower === item.submitter.toLowerCase()) {
    alert("You can't review your own translation.");
    return;
  }
  if (item.approvals.concat(item.flags).some(r => r.name.toLowerCase() === lower)) {
    alert("You already reviewed this one.");
    return;
  }

  if (kind === "approve") {
    item.approvals.push({ name, at: new Date().toISOString() });
  } else {
    const reason = (prompt("What's wrong with it?") || "").trim();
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
        <button onclick="review(${i.id}, 'approve')">Approve</button>
        <button class="secondary" onclick="review(${i.id}, 'flag')">Flag a problem</button>
      </article>`;
  }).join("");
}

render();
