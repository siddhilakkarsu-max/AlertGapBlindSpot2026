// Interface copy only. Government messages, names and user submissions are separate.
window.AlertLocale = (() => {
  "use strict";
  const settingsKey = "alertgap-check-preferences";
  const standaloneKey = "alertgap-interface-language";
  const locales = [
    { name: "English", code: "en", label: "English", aliases: ["en", "en-us"] },
    { name: "French", code: "fr", label: "Français", aliases: ["fr", "fr-ca", "fr-fr", "français", "francais"] },
    { name: "Ilocano", code: "ilo", label: "Ilokano", aliases: ["ilo", "ilokano"] },
    { name: "Spanish", code: "es", label: "Español", aliases: ["es", "español"] },
    { name: "Arabic", code: "ar", label: "العربية", aliases: ["ar", "العربية"] }
  ];
  const words = { ilo: Object.create(null), es: Object.create(null), ar: Object.create(null), fr: Object.create(null) };
  const missing = new Set();
  const pendingOriginals = new WeakMap();
  let selected = "English", current = locales[0], notice, picker;
  function lookup(name) {
    const folded = name.trim().normalize("NFKC").toLowerCase();
    return locales.find(l => l.name.toLowerCase() === folded || l.aliases.includes(folded));
  }
  function setCurrent(value) {
    const name = typeof value === "string" ? value.trim() : "";
    const match = lookup(name);
    selected = match?.name || name || "English";
    current = match || locales[0];
    document.documentElement.lang = current.code;
    document.documentElement.dir = current.code === "ar" ? "rtl" : "ltr";
  }
  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(settingsKey) || "{}");
      return saved?.language || localStorage.getItem(standaloneKey) || "English";
    } catch { return "English"; }
  }
  function add(catalogs) {
    for (const code of Object.keys(words)) Object.assign(words[code], catalogs[code] || {});
  }
  function addRows(rows) {
    for (const [en, row] of Object.entries(rows || {})) {
      ["ilo", "es", "ar"].forEach((code, i) => { if (row[i]) words[code][en] = row[i]; });
    }
  }
  function updateNotice() {
    if (!notice) return;
    let message = "";
    if (!lookup(selected)) message = selected + " interface is unavailable. Showing English.";
    else if (missing.size) message = ({ilo:"Dadduma a paset ti website ket iti Ingles.", es:"Algunas partes de esta página están en inglés.", ar:"بعض أجزاء هذه الصفحة معروضة بالإنجليزية.", fr:"Certains éléments de cette page sont en anglais."})[current.code] || "";
    if (notice.textContent !== message) notice.textContent = message;
    notice.hidden = !message;
  }
  function t(key, params = {}) {
    let text = key;
    if (current.code !== "en") {
      text = words[current.code][key] || key;
      if (!words[current.code][key] && key) {
        missing.add(key);
        updateNotice();
      }
    }
    return text.replace(/\{([a-zA-Z0-9_]+)\}/g, (placeholder, name) =>
      Object.hasOwn(params, name) ? String(params[name]) : placeholder);
  }
  const attrs = [
    ["data-i18n-placeholder", "placeholder"], ["data-i18n-label", "aria-label"], ["data-i18n-title", "title"]
  ];
  const selector = "[data-i18n]," + attrs.map(([marker]) => "[" + marker + "]").join(",");
  function apply(root = document) {
    function translateElement(el) {
      const initial = pendingOriginals.get(el) || {};
      const getKey = (marker, initialText) => {
        if (!Object.hasOwn(initial, marker)) initial[marker] = initialText.trim().replace(/\s+/g, " ");
        return el.getAttribute(marker) || initial[marker];
      };
      if (el.hasAttribute("data-i18n")) {
        const key = getKey("data-i18n", el.textContent);
        if (el.tagName === "OPTION" && !el.hasAttribute("value")) el.value = key;
        const text = t(key, el.dataset.i18nVars ? JSON.parse(el.dataset.i18nVars) : {});
        if (el.textContent !== text) el.textContent = text;
        if (current.code !== "en" && !words[current.code][key]) el.lang = "en";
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
  function refreshPicker() {
    if (!picker) return;
    picker.replaceChildren(...locales.map(l => new Option(l.label, l.name)));
    if (!lookup(selected)) picker.add(new Option(selected, selected));
    picker.value = selected;
    updateNotice();
  }
  function setLanguage(name, persist = true) {
    if (typeof name !== "string" || !name.trim()) return;
    const previous = selected;
    setCurrent(name);
    if (persist) try {
      const saved = JSON.parse(localStorage.getItem(settingsKey) || "{}");
      localStorage.setItem(settingsKey, JSON.stringify({...saved, language:selected}));
      localStorage.setItem(standaloneKey, selected);
    } catch { /* The current page still uses the selected language. */ }
    if (previous === selected) return;
    missing.clear();
    refreshPicker();
    apply();
    window.dispatchEvent(new CustomEvent("alertgap:language", {detail:{language:selected, code:current.code}}));
  }
  function mount() {
    const header = document.querySelector("header");
    if (!header || picker) return;
    let host = document.querySelector("[data-language-picker]");
    if (!host) { host = document.createElement("div"); header.append(host); }
    host.classList.add("site-locale");
    const label = document.createElement("label");
    label.htmlFor = "site-language";
    label.dataset.i18n = "Language";
    picker = document.createElement("select");
    picker.id = "site-language";
    picker.dir = "auto";
    host.replaceChildren(label, picker);
    picker.addEventListener("change", () => setLanguage(picker.value));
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
  addRows(window.AlertGapCheckCopy);
  addRows(window.AlertGapLibraryCopy);
  addRows({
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
    "Gap map":["Mapa dagiti kurang a ballaag","Mapa de cobertura","خريطة التغطية"],
    "Check a translation":["Sukimaten ti patarus","Revisar una traducción","مراجعة ترجمة"],
    "Check an alert translation":["Sukimaten ti patarus ti ballaag","Revisar la traducción de una alerta","مراجعة ترجمة تنبيه"],
    "Translation library":["Biblioteka dagiti patarus","Biblioteca de traducciones","مكتبة الترجمات"],
    "About":["Maipapan iti AlertGap","Acerca de AlertGap","عن AlertGap"],
    "Practice alert":["Pagwadan a ballaag","Alerta de práctica","تنبيه تجريبي"],
    "Gap brief":["Ababa a report","Informe de cobertura","ملخص فجوة التغطية"],
    "Detailed limitations (English)":["Dagiti limitasion (iti Ingles)","Limitaciones en detalle (en inglés)","تفاصيل القيود (بالإنجليزية)"],
    "Pilot and outreach plans (English)":["Dagiti plano para iti panangpadas ken panagtrabaho iti komunidad (iti Ingles)","Planes de prueba y trabajo comunitario (en inglés)","خطط التجربة والتواصل المجتمعي (بالإنجليزية)"],
    "Main":["Kangrunaan","Principal","القائمة الرئيسية"]
  });
  setCurrent(restore());
  function followSavedLanguage() {
    const saved = restore();
    if (saved !== selected) setLanguage(saved, false);
  }
  window.addEventListener("storage", event => {
    if (event.key === settingsKey || event.key === standaloneKey || event.key === null) followSavedLanguage();
  });
  // Back navigation can restore the old DOM after a selection on another page.
  window.addEventListener("pageshow", event => {
    if (event.persisted) followSavedLanguage();
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true});
  else queueMicrotask(mount);
  return { t, add, addRows, apply, setLanguage, language: () => selected, code: () => current.code };
})();
