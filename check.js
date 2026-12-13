(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const reviews = window.AlertGapReviews;
  const catalog = window.AlertTemplates;
  const params = new URLSearchParams(location.search);
  const prefKey = "alertgap-check-preferences";
  const same = value => value.trim().normalize("NFKC").toLowerCase();
  const langCodes = { ilocano: "ilo", ilokano: "ilo", spanish: "es", english: "en", french: "fr", german: "de",
    arabic: "ar", russian: "ru", italian: "it", korean: "ko", vietnamese: "vi", hindi: "hi", tagalog: "tl",
    portuguese: "pt", "haitian creole": "ht", "chinese (simplified)": "zh-Hans", "chinese (traditional)": "zh-Hant" };
  let counties, search, groups, localEvidence, templates;
  let county, language, selected, shown;
  let changedDuringLoad = false;
  const optionalRead = () => {
    try { return JSON.parse(localStorage.getItem(prefKey)) || {}; } catch { return {}; }
  };
  function saveChoices() {
    try {
      localStorage.setItem(prefKey, JSON.stringify({ country: "US", county: county.fips, language, template: selected.type }));
    } catch { $("setup-status").textContent = "Your choices will last until you leave this page. Browser storage is unavailable."; }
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
    const group = groups[countyGroups[0]?.[0]]?.name;
    $("suggestions").textContent = [named.length ? "Named in local sources: " + named.join(", ") + "." : "",
      group ? "Census group: " + group + ". You can enter any language." : "You can enter any language."].filter(Boolean).join(" ");
  }
  function hideResults() {
    shown = null;
    ["template-panel", "comparison", "review-panel"].forEach(id => $(id).hidden = true);
    $("empty-state").hidden = false;
    $("setup-status").textContent = "";
  }
  function chooseArea(type) {
    county = search.resolve();
    language = $("language").value.trim();
    if (!county || !language) return false;
    $("county").value = search.label(county);
    $("language").value = language;
    $("setup-status").textContent = "";
    const ranked = catalog.ranks(county, templates);
    const local = document.createElement("optgroup");
    local.label = "Highest local risk";
    const other = document.createElement("optgroup");
    other.label = "Other official templates";
    for (const {template, hazard, score} of ranked) {
      const hasScore = hazard && Number.isFinite(score) && score > 0;
      (hasScore ? local : other).append(new Option(template.type + (hasScore ? " · " + hazard + " " + score : ""), template.type));
    }
    $("alert-type").replaceChildren(...[local, other].filter(g => g.children.length));
    if (templates.some(t => t.type === type)) $("alert-type").value = type;
    $("rank-note").textContent = local.children.length
      ? "Highest local risk · FEMA scores for " + county.name + ". Related templates appear first. Scores compare counties on a 0–100 scale."
      : "Browse all official templates. Local risk scores for matching hazards are unavailable here.";
    $("empty-state").hidden = true;
    $("template-panel").hidden = false;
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
    list.replaceChildren();
    for (const event of entries) {
      const li = document.createElement("li");
      const subject = event.phrase ? "“" + event.phrase + "”" : "Whole message";
      li.textContent = [event.kind === "flag" ? "Problem reported" : "Meaning confirmed", subject,
        event.county, event.reason, event.correction && "Suggested wording: " + event.correction].filter(Boolean).join(" · ");
      if (event.kind === "flag") li.append(reportActions(event));
      list.append(li);
    }
    if (!entries.length) {
      const li = document.createElement("li");
      li.textContent = "No feedback saved here yet.";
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
    download.textContent = "Download report";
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
    share.textContent = issue.href.length < 7000 ? "Review report on GitHub before sending" : "Open GitHub to attach your report";
    share.target = "_blank"; share.rel = "noopener noreferrer";
    actions.append(share);
    return actions;
  }
  function displayWording() {
    const record = shown?.record;
    const reference = shown?.reference;
    const sourceLink = $("translation-source");
    sourceLink.hidden = true;
    $("review-panel").hidden = !shown;
    $("library-link").textContent = shown ? "Open this template in the translation library" : "Submit a translation";
    let status = "No translation available yet.";
    if (record) {
      $("library-link").href = "translate.html?" + new URLSearchParams({county: county.fips, name: county.name,
        lang: record.language, template: selected.type}) + "#translation-" + record.id;
      const state = reviews.status(record);
      const label = state === "approved" ? "Community-reviewed translation" : state === "flagged" ?
        "Reported problem — needs review" : "Draft — needs review";
      const origin = record.seedKey && record.version === 1 ? " · AI draft" : "";
      status = label + origin + " · Version " + record.version + (record.dialect ? " · " + record.dialect : "");
    } else if (reference) {
      status = "Official wording · " + reference.source;
      sourceLink.href = reference.url;
      sourceLink.hidden = false;
    }
    $("translation-status").textContent = status;
    const text = record?.translation || reference?.text;
    $("translated-text").textContent = text ? catalog.render(text, county.name) : "";
    $("translated-text").lang = langCodes[same(catalog.canonicalLanguage(language))] || "";
    if (shown) {
      try { showFeedback(); }
      catch { $("feedback").replaceChildren(); $("review-status").textContent = "Saved feedback is unavailable in this browser."; }
    }
  }
  function showTemplate() {
    selected = templates.find(t => t.type === $("alert-type").value);
    if (!selected) return;
    saveChoices();
    const source = catalog.source(selected.type);
    $("template-source").textContent = source.agency + " · original template";
    $("template-source").href = source.url;
    $("comparison").hidden = false;
    $("example-title").textContent = selected.type;
    $("example-place").textContent = county.name + " · Made-up warning for translation review";
    $("original-text").textContent = catalog.render(selected.english, county.name);
    $("language-title").textContent = language;
    $("library-link").href = "translate.html?" + new URLSearchParams({county: county.fips, name: county.name,
      lang: catalog.canonicalLanguage(language), template: selected.type});
    resetReview();
    try {
      shown = resolveWording(selected);
      displayWording();
    } catch (error) {
      shown = null;
      displayWording();
      $("translation-status").textContent = "Could not open the review data. " + error.message;
    }
  }
  function closeIssue() {
    $("issue").hidden = true;
    $("report").setAttribute("aria-expanded","false");
  }
  function resetReview() {
    $("review-form").reset();
    $("phrase-fields").hidden = true;
    $("phrase").required = false;
    $("review-status").textContent = "";
    closeIssue();
  }
  function mark(kind) {
    if (!shown || !$("review-form").reportValidity()) return;
    const phrase = $("scope").value === "phrase" ? $("phrase").value.trim() : "";
    if ($("scope").value === "phrase" && (!phrase || !$("translated-text").textContent.includes(phrase))) {
      $("review-status").textContent = "Copy the exact word or phrase from the translation.";
      $("phrase").focus();
      return;
    }
    const data = {kind, phrase, name: $("reviewer").value, county: county.name, rendered: $("translated-text").textContent,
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
      $("review-status").textContent = kind === "flag" ? "Problem report saved in this browser." : "Your check was saved in this browser.";
    } catch (error) { $("review-status").textContent = error.message; }
  }
  $("review-form").addEventListener("submit", event => {
    event.preventDefault();
    if (!$("issue").hidden) mark("flag");
  });
  $("match").addEventListener("click", () => mark("approve"));
  $("report").addEventListener("click", () => {
    $("issue").hidden = false;
    $("report").setAttribute("aria-expanded","true");
    $("reason").focus();
  });
  function setScope() {
    const part = $("scope").value === "phrase";
    $("phrase-fields").hidden = !part;
    $("phrase").required = part;
  }
  $("scope").addEventListener("change", setScope);
  document.addEventListener("selectionchange", () => {
    const selection = window.getSelection();
    if (selection?.isCollapsed || !$("translated-text").contains(selection?.anchorNode) ||
      !$("translated-text").contains(selection?.focusNode)) return;
    const phrase = selection.toString().trim();
    if (phrase) { $("scope").value = "phrase"; setScope(); $("phrase").value = phrase; }
  });
  $("country").addEventListener("change", () => {
    hideResults();
    const supported = $("country").value === "US";
    $("coverage").hidden = supported;
    $("us-fields").disabled = !supported;
    $("empty-state").hidden = !supported;
  });
  $("alert-type").addEventListener("change", showTemplate);
  $("county").addEventListener("input", () => {
    if (!search) { changedDuringLoad = true; return; }
    hideResults(); suggestLanguages();
  });
  $("language").addEventListener("input", () => {
    if (!search) { changedDuringLoad = true; return; }
    hideResults();
  });
  $("lookup").addEventListener("submit", event => {
    event.preventDefault();
    if (!search || $("country").value !== "US") return;
    if (!chooseArea()) {
      $("setup-status").textContent = "Choose one county from the list and enter your language.";
      return;
    }
    $("alert-type").focus();
  });
  async function init() {
    try {
      const [data, info, local] = await Promise.all([json("data/counties.json"), json("data/fcc_templates.json"),
        json("data/local_evidence.json").catch(() => ({counties:{}})), catalog.load()]);
      counties = data.counties;
      groups = data.groups;
      templates = info.templates;
      localEvidence = local.counties;
      search = AlertGapCounties.attach($("county"), $("county-list"), counties);
      const saved = optionalRead();
      const place = counties.find(c => c.fips === (params.get("county") || saved.county));
      if (place && !$("county").value) $("county").value = search.label(place);
      if (!$("language").value) $("language").value = params.get("lang") || saved.language || "";
      suggestLanguages();
      $("setup-status").textContent = "";
      $("show-templates").disabled = false;
      if (!changedDuringLoad && $("country").value === "US" && place && $("language").value) chooseArea(params.get("template") || saved.template);
    } catch {
      $("setup-status").textContent = "Could not load the checker. Check your connection and try again.";
      $("retry").hidden = false;
    }
  }
  init();
})();
