// Main page logic that lets a resident pick a county and keeps its live warnings up to date
(() => {
  "use strict";
  // Shortcut to find a page element
  const el = id => document.getElementById(id);
  const t = AlertLocale.t;
  const counties = new Map();
  const url = new URL(location.href);
  let linkedCounty = url.searchParams.get("county");
  let place = ResidentAlerts.selection();
  // Older saved places kept the alert language next to the county
  if (place.language !== AlertLocale.language()) AlertLocale.setLanguage(place.language, false);
  // A link to a different county must never show warnings for an older place
  if (linkedCounty && place.county !== linkedCounty) place = {country:"US", language:place.language};
  let search, lookup, saving = false, editing = false, message = "";
  let feed = {}, expiryTimer;

  // Shows a status message
  function showMessage(key) {
    message = key;
    el("find-msg").textContent = t(key);
  }
  // Keeps the county in the page link in step with the choice
  function editURL(county) {
    const current = new URL(location.href);
    if (!current.searchParams.has("county")) return;
    if (county) current.searchParams.set("county",county);
    else current.searchParams.delete("county");
    history.replaceState(null,"",current);
  }
  // Shows either the county picker or the chosen county and its warnings
  function render() {
    const picked = Boolean(place.county);
    el("area-picker").hidden = picked && !editing;
    el("area-settings").hidden = !picked;
    el("change-area").hidden = editing;
    el("cancel-area").hidden = !editing || !picked;
    el("current-area").textContent = place.name || place.county || "";
    if (document.activeElement !== el("save-lang")) el("save-lang").value = place.language;
    el("place-memory").hidden = !picked;
    if (picked) {
      const saved = loadPrefs();
      el("memory-status").textContent = t(saved?.fips === place.county && saved.lang === place.language
        ? "Saved only in this browser." : "Selected for this visit.");
    }
    el("refresh-live").hidden = !picked;
    el("refresh-live").disabled = Boolean(feed.busy);
    clearTimeout(expiryTimer);
    const next = ResidentAlerts.render(place, feed.snapshot, feed.checked, feed.failed);
    if (Number.isFinite(next)) expiryTimer = setTimeout(render, Math.max(1,Math.min(2147483647,next - Date.now())));
  }
  // Downloads fresh warnings for the chosen county
  async function refresh() {
    if (!place.county || feed.busy) return;
    const current = feed;
    current.busy = true;
    render();
    try {
      const snapshot = await AlertGapLive.snapshot(current.state);
      if (current !== feed) return;
      current.snapshot = snapshot;
      current.checked = Date.now();
      current.failed = false;
    } catch { current.failed = true; }
    finally {
      current.busy = false;
      if (current === feed) render();
    }
  }
  // Starts loading warnings for the chosen county state
  function activate(force = false) {
    const state = place.county && AlertGapCounties.stateCode(place.county);
    if (feed.state !== state) feed = {state};
    render();
    if (place.county && (force || !feed.checked || feed.failed || Date.now() - feed.checked >= 60000)) refresh();
  }
  // Saves the chosen county
  function saveSelection(row) {
    linkedCounty = null;
    place = {country:"US",county:row.fips,name:row.name,language:place.language || "English"};
    saving = true;
    try { savePrefs({fips:row.fips, name:row.name, lang:place.language}); }
    finally { saving = false; }
    editURL(row.fips);
    editing = false;
    lookup?.clear();
    el("lookup-place").open = false;
    activate();
  }
  // Saves the county and moves focus to it
  function selectCounty(row) {
    saveSelection(row);
    el("current-area").focus();
  }
  // Brings back the saved county when returning to the page
  function restore() {
    if (saving || linkedCounty) return;
    place = ResidentAlerts.selection();
    editing = false;
    editURL(place.county);
    activate();
  }
  // Loads the county list for the search box with a retry button if it fails
  async function loadCounties() {
    el("retry-counties").hidden = true;
    showMessage("Loading counties…");
    try {
      const res = await fetch("data/county-names.json");
      if (!res.ok) throw Error("County list unavailable");
      const names = await res.json();
      for (const [fips,name] of Object.entries(names)) counties.set(fips,{fips,name});
      search = AlertGapCounties.attachPicker(el("search"),el("county-matches"),selectCounty,[...counties.values()],showMessage);
      lookup = AlertGapCounties.attachPlaceLookup(counties,selectCounty);
      el("search").disabled = false;
      showMessage("");
      if (linkedCounty) {
        const row = counties.get(linkedCounty);
        if (row) saveSelection(row);
        else {
          linkedCounty = null;
          editURL(null);
          showMessage("This county link is unknown. Choose a county below.");
        }
      } else if (place.county && counties.has(place.county) && place.name !== counties.get(place.county).name) {
        saveSelection(counties.get(place.county));
      }
      render();
    } catch {
      showMessage("The county list could not load.");
      el("retry-counties").hidden = false;
    }
  }
  el("retry-counties").onclick = loadCounties;
  el("change-area").onclick = () => {
    editing = true;
    search?.clear();
    render();
    if (!el("search").disabled) el("search").focus();
    else if (!el("retry-counties").hidden) el("retry-counties").focus();
  };
  el("cancel-area").onclick = () => {
    editing = false;
    search?.clear();
    lookup?.clear();
    el("lookup-place").open = false;
    render();
    el("change-area").focus();
  };
  el("forget-place").onclick = () => {
    saving = true;
    try { clearPrefs(); } finally { saving = false; }
    linkedCounty = null;
    place = {country:"US", language:place.language};
    editURL(null);
    editing = false;
    search?.clear(); lookup?.clear();
    activate();
    el("search").focus();
  };
  el("save-lang").addEventListener("change", () => {
    const input = el("save-lang");
    const language = input.value.trim();
    if (!language || !place.county) { input.value = place.language; return; }
    saving = true;
    try {
      AlertLocale.setLanguage(language);
      place.language = AlertLocale.language();
      savePrefs({fips:place.county, name:place.name, lang:place.language});
    } finally { saving = false; }
    input.value = place.language;
    render();
  });
  el("save-lang").addEventListener("keydown", event => { if (event.key === "Enter") el("save-lang").blur(); });
  const languages = ["English","Spanish","Ilocano","French","Arabic","Chinese (Simplified)","Chinese (Traditional)",
    "German","Haitian Creole","Hindi","Hmong","Italian","Japanese","Korean","Navajo","Portuguese","Russian","Somali","Tagalog","Vietnamese"];
  el("warning-languages").replaceChildren(...languages.map(name => new Option(name)));

  el("refresh-live").onclick = refresh;
  window.addEventListener("alertgap:language", () => {
    if (saving) return;
    place.language = AlertLocale.language();
    el("save-lang").value = place.language;
    showMessage(message);
    render();
  });
  window.addEventListener("alertgap:place",restore);
  window.addEventListener("storage", event => {
    if (event.key === null || ["alertgap-check-preferences","alertgap-my-place"].includes(event.key)) restore();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) restore(); });
  window.addEventListener("online", refresh);
  window.addEventListener("offline", () => { feed = {...feed,busy:false,failed:true}; render(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) activate(); });
  setInterval(() => { if (!document.hidden) refresh(); },60000);
  activate();
  loadCounties();
})();
