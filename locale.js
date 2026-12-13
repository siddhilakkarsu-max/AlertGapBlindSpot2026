// Two separate settings where the site language changes buttons and headings and the alert
// language changes which alerts and translations the tools show
window.AlertLocale = (() => {
  "use strict";
  const settingsKey = "alertgap-check-preferences";
  const standaloneKey = "alertgap-interface-language";
  // The old controls now share one language. Keep the legacy keys for returning visitors.
  const {choices:locales, lookup:findLanguage} = window.AlertGapLanguages;
  const words = Object.create(null);
  const publicKeys = new Set();
  const missing = new Set();
  const pendingOriginals = new WeakMap();
  let selected = "English", current = locales[0], notice, picker;  // Selected is the alert language and current is the site language
  // Finds one of the five interface languages by name or code
  function lookup(name) {
    return findLanguage(name);
  }
  const languageCode = name => lookup(name)?.code || "";
  // Alert language can be any language name
  function setSelected(value) {
    const name = typeof value === "string" ? value.trim() : "";
    selected = lookup(name)?.name || name || "English";
  }
  // Site language is one of the five interface languages or English
  function setCurrent(value) {
    current = lookup(value) || locales[0];
    words[current.code] ||= Object.create(null);
    document.documentElement.lang = current.code;
    document.documentElement.dir = /^(ar|ur|he|fa|yi|ps|sd|ug|dv|ckb)(-|$)/i.test(current.code) ||
      /-(Arab|Hebr|Thaa|Adlm)(-|$)/i.test(current.code) ? "rtl" : "ltr";
    resetCopy();
  }
  // The saved alert language or English
  function restore() {
    // A damaged legacy entry must not prevent another saved choice from loading.
    for (const [key,field] of [[settingsKey,"language"],["alertgap-last-live-area-v1","language"],["alertgap-my-place","lang"]]) {
      try {
        const value = JSON.parse(localStorage.getItem(key))?.[field];
        if (typeof value === "string" && value.trim()) return value;
      } catch { /* Continue to the next source. */ }
    }
    return restoreInterface();
  }
  // The saved site language or English
  function restoreInterface() {
    try { return localStorage.getItem(standaloneKey) || "English"; } catch { return "English"; }
  }
  // Adds interface translations grouped by language
  function add(catalogs) {
    for (const [code, rows] of Object.entries(catalogs || {})) {
      const bucket = words[code] ||= Object.create(null);
      for (const [key,value] of Object.entries(rows || {})) {
        publicKeys.add(key);
        if (value) bucket[key] = value;
      }
    }
  }
  // Adds interface translations given as rows in Ilocano and Spanish and Arabic order
  function addRows(rows) {
    for (const [en, row] of Object.entries(rows || {})) {
      publicKeys.add(en);
      ["ilo", "es", "ar"].forEach((code, i) => {
        if (row[i]) (words[code] ||= Object.create(null))[en] = row[i];
      });
    }
  }
  add(window.AlertGapInterfaceCopy);
  add(window.AlertGapActionCopy);
  add(window.AlertGapLiveCopy);

  // The cache stores only public UI templates, never interpolated values or user input.
  // Keep it separate from the warning wording, feedback and community review records.
  let copy;
  const tokens = text => (text.match(/\{\w+\}|\[[A-Z_ ]+\]/g) || []).sort().join("|");
  function validLabel(key, value) {
    return typeof value === "string" && value.trim() && !/[<>]/.test(value) &&
      value.length <= key.length * 5 + 100 && tokens(key) === tokens(value);
  }
  function resetCopy() {
    copy?.controller.abort();
    clearTimeout(copy?.timer);
    const cacheKey = "alertgap-ui-v1:" + current.code;
    copy = {cacheKey, controller:new AbortController(), cache:Object.create(null),
      queue:new Set(), attempted:new Set(), busy:false};
    missing.clear();
    if (current.code === "en") return;
    try {
      const saved = JSON.parse(localStorage.getItem(cacheKey) || "{}");
      for (const [key,value] of Object.entries(saved)) {
        if (validLabel(key,value)) copy.cache[key] = value;
      }
    } catch { /* Translation also works without storage. */ }
  }
  function requestLabel(key) {
    if (!publicKeys.has(key) || copy.attempted.has(key) || !/[a-z]/i.test(key)) return;
    copy.attempted.add(key);
    copy.queue.add(key);
    if (!copy.busy && !copy.timer) copy.timer = setTimeout(fetchLabels,80);
  }
  async function fetchLabels() {
    const state = copy;
    state.timer = null;
    state.busy = true;
    const keys = [...state.queue].filter(key => !words[current.code][key]);
    state.queue.clear();
    try {
      // Only one batch per page runs at once. Ignore replies for a previous language.
      const entries = await AlertGapTranslation.translateLabels(keys,current.code,state.controller.signal);
      if (copy !== state) return;
      let changed = false;
      for (const [key,value] of entries) {
        if (!validLabel(key,value) || key.toLowerCase() === value.toLowerCase()) continue;
        state.cache[key] = value;
        missing.delete(key);
        changed = true;
      }
      if (changed) {
        try { localStorage.setItem(state.cacheKey,JSON.stringify(state.cache)); } catch { /* Not saved. */ }
        apply();
        updateNotice();
        // Updating labels is not a language change. Leave forms and practice answers intact.
        window.dispatchEvent(new Event("alertgap:copy"));
      }
    } catch { /* The marked English fallback stays readable on failure. */ }
    finally {
      state.busy = false;
      if (copy === state && state.queue.size) state.timer = setTimeout(fetchLabels,80);
    }
  }
  window.addEventListener("online", () => {
    copy.attempted.clear();
    for (const key of missing) requestLabel(key);
  });
  function labelFor(key) {
    return words[current.code][key] || words[current.base]?.[key] || copy.cache[key];
  }
  // Shows a notice when some text has no translation and appears in English
  function updateNotice() {
    if (!notice) return;
    let message = "";
    const fallback = "Some text is in English.";
    if (missing.size || selected !== current.name) message = ({ilo:"Dadduma a paset ti website ket iti Ingles.", es:"Algunas partes de esta página están en inglés.", ar:"بعض أجزاء هذه الصفحة معروضة بالإنجليزية.", fr:"Certains éléments de cette page sont en anglais."})[current.code] || labelFor(fallback) || fallback;
    notice.lang = message === fallback ? "en" : current.code;
    if (notice.textContent !== message) notice.textContent = message;
    notice.hidden = !message;
  }
  // Translates one piece of interface text into the site language and fills in values
  function t(key, params = {}) {
    let text = key;
    if (current.code !== "en" && current.base !== "en") {
      const translated = labelFor(key);
      text = translated || key;
      if (!translated && key) {
        const first = !missing.size;
        missing.add(key);
        requestLabel(key);
        if (first) updateNotice();
      }
    }
    return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (placeholder, name) =>
      Object.hasOwn(params, name) ? String(params[name]) : placeholder);
  }
  const attrs = [
    ["data-i18n-placeholder", "placeholder"], ["data-i18n-label", "aria-label"], ["data-i18n-title", "title"]
  ];
  const selector = "[data-i18n]," + attrs.map(([marker]) => "[" + marker + "]").join(",");
  // Translates every marked element inside part of the page
  function apply(root = document) {
    // Translates one marked element and remembers its English so it can switch back
    function translateElement(el) {
      if (el.closest("details[data-reference]:not([open]) > div")) return;
      const initial = pendingOriginals.get(el) || {};
      // The English text to translate
      const getKey = (marker, initialText) => {
        if (!Object.hasOwn(initial, marker)) initial[marker] = initialText.trim().replace(/\s+/g, " ");
        return el.getAttribute(marker) || initial[marker];
      };
      if (el.hasAttribute("data-i18n")) {
        const key = getKey("data-i18n", el.textContent);
        if (el.tagName === "OPTION" && !el.hasAttribute("value")) el.value = key;
        const text = t(key, el.dataset.i18nVars ? JSON.parse(el.dataset.i18nVars) : {});
        if (el.textContent !== text) el.textContent = text;
        if (current.code !== "en" && current.base !== "en" && !labelFor(key)) el.lang = "en";
        else if (el.lang === "en") el.removeAttribute("lang");
      }
      for (const [marker, attr] of attrs) {
        if (el.hasAttribute(marker)) el.setAttribute(attr, t(getKey(marker, el.getAttribute(attr) || "")));
      }
      pendingOriginals.set(el, initial);
    }
    if (root.matches?.(selector)) translateElement(root);
    root.querySelectorAll(selector).forEach(translateElement);
  }
  // Register only published templates. The parameters, such as names and locations, stay local.
  function registerTemplates(root) {
    root.querySelectorAll(selector).forEach(el => {
      if (el.hasAttribute("data-i18n")) publicKeys.add(el.dataset.i18n || el.textContent.trim().replace(/\s+/g," "));
      for (const [marker] of attrs) if (el.hasAttribute(marker)) publicKeys.add(el.getAttribute(marker));
    });
  }
  // Rebuilds the site language menu
  function refreshPicker() {
    if (!picker) return;
    picker.replaceChildren(...locales.map(l => new Option(l.label, l.name)));
    if (!locales.some(l => l.name === selected)) picker.add(new Option(current.name === selected ? current.label : selected,selected));
    picker.value = selected;
    updateNotice();
  }
  // Changes the alert language only. Pages listen for "alertgap:language" and redraw their alerts.
  // Changes only the alert language and tells pages to redraw their alerts
  function setLanguage(name, persist = true, source = "local") {
    if (typeof name !== "string" || !name.trim()) return;
    const previous = selected;
    setSelected(name);
    if (persist) try {
      const saved = JSON.parse(localStorage.getItem(settingsKey) || "{}");
      if (saved?.language !== selected) localStorage.setItem(settingsKey, JSON.stringify({...saved, language:selected}));
    } catch { /* The current page still uses the selected language. */ }
    if (previous === selected) return;
    setCurrent(selected);
    if (navigator.userActivation?.isActive && current.code !== "en") window.AlertGapTranslation?.prepare("en",current.code);
    refreshPicker();
    apply();
    updateNotice();
    window.dispatchEvent(new CustomEvent("alertgap:language", {detail:{language:selected, code:current.code, source}}));
  }
  // Changes the site language only (the header menu). Redraws all marked text, then tells pages to
  // redraw text they build themselves.
  // Changes only the site language and redraws all marked text
  function setInterface(name, persist = true, source = "local") {
    // Both pickers now use the same preference and trigger a single redraw.
    setLanguage(name,persist,source);
  }
  // Adds the site language menu to the header and translates the page
  function mount() {
    const header = document.querySelector("header");
    if (!header || picker) return;
    let host = document.querySelector("[data-language-picker]");
    if (!host) { host = document.createElement("div"); header.append(host); }
    host.classList.add("site-locale");
    // Only the templates supplied by the site are eligible for remote translation.
    registerTemplates(document);
    // Translate long reference sections on demand to save data on a phone.
    document.querySelectorAll("details[data-reference]").forEach(details => {
      details.addEventListener("toggle", () => { if (details.open) apply(details); });
    });
    const label = document.createElement("label");
    label.htmlFor = "site-language";
    label.dataset.i18n = "Site language";
    picker = document.createElement("select");
    picker.id = "site-language";
    picker.dir = "auto";
    host.replaceChildren(label, picker);
    picker.addEventListener("change", () => setInterface(picker.value));
    notice = document.querySelector("[data-language-notice]");
    if (!notice) { notice = document.createElement("p"); notice.dataset.languageNotice = ""; header.after(notice); }
    notice.classList.add("locale-notice");
    notice.setAttribute("role", "status");
    refreshPicker();
    apply();
    updateNotice();
  }
  addRows(window.AlertGapSiteCopy);
  add({fr: window.AlertGapFrenchCopy});
  add({fr:{
    "Detailed limitations":"Limites détaillées", "Pilot and outreach plans":"Projets pilotes et sensibilisation",
    "Home":"Accueil", "Live alerts":"Alertes en cours", "All tools":"Tous les outils",
    "Saved county":"Comté enregistré", "Alert language":"Langue des alertes",
    "Skip to content":"Aller au contenu", "Site language":"Langue du site"
  }});
  addRows(window.AlertGapCheckCopy);
  addRows(window.AlertGapLibraryCopy);
  addRows({
    "Home":["Umuna a panid","Inicio","الرئيسية"],
    "Live alerts":["Dagiti agdama a ballaag","Alertas actuales","التنبيهات الحالية"],
    "All tools":["Amin nga alikamen","Todas las herramientas","جميع الأدوات"],
    "Saved county":["Naidulin a kondado","Condado guardado","المقاطعة المحفوظة"],
    "Alert language":["Pagsasao dagiti ballaag","Idioma de las alertas","لغة التنبيهات"],
    "Skip to content":["Mapan iti linaon","Saltar al contenido","انتقل إلى المحتوى"],
    "Live alerts for my area":["Dagiti agdama a ballaag iti lugarko","Alertas en mi zona","التنبيهات في منطقتي"],
    "Refresh alerts":["Pabaroen dagiti ballaag","Actualizar alertas","تحديث التنبيهات"],
    "Original alert":["Orihinal a ballaag","Alerta original","التنبيه الأصلي"],
    "Feed unavailable. Current warnings are unknown.":["Saan a maala dagiti agdama a ballaag.","Sin conexión con el servicio. Se desconocen las alertas actuales.","تعذّر الاتصال بالخدمة. التنبيهات الحالية غير معروفة."],
    "Last checked {time}.":["Naudi a nasukimat {time}.","Última consulta: {time}.","آخر تحقق: {time}."],
    "Choose a US county to see its live warnings.":["Pilien ti county iti Estados Unidos tapno makita dagiti ballaag.","Elige un condado de EE. UU. para ver sus alertas.","اختر مقاطعة أمريكية لعرض تنبيهاتها."],
    "Live weather coverage is currently US only.":["Dagiti agdama a ballaag ti paniempo ket para laeng iti Estados Unidos.","Por ahora, las alertas del tiempo solo cubren EE. UU.","تنبيهات الطقس الحالية تغطي الولايات المتحدة فقط."],
    "No active NWS alerts matched this county.":["Awan ti agdama a ballaag ti NWS a naidilig iti daytoy a county.","No se encontraron alertas activas del NWS para este condado.","لم نجد تنبيهات طقس نشطة لهذه المقاطعة."],
    "No verified translation in {language}.":["Awan pay ti napasingkedan a patarus iti {language}.","No hay traducción verificada en {language}.","لا توجد ترجمة معتمدة بلغة {language}."],
    "Translate on this device":["Ipatarus iti daytoy a dispositivo","Traducir en este dispositivo","ترجمة على هذا الجهاز"],
    "Agency translation":["Patarus ti ahensia","Traducción de la agencia","ترجمة الجهة المصدرة"],
    "Checking for a translation…":["Suksukimaten ti patarus…","Buscando traducción…","جارٍ البحث عن ترجمة…"],
    "Preparing translation…":["Isagsagana ti patarus…","Preparando traducción…","جارٍ إعداد الترجمة…"],
    "Translation unavailable. Read the original below.":["Awan ti patarus. Basaen ti orihinal iti baba.","Traducción no disponible. Lee el original abajo.","تعذّرت الترجمة. اقرأ الأصل أدناه."],
    "Machine translation — needs review":["Patarus ti makina — masapul a masukimat","Traducción automática pendiente de revisión","ترجمة آلية بحاجة إلى مراجعة"],
    "Pick a county, then save your place and language.":["Pilien ti county, kalpasanna idulin ti lugar ken pagsasaom.","Elige un condado y guarda tu lugar e idioma.","اختر مقاطعة ثم احفظ مكانك ولغتك."],
    "Language":["Pagsasao","Idioma","اللغة"],
    "Site language":["Pagsasao ti website","Idioma del sitio","لغة الموقع"],
    "Gap map":["Mapa dagiti kurang a ballaag","Mapa de cobertura","خريطة التغطية"],
    "Check a translation":["Sukimaten ti patarus","Revisar una traducción","مراجعة ترجمة"],
    "Check an alert translation":["Sukimaten ti patarus ti ballaag","Revisar la traducción de una alerta","مراجعة ترجمة تنبيه"],
    "Translation library":["Biblioteka dagiti patarus","Biblioteca de traducciones","مكتبة الترجمات"],
    "About":["Maipapan iti AlertGap","Acerca de AlertGap","عن AlertGap"],
    "Practice alert":["Pagwadan a ballaag","Alerta de práctica","تنبيه تجريبي"],
    "Gap brief":["Ababa a report","Informe de cobertura","ملخص فجوة التغطية"],
    "Detailed limitations":["Dagiti limitasion","Limitaciones en detalle","تفاصيل القيود"],
    "Pilot and outreach plans":["Dagiti plano para iti panangpadas ken panagtrabaho iti komunidad","Planes de prueba y trabajo comunitario","خطط التجربة والتواصل المجتمعي"],
    "Detailed limitations (English)":["Dagiti limitasion (iti Ingles)","Limitaciones en detalle (en inglés)","تفاصيل القيود (بالإنجليزية)"],
    "Pilot and outreach plans (English)":["Dagiti plano para iti panangpadas ken panagtrabaho iti komunidad (iti Ingles)","Planes de prueba y trabajo comunitario (en inglés)","خطط التجربة والتواصل المجتمعي (بالإنجليزية)"],
    "Main":["Kangrunaan","Principal","القائمة الرئيسية"]
  });
  setSelected(restore());
  setCurrent(selected);
  // Follows language changes made in another tab or by the back button
  function followSavedLanguage() {
    const saved = restore();
    if (saved !== selected) setLanguage(saved, false, "restore");
  }
  window.addEventListener("storage", event => {
    if (event.key === settingsKey || event.key === standaloneKey || event.key === null) followSavedLanguage();
  });
  // The back button can bring back an old page after a choice on another page
  window.addEventListener("pageshow", event => {
    if (event.persisted) followSavedLanguage();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true});
  else queueMicrotask(mount);
  function inLanguage(code, key, params = {}) {
    const catalog = lookup(code || "");
    if (!catalog || catalog.code === current.code) return t(key, params);
    const value = words[catalog.code]?.[key] || key;
    return value.replace(/\{([a-zA-Z0-9_]+)\}/g, (placeholder, name) =>
      Object.hasOwn(params, name) ? String(params[name]) : placeholder);
  }
  return { languages:locales, registerTemplates, languageCode, t, inLanguage, add, addRows, apply, setLanguage, setInterface, language: () => selected, code: () => current.code };
})();
