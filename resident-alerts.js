window.ResidentAlerts = (() => {
  const text = (parent, tag, value) => {
    const node = document.createElement(tag);
    node.textContent = value;
    parent.append(node);
    return node;
  };
  const cacheKey = "alertgap-last-local-alerts-v1";
  const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
  let previous = "";
  function selection() {
    const settings = read("alertgap-check-preferences") || {};
    const saved = loadPrefs();
    return {country:settings.country || "US",
      county:settings.country ? settings.county : saved?.fips,
      language:settings.language || saved?.lang || AlertLocale.language()};
  }
  function languageCode(name) {
    const codes = {English:"en", Ilocano:"ilo", Spanish:"es", French:"fr", Arabic:"ar", Hmong:"hmn", Hawaiian:"haw",
      German:"de", Korean:"ko", Japanese:"ja", Vietnamese:"vi", Tagalog:"tl", Italian:"it", Hindi:"hi",
      Russian:"ru", Portuguese:"pt", Somali:"so", Navajo:"nv", "Haitian Creole":"ht",
      "Chinese (Simplified)":"zh-Hans", "Chinese (Traditional)":"zh-Hant"};
    const key = Object.keys(codes).find(k => k.toLowerCase() === name.toLowerCase());
    return codes[key] || (/^[a-z]{2,3}(-[a-zA-Z]{2,4})?$/.test(name) ? name : "");
  }
  const formatTime = value => new Date(value).toLocaleString(AlertLocale.code(), {year:"numeric", month:"short", day:"numeric", hour:"numeric", minute:"2-digit", timeZoneName:"short"});
  function body(box, a, lang) {
    const content = document.createElement("div");
    content.lang = lang;
    content.dir = "auto";
    for (const key of ["headline","description","instruction"]) {
      if (a[key]) text(content, key === "instruction" ? "strong" : "p", a[key]);
    }
    box.append(content);
  }
  function officialURL(a) {
    const id = a.id || a["@id"] || "";
    const urn = id.replace(/^https:\/\/api\.weather\.gov\/alerts\//,"");
    return /^urn:[a-z0-9:._-]+$/i.test(urn) ? "https://api.weather.gov/alerts/" + encodeURI(urn) : "";
  }
  // Match the language on the same CAP message. Template examples cannot
  // supply the place, instructions or deadline of a live incident.
  async function translation(box, a, language, source, target, url) {
    const t = AlertLocale.t;
    const note = text(box, "p", t("Checking for a translation…"));
    if (target && url) {
      try {
        const r = await fetch(url, {headers:{Accept:"application/cap+xml"}, signal:AbortSignal.timeout(8000)});
        if (r.ok) {
          const xml = new DOMParser().parseFromString(await r.text(), "application/xml");
          const cap = xml.documentElement;
          const field = (node, key) => [...node.children].find(x => x.localName === key)?.textContent.trim() || "";
          const candidates = [...cap.children].filter(el => el.localName === "info" && matches(field(el,"language") || "en-US", target));
          const info = candidates.length === 1 ? candidates[0] : null;
          if (cap.localName === "alert" && field(cap,"identifier") === decodeURI(url.split("/").pop()) && info) {
            const wording = Object.fromEntries(["headline","description","instruction"].map(k => [k,field(info,k)]));
            if ((wording.description || wording.instruction) && (!a.instruction || wording.instruction)) {
              note.textContent = t("Agency translation") + " · " + language;
              body(box,wording,target);
              return;
            }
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
  function matches(source, target) {
    if (!target) return false;
    const tag = source.toLowerCase(), wanted = target.toLowerCase();
    return tag === wanted || tag.startsWith(wanted + "-");
  }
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
  function render(counties, snapshot, checked, failed) {
    const p = selection(), t = AlertLocale.t;
    const list = document.getElementById("resident-list"), note = document.getElementById("resident-status");
    const cache = read(cacheKey);
    const saved = cache?.county === p.county && Array.isArray(cache?.alerts) ? cache : null;
    let alerts = [], time = null, status;
    if (p.country !== "US") status = t("Live weather coverage is currently US only.");
    else if (!p.county) status = t("Pick a county, then save your place and language.");
    else {
      alerts = (checked ? snapshot.get(p.county) || [] : saved?.alerts || []).filter(a => AlertGapLive.active(a));
      time = checked || saved?.time;
      const legacy = loadPrefs();
      const name = counties.get(p.county)?.name || saved?.name || (legacy?.fips === p.county && legacy.name) || p.county;
      status = name + " · " + p.language + ". ";
      if (failed) status += t("Feed unavailable. Current warnings are unknown.");
      else if (!checked) status += t("Checking the National Weather Service...");
      else if (!alerts.length) status += t("No active NWS alerts matched this county.");
      if (time) status += " " + t("Last checked {time}.", {time:formatTime(time)});
      if (checked && !failed && (saved?.time !== checked || saved?.name !== name)) {
        try { localStorage.setItem(cacheKey, JSON.stringify({county:p.county,name,time:checked,alerts})); } catch { /* Storage full or disabled. */ }
      }
    }
    if (note.textContent !== status) note.textContent = status;
    const signature = JSON.stringify([p,AlertLocale.code(),alerts]);
    if (signature !== previous) {
      previous = signature;
      list.replaceChildren(...alerts.map(a => card(a,p.language)));
    }
  }
  return {render, selection};
})();
