// "My place": the county and preferred language a person saves, kept in this browser only.
// Shared by the map, the practice alert, the translation library and the gap brief.
// Nothing is sent anywhere.

const PREFS_KEY = "alertgap-my-place";

// Returns {fips, name, lang} or null if nothing is saved (or storage is blocked).
function loadPrefs() {
  try {
    const p = JSON.parse(localStorage.getItem(PREFS_KEY));
    return p && p.fips ? p : null;
  } catch (e) {
    return null;
  }
}

// Saves the place and language, then redraws the "My place" bar.
function savePrefs(p) {
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(p)); } catch (e) { /* storage blocked */ }
  showMyPlace();
}

// Forgets the saved place and language.
function clearPrefs() {
  try { localStorage.removeItem(PREFS_KEY); } catch (e) { /* storage blocked */ }
  showMyPlace();
}

// The small bar under the header on pages that have <div id="my-place">.
function showMyPlace() {
  const box = document.getElementById("my-place");
  if (!box) return;
  const p = loadPrefs();
  if (!p) { box.innerHTML = ""; box.hidden = true; return; }
  const esc = s => String(s).replace(/[&<>"']/g, ch =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const q = new URLSearchParams({ county: p.fips, ...(p.lang ? { lang: p.lang } : {}) });
  box.hidden = false;
  box.innerHTML = `<span>My place: <strong>${esc(p.name)}</strong>${p.lang ? ` · <strong>${esc(p.lang)}</strong>` : ""}</span>
    <a href="practice.html?${q}">Practice alert</a>
    <a href="brief.html?county=${encodeURIComponent(p.fips)}">Gap brief</a>
    <a href="translate.html?${new URLSearchParams({ county: p.fips, name: p.name, ...(p.lang ? { lang: p.lang } : {}) })}">Translations</a>
    <button type="button" class="link" id="forget-place">Forget</button>`;
  document.getElementById("forget-place").addEventListener("click", clearPrefs);
}

document.addEventListener("DOMContentLoaded", showMyPlace);
