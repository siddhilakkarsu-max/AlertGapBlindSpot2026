// My place is the county and language a person saves and it stays in this browser and is never
// sent anywhere

const PREFS_KEY = "alertgap-my-place";
const LAST_LIVE_AREA = "alertgap-last-live-area-v1";

// The last place opened in Live alerts is separate from the user's list of saved areas.
function lastLiveArea() {
  try {
    const p = JSON.parse(localStorage.getItem(LAST_LIVE_AREA));
    if (/^\d{5}$/.test(p?.county) && typeof p.name === "string" && typeof p.language === "string") {
      return {country:"US", county:p.county, name:p.name, language:p.language};
    }
  } catch { /* Private browsing can disable storage. */ }
  return null;
}
function rememberLiveArea(place) {
  if (!/^\d{5}$/.test(place?.county)) return;
  try {
    localStorage.setItem(LAST_LIVE_AREA, JSON.stringify({county:place.county, name:place.name, language:place.language}));
  } catch { /* The selection still works during this visit. */ }
}
function forgetLiveArea(fips) {
  try { if (lastLiveArea()?.county === fips) localStorage.removeItem(LAST_LIVE_AREA); } catch { /* Storage unavailable. */ }
}

// One key per county lets two tabs save different areas without overwriting each other.
const ResidentAreas = (() => {
  const prefix = "alertgap-saved-area-v1:";
  const migrated = "alertgap-saved-areas-migrated-v1";
  const temporary = new Map();
  const storedIds = new Set();
  let initialized = false;
  let areas = new Map();
  const valid = p => /^\d{5}$/.test(p?.fips) && typeof p.name === "string" && typeof p.lang === "string";
  function save(p) {
    if (!valid(p)) return;
    try {
      localStorage.setItem(prefix + p.fips, JSON.stringify(p));
      temporary.delete(p.fips);
      storedIds.add(p.fips);
    } catch { temporary.set(p.fips,p); }
    areas.set(p.fips,p);
  }
  function remove(fips) {
    try { localStorage.removeItem(prefix + fips); }
    catch { if (storedIds.has(fips) || !temporary.has(fips)) return false; }
    storedIds.delete(fips);
    temporary.delete(fips);
    areas.delete(fips);
    return true;
  }
  function read() {
    try {
      const stored = new Map();
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key?.startsWith(prefix)) continue;
        try {
          const p = JSON.parse(localStorage.getItem(key));
          if (valid(p) && key === prefix + p.fips) stored.set(p.fips,p);
        } catch { /* Skip one unreadable record. */ }
      }
      areas = new Map([...stored,...temporary]);
      storedIds.clear();
      for (const fips of stored.keys()) storedIds.add(fips);
      if (!initialized && !localStorage.getItem(migrated)) {
        const legacy = loadPrefs();
        if (legacy && !areas.has(legacy.fips)) {
          save({fips:legacy.fips, name:legacy.name || legacy.fips, lang:legacy.lang || "English"});
        }
        localStorage.setItem(migrated,"1");
      }
    } catch { /* Keep areas selected during this visit if storage is blocked. */ }
    initialized = true;
    return new Map(areas);
  }
  return {read, save, remove, temporary:fips => temporary.has(fips), storageKey:key => key?.startsWith(prefix)};
})();

// Older bookmarks and saved places can have a county code without its name.
// Older saved places can have a county code without a name
let countyNamesRequest;
// Looks up a county name from its code
async function countyDisplayName(fips) {
  if (!/^\d{5}$/.test(fips)) return "";
  if (!countyNamesRequest) {
    countyNamesRequest = fetch("data/county-names.json").then(response => {
      if (!response.ok) throw new Error("County names unavailable");
      return response.json();
    }).catch(() => { countyNamesRequest = null; return {}; });
  }
  const names = await countyNamesRequest;
  return names[fips] || "";
}

// Returns the saved place or nothing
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

// Saves the place and language and redraws the my place bar
function savePrefs(p) {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
    const key = "alertgap-check-preferences", old = JSON.parse(localStorage.getItem(key) || "{}");
    const same = old.country === "US" && old.county === p.fips;
    localStorage.setItem(key, JSON.stringify({...old, country:"US", region:p.fips.slice(0,2),
      county:p.fips, countyName:p.name, city:same ? old.city : "", language:p.lang || window.AlertLocale?.language() || "English"}));
    if (p.lang) window.AlertLocale?.setLanguage(p.lang, false);
  } catch (e) { /* storage blocked */ }
  window.dispatchEvent(new Event("alertgap:place"));
  showMyPlace();
}

// Forgets the saved place and language
function clearPrefs() {
  try {
    const previous = loadPrefs(), key = "alertgap-check-preferences";
    if (previous) {
      ResidentAreas.remove(previous.fips);
      forgetLiveArea(previous.fips);
    }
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

// The small my place bar under the header
async function showMyPlace() {
  const box = document.getElementById("my-place");
  if (!box) return;
  const p = loadPrefs();
  if (!p) { box.innerHTML = ""; box.hidden = true; return; }
  const countyName = p.name && p.name !== p.fips ? p.name : await countyDisplayName(p.fips);
  if (loadPrefs()?.fips !== p.fips) return;
  // Makes text safe to put into the page
  const esc = s => String(s).replace(/[&<>"']/g, ch =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  box.hidden = false;
  // A translated label made safe for the page
  const label = key => esc(window.AlertLocale?.t(key) || key);
  box.innerHTML = `<span>${label("Saved county")}${countyName ? ` · <strong dir="auto">${esc(countyName)}</strong>` : ""}</span>
    ${p.lang ? `<span>${label("Alert language")} · <strong dir="auto">${esc(p.lang)}</strong></span>` : ""}
    <a href="alerts.html?county=${encodeURIComponent(p.fips)}">${label("Live alerts")}</a>
    <button type="button" class="link" id="forget-place">${label("Forget my place")}</button>`;
  document.getElementById("forget-place").addEventListener("click", clearPrefs);
}

document.addEventListener("DOMContentLoaded", showMyPlace);
window.addEventListener("alertgap:language", showMyPlace);
// Refresh the saved-place labels when translations arrive after page load.
window.addEventListener("alertgap:copy", showMyPlace);
window.addEventListener("pageshow", showMyPlace);
window.addEventListener("storage", showMyPlace);
