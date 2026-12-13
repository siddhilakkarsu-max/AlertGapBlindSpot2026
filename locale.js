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
  function setLanguage(name) {
    if (typeof name !== "string" || !name.trim()) return;
    const previous = selected;
    setCurrent(name);
    try {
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
  // Back navigation can restore the old DOM after a selection on another page.
  window.addEventListener("pageshow", event => {
    if (event.persisted) {
      const saved = restore();
      if (saved !== selected) setLanguage(saved);
    }
  });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount, {once:true});
  else queueMicrotask(mount);
  return { t, add, addRows, apply, setLanguage, language: () => selected, code: () => current.code };
})();
