// "My place": the county and preferred language a person saves, kept in this browser only.
// Shared by the map, the practice alert, the translation library and the gap brief.
// Nothing is sent anywhere.

const PREFS_KEY = "alertgap-my-place";

// Returns {fips, name, lang} or null if nothing is saved (or storage is blocked).
function loadPrefs() {
  try {
    const saved = JSON.parse(localStorage.getItem(PREFS_KEY));
    const choices = JSON.parse(localStorage.getItem("alertgap-check-preferences"));
    if (choices?.country) {
      if (choices.country !== "US" || !/^\d{5}$/.test(choices.county)) return null;
      return {fips:choices.county, name:choices.countyName || (saved?.fips === choices.county && saved.name) || choices.county,
        lang:choices.language || (saved?.fips === choices.county && saved.lang) || "English"};
    }
    return saved?.fips ? {...saved, lang:choices?.language || saved.lang} : null;
  } catch (e) {
    return null;
  }
}

// Saves the place and language, then redraws the "My place" bar.
function savePrefs(p) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
    const key = "alertgap-check-preferences", old = JSON.parse(localStorage.getItem(key) || "{}");
    const same = old.country === "US" && old.county === p.fips;
    localStorage.setItem(key, JSON.stringify({...old, country:"US", region:p.fips.slice(0,2),
      county:p.fips, countyName:p.name, city:same ? old.city : "", language:p.lang || window.AlertLocale?.language() || "English"}));
    if (p.lang) window.AlertLocale?.setLanguage(p.lang);
  } catch (e) { /* storage blocked */ }
  window.dispatchEvent(new Event("alertgap:place"));
  showMyPlace();
}

// Forgets the saved place and language.
function clearPrefs() {
  try {
    const previous = loadPrefs(), key = "alertgap-check-preferences";
    const old = JSON.parse(localStorage.getItem(key) || "{}");
    if (previous && old.country === "US" && old.county === previous.fips) {
      localStorage.setItem(key, JSON.stringify({...old, county:"", countyName:"", city:"", region:""}));
    }
    localStorage.removeItem(PREFS_KEY);
    localStorage.removeItem("alertgap-last-local-alerts-v1");
  } catch (e) { /* storage blocked */ }
  window.dispatchEvent(new Event("alertgap:place"));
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
  const label = key => esc(window.AlertLocale?.t(key) || key);
  box.innerHTML = `<span>${label("My place")} · <strong>${esc(p.name)}</strong>${p.lang ? ` · <strong>${esc(p.lang)}</strong>` : ""}</span>
    <a href="practice.html?${q}">${label("Practice alert")}</a>
    <a href="brief.html?county=${encodeURIComponent(p.fips)}">${label("Gap brief")}</a>
    <a href="translate.html?${new URLSearchParams({ county: p.fips, name: p.name, ...(p.lang ? { lang: p.lang } : {}) })}">${label("Translation library")}</a>
    <button type="button" class="link" id="forget-place">${label("Forget my place")}</button>`;
  document.getElementById("forget-place").addEventListener("click", clearPrefs);
}

document.addEventListener("DOMContentLoaded", showMyPlace);
window.addEventListener("alertgap:language", showMyPlace);
window.addEventListener("pageshow", showMyPlace);
window.addEventListener("storage", showMyPlace);
