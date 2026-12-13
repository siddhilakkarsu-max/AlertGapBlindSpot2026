// Translates only public NWS warning fields. The browser language pack is preferred.
window.AlertGapTranslation = (() => {
  const fields = ["event", "headline", "description", "instruction", "areaDesc"];
  const segments = new Map();
  const pending = new Map();
  const utf8 = new TextEncoder();
  let currentPack = null;
  let quotaRetry = 0;
  const unavailable = () => new Error("Translation unavailable");

  function locale(code) {
    const tag = new Intl.Locale(code);
    return [tag.language, tag.script].filter(Boolean).join("-");
  }

  function sameLocale(code, requested) {
    try {
      const actual = new Intl.Locale(code).maximize();
      const desired = new Intl.Locale(requested);
      return actual.language === desired.language && (!desired.script || actual.script === desired.script);
    } catch { return false; }
  }

  function openPack(source, target) {
    const key = source + "|" + target;
    if (currentPack?.key === key) return currentPack.session;
    const old = currentPack;
    if (old) old.session.then(translator => translator?.destroy?.());
    const entry = {key};
    currentPack = entry;
    try {
      // Call create during the selection gesture, before a county/feed/CAP request can consume it.
      entry.session = Promise.resolve(window.Translator.create({sourceLanguage:source, targetLanguage:target}));
    } catch {
      entry.session = Promise.resolve(null);
    }
    entry.session = entry.session.catch(() => null).then(translator => {
      if (!translator && currentPack === entry) currentPack = null;
      return translator;
    });
    return entry.session;
  }

  function prepare(source, target) {
    if (!window.Translator || !target || !source) return;
    try {
      source = locale(source);
      target = locale(target);
      if (source !== target) openPack(source,target);
    } catch { /* Free-form language names can lack an ISO code. */ }
  }

  async function devicePack(source, target) {
    if (!window.Translator) return null;
    if (currentPack?.key === source + "|" + target) return currentPack.session;
    if (await window.Translator.availability({sourceLanguage:source, targetLanguage:target}) === "available") {
      return openPack(source,target);
    }
    return null;
  }

  async function within(promise, ms) {
    let timer;
    try {
      return await Promise.race([promise, new Promise((_, reject) => {
        timer = setTimeout(() => reject(unavailable()), ms);
      })]);
    } finally { clearTimeout(timer); }
  }

  // Preserve paragraph and bullet breaks. Single newlines in NWS prose are often line wrapping.
  function blocks(text) {
    return text.replace(/\r\n?/g,"\n").split(/(\n[ \t]*\n(?:[ \t]*\n)*|\n(?=[ \t]*[*•-]\s))/)
      .map((part, index) => index % 2 ? part : part.replace(/\n[ \t]*/g," ").trim());
  }

  function chunks(paragraph) {
    const parts = [];
    let remaining = paragraph;
    while (utf8.encode(remaining).length > 500) {
      let bytes = 0, index = 0, space = 0, sentence = 0;
      for (const char of remaining) {
        bytes += utf8.encode(char).length;
        if (bytes > 500) break;
        if (/\s/.test(char)) {
          space = index;
          if (/[.!?]/.test(remaining[index-1])) sentence = index;
        }
        index += char.length;
      }
      const cut = sentence || space;
      if (!cut) throw unavailable();
      parts.push(remaining.slice(0,cut));
      remaining = remaining.slice(cut).trimStart();
    }
    parts.push(remaining);
    return parts;
  }

  function decodeText(value) {
    const escaped = document.createElement("textarea");
    escaped.innerHTML = value.replaceAll("<", "&lt;");
    return escaped.value.trim();
  }

  async function fetchSegment(value, source, target) {
    if (Date.now() < quotaRetry) throw unavailable();
    const url = new URL("https://api.mymemory.translated.net/get");
    url.search = new URLSearchParams({q:value, langpair:source + "|" + target, mt:"1"});
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    try {
      const response = await fetch(url, {credentials:"omit", referrerPolicy:"no-referrer", signal:controller.signal});
      if (response.status === 429) {
        quotaRetry = Date.now() + 60000;
        throw unavailable();
      }
      if (!response.ok) throw unavailable();
      const data = await response.json();
      if (data.quotaFinished || Number(data.responseStatus) === 429) quotaRetry = Date.now() + 60000;
      if (data.quotaFinished || Number(data.responseStatus) !== 200 || !Array.isArray(data.matches)) throw unavailable();
      // A fuzzy or user-contributed memory can change the action, place, or deadline.
      const match = data.matches.find(m => m && m.id === 0 && m["created-by"] === "MT!" &&
        m.segment === value && sameLocale(m.source,source) && sameLocale(m.target,target) && typeof m.translation === "string");
      if (!match) throw unavailable();
      const translated = decodeText(match.translation);
      if (!translated) throw unavailable();
      return translated;
    } finally { clearTimeout(timer); }
  }

  // In-flight requests can be shared across alerts without tying them to a single card's lifetime.
  async function sharedSegment(value, source, target, field) {
    const key = JSON.stringify([source,target,value]);
    if (segments.has(key)) {
      const cached = segments.get(key);
      try { assertProseChanged(field,value,cached); return cached; }
      catch { segments.delete(key); }
    }
    let task = pending.get(key);
    if (!task) {
      task = fetchSegment(value,source,target).finally(() => pending.delete(key));
      pending.set(key,task);
    }
    const result = await task;
    assertProseChanged(field,value,result);
    if (segments.size >= 256 && !segments.has(key)) segments.delete(segments.keys().next().value);
    segments.set(key,result);
    return result;
  }

  function assertProseChanged(field, source, result) {
    if (field !== "description" && field !== "instruction") return;
    const comparable = s => s.replace(/\s+/g," ").trim().toLowerCase();
    const prose = source.replace(/(?:https?:\/\/|www\.)\S+|\b[\w.-]+\.(?:gov|org|com|net)\b\S*/gi,"");
    if (/\p{L}{3,}/u.test(prose) && comparable(source) === comparable(result)) throw unavailable();
  }

  async function translateFields(alert, translateBlock, signal) {
    const output = {};
    for (const field of fields) {
      if (typeof alert[field] !== "string" || !alert[field].trim()) continue;
      const parts = blocks(alert[field]);
      for (let i=0; i<parts.length; i+=2) {
        if (signal?.aborted) throw unavailable();
        if (!parts[i]) continue;
        const result = await translateBlock(parts[i], field);
        if (typeof result !== "string" || !result.trim()) throw unavailable();
        assertProseChanged(field,parts[i],result);
        parts[i] = result.trim();
      }
      output[field] = parts.join("");
    }
    // Agency names and local place names can legitimately stay the same. The warning itself must translate.
    const meaningful = ["description","instruction"].filter(key => output[key]);
    const comparable = value => value.replace(/\s+/g," ").trim().toLocaleLowerCase();
    if (!meaningful.length || meaningful.every(key => comparable(alert[key]) === comparable(output[key]))) throw unavailable();
    if (signal?.aborted) throw unavailable();
    return output;
  }

  async function translate(alert, source, target, {signal} = {}) {
    source = locale(source);
    target = locale(target);
    if (source === target || signal?.aborted) throw unavailable();
    try {
      const device = await within(devicePack(source,target),1500);
      if (device) return await translateFields(alert, p => within(device.translate(p),5000), signal);
    } catch { /* An unavailable or downloading model can still use the public-alert fallback. */ }
    const id = String(alert.id || alert["@id"] || "").replace(/^https:\/\/api\.weather\.gov\/alerts\//, "");
    if (signal?.aborted || !/^urn:[a-z0-9._:-]+$/i.test(id) || alert.status !== "Actual" ||
        !["Alert","Update"].includes(alert.messageType)) throw unavailable();
    return translateFields(alert, async (part,field) => {
      const texts = [];
      for (const chunk of chunks(part)) {
        if (signal?.aborted) throw unavailable();
        texts.push(await sharedSegment(chunk,source,target,field));
      }
      return texts.join(" ");
    }, signal);
  }

  // UI translations use the same device pack as warnings. Only the locale module's
  // published English labels enter this path, before values such as a county are filled in.
  async function translateLabels(keys, code, signal) {
    const target = locale(code);
    const results = [];
    if (target === "en" || signal.aborted) return results;
    let device;
    try { device = await within(devicePack("en", target), 1500); } catch { /* Try the public copy below. */ }
    const separator = " ||| ";
    const waiting = [];
    for (const key of keys) {
      if (signal.aborted) return results;
      if (device) {
        try {
          const value = await within(device.translate(key), 3500);
          if (typeof value === "string" && value.trim()) {
            results.push([key,value.trim()]);
            continue;
          }
        } catch { device = null; }
      }
      waiting.push(key);
    }
    // Pack short labels together within the existing 500-byte limit. Never guess
    // which button a translation belongs to if the provider drops a separator.
    while (waiting.length && !signal.aborted && navigator.onLine !== false) {
      const batch = [waiting.shift()];
      while (waiting.length && utf8.encode([...batch,waiting[0]].join(separator)).length <= 500) {
        batch.push(waiting.shift());
      }
      try {
        const parts = [];
        for (const chunk of chunks(batch.join(separator))) {
          if (signal.aborted) return results;
          parts.push(await sharedSegment(chunk,"en",target,"interface"));
        }
        const values = parts.join(" ").split(/\s*\|\s*\|\s*\|\s*/);
        if (values.length === batch.length) batch.forEach((key,i) => results.push([key,values[i].trim()]));
      } catch { break; }
    }
    return results;
  }

  return {prepare,translate,translateLabels};
})();
