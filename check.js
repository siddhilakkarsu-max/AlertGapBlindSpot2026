(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const reviews = window.AlertGapReviews;
  const locale = window.AlertLocale;
  const t = locale.t;
  let ranked = [], expanded = false, reviewKind = "", settingLanguage = false;
  const catalog = window.AlertTemplates;
  const params = new URLSearchParams(location.search);
  const prefKey = "alertgap-check-preferences";
  const same = value => value.trim().normalize("NFKC").toLowerCase();
  const langCodes = { ilocano: "ilo", ilokano: "ilo", spanish: "es", english: "en", french: "fr", german: "de",
    arabic: "ar", russian: "ru", italian: "it", korean: "ko", vietnamese: "vi", hindi: "hi", tagalog: "tl",
    portuguese: "pt", "haitian creole": "ht", "chinese (simplified)": "zh-Hans", "chinese (traditional)": "zh-Hant" };
  let counties, search, localEvidence, templates;
  let county, language, selected, shown;
  let changedDuringLoad = false;
  const optionalRead = () => {
    try { return JSON.parse(localStorage.getItem(prefKey)) || {}; } catch { return {}; }
  };
  function saveChoices() {
    try {
      localStorage.setItem(prefKey, JSON.stringify({ country: "US", region: $("region").value, county: county.fips, language, template: selected.type }));
    } catch { $("setup-status").textContent = t("Your choices could not be saved on this device."); }
    // Deep links supply initial values. A reload should follow later choices.
    if (location.search) {
      const url = new URL(location.href);
      url.searchParams.set("county", county.fips);
      url.searchParams.set("lang", language);
      url.searchParams.set("template", selected.type);
      history.replaceState(null, "", url);
    }
  }
  async function json(path) {
    const res = await fetch(path);
    if (!res.ok) throw Error("Could not load " + path);
    return res.json();
  }
  function suggestLanguages() {
    const place = search.resolve();
    const named = (localEvidence[place?.fips] || []).map(row => row.language);
    const countyGroups = place ? place.documented.groups.concat(place.possible.groups)
      .filter(([, count]) => count > 0).sort((a,b) => b[1] - a[1]) : [];
    const examples = [...new Set(countyGroups.flatMap(([code]) => AlertGapCounties.examples[code] || []))];
    const choices = [...new Set([...named, ...examples, "English", ...catalog.languages])];
    $("languages").replaceChildren(...choices.map(l => new Option(l)));
    $("suggestions").textContent = named.length ? t("Local language example: {languages}.", {languages: named.join(", ")}) : t("Enter your language.");
  }
  function hideWarnings() {
    $("saved-settings").hidden = true;
    $("workspace").hidden = true;
  }
  function applySettings() {
    if (!search || $("country").value !== "US") return;
    const place = search.resolve();
    const value = $("language").value.trim();
    if (!place || !value) { hideWarnings(); return; }
    if (place === county && value === language && !$("workspace").hidden) return;
    chooseArea(place === county ? selected?.type : undefined);
  }
  function regionOptions() {
    const regions = new Map();
    for (const c of counties) {
      const id = c.fips.slice(0, 2);
      if (regions.has(id)) continue;
      const name = { "09": "Connecticut", "72": "Puerto Rico" }[id] || c.name.split(", ").pop();
      regions.set(id, name);
    }
    for (const [id, name] of [...regions].sort((a, b) => a[1].localeCompare(b[1]))) {
      $("region").add(new Option(name, id));
    }
  }
  function warningName(type) {
    return t(type.slice(0, 1) + type.slice(1).toLowerCase());
  }
  function renderChoices() {
    const primary = ranked.slice(0, 3);
    if (!expanded && !primary.some(r => r.template === selected)) primary.push(ranked.find(r => r.template === selected));
    const rows = expanded ? ranked : primary;
    $("warning-list").replaceChildren(...rows.map(({template}) => {
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.type = template.type;
      button.textContent = warningName(template.type);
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
    $("rank-note").textContent = ranked.some(r => r.hazard) ? t("Warnings linked to higher local risk appear first.") : t("Choose any warning below.");
    $("more-warnings").textContent = expanded ? t("Show fewer warnings") : t("See all {count} warnings", {count: ranked.length});
    $("more-warnings").setAttribute("aria-expanded", String(expanded));
  }
  function displayLanguage() {
    const nativeName = $("site-language")?.selectedOptions[0]?.textContent;
    return nativeName || language;
  }
  function chooseArea(type) {
    const place = search.resolve(), value = $("language").value.trim();
    if (!place || !value) return false;
    settingLanguage = true;
    try { locale.setLanguage(value); } finally { settingLanguage = false; }
    county = place;
    language = locale.language();
    $("county").value = search.label(county);
    $("language").value = language;
    $("area-summary").textContent = county.name.split(",")[0] + " · " + displayLanguage();
    $("saved-settings").hidden = false;
    $("setup-status").textContent = "";
    ranked = catalog.ranks(county, templates);
    selected = templates.find(item => item.type === type) || ranked[0].template;
    expanded = false;
    $("workspace").hidden = false;
    suggestLanguages();
    renderChoices();
    showTemplate();
    return true;
  }
  function resolveWording(template) {
    const name = catalog.canonicalLanguage(language);
    const reference = ["english", "en"].includes(same(name)) ?
      {kind: "official", text: template.english, version: "FCC DA 25-12", source: catalog.source(template.type).agency,
        url: catalog.source(template.type).url} : catalog.translation(template.type, name);
    const key = reference && JSON.stringify([template.type, reference.version, same(name)]);
    if (reference?.kind === "official") return {reference, key};
    const slots = text => (text.match(/\[[^\[\]]+\]/g) || []).sort().join("|");
    const expectedFields = slots(template.english);
    const available = reviews.list().filter(r => r.type === template.type && r.english === template.english &&
      same(catalog.canonicalLanguage(r.language)) === same(name) && slots(r.translation) === expectedFields &&
      (!r.seedKey || (r.seedKey === key && r.seedText === reference?.text)));
    const requested = params.get("record");
    available.sort((a,b) => Number(reviews.status(b) === "approved") - Number(reviews.status(a) === "approved")
      || Number(String(b.id) === requested) - Number(String(a.id) === requested)
      || Number(reviews.status(a) === "flagged") - Number(reviews.status(b) === "flagged") || b.id - a.id);
    if (available.length) return {record: available[0]};
    if (reference?.kind === "draft") return {record: reviews.ensureDraft({key, type: template.type, language: name,
      english: template.english, translation: reference.text, submitter: "AlertGap draft", sourceUrl: reference.url})};
    return null;
  }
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
        event.county, event.reason, event.correction && t("Suggested wording: {text}", {text: event.correction})].filter(Boolean).join(" · ");
      if (event.kind === "flag") li.append(reportActions(event));
      list.append(li);
    }
  }
  function reportActions(event) {
    const actions = document.createElement("div");
    actions.className = "actions feedback-actions";
    const report = {
      purpose: "Demo only · translation feedback", template: selected.type,
      source: catalog.source(selected.type).url, county: event.county, language,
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
    issue.searchParams.set("body", [report.purpose, report.source, report.county, "Version: " + report.version,
      "Translation ID: " + report.translationId, "Displayed wording: " + report.wording, "Part checked: " + report.checkedPart,
      "Problem: " + report.problem, "Suggested correction: " + (report.suggestion || "—")].join("\n\n"));
    share.href = issue.href.length < 7000 ? issue.href : "https://github.com/siddhilakkarsu-max/AlertGapBlindSpot2026/issues/new";
    share.textContent = t(issue.href.length < 7000 ? "Review report on GitHub before sending" : "Open GitHub to attach your report");
    share.target = "_blank"; share.rel = "noopener noreferrer";
    actions.append(share);
    return actions;
  }
  function displayWording() {
    const record = shown?.record;
    const reference = shown?.reference;
    const sourceLink = $("translation-source");
    $("translation-source-row").hidden = true;
    $("review-panel").hidden = !shown;
    $("library-link").textContent = shown ? t("Open translation library") : t("Submit a translation");
    let status = t("No translation yet.");
    if (record) {
      $("library-link").href = "translate.html?" + new URLSearchParams({county: county.fips, name: county.name,
        lang: record.language, template: selected.type}) + "#translation-" + record.id;
      const state = reviews.status(record);
      const label = state === "approved" ? "Community-reviewed translation" : state === "flagged" ?
        "Reported problem — needs review" : "Draft — needs review";
      status = t(label) + (record.seedKey && record.version === 1 ? " · " + t("AI draft") : "") + (record.dialect ? " · " + record.dialect : "");
      if (record.sourceUrl) { sourceLink.href = record.sourceUrl; $("translation-source-row").hidden = false; }
    } else if (reference) {
      status = t("Official translation");
      sourceLink.href = reference.url;
      $("translation-source-row").hidden = false;
    }
    $("translation-status").textContent = status;
    const text = record?.translation || reference?.text;
    $("translated-text").textContent = text ? catalog.render(text, county.name) : "";
    if (!text) $("english-disclosure").open = true;
    $("translated-text").lang = langCodes[same(catalog.canonicalLanguage(language))] || "";
    if (shown) {
      try { showFeedback(); }
      catch { $("feedback").replaceChildren(); $("review-status").textContent = t("Saved feedback is unavailable in this browser."); }
    }
  }
  function showTemplate() {
    if (!selected) return;
    saveChoices();
    const source = catalog.source(selected.type);
    $("template-source").href = source.url;
    $("comparison").hidden = false;
    $("example-title").textContent = warningName(selected.type);
    $("english-disclosure").open = false;
    $("original-text").textContent = catalog.render(selected.english, county.name);
    $("language-title").textContent = displayLanguage();
    $("library-link").href = "translate.html?" + new URLSearchParams({county: county.fips, name: county.name,
      lang: catalog.canonicalLanguage(language), template: selected.type});
    resetReview();
    try {
      shown = resolveWording(selected);
      displayWording();
    } catch (error) {
      shown = null;
      displayWording();
      $("translation-status").textContent = t("Could not open the review data.") + " " + t(error.message);
    }
  }
  function closeReview() {
    reviewKind = "";
    $("review-form").hidden = true;
    $("match").setAttribute("aria-expanded", "false");
    $("report").setAttribute("aria-expanded", "false");
    $("explanation").open = false;
  }
  function openReview(kind) {
    reviewKind = kind;
    $("review-form").hidden = false;
    $("match").setAttribute("aria-expanded", String(kind === "approve"));
    $("report").setAttribute("aria-expanded", String(kind === "flag"));
    $("issue").hidden = kind !== "flag";
    $("save-report").textContent = kind === "flag" ? t("Save report") : t("Save check");
    $(kind === "approve" ? "save-report" : ($("phrase").value ? "correction" : "phrase")).focus();
  }
  function resetReview() {
    $("review-form").reset();
    $("review-status").textContent = "";
    $("feedback-details").open = false;
    closeReview();
  }
  function mark(kind) {
    if (!shown || !$("review-form").reportValidity()) return;
    const phrase = $("phrase").value.trim();
    if (phrase && !$("translated-text").textContent.includes(phrase)) {
      $("review-status").textContent = t("Copy the exact words from the translation.");
      $("phrase").focus();
      return;
    }
    const data = {kind, phrase, anonymous: true, county: county.name, rendered: $("translated-text").textContent,
      reason: kind === "flag" ? $("reason").value : "", correction: kind === "flag" ? $("correction").value : ""};
    try {
      if (shown.record) {
        shown.record = reviews.review({...data, id: shown.record.id, version: shown.record.version});
      } else {
        reviews.reviewReference({...data, key: shown.key, english: selected.english, translation: shown.reference.text,
          type: selected.type, language, source: "official", templateVersion: shown.reference.version});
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
  $("cancel-review").addEventListener("click", () => { const trigger = reviewKind === "flag" ? "report" : "match"; resetReview(); $(trigger).focus(); });
  document.addEventListener("selectionchange", () => {
    const selection = window.getSelection();
    if (selection?.isCollapsed || !$("translated-text").contains(selection?.anchorNode) ||
      !$("translated-text").contains(selection?.focusNode)) return;
    const phrase = selection.toString().trim();
    if (phrase) $("phrase").value = phrase;
  });
  $("country").addEventListener("change", () => {
    const supported = $("country").value === "US";
    $("coverage").hidden = supported;
    $("us-fields").disabled = !supported;
    $("setup-status").textContent = "";
    if (supported) applySettings();
    else hideWarnings();
  });
  $("region").addEventListener("change", () => {
    if (!search) return;
    $("setup-status").textContent = "";
    if (!search.resolve()) $("county").value = "";
    search.suggest();
    suggestLanguages();
    applySettings();
    if (!$("workspace").hidden) saveChoices();
  });
  $("warning-list").addEventListener("click", event => {
    const btn = event.target.closest("button[data-type]");
    if (!btn) return;
    selected = templates.find(template => template.type === btn.dataset.type);
    renderChoices(); showTemplate(); $("example-title").focus();
  });
  $("more-warnings").addEventListener("click", () => {
    expanded = !expanded; renderChoices();
    if (expanded) $("warning-list").querySelectorAll("button")[3]?.focus();
  });
  $("county").addEventListener("input", () => {
    if (!search) { changedDuringLoad = true; return; }
    $("setup-status").textContent = "";
    if (search.resolve() !== county) hideWarnings();
    suggestLanguages();
  });
  $("county").addEventListener("change", applySettings);
  $("language").addEventListener("input", () => {
    if (!search) changedDuringLoad = true;
    if ($("language").value.trim() !== language) hideWarnings();
  });
  $("language").addEventListener("change", () => {
    const value = $("language").value.trim();
    if (value && !search?.resolve()) locale.setLanguage(value);
    applySettings();
  });
  window.addEventListener("alertgap:language", () => {
    if (settingLanguage) return;
    $("language").value = locale.language();
    if (!search) { changedDuringLoad = true; return; }
    applySettings();
    suggestLanguages();
  });
  $("lookup").addEventListener("submit", event => {
    event.preventDefault();
    if (!search || $("country").value !== "US") return;
    applySettings();
    if ($("workspace").hidden) {
      $("setup-status").textContent = t("Choose a county and a language.");
      return;
    }
    $("example-title").focus();
  });
  async function init() {
    try {
      const [data, info, local] = await Promise.all([json("data/counties.json"), json("data/fcc_templates.json"),
        json("data/local_evidence.json").catch(() => ({counties:{}})), catalog.load()]);
      counties = data.counties;

      templates = info.templates;
      localEvidence = local.counties;
      const saved = optionalRead();
      const place = counties.find(c => c.fips === (params.get("county") || saved.county));
      regionOptions();
      if (saved.region && place?.fips.startsWith(saved.region)) $("region").value = saved.region;
      search = AlertGapCounties.attach($("county"), $("county-list"), counties, c => c.fips.startsWith($("region").value));
      if (place && !$("county").value) $("county").value = search.label(place);
      if (!$("language").value) $("language").value = params.get("lang") || saved.language || locale.language();
      suggestLanguages();
      $("setup-status").textContent = "";
      $("show-templates").disabled = false;
      if (!changedDuringLoad && $("country").value === "US" && place && $("language").value) chooseArea(params.get("template") || saved.template);
    } catch {
      $("setup-status").textContent = t("Could not load the checker.");
      $("retry").hidden = false;
    }
  }
  $("setup-status").textContent = t("Loading counties…");
  init();
})();
