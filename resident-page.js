// Main page logic that lets a resident pick a county and keeps its live warnings up to date
(() => {
  "use strict";
  // Shortcut to find a page element
  const el = id => document.getElementById(id);
  const t = AlertLocale.t;
  const counties = new Map();
  const drafts = new Map();
  const feeds = new Map();
  let areas = ResidentAreas.read();
  let linkedCounty = new URL(location.href).searchParams.get("county");
  // Another page may have changed the language since the last visit to this county.
  function currentPlace() {
    const area = lastLiveArea() || ResidentAlerts.selection();
    area.language = AlertLocale.language();
    return area;
  }
  let place = currentPlace();
  let search, lookup, editing = false, changing = false, dirty = false, message = "", saveError = "";
  let expiryTimer;
  const languagePicker = ResidentLanguagePicker.attach(language => {
    if (!place.county) return;
    setAlertLanguage(language,true);
    rememberLiveArea(place);
    rememberDraft();
    render();
  });

  // Only an explicit choice should write the shared setting. Restores and previews stay local.
  function setAlertLanguage(language, persist = false) {
    if (navigator.userActivation?.isActive) ResidentAlerts.prepare(language);
    changing = true;
    try {
      AlertLocale.setLanguage(language, persist);
      place.language = AlertLocale.language();
      showMessage(message);
    } finally { changing = false; }
  }
  function rememberDraft() {
    const saved = areas.get(place.county);
    dirty = !saved || saved.lang !== place.language;
    if (dirty) drafts.set(place.county,place.language);
    else drafts.delete(place.county);
    saveError = "";
  }
  function saveActivePreference(area) {
    changing = true;
    try { savePrefs(area); }
    finally { changing = false; }
  }
  // Shows a status message
  function showMessage(key) {
    message = key;
    el("find-msg").textContent = t(key);
  }
  // Keeps the county in the page link in step with the choice
  function editURL(county) {
    const url = new URL(location.href);
    if (!url.searchParams.has("county")) return;
    if (county) url.searchParams.set("county",county);
    else url.searchParams.delete("county");
    history.replaceState(null,"",url);
  }
  function feedFor(county) {
    const state = county && AlertGapCounties.stateCode(county);
    return state && feeds.get(state);
  }
  // Reuse the buttons so live updates never steal keyboard focus.
  function renderAreas() {
    const list = el("saved-area-list");
    const existing = new Map(Array.from(list.children, li => [li.firstChild.dataset.county,li]));
    let position = 0, next = Infinity;
    for (const area of [...areas.values()].sort((a,b) => a.name.localeCompare(b.name))) {
      let item = existing.get(area.fips);
      if (!item) {
        item = document.createElement("li");
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.county = area.fips;
        const name = document.createElement("strong");
        name.dir = "auto";
        button.append(name,document.createElement("small"));
        item.append(button);
      }
      existing.delete(area.fips);
      if (list.children[position] !== item) list.insertBefore(item,list.children[position] || null);
      position++;
      const button = item.firstChild;
      if (area.fips === place.county) button.setAttribute("aria-current","true");
      else button.removeAttribute("aria-current");
      const name = counties.get(area.fips)?.name || area.name;
      if (button.firstChild.textContent !== name) button.firstChild.textContent = name;
      const feed = feedFor(area.fips);
      let key = "Checking alerts…", count = 0;
      if (feed?.failed) key = "Alerts unavailable";
      else if (feed?.checked && Date.now() - feed.checked < 60000) {
        const active = (feed.snapshot.get(area.fips) || []).filter(alert => AlertGapLive.active(alert));
        count = AlertGapLive.group(active).length;
        next = Math.min(next,AlertGapLive.nextExpiry(active));
        key = "Active alerts: {count}";
      }
      const detail = area.lang + " · " + t(key,{count:new Intl.NumberFormat(AlertLocale.code()).format(count)});
      if (button.lastChild.textContent !== detail) button.lastChild.textContent = detail;
    }
    for (const item of existing.values()) item.remove();
    el("no-saved-areas").hidden = Boolean(areas.size);
    el("jump-to-saved").hidden = !areas.size;
    return next;
  }
  // Shows either the county picker or the chosen county and its warnings
  function render() {
    const picked = Boolean(place.county);
    const saved = areas.get(place.county);
    el("area-picker").hidden = picked && !editing;
    el("area-settings").hidden = !picked || editing;
    el("result").hidden = editing;
    el("resident-update").hidden = editing;
    el("change-area").hidden = editing;
    el("cancel-area").hidden = !editing || !picked;
    el("current-area").textContent = place.name || place.county || "";
    languagePicker.setValue(place.language,place.county);
    window.ResidentNotifications?.setArea(place.county, place.name, place.language);
    el("place-memory").hidden = !picked || editing;
    const last = lastLiveArea();
    let status = last?.county === place.county && last?.language === place.language
      ? "This area will open next time." : "Selected for this visit.";
    if (saved) status = saved.lang !== place.language ? "Changes are unsaved." :
      ResidentAreas.temporary(saved.fips) ? "Saved for this visit only." : "Saved only in this browser.";
    const note = t(saveError || status);
    if (el("memory-status").textContent !== note) el("memory-status").textContent = note;
    el("forget-place").hidden = !saved && last?.county !== place.county;
    el("forget-place").textContent = t(saved ? "Remove saved area" : "Forget this area");
    const feed = feedFor(place.county);
    el("refresh-live").hidden = !picked;
    el("refresh-live").disabled = Boolean(feed?.busy);
    const currentExpiry = ResidentAlerts.render(place,feed?.snapshot,feed?.checked,feed?.failed);
    const next = Math.min(currentExpiry,renderAreas());
    clearTimeout(expiryTimer);
    if (Number.isFinite(next)) expiryTimer = setTimeout(render,Math.max(1,Math.min(2147483647,next - Date.now())));
  }
  // Downloads fresh warnings for the chosen county
  async function refreshState(state) {
    const feed = feeds.get(state) || {};
    if (!state || feed.busy) return;
    feeds.set(state,feed);
    feed.busy = true;
    render();
    try {
      feed.snapshot = await AlertGapLive.snapshot(state);
      feed.checked = Date.now();
      feed.failed = false;
    } catch { feed.failed = true; }
    finally {
      feed.busy = false;
      if (feeds.get(state) === feed) render();
    }
  }
  // Fetch once per state even when several saved counties share it.
  // Starts loading warnings for the chosen county state
  function activate(force = false) {
    const states = new Set([...areas.keys(),place.county].filter(Boolean).map(AlertGapCounties.stateCode));
    for (const state of feeds.keys()) if (!states.has(state)) feeds.delete(state);
    render();
    for (const state of states) {
      const feed = feeds.get(state);
      if (force || !feed?.checked || feed.failed || Date.now() - feed.checked >= 60000) refreshState(state);
    }
  }
  // Saves the chosen county
  function openCounty(row, remember = false) {
    linkedCounty = null;
    const saved = areas.get(row.fips);
    // A reload of the current area's link keeps the language chosen in the header.
    const samePreview = !remember && row.fips === place.county;
    const language = samePreview ? place.language : drafts.get(row.fips) || saved?.lang || place.language || "English";
    place = {country:"US",county:row.fips,name:counties.get(row.fips)?.name || row.name,language};
    if (remember && saved) saveActivePreference({...saved,lang:language});
    setAlertLanguage(language,remember);
    if (remember) rememberLiveArea(place);
    rememberDraft();
    editURL(row.fips);
    editing = false;
    lookup?.clear();
    el("lookup-place").open = false;
    activate();
  }
  // Saves the county and moves focus to it
  function selectCounty(row) {
    openCounty(row,true);
    el("current-area").focus();
  }
  // Brings back the saved county when returning to the page
  function restore(keepCurrent = false) {
    if (changing || linkedCounty) return;
    const hadSavedArea = areas.has(place.county);
    areas = ResidentAreas.read();
    const typingLanguage = document.activeElement === el("save-lang") && el("save-lang").value !== place.language;
    if (!dirty && !editing && !typingLanguage && !ResidentAreas.temporary(place.county)) {
      const shared = currentPlace();
      const currentSaved = areas.get(place.county);
      if (!keepCurrent || !place.county || (hadSavedArea && !currentSaved)) place = shared;
      else if (shared.county === place.county) place = shared;
      else if (currentSaved) place.language = currentSaved.lang;
      const row = counties.get(place.county);
      if (row) place.name = row.name;
      editURL(place.county);
    }
    setAlertLanguage(place.language);
    activate();
  }
  // Loads the county list for the search box with a retry button if it fails
  async function loadCounties() {
    el("retry-counties").hidden = true;
    showMessage("Loading counties…");
    try {
      const res = await fetch("data/county-names.json");
      if (!res.ok) throw Error("County list unavailable");
      for (const [fips,name] of Object.entries(await res.json())) counties.set(fips,{fips,name});
      search = AlertGapCounties.attachPicker(el("search"),el("county-matches"),selectCounty,[...counties.values()],showMessage);
      lookup = AlertGapCounties.attachPlaceLookup(counties,selectCounty);
      el("search").disabled = false;
      showMessage("");
      if (linkedCounty) {
        const row = counties.get(linkedCounty);
        if (row) openCounty(row);
        else {
          linkedCounty = null;
          editURL(null);
          showMessage("This county link is unknown. Choose a county below.");
        }
      } else if (counties.has(place.county)) {
        place.name = counties.get(place.county).name;
      }
      render();
    } catch {
      showMessage("The county list could not load.");
      el("retry-counties").hidden = false;
    }
  }

  el("save-area").onclick = () => {
    if (!place.county) return;
    const area = {fips:place.county,name:place.name || place.county,lang:place.language};
    ResidentAreas.save(area);
    areas = ResidentAreas.read();
    saveActivePreference(area);
    rememberLiveArea(place);
    rememberDraft();
    activate();
  };
  el("saved-area-list").onclick = event => {
    const button = event.target.closest("button[data-county]");
    const saved = button && areas.get(button.dataset.county);
    if (saved) selectCounty(saved);
  };
  el("retry-counties").onclick = loadCounties;
  el("change-area").onclick = el("add-area").onclick = () => {
    editing = Boolean(place.county);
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
    const fips = place.county;
    if (!ResidentAreas.remove(fips)) {
      saveError = "Could not remove this area. Try again.";
      render();
      return;
    }
    drafts.delete(fips);
    forgetLiveArea(fips);
    areas = ResidentAreas.read();
    changing = true;
    try { if (loadPrefs()?.fips === fips) clearPrefs(); }
    finally { changing = false; }
    search?.clear();
    lookup?.clear();
    const remaining = areas.values().next().value;
    if (remaining) { selectCounty(remaining); return; }
    linkedCounty = null;
    dirty = false;
    saveError = "";
    place = {country:"US",language:place.language};
    editURL(null);
    editing = false;
    activate();
    el("search").focus();
  };
  el("refresh-live").onclick = () => refreshState(place.county && AlertGapCounties.stateCode(place.county));
  window.addEventListener("alertgap:language", event => {
    if (changing) return;
    // The locale module also dispatches this event when another tab writes its settings.
    if (event.detail?.source === "restore") {
      // Let restore keep a draft or a partially typed language in this tab.
      restore(true);
      return;
    }
    if (place.language !== AlertLocale.language()) {
      place.language = AlertLocale.language();
      if (place.county) {
        rememberDraft();
        rememberLiveArea(place);
      }
      if (navigator.userActivation?.isActive) ResidentAlerts.prepare(place.language);
    }
    showMessage(message);
    render();
  });
  // Reuse the current feed and cards when delayed interface labels arrive.
  window.addEventListener("alertgap:copy", () => {
    showMessage(message);
    render();
  });
  window.addEventListener("alertgap:place",() => restore());
  window.addEventListener("storage", event => {
    if (event.key === null || ResidentAreas.storageKey(event.key) ||
        ["alertgap-check-preferences","alertgap-my-place","alertgap-interface-language"].includes(event.key)) restore(true);
  });
  window.addEventListener("pageshow", event => { if (event.persisted) restore(); });
  window.addEventListener("online",() => activate(true));
  window.addEventListener("offline",() => {
    for (const [state,feed] of feeds) feeds.set(state,{...feed,busy:false,failed:true});
    render();
  });
  document.addEventListener("visibilitychange",() => { if (!document.hidden) activate(); });
  setInterval(() => { if (!document.hidden) activate(true); },60000);
  // Older saved places kept the alert language next to the county
  setAlertLanguage(place.language);
  // A link to a different county must never show warnings for an older place
  if (linkedCounty && place.county !== linkedCounty) place = {country:"US",language:place.language};
  activate();
  loadCounties();
})();
