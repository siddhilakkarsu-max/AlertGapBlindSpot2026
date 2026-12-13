// "Warnings right now for your county" on the home page.
// Shows the active National Weather Service warnings for the saved county, with the agency's own
// translation or an on-device machine translation (labeled) when one is available.
window.ResidentAlerts = (() => {
  // Adds an element with the given text to a parent element, and returns it.
  const text = (parent, tag, value) => {
    const node = document.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  };
  const cacheKey = "alertgap-last-local-alerts-v1";
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  let previous = "";
  // The saved country, county and alert language the warnings are shown for.
  function selection() {
    const settings = read("alertgap-check-preferences") || {};
    const saved = loadPrefs();
    const previousCheck = read(cacheKey);
    const name = saved?.fips && saved.name === saved.fips && previousCheck?.county === saved.fips
      ? previousCheck.name || saved.name : saved?.name;
    return {country:settings.country || "US", county:saved?.fips, name,
      language:settings.language || saved?.lang || AlertLocale.language()};
  }
  // The language code for a language name, used to match an agency's own translation.
  function languageCode(name) {
    const codes = {English:"en", Ilocano:"ilo", Spanish:"es", French:"fr", Arabic:"ar", Hmong:"hmn", Hawaiian:"haw",
      German:"de", Korean:"ko", Japanese:"ja", Vietnamese:"vi", Tagalog:"tl", Italian:"it", Hindi:"hi",
      Russian:"ru", Portuguese:"pt", Somali:"so", Navajo:"nv", "Haitian Creole":"ht",
      "Chinese (Simplified)":"zh-Hans", "Chinese (Traditional)":"zh-Hant"};
    const aliases = {ilokano:"ilo", español:"es", français:"fr", deutsch:"de", italiano:"it", português:"pt",
      filipino:"fil", "tiếng việt":"vi", "العربية":"ar", "简体中文":"zh-Hans","繁體中文":"zh-Hant",
      urdu:"ur",bengali:"bn",tamil:"ta",telugu:"te",lao:"lo",khmer:"km",persian:"fa","persian (farsi)":"fa",
      punjabi:"pa",armenian:"hy",swahili:"sw",hebrew:"he",thai:"th",gujarati:"gu",ukrainian:"uk",polish:"pl",
      greek:"el",nepali:"ne",burmese:"my",samoan:"sm",chamorro:"ch",marshallese:"mh",yoruba:"yo",
      amharic:"am",tigrinya:"ti",yiddish:"yi"};
    const folded = name.trim().toLowerCase();
    const key = Object.keys(codes).find(k => k.toLowerCase() === folded);
    if (key) return codes[key];
    if (Object.hasOwn(aliases,folded)) return aliases[folded];
    return /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(name) ? name : "";
  }
  const formatTime = value => new Date(value).toLocaleString(AlertLocale.code(), {year:"numeric", month:"short", day:"numeric", hour:"numeric", minute:"2-digit", timeZoneName:"short"});
  // Writes an alert's headline, description and instructions into a box, in the given language.
  function body(box, a, lang) {
    const content = document.createElement("div");
    content.lang = lang;
    content.dir = "auto";
    for (const key of ["headline","instruction","description"]) {
      if (a[key]) text(content, key === "instruction" ? "strong" : "p", a[key]);
    }
    box.append(content);
  }
  // The official National Weather Service page for an alert, or an empty string.
  function officialURL(a) {
    const id = a.id || a["@id"] || "";
    const urn = id.replace(/^https:\/\/api\.weather\.gov\/alerts\//,"");
    return /^urn:[a-z0-9:._-]+$/i.test(urn) ? "https://api.weather.gov/alerts/" + encodeURI(urn) : "";
  }
  // Cache only agency wording for identifiers still present in this county's
  // last successful result. Keep machine output out of the agency cache.
  function cachedWording(url, target, wording) {
    const saved = read(cacheKey);
    if (!url || !Array.isArray(saved?.alerts) || !saved.alerts.some(alert => officialURL(alert) === url)) return null;
    if (!wording) return saved.translations?.[url]?.[target] || null;
    saved.translations ||= {};
    saved.translations[url] ||= {};
    saved.translations[url][target] = wording;
    try { localStorage.setItem(cacheKey, JSON.stringify(saved)); } catch { /* Offline storage is optional. */ }
  }
  // Match the language on the same CAP message. Template examples cannot
  // supply the place, instructions or deadline of a live incident.
  async function translation(box, a, language, source, target, url) {
    const t = AlertLocale.t;
    const note = text(box, "p", t("Checking for a translation…"));
    if (target && url) {
      // Shows the agency's own translation of an alert.
      function displayAgency(wording) {
        note.textContent = t("Agency translation") + " · " + language;
        body(box,wording,target);
      }
      const saved = cachedWording(url,target);
      if (saved) { displayAgency(saved); return; }
      try {
        const raw = await AlertGapLive.read(url,"application/cap+xml","text",8000);
        const xml = new DOMParser().parseFromString(raw, "application/xml");
        const cap = xml.documentElement;
        const field = (node, key) => [...node.children].find(x => x.localName === key)?.textContent.trim() || "";
        const candidates = [...cap.children].filter(el => el.localName === "info" && matches(field(el,"language") || "en-US", target));
        const info = candidates.length === 1 ? candidates[0] : null;
        if (cap.localName === "alert" && field(cap,"identifier") === decodeURI(url.split("/").pop()) && info) {
          const wording = Object.fromEntries(["headline","description","instruction"].map(k => [k,field(info,k)]));
          if ((wording.description || wording.instruction) && (!a.instruction || wording.instruction)) {
            cachedWording(url,target,wording);
            displayAgency(wording);
            return;
          }
        }
      } catch { /* Keep the source visible. */ }
    }
    note.textContent = t("No verified translation in {language}.", {language});
    if (!target || !source || !window.Translator) return;
    const options = {sourceLanguage:source, targetLanguage:target};
    let availability;
    try {
      availability = await Translator.availability(options);
      if (availability === "unavailable") return;
    } catch { return; }
    const button = text(box, "button", t("Translate on this device"));
    button.type = "button";
    button.onclick = async () => {
      button.disabled = true;
      let translator;
      try {
        note.textContent = t("Preparing translation…");
        translator = await Translator.create(options);
        const output = {};
        for (const key of ["headline","description","instruction"]) {
          if (a[key]) output[key] = await translator.translate(a[key]);
        }
        note.textContent = t("Machine translation — needs review") + " · " + language;
        body(box,output,target);
        button.remove();
      } catch {
        note.textContent = t("Translation unavailable. Read the original below.");
        button.disabled = false;
      } finally { translator?.destroy(); }
    };
    if (availability === "available") button.click();
  }
  // True if an alert's language matches the language wanted (e.g. es-US matches Spanish).
  function matches(source, target) {
    if (!target) return false;
    try {
      const actual = new Intl.Locale(source).maximize(), wanted = new Intl.Locale(target);
      return actual.language === wanted.language && (!wanted.script || wanted.script === actual.script) &&
        (!wanted.region || wanted.region === actual.region);
    } catch { return source.toLowerCase() === target.toLowerCase(); }
  }
  // One warning card: event, sender, area, end time, wording and translation if available.
  function card(a, language) {
    const article = document.createElement("article"), t = AlertLocale.t;
    text(article,"h3",a.event);
    text(article,"p",[a.senderName, a.areaDesc].filter(Boolean).join(" · "));
    if (a.expires) text(article,"p",t("Until {time}", {time:formatTime(a.expires)}));
    const source = a.language || "en-US", target = languageCode(language), url = officialURL(a);
    if (!matches(source,target)) {
      const translated = document.createElement("div");
      article.append(translated);
      translation(translated, a, language, source, target, url);
    }
    text(article,"small",t("Original alert") + " · " + source);
    body(article,a,source);
    if (url) text(article,"a",t("National Weather Service")).href = url;
    return article;
  }
  // Shows this county's warnings and labels the last saved result if the feed is unavailable.
  function render(p, snapshot, checked, failed) {
    const t = AlertLocale.t;
    const list = document.getElementById("resident-list"), note = document.getElementById("resident-status");
    const cache = read(cacheKey);
    const saved = cache?.county === p.county && Array.isArray(cache?.alerts) ? cache : null;
    let alerts = [], time = null, status;
    if (p.country !== "US") status = t("Live weather coverage is currently US only.");
    else if (!p.county) status = "";
    else {
      alerts = (checked ? snapshot.get(p.county) || [] : saved?.alerts || []).filter(a => AlertGapLive.active(a));
      time = checked || saved?.time;
      const name = p.name && p.name !== p.county ? p.name : saved?.name || p.county;
      if (failed) status = t("Feed unavailable. Current warnings are unknown.");
      else if (!checked) status = t("Checking the National Weather Service...");
      else status = t(alerts.length ? "Active weather alerts for {county}." : "No active weather alerts found for {county}.", {county:name});
      if (alerts.length && (failed || !checked)) status += " " + t("Showing warnings from the last check.");
      if (checked && !failed && (saved?.time !== checked || saved?.name !== name)) {
        const translations = {};
        for (const a of alerts) {
          const url = officialURL(a);
          if (saved?.translations?.[url]) translations[url] = saved.translations[url];
        }
        try { localStorage.setItem(cacheKey, JSON.stringify({county:p.county,name,time:checked,alerts,translations})); } catch { /* Storage full or disabled. */ }
      }
    }
    note.removeAttribute("data-i18n");
    if (note.textContent !== status) note.textContent = status;
    document.getElementById("last-checked").textContent = time ? t("Last checked {time}.", {time:formatTime(time)}) : "";
    const signature = JSON.stringify([p,AlertLocale.code(),alerts]);
    if (signature !== previous) {
      previous = signature;
      list.replaceChildren(...alerts.map(a => card(a,p.language)));
    }
    return AlertGapLive.nextExpiry(alerts);
  }
  return {render, selection};
})();
