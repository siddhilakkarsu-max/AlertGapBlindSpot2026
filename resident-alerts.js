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
  function agencyTime(value, target) {
    if (!Number.isFinite(Date.parse(value))) return "";
    const locale = target && Intl.DateTimeFormat.supportedLocalesOf(target).length ? target : "en-CA";
    const fmt = new Intl.DateTimeFormat(locale,{year:"numeric",month:"short",day:"numeric",
      hour:"numeric",minute:"2-digit",timeZone:"UTC"});
    const offset = /([+-])(\d{2}):(\d{2})$/.exec(value);
    const minutes = offset ? (Number(offset[2])*60 + Number(offset[3]))*(offset[1] === "+" ? 1 : -1) : 0;
    return fmt.format(Date.parse(value) + minutes*60000) + " UTC" + (minutes ? offset[0] : "");
  }
  function warningPeriod(a, target) {
    const start = a.onset || a.effective, end = a.ends || a.expires;
    const until = agencyTime(end,target);
    if (!until) return "";
    if (Date.parse(start) < Date.parse(end)) {
      const from = agencyTime(start,target);
      const zone = until.slice(until.lastIndexOf(" UTC"));
      return (from.endsWith(zone) ? from.slice(0,-zone.length) : from) + " – " + until;
    }
    return AlertLocale.inLanguage(target,"Until {time}",{time:until});
  }
  // Writes an alert headline and description and instructions into a box
  function body(box, wording) {
    for (const key of ["event","headline","areaDesc","description","instruction"]) {
      if (wording[key]) text(box,"p",wording[key]).className = "alert-verbatim";
    }
  }
  function bulletList(rows, t) {
    const list = document.createElement("ul");
    for (const row of rows) {
      const item = document.createElement("li");
      text(item,"strong",row.displayLabel || t(row.label));
      item.append(" · ",document.createTextNode(row.text));
      list.append(item);
    }
    return list;
  }
  function showSummary(box, versions, t, total) {
    const ready = versions.filter(Boolean);
    const shared = ready.length === total ? ready[0].rows.filter(row => ready.every(version =>
      version.rows.some(other => other.label === row.label && other.text === row.text))) : [];
    box.replaceChildren();
    if (shared.length) box.append(bulletList(shared,t));
    for (const version of ready) {
      const specific = version.rows.filter(row => !shared.some(other =>
        other.label === row.label && other.text === row.text));
      if (specific.length) {
        text(box,"p",version.period);
        box.append(bulletList(specific,t));
      }
    }
    const credits = [...new Set(ready.map(version => version.credit).filter(Boolean))];
    if (credits.length) text(box,"small",credits.join(" · "));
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
    const complete = wording => wording && (wording.description?.trim() || wording.instruction?.trim()) &&
      (!a.description || wording.description?.trim()) && (!a.instruction || wording.instruction?.trim());
    if (target && url) {
      // Shows the agency translation of an alert
      const agencyResult = wording => ({wording, attribution:"Agency translation"});
      const agency = (a.agencyVariants || []).find(v => matches(v.language,target) && complete(v));
      const saved = agency || cachedWording(url,target);
      if (complete(saved)) return agencyResult(saved);
      try {
        const raw = await AlertGapLive.read(url,"application/cap+xml","text",5000,signal);
        if (signal.aborted) return;
        const xml = new DOMParser().parseFromString(raw, "application/xml");
        const cap = xml.documentElement;
        // Reads one field from an alert message
        const rawField = (node, key) => [...node.children].find(x => x.localName === key)?.textContent || "";
        const field = (node, key) => rawField(node,key).trim();
        const candidates = [...cap.children].filter(el => el.localName === "info" && matches(field(el,"language") || "en-US", target));
        const areas = info => [...info.children].filter(n => n.localName === "area");
        const local = candidates.filter(info => areas(info).some(area => [...area.children].some(
          n => n.localName === "geocode" && field(n,"valueName") === "SAME" && field(n,"value").slice(1) === county)));
        const relevant = local.length ? local : candidates.filter(info => !areas(info).some(area =>
          [...area.children].some(n => n.localName === "geocode" && field(n,"valueName") === "SAME")));
        const info = relevant.length === 1 ? relevant[0] : null;
        if (cap.localName === "alert" && field(cap,"identifier") === decodeURI(url.split("/").pop()) && info) {
          const wording = Object.fromEntries(["event","headline","description","instruction"].map(k => [k,rawField(info,k)]));
          wording.areaDesc = areas(info).map(area => field(area,"areaDesc")).filter(Boolean).join("; ");
          if (complete(wording)) {
            cachedWording(url,target,wording);
            return agencyResult(wording);
          }
        }
      } catch { /* Keep the source visible. */ }
    }
    if (signal.aborted) return;
    const wording = await AlertGapTranslation.translate(a,source,target,{signal});
    return {wording, attribution:"Machine translation — needs review", aligned:true};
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
    const t = (key, params) => AlertLocale.inLanguage(target,key,params);
    article.lang = target || AlertLocale.code();
    article.dir = "auto";
    const summary = document.createElement("div");
    summary.className = "alert-summary";
    article.append(summary);
    const title = text(summary,"h3",t("Weather alert"));
    const issued = agencyTime(records[0].sent,target);
    if (issued) {
      const line = text(summary,"p",t("Issued") + " ");
      text(line,"time",issued).dateTime = records[0].sent;
    }
    const content = document.createElement("div");
    summary.append(content);
    const loading = t("Checking for a translation…");
    const unavailable = t("Translation unavailable in {language}.",{language});
    function showStatus(message) {
      content.replaceChildren();
      text(content,"p",message);
      if (records.length === 1) {
        const period = warningPeriod(records[0],target);
        if (period) text(content,"p",period);
      }
    }
    showStatus(loading);
    const versions = [];
    let summaryPriority = Infinity, failed = 0;

    records.forEach((record,index) => {
      const source = record.language || "en-US", url = officialURL(record);
      const period = warningPeriod(record,target);
      const details = document.createElement("details");
      details.className = "alert-full";
      const label = t("Full alert") + (records.length > 1 && period ? " · " + period : "");
      text(details,"summary",label);
      const full = document.createElement("div");
      full.textContent = loading;
      details.append(full);
      article.append(details);
      const link = url ? text(article,"a",t("National Weather Service")) : null;
      if (link) link.href = url;

      function display(result) {
        if (!result || signal.aborted) return;
        const {wording, attribution, aligned} = result;
        const credit = attribution ? t(attribution) : "";
        const priority = (aligned ? records.length : 0) + index;
        if (priority < summaryPriority) {
          summaryPriority = priority;
          title.textContent = wording.event || wording.headline || t("Weather alert");
        }
        const rows = AlertGapSummary.bullets(record,wording,target,aligned);
        if (records.length === 1 && period && !rows.some(row => row.label === "When")) rows.push({label:"When",text:period});
        versions[index] = {rows,period,credit};
        showSummary(content,versions,t,records.length);
        full.replaceChildren();
        if (credit) text(full,"small",credit);
        if (period && records.length === 1) text(full,"p",period);
        body(full,wording);
        if (link) full.append(link);
      }

      if (matches(source,target)) display({wording:record});
      else translation(record,source,target,url,signal,county).then(display).catch(() => {
        if (signal.aborted) return;
        retryNeeded = true;
        full.textContent = unavailable;
        if (++failed === records.length) showStatus(unavailable);
      });
    });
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
      list.replaceChildren(...AlertGapGroups.group(alerts).map(records => card(records,p.language,generation.signal,p.county)));
    }
    return AlertGapLive.nextExpiry(alerts);
  }
  function prepare(language) {
    if (typeof language === "string") AlertGapTranslation.prepare("en",languageCode(language));
  }
  return {render, selection, prepare};
})();
