// Warnings right now for your county which shows live National Weather Service warnings with the
// agency translation or a labeled machine translation
window.ResidentAlerts = (() => {
  // Adds an element with some text to a parent and returns it
  const text = (parent, tag, value) => {
    const node = document.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  };
  const cacheKey = "alertgap-last-local-alerts-v1";
  // Reads a saved value or nothing
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  let previous = "";
  let lastAttempt, generation, retryNeeded = false;
  // The saved country and county and alert language
  function selection() {
    const settings = read("alertgap-check-preferences") || {};
    const saved = loadPrefs();
    const previousCheck = read(cacheKey);
    const name = saved?.fips && saved.name === saved.fips && previousCheck?.county === saved.fips
      ? previousCheck.name || saved.name : saved?.name;
    return {country:settings.country || "US", county:saved?.fips, name,
      language:settings.language || saved?.lang || AlertLocale.language()};
  }
  // The language code for a language name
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
    if (!/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(folded)) return "";
    try { return new Intl.Locale(folded).toString(); } catch { return ""; }
  }
  // Formats a time for the site language
  const formatTime = value => new Date(value).toLocaleString(AlertLocale.code(), {year:"numeric", month:"short", day:"numeric", hour:"numeric", minute:"2-digit", timeZoneName:"short"});
  // NWS timestamps carry the issuing area's offset. Keep it even when the viewer is travelling.
  function warningPeriod(a, target) {
    const start = a.onset || a.effective, end = a.ends || a.expires;
    if (!Number.isFinite(Date.parse(end))) return null;
    const locale = Intl.DateTimeFormat.supportedLocalesOf(target || []).length ? target : "en-CA";
    const fmt = new Intl.DateTimeFormat(locale,{year:"numeric",month:"numeric",day:"numeric",
      hour:"2-digit",minute:"2-digit",timeZone:"UTC"});
    function stamp(value) {
      const offset = /([+-])(\d{2}):(\d{2})$/.exec(value);
      const minutes = offset ? (Number(offset[2])*60 + Number(offset[3]))*(offset[1] === "+" ? 1 : -1) : 0;
      return {when:fmt.format(Date.parse(value) + minutes*60000),zone:minutes ? "UTC"+offset[0] : "UTC"};
    }
    const until = stamp(end), period = document.createElement("p");
    if (Number.isFinite(Date.parse(start)) && Date.parse(start) < Date.parse(end)) {
      const from = stamp(start);
      period.textContent = (from.zone === until.zone ? from.when : from.when+" "+from.zone) + " – " + until.when+" "+until.zone;
    } else {
      period.textContent = AlertLocale.inLanguage(target,"Until {time}",{time:until.when+" "+until.zone});
    }
    period.dir = "auto";
    return period;
  }
  // Writes an alert headline and description and instructions into a box
  function body(box, a, lang, summary) {
    const content = document.createElement("div");
    content.lang = lang;
    content.dir = "auto";
    const emitted = new Set([summary, a.event].filter(Boolean).map(normalize));
    for (const key of ["instruction","description"]) {
      for (const paragraph of paragraphs(a[key])) {
        const value = normalize(paragraph);
        if (!emitted.has(value)) text(content, key === "instruction" ? "strong" : "p", paragraph);
        emitted.add(value);
      }
    }
    box.append(content);
  }
  const normalize = value => value.trim().replace(/\s+/g," ").toLowerCase();
  const paragraphs = value => (value || "").trim().split(/\n\s*\n|\n(?=\s*[*•-]\s)/).filter(Boolean);

  function showWording(box, wording, lang, attribution, period) {
    box.replaceChildren();
    box.lang = lang;
    box.dir = "auto";
    const description = paragraphs(wording.description);
    const title = wording.event || wording.headline || AlertLocale.inLanguage(lang,"Weather alert");
    text(box,"h3",title);
    const summary = [wording.headline,description[0],paragraphs(wording.instruction)[0]].find(
      value => value && normalize(value) !== normalize(title));
    if (summary) text(box,"p",summary);
    if (period) box.append(period);
    if (wording.areaDesc && normalize(wording.areaDesc) !== normalize(summary || "")) text(box,"p",wording.areaDesc);
    body(box,wording,lang,summary);
    if (attribution) text(box,"small",attribution);
  }
  // The official weather service page for an alert or an empty string
  function officialURL(a) {
    const id = a.id || a["@id"] || "";
    const urn = id.replace(/^https:\/\/api\.weather\.gov\/alerts\//,"");
    return /^urn:[a-z0-9:._-]+$/i.test(urn) ? "https://api.weather.gov/alerts/" + encodeURI(urn) : "";
  }
  // Only caches agency wording for alerts still active in this county and never machine output
  function cachedWording(url, target, wording) {
    const saved = read(cacheKey);
    if (!url || !Array.isArray(saved?.alerts) || saved.alerts.filter(alert => officialURL(alert) === url).length !== 1) return null;
    if (!wording) return saved.translations?.[url]?.[target] || null;
    saved.translations ||= {};
    saved.translations[url] ||= {};
    saved.translations[url][target] = wording;
    try { localStorage.setItem(cacheKey, JSON.stringify(saved)); } catch { /* Offline storage is optional. */ }
  }
  // Matches the language within the same alert message
  async function translation(a, source, target, url, signal, county) {
    const t = (key, params) => AlertLocale.inLanguage(target,key,params);
    const complete = wording => wording && (wording.description || wording.instruction) &&
      (!a.description || wording.description) && (!a.instruction || wording.instruction);
    if (target && url) {
      // Shows the agency translation of an alert
      function displayAgency(wording) {
        return {wording,lang:target,attribution:t("Agency translation")};
      }
      const agency = (a.agencyVariants || []).find(v => matches(v.language,target) && complete(v));
      const saved = agency || cachedWording(url,target);
      if (complete(saved)) return displayAgency(saved);
      try {
        const raw = await AlertGapLive.read(url,"application/cap+xml","text",5000,signal);
        if (signal.aborted) return;
        const xml = new DOMParser().parseFromString(raw, "application/xml");
        const cap = xml.documentElement;
        // Reads one field from an alert message
        const field = (node, key) => [...node.children].find(x => x.localName === key)?.textContent.trim() || "";
        const candidates = [...cap.children].filter(el => el.localName === "info" && matches(field(el,"language") || "en-US", target));
        const areas = info => [...info.children].filter(n => n.localName === "area");
        const local = candidates.filter(info => areas(info).some(area => [...area.children].some(
          n => n.localName === "geocode" && field(n,"valueName") === "SAME" && field(n,"value").slice(1) === county)));
        const relevant = local.length ? local : candidates.filter(info => !areas(info).some(area =>
          [...area.children].some(n => n.localName === "geocode" && field(n,"valueName") === "SAME")));
        const info = relevant.length === 1 ? relevant[0] : null;
        if (cap.localName === "alert" && field(cap,"identifier") === decodeURI(url.split("/").pop()) && info) {
          const wording = Object.fromEntries(["event","headline","description","instruction"].map(k => [k,field(info,k)]));
          wording.areaDesc = areas(info).map(area => field(area,"areaDesc")).filter(Boolean).join("; ");
          if (complete(wording)) {
            cachedWording(url,target,wording);
            return displayAgency(wording);
          }
        }
      } catch { /* Keep the source visible. */ }
    }
    if (signal.aborted) return;
    const wording = await AlertGapTranslation.translate(a,source,target,{signal});
    return {wording,lang:target,attribution:t("Machine translation — needs review")};
  }
  // True if an alert language matches the one wanted
  function matches(source, target) {
    if (!target) return false;
    try {
      const actual = new Intl.Locale(source).maximize(), wanted = new Intl.Locale(target);
      return actual.language === wanted.language && (!wanted.script || wanted.script === actual.script) &&
        (!wanted.region || wanted.region === actual.region);
    } catch { return source.toLowerCase() === target.toLowerCase(); }
  }
  // One warning card with the event and sender and area and end time and wording
  function card(records, language, signal, county) {
    const article = document.createElement("article");
    const target = languageCode(language);
    const t = (key,params) => AlertLocale.inLanguage(target,key,params);
    const entries = records.map(record => {
      const lang = record.language || "en-US";
      const result = matches(lang,target) ? {wording:record,lang,attribution:""} : null;
      return {record,lang,result,url:officialURL(record),failed:false};
    });

    function draw() {
      const byWording = new Map();
      for (const entry of entries) {
        const result = entry.result;
        const a = result?.wording;
        const key = result ? JSON.stringify([result.lang,result.attribution,a.event,a.description,a.instruction,a.areaDesc]) : entry.failed;
        if (!byWording.has(key)) byWording.set(key,[]);
        byWording.get(key).push(entry);
      }
      const output = document.createDocumentFragment();
      for (const members of byWording.values()) {
        const first = members[0], result = first.result;
        const box = document.createElement("div");
        output.append(box);
        const periods = document.createElement("div");
        const headlines = members.map(({record,result}) => result?.wording === record && members.length > 1
          ? AlertGapLive.sharedHeadline(record.headline) : result?.wording.headline);
        const shared = headlines.every(value => value === headlines[0]);
        for (const [i,member] of members.entries()) {
          if (!shared && headlines[i]) text(periods,"p",headlines[i]);
          const period = warningPeriod(member.record,target);
          if (period) periods.append(period);
          if (records.length > 1 && member.url) {
            const windowLabel = period?.textContent;
            const link = text(period || periods,"a",t("National Weather Service"));
            link.before(" · ");
            link.href = member.url;
            if (windowLabel) link.setAttribute("aria-label",link.textContent + " · " + windowLabel);
          }
        }
        if (result) {
          const wording = {...result.wording,headline:shared ? headlines[0] : ""};
          showWording(box,wording,result.lang,result.attribution,periods);
        } else {
          text(box,"h3",t("Weather alert"));
          text(box,"p",first.failed ? t("Translation unavailable in {language}.",{language}) : t("Checking for a translation…"));
          box.append(periods);
        }
        if (records.length === 1 && first.url) text(output,"a",t("National Weather Service")).href = first.url;
      }
      const activeLink = article.contains(document.activeElement) && document.activeElement.closest("a")?.href;
      article.replaceChildren(output);
      if (activeLink) [...article.querySelectorAll("a")].find(link => link.href === activeLink)?.focus({preventScroll:true});
    }

    draw();
    for (const entry of entries.filter(entry => !entry.result)) {
      translation(entry.record,entry.lang,target,entry.url,signal,county).then(result => {
        if (signal.aborted) return;
        entry.result = result;
        draw();
      }, () => {
        if (signal.aborted) return;
        retryNeeded = true;
        entry.failed = true;
        draw();
      });
    }
    return article;
  }
  // Shows this county warnings and labels the last saved result if the feed is down
  function render(p, snapshot, checked, failed) {
    const t = AlertLocale.t;
    const list = document.getElementById("resident-list"), note = document.getElementById("resident-status");
    const cache = read(cacheKey);
    const saved = cache?.county === p.county && Array.isArray(cache?.alerts) ? cache : null;
    let alerts = [], time = null, status, state = "neutral";
    if (p.country !== "US") status = t("Live weather coverage is currently US only.");
    else if (!p.county) status = "";
    else {
      alerts = (checked ? snapshot.get(p.county) || [] : saved?.alerts || []).filter(a => AlertGapLive.active(a));
      time = checked || saved?.time;
      const name = p.name && p.name !== p.county ? p.name : saved?.name || p.county;
      if (failed) {
        state = "unavailable";
        status = t("Feed unavailable. Current warnings are unknown.");
      } else if (!checked) status = t("Checking the National Weather Service...");
      else {
        state = alerts.length ? "active" : "clear";
        status = t(alerts.length ? "Active weather alerts for {county}." : "No active weather alerts found for {county}.", {county:name});
      }
      if (alerts.length && (failed || !checked)) status += " " + t("Showing warnings from the last check.");
      if (checked && !failed && (saved?.time !== checked || saved?.name !== name)) {
        const translations = {};
        for (const a of alerts) {
          const url = officialURL(a);
          if (saved?.translations?.[url] && saved.alerts.some(old => officialURL(old) === url &&
              old.sent === a.sent && old.headline === a.headline && old.description === a.description &&
              old.instruction === a.instruction && old.areaDesc === a.areaDesc)) translations[url] = saved.translations[url];
        }
        try { localStorage.setItem(cacheKey, JSON.stringify({county:p.county,name,time:checked,alerts,translations})); } catch { /* Storage full or disabled. */ }
      }
    }
    note.removeAttribute("data-i18n");
    note.dataset.state = state;
    if (note.textContent !== status) note.textContent = status;
    document.getElementById("read-warnings").hidden = alerts.length === 0;
    document.getElementById("last-checked").textContent = time ? t("Last checked {time}.", {time:formatTime(time)}) : "";
    const signature = JSON.stringify([p,AlertLocale.code(),alerts]);
    if (signature !== previous || (retryNeeded && !failed && checked && checked !== lastAttempt)) {
      previous = signature;
      lastAttempt = checked;
      retryNeeded = false;
      generation?.abort();
      generation = new AbortController();
      list.replaceChildren(...AlertGapLive.group(alerts).map(group => card(group,p.language,generation.signal,p.county)));
    }
    return AlertGapLive.nextExpiry(alerts);
  }
  function prepare(language) {
    if (typeof language === "string") AlertGapTranslation.prepare("en",languageCode(language));
  }
  return {render, selection, prepare};
})();
