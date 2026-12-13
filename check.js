// The check a translation page where someone picks a place and a language and compares a warning
// to the English and saves a check or a problem report in this browser
(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const reviews = window.AlertGapReviews;
  const locale = window.AlertLocale;
  const t = locale.t;
  let ranked = [], reviewKind = "", settingLanguage = false;
  const catalog = window.AlertTemplates;
  const params = new URLSearchParams(location.search);
  const prefKey = "alertgap-check-preferences";
  // Only interface keys are translated. Names and places are filled in on this device.
  function setLabel(node, key, values = {}) {
    node.dataset.i18n = key;
    node.dataset.i18nVars = JSON.stringify(values);
    node.textContent = t(key, values);
  }
  // Simple form of a text for comparing
  const same = value => value.trim().normalize("NFKC").toLowerCase();
  let area, usTemplates, loadingUS, retryType, usFailed = false;
  let localEvidence = {}, shared = [], sharedOffline = false, wordingOffline = false;
  let locationChoice, displayPlace, language, selected, shown;
  const canada = window.AlertGapCanada;
  const world = window.AlertGapWorld;
  // Where the warning wording comes from for each country
  const providerFor = country => country === "US" ? catalog : country === "CA" ? canada : world;
  // The wording source for the chosen country
  const provider = () => providerFor(locationChoice.country);
  // Reads the saved place and language choices or nothing if there are none
  const optionalRead = () => {
    try { return JSON.parse(localStorage.getItem(prefKey)) || {}; } catch { return {}; }
  };
  // Saves the place and language and warning so the page reopens on them
  function saveChoices(choices, template, languageOnly) {
    const saved = {...choices, language: locale.language(), template: template || ""};
    // The shared language is already saved. A background checker must not overwrite another tab's county.
    if (!languageOnly) try {
      localStorage.setItem(prefKey, JSON.stringify({...saved, countyName:choices.county ? area.search.resolve()?.name || "" : ""}));
    } catch { $("setup-status").textContent = t("Your choices could not be saved on this device."); }
    // A link can set the first values but later choices win after a reload
    if (location.search) {
      const url = new URL(location.href);
      for (const [key, value] of Object.entries(saved)) {
        const param = key === "language" ? "lang" : key;
        if (value) url.searchParams.set(param, value);
        else url.searchParams.delete(param);
      }
      history.replaceState(null, "", url);
    }
  }
  // Fetches a data file or fails with a clear error
  async function json(path) {
    const res = await fetch(path);
    if (!res.ok) throw Error("Could not load " + path);
    return res.json();
  }
  // Suggests languages for the chosen county with locally named ones first
  function suggestLanguages() {
    const place = area.country() === "US" ? area.search.resolve() : null;
    const named = (localEvidence[place?.fips] || []).map(row => row.language);
    const countyGroups = place ? place.documented.groups.concat(place.possible.groups)
      .filter(([, count]) => count > 0).sort((a,b) => b[1] - a[1]) : [];
    const examples = [...new Set(countyGroups.flatMap(([code]) => AlertGapCounties.examples[code] || []))];
    const choices = [...new Set([...named, ...examples, ...locale.languages.map(l => l.name),
      ...providerFor(area.country()).languages, ...catalog.languages])];
    $("languages").replaceChildren(...choices.map(l => new Option(l)));
    setLabel($("suggestions"), named.length ? "Local language example: {languages}." : "Enter your language.", {languages:named.join(", ")});
  }
  // Hides the warnings until a usable place and language are chosen
  function hideWarnings() {
    setWarningDrawer(false);
    $("saved-settings").hidden = true;
    $("workspace").hidden = true;
  }
  // The name of a warning in the site language such as fire warning
  function warningLabel(node, type) {
    // Update just the label when copy arrives so the selection and keyboard focus stay in place.
    setLabel(node, type.slice(0, 1) + type.slice(1).toLowerCase());
  }
  // Fills the pick a warning panel with one button per warning and marks the current one
  function renderChoices() {
    $("warning-list").replaceChildren(...ranked.map(({template}) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.type = template.type;
      const label = document.createElement("span");
      warningLabel(label, template.type);
      button.append(label);
      const active = template === selected;
      button.setAttribute("aria-pressed", String(active));
      if (active) {
        const mark = document.createElement("span");
        mark.className = "selected-mark";
        mark.setAttribute("aria-hidden", "true");
        mark.textContent = "✓";
        button.append(mark);
      }
      return button;
    }));
    setLabel($("rank-note"), ranked.some(r => r.hazard) ? "Warnings linked to higher local risk appear first." : "Choose any warning below.");
  }
  // Opens or closes the pick a warning panel and moves keyboard focus
  function setWarningDrawer(open, returnFocus) {
    const panel = $("template-panel");
    const reader = $("comparison").parentElement;
    $("workspace").toggleAttribute("data-drawer-open", open);
    $("warning-toggle").setAttribute("aria-expanded", String(open));
    reader.inert = open;
    panel.inert = !open;
    if (open) {
      panel.removeAttribute("aria-hidden");
      panel.scrollTop = 0;
      $("pick-title").focus({preventScroll:true});
    } else {
      if (returnFocus) returnFocus.focus({preventScroll:true});
      panel.setAttribute("aria-hidden", "true");
    }
  }
  // The alert language chosen on this page which is separate from the site language
  // This now holds the shared choice for the currently displayed warning.
  function displayLanguage() {
    return language;
  }
  // Reads the place and language fields and shows the warnings if they are usable
  function applySettings(type, editingArea = false) {
    const country = area.country();
    const isUS = country === "US";
    const supported = Boolean(country);
    $("shared-load-note").hidden = !isUS || !sharedOffline;
    $("wording-load-note").hidden = !isUS || !wordingOffline;
    const value = $("language").value.trim();
    settingLanguage = true;
    try { if (value) locale.setLanguage(value); } finally { settingLanguage = false; }
    $("setup-status").textContent = "";
    $("retry").hidden = true;
    document.querySelectorAll("[data-sources-for]").forEach(row => { row.hidden = row.dataset.sourcesFor !== country; });
    $("template-source").parentElement.hidden = !supported;
    setLabel($("template-source"), isUS ? "FCC warning templates" : country === "CA" ? "Canadian warning examples" : "IFRC preparedness guidance");
    if (supported) {
      const sources = providerFor(country);
      const currentType = locationChoice?.country === country && selected ? selected.type :
        (isUS ? "Fire Warning" : sources.templates[0].type);
      $("template-source").href = sources.source(currentType).url;
    }
    $("translation-source-row").hidden = true;
    if (isUS && !usTemplates) {
      hideWarnings();
      $("setup-status").textContent = t(usFailed ? "Could not load the checker." : "Loading counties…");
      $("retry").hidden = !usFailed;
      if (!usFailed) loadUS(type);
      return false;
    }
    const place = isUS ? area.search.resolve() : null;
    const choices = {country, region: area.region(), county: place?.fips || "", city: area.city()};
    suggestLanguages();
    if (!supported || !value || (isUS && $("county").value.trim() && !place)) {
      hideWarnings();
      // A search that is still being typed does not replace the last good place
      return false;
    }
    if (place && !editingArea) $("county").value = area.search.label(place);
    const samePlace = locationChoice && Object.keys(choices).every(key => choices[key] === locationChoice[key]);
    if (samePlace && language === locale.language() && !$("workspace").hidden && !type) {
      if (shown) displayWording();
      return true;
    }
    const sameCatalogAndRisk = locationChoice?.country === country && locationChoice.county === choices.county;
    const keepType = type || (sameCatalogAndRisk ? selected?.type : null);
    const switchingLanguage = samePlace && language !== locale.language();
    const keepOriginalOpen = switchingLanguage && $("english-disclosure").open;
    const keepDrawerOpen = switchingLanguage && $("workspace").hasAttribute("data-drawer-open");
    locationChoice = choices;
    language = locale.language();
    displayPlace = area.placeName();
    $("language").value = language;
    $("area-summary").textContent = displayPlace + " · " + displayLanguage();
    $("saved-settings").hidden = false;
    $("setup-status").textContent = "";
    const templates = isUS ? usTemplates : provider().templates;
    ranked = provider().ranks(place, templates);
    selected = templates.find(item => item.type === keepType) || ranked[0].template;
    setWarningDrawer(false);
    $("workspace").hidden = false;
    renderChoices();
    showTemplate(switchingLanguage);
    if (keepOriginalOpen) $("english-disclosure").open = true;
    if (keepDrawerOpen) setWarningDrawer(true);
    return true;
  }
  // Finds which wording to show from the shared library or this browser or the official text or an
  // AI draft
  function resolveWording(template) {
    const name = catalog.canonicalLanguage(language);
    const reference = locationChoice.country !== "US" ? provider().translation(template.type, name) : ["english", "en"].includes(same(name)) ?
      {kind: "official", text: template.english, version: "FCC DA 25-12", source: catalog.source(template.type).agency,
        url: catalog.source(template.type).url} : catalog.translation(template.type, name);
    const keyParts = [template.type, reference?.version, same(name)];
    if (locationChoice.country !== "US") keyParts.unshift(locationChoice.country);
    const key = reference && JSON.stringify(keyParts);
    if (reference?.kind === "official" || reference?.kind === "example") return {reference, key};
    // True for records about this country and warning and language
    const matches = r => (r.country || "US") === locationChoice.country && r.type === template.type &&
      r.english === template.english && same(catalog.canonicalLanguage(r.language)) === same(name) &&
      !placeholderProblems(template.english, r.translation).length;
    const requested = params.get("record");
    const published = shared.find(r => matches(r) && reviews.status(r) === "approved");
    if (published && !requested) return sharedWording(published);
    let localRecords;
    try { localRecords = reviews.list(); }
    catch (error) {
      if (published) return sharedWording(published);
      if (reference) return {reference, key};
      throw error;
    }
    const available = localRecords.filter(r => matches(r) &&
      (!r.seedKey || (r.seedKey === key && r.seedText === reference?.text)));
    available.sort((a,b) => Number(reviews.status(b) === "approved") - Number(reviews.status(a) === "approved")
      || Number(String(b.id) === requested) - Number(String(a.id) === requested)
      || Number(reviews.status(a) === "flagged") - Number(reviews.status(b) === "flagged") || b.id - a.id);
    if (published && (!available.length || reviews.status(available[0]) !== "approved")) return sharedWording(published);
    if (available.length) return {record: available[0]};
    if (reference?.kind === "draft") {
      try {
        return {record: reviews.ensureDraft({key, country: locationChoice.country,
          templateVersion: template.version, type: template.type, language: name,
          english: template.english, translation: reference.text, submitter: "AI draft (needs speaker review)", sourceUrl: reference.url})};
      } catch {
        // Keeps the bundled draft readable when the device cannot save a copy
        return {reference, key};
      }
    }
    return null;
  }
  // Wraps an approved shared translation in the shape the page shows
  function sharedWording(record) {
    return {key: JSON.stringify(["shared", record.id, record.version, record.reviewCode || ""]),
      reference: {kind:"shared", text:record.translation, version:record.version, url:record.githubUrl, id:record.id}};
  }
  // Lists earlier checks and reports for the translation on screen
  function showFeedback() {
    const record = shown.record;
    const entries = record ? record.feedback.filter(e => e.version === record.version)
      : reviews.referenceFeedback(shown.key, shown.reference.text);
    const list = $("feedback");
    $("feedback-details").hidden = !entries.length;
    list.replaceChildren();
    for (const event of entries) {
      const li = document.createElement("li");
      const subject = event.phrase ? "“" + event.phrase + "”" : t("Whole message");
      li.textContent = [event.kind === "flag" ? t("Problem reported") : t("Meaning confirmed"), subject,
        event.city || event.county, event.reason, event.correction && t("Suggested wording: {text}", {text: event.correction})].filter(Boolean).join(" · ");
      if (event.kind === "flag") li.append(reportActions(event));
      list.append(li);
    }
  }
  // Buttons under a saved report to download it or send it to the team as a GitHub issue
  function reportActions(event) {
    const actions = document.createElement("div");
    actions.className = "actions feedback-actions";
    const report = {
      purpose: "Demo only · translation feedback", template: selected.type,
      source: provider().source(selected.type).url, country: event.country || "US", region: event.region || "",
      county: event.county, city: event.city || "", language,
      version: shown.record?.version || shown.reference.version,
      translationId: shown.record?.id || shown.key,
      original: selected.english, wording: event.rendered, checkedPart: event.phrase || "Whole message",
      problem: event.reason, suggestion: event.correction, reviewedAt: event.at
    };
    const download = document.createElement("button");
    download.type = "button";
    download.className = "secondary";
    download.textContent = t("Download report");
    download.addEventListener("click", () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(report, null, 2)], {type:"application/json"}));
      const a = document.createElement("a");
      a.href = url; a.download = "alertgap-translation-report.json"; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    actions.append(download);
    const share = document.createElement("a");
    const issue = new URL("https://github.com/siddhilakkarsu-max/AlertGapBlindSpot2026/issues/new");
    issue.searchParams.set("title", "Translation review · " + language + " · " + selected.type);
    issue.searchParams.set("body", [report.purpose, report.source, [report.city, report.county, report.region, report.country].filter(Boolean).join(", "), "Version: " + report.version,
      "Translation ID: " + report.translationId, "Displayed wording: " + report.wording, "Part checked: " + report.checkedPart,
      "Problem: " + report.problem, "Suggested correction: " + (report.suggestion || "—")].join("\n\n"));
    share.href = issue.href.length < 7000 ? issue.href : "https://github.com/siddhilakkarsu-max/AlertGapBlindSpot2026/issues/new";
    share.textContent = t(issue.href.length < 7000 ? "Review report on GitHub before sending" : "Open GitHub to attach your report");
    share.target = "_blank"; share.rel = "noopener noreferrer";
    actions.append(share);
    return actions;
  }
  // Shows the chosen translation with its source and status and the review buttons
  function displayWording() {
    const record = shown?.record;
    const reference = shown?.reference;
    const sourceLink = $("translation-source");
    $("translation-source-row").hidden = true;
    $("review-panel").hidden = false;
    $("report").disabled = $("match").disabled = !shown;
    if (!shown) {
      $("feedback").replaceChildren();
      $("feedback-details").hidden = true;
    }
    setLabel($("library-link"), shown ? "Open translation library" : "Submit a translation");
    const status = document.createElement("span");
    if (record) {
      $("library-link").href = libraryLink(record.language) + "#translation-" + record.id;
      const state = reviews.status(record);
      const label = state === "approved" ? "Community-reviewed translation" : state === "flagged" ?
        "Reported problem — needs review" : "Draft — needs review";
      setLabel(status, label);
      if (record.sourceUrl) { sourceLink.href = record.sourceUrl; $("translation-source-row").hidden = false; }
    } else if (reference) {
      setLabel(status, reference.kind === "shared" ? "Community-reviewed translation" : reference.kind === "draft" ? "Draft — needs review" :
        reference.kind === "example" ? "AlertGap example" : locationChoice.country === "CA" ? "Government wording" : "Official translation");
      if (reference.id) $("library-link").href = libraryLink(language) + "#translation-" + reference.id;
      sourceLink.href = reference.url;
      $("translation-source-row").hidden = false;
    } else setLabel(status, "No translation yet.");
    $("translation-status").replaceChildren(status);
    if (record?.seedKey && record.version === 1) {
      const draft = document.createElement("span");
      setLabel(draft, "AI draft");
      $("translation-status").append(" · ", draft);
    }
    if (record?.dialect) $("translation-status").append(" · ", record.dialect);
    const text = record?.translation || reference?.text;
    $("translated-text").textContent = text ? provider().render(text, displayPlace) : "";
    if (!text) $("english-disclosure").open = true;
    $("translated-text").lang = locale.languageCode(catalog.canonicalLanguage(language)) || "und";
    if (shown) {
      try { showFeedback(); }
      catch { $("feedback").replaceChildren(); $("review-status").textContent = t("Saved feedback is unavailable in this browser."); }
    }
  }
  // Link to the translation library for this place and language and warning
  function libraryLink(lang) {
    return "translate.html?" + new URLSearchParams({...locationChoice, name: displayPlace, lang, template: selected.type});
  }
  // Shows the chosen warning and remembers it
  function showTemplate(languageOnly = false) {
    if (!selected) return;
    saveChoices(locationChoice, selected.type, languageOnly);
    const source = provider().source(selected.type);
    $("template-source").href = source.url;
    $("comparison").hidden = false;
    warningLabel($("example-title"), selected.type);
    $("english-disclosure").open = false;
    $("original-text").textContent = provider().render(selected.english, displayPlace);
    $("language-title").textContent = displayLanguage();
    resetReview();
    refreshWording();
  }
  function refreshWording() {
    if (!selected || $("workspace").hidden || reviewKind) return;
    $("library-link").href = libraryLink(catalog.canonicalLanguage(language));
    try {
      shown = resolveWording(selected);
      displayWording();
    } catch (error) {
      shown = null;
      displayWording();
      $("translation-status").textContent = t("Could not open the review data.") + " " + t(error.message);
    }
  }
  // Closes the review form
  function closeReview() {
    reviewKind = "";
    $("review-form").hidden = true;
    $("match").setAttribute("aria-expanded", "false");
    $("report").setAttribute("aria-expanded", "false");
    $("explanation").open = false;
    // Resume a deferred cross-tab change once the original report has finished saving.
    if (language !== locale.language()) queueMicrotask(syncLanguage);
  }
  // Opens the review form to approve or to report a problem
  function openReview(kind) {
    reviewKind = kind;
    $("review-form").hidden = false;
    $("match").setAttribute("aria-expanded", String(kind === "approve"));
    $("report").setAttribute("aria-expanded", String(kind === "flag"));
    $("issue").hidden = kind !== "flag";
    setLabel($("save-report"), kind === "flag" ? "Save report" : "Save check");
    $(kind === "approve" ? "save-report" : ($("phrase").value ? "correction" : "phrase")).focus();
  }
  // Clears and closes the review form
  function resetReview() {
    $("review-form").reset();
    $("review-status").textContent = "";
    $("feedback-details").open = false;
    closeReview();
  }
  // Saves a check or a report after checking the form
  function mark(kind) {
    if (!shown || !$("review-form").reportValidity()) return;
    const phrase = $("phrase").value.trim();
    if (phrase && !$("translated-text").textContent.includes(phrase)) {
      $("review-status").textContent = t("Copy the exact words from the translation.");
      $("phrase").focus();
      return;
    }
    const data = {...locationChoice, kind, phrase, anonymous: true, county: locationChoice.county ? area.search.resolve()?.name : "",
      rendered: $("translated-text").textContent,
      reason: kind === "flag" ? $("reason").value : "", correction: kind === "flag" ? $("correction").value : ""};
    try {
      if (shown.record) {
        shown.record = reviews.review({...data, id: shown.record.id, version: shown.record.version});
      } else {
        reviews.reviewReference({...data, key: shown.key, english: selected.english, translation: shown.reference.text,
          type: selected.type, language, source: shown.reference.kind, templateVersion: shown.reference.version});
      }
      resetReview();
      displayWording();
      $("feedback-details").open = true;
      $("review-status").textContent = t("Saved on this device.");
    } catch (error) { $("review-status").textContent = t(error.message); }
  }
  $("review-form").addEventListener("submit", event => {
    event.preventDefault();
    if (reviewKind) mark(reviewKind);
  });
  $("match").addEventListener("click", () => openReview("approve"));
  $("report").addEventListener("click", () => openReview("flag"));
  $("cancel-review").addEventListener("click", () => { const trigger = reviewKind === "flag" ? "report" : "match"; resetReview(); refreshWording(); $(trigger).focus(); });
  window.addEventListener("storage", event => {
    if (event.key === "alertgap-translations" || event.key === "alertgap-reference-feedback" || event.key === null) refreshWording();
  });
  window.addEventListener("pageshow", event => { if (event.persisted) refreshWording(); });
  document.addEventListener("selectionchange", () => {
    const selection = window.getSelection();
    if (selection?.isCollapsed || !$("translated-text").contains(selection?.anchorNode) ||
      !$("translated-text").contains(selection?.focusNode)) return;
    const phrase = selection.toString().trim();
    if (phrase) $("phrase").value = phrase;
  });
  $("lookup").addEventListener("alertgap:area-input", () => {
    applySettings(undefined, true);
  });
  $("lookup").addEventListener("alertgap:area-change", () => applySettings());
  $("warning-list").addEventListener("click", event => {
    const btn = event.target.closest("button[data-type]");
    if (!btn) return;
    if (selected.type !== btn.dataset.type) {
      selected = ranked.find(row => row.template.type === btn.dataset.type).template;
      renderChoices();
      showTemplate();
    }
    setWarningDrawer(false, $("example-title"));
  });
  $("warning-toggle").addEventListener("click", () => setWarningDrawer(true));
  $("close-warnings").addEventListener("click", () => setWarningDrawer(false, $("warning-toggle")));
  $("template-panel").addEventListener("keydown", event => {
    if (event.key === "Escape") {
      event.preventDefault();
      setWarningDrawer(false, $("warning-toggle"));
    }
  });
  $("language").addEventListener("change", () => applySettings());
  function syncLanguage() {
    $("language").value = locale.language();
    if (area) applySettings();
  }
  window.addEventListener("alertgap:language", event => {
    if (settingLanguage) return;
    // A different tab must not discard a report or attach it to another translation.
    if (event.detail?.source === "restore" && reviewKind) return;
    syncLanguage();
  });
  $("lookup").addEventListener("submit", event => {
    event.preventDefault();
    if (applySettings()) $("example-title").focus();
    else if (!$("setup-status").textContent && area.country())
      $("setup-status").textContent = t("Check the area and language.");
  });
  // Loads the United States data the first time it is needed
  async function loadUS(type) {
    if (loadingUS) return;
    loadingUS = true;
    retryType = type;
    let sharedUnavailable = false;
    try {
      const [data, info, local, published, officialReady] = await Promise.all([json("data/counties.json"), json("data/fcc_templates.json"),
        json("data/local_evidence.json").catch(() => ({counties:{}})), loadShared(() => { sharedUnavailable = true; }),
        catalog.load().then(() => true, () => false)]);
      sharedOffline = sharedUnavailable;
      wordingOffline = !officialReady;
      shared = published;
      usTemplates = info.templates;
      localEvidence = local.counties;
      area.setCounties(data.counties);
    } catch {
      usFailed = true;
      usTemplates = null;
    } finally {
      loadingUS = false;
    }
    if (area.country() === "US") applySettings(type);
  }
  $("retry").addEventListener("click", event => {
    event.preventDefault();
    usFailed = false;
    applySettings(retryType);
  });
  const saved = optionalRead();
  const linkedCounty = params.get("county");
  const initial = {...saved};
  if (!initial.country && initial.county) initial.country = "US";
  if (params.has("country") || linkedCounty) {
    const country = params.get("country") || "US";
    if (country !== (saved.country || "US") || (linkedCounty && linkedCounty !== saved.county)) {
      Object.assign(initial, {region:"", county:"", city:"", template:""});
    }
    initial.country = country;
  }
  for (const key of ["region","county","city","template"]) if (params.has(key)) initial[key] = params.get(key);
  $("language").value = params.get("lang") || locale.language();
  $("ca-geography").href = canada.geographySource.url;
  area = AlertGapArea.attach([], initial);
  $("show-templates").disabled = false;
  applySettings(initial.template);
  $("area-controls").disabled = false;
})();
