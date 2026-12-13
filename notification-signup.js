// Contacts stay in this form until the resident requests a code. The browser never stores them.
window.ResidentNotifications = (() => {
  "use strict";
  const copy = {
    "Signup is paused until the weather feed updates.": ["Naisardeng pay ti panagpalista agingga a mapabaro dagiti datos ti paniempo.","El registro está en pausa hasta que se actualicen las alertas del tiempo.","التسجيل متوقف مؤقتًا حتى تتحدّث بيانات الطقس.","Les inscriptions reprendront après la mise à jour des alertes météo."],
    "Stop these alerts": ["Isardeng dagitoy a ballaag","Dejar de recibir estas alertas","إيقاف هذه التنبيهات","Arrêter ces alertes"],
    "Get alerts by email or text": ["Umawat kadagiti ballaag babaen ti email wenno text","Recibir alertas por correo o SMS","تلقَّ التنبيهات بالبريد أو الرسائل النصية","Recevoir les alertes par courriel ou SMS"],
    "Get weather alerts for {county}, even when this website is closed.": ["Umawat kadagiti ballaag ti paniempo para iti {county}, uray nakaserra ti website.","Recibe alertas del tiempo para {county}, incluso con el sitio cerrado.","تلقَّ تنبيهات الطقس في {county} حتى عند إغلاق الموقع.","Recevez les alertes météo pour {county}, même si le site est fermé."],
    "Email and text signup is currently unavailable.": ["Saan pay a magun-od ti panagpalista iti email ken text.","El registro por correo y SMS no está disponible en este momento.","التسجيل بالبريد والرسائل النصية غير متاح حاليًا.","L’inscription par courriel ou SMS est actuellement indisponible."],
    "Email alerts are currently unavailable.": ["Saan pay a magun-od dagiti ballaag iti email.","Las alertas por correo no están disponibles en este momento.","تنبيهات البريد غير متاحة حاليًا.","Les alertes par courriel sont actuellement indisponibles."],
    "Text alerts are currently unavailable.": ["Saan pay a magun-od dagiti ballaag iti text.","Las alertas por SMS no están disponibles en este momento.","التنبيهات النصية غير متاحة حاليًا.","Les alertes par SMS sont actuellement indisponibles."],
    "Email address": ["Adres ti email","Correo electrónico","البريد الإلكتروني","Adresse courriel"],
    "Phone number with country code": ["Numero ti telepono agraman ti kodigo ti pagilian","Número de teléfono con código de país","رقم الهاتف مع رمز البلد","Numéro avec indicatif du pays"],
    "Email me a code": ["Ipatulod ti kodigo iti emailko","Enviarme un código por correo","أرسل رمزًا بالبريد","M’envoyer un code par courriel"],
    "Text me a code": ["Ipatulod ti kodigo iti text","Enviarme un código por SMS","أرسل رمزًا برسالة نصية","M’envoyer un code par SMS"],
    "Six-digit code": ["Kodigo nga innem a numero","Código de seis cifras","الرمز المكوّن من ستة أرقام","Code à six chiffres"],
    "Turn on email alerts": ["Irugi dagiti ballaag iti email","Activar alertas por correo","فعّل تنبيهات البريد","Activer les alertes par courriel"],
    "Turn on text alerts": ["Irugi dagiti ballaag iti text","Activar alertas por SMS","فعّل التنبيهات النصية","Activer les alertes par SMS"],
    "Each alert has a link to stop messages. Text message rates may apply.": ["Adda ti silpo iti tunggal ballaag tapno isardeng dagiti mensahe. Mabalin nga adda bayad ti text.","Cada alerta incluye un enlace para dejar de recibir mensajes. Pueden aplicarse tarifas por SMS.","يتضمن كل تنبيه رابطًا لإيقاف الرسائل. قد تطبّق رسوم الرسائل النصية.","Chaque alerte contient un lien de désinscription. Des frais de SMS peuvent s’appliquer."],
    "Sending…": ["Maipatulod…","Enviando…","جارٍ الإرسال…","Envoi…"],
    "Enter the code we sent. It expires in 10 minutes.": ["Isurat ti kodigo nga impatulodmi. Agpatingga iti 10 a minuto.","Ingresa el código que enviamos. Vence en 10 minutos.","أدخل الرمز المرسل. تنتهي صلاحيته خلال 10 دقائق.","Saisissez le code envoyé. Il expire dans 10 minutes."],
    "Email alerts are on for {county}.": ["Nairugi dagiti ballaag iti email para iti {county}.","Las alertas por correo están activas para {county}.","تنبيهات البريد مفعّلة في {county}.","Les alertes par courriel sont activées pour {county}."],
    "Text alerts are on for {county}.": ["Nairugi dagiti ballaag iti text para iti {county}.","Las alertas por SMS están activas para {county}.","التنبيهات النصية مفعّلة في {county}.","Les alertes par SMS sont activées pour {county}."],
    "Check the code or request a new one.": ["Kitaen ti kodigo wenno agkiddaw iti baro.","Revisa el código o solicita uno nuevo.","تحقق من الرمز أو اطلب رمزًا جديدًا.","Vérifiez le code ou demandez-en un nouveau."],
    "Check the contact details and try again.": ["Kitaen ti impormasion ken padasen manen.","Revisa los datos de contacto e inténtalo de nuevo.","تحقق من بيانات الاتصال وحاول مجددًا.","Vérifiez les coordonnées et réessayez."],
    "Too many requests. Try again later.": ["Adu unay dagiti kiddaw. Padasen inton madamdama.","Demasiadas solicitudes. Inténtalo más tarde.","طلبات كثيرة. حاول لاحقًا.","Trop de demandes. Réessayez plus tard."],
    "Could not connect. Try again.": ["Saan a nakasonekta. Padasen manen.","No se pudo conectar. Inténtalo de nuevo.","تعذّر الاتصال. حاول مجددًا.","Connexion impossible. Réessayez."],
    "Start again": ["Mangrugi manen","Volver a empezar","البدء من جديد","Recommencer"]
  };
  AlertLocale.addRows(copy);
  AlertLocale.add({fr:Object.fromEntries(Object.entries(copy).map(([key, row]) => [key, row[3]]))});
  const t = AlertLocale.t;
  const host = document.getElementById("notification-signup");
  const rawURL = document.querySelector('meta[name="alertgap-notification-api"]')?.content.trim();
  let api = "", current, generation = 0;
  if (rawURL) {
    try {
      const base = new URL(rawURL, location.href);
      if (base.protocol === "https:" || (base.protocol === "http:" && ["localhost","127.0.0.1"].includes(base.hostname))) {
        api = base.href.replace(/\/$/, "");
      }
    } catch { /* Show the unavailable state. */ }
  }
  function element(tag, parent, key) {
    const item = document.createElement(tag);
    if (key) {item.dataset.i18n = key; item.textContent = t(key);}
    parent.append(item);
    return item;
  }
  async function request(path, data) {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 15000);
    try {
      const response = await fetch(api + "/" + path, {method:data ? "POST" : "GET", credentials:"omit", cache:"no-store",
        referrerPolicy:"no-referrer", signal:abort.signal, ...(data ? {headers:{"Content-Type":"application/json"}, body:JSON.stringify(data)} : {})});
      if (!response.ok) throw Object.assign(new Error("Request failed"), {status:response.status});
      return await response.json();
    } finally {clearTimeout(timer);}
  }
  function channelForm(parent, channel, version) {
    const email = channel === "email";
    const form = element("form", parent);
    const name = "notification-" + channel;
    const label = element("label", form, email ? "Email address" : "Phone number with country code");
    label.htmlFor = name;
    const contact = element("input", form);
    Object.assign(contact, {id:name, type:email ? "email" : "tel", required:true, autocomplete:email ? "email" : "tel", dir:"auto", maxLength:email ? 254 : 26});
    if (!email) {contact.placeholder = "+1 555 010 1234"; contact.pattern = "\\+[0-9\\s\\(\\)\\-]{8,25}";}
    const check = element("div", form);
    check.hidden = true;
    const cl = element("label", check, "Six-digit code");
    cl.htmlFor = name + "-code";
    const code = element("input", check);
    Object.assign(code, {id:cl.htmlFor, inputMode:"numeric", autocomplete:"one-time-code", pattern:"[0-9]{6}", maxLength:6, disabled:true});
    const submit = element("button", form);
    submit.type = "submit";
    const restart = element("button", form, "Start again");
    restart.type = "button";
    restart.className = "link";
    restart.hidden = true;
    const status = element("p", form);
    status.setAttribute("role","status");
    let handle = "", message = "";
    function show() {
      const key = handle ? (email ? "Turn on email alerts" : "Turn on text alerts") : (email ? "Email me a code" : "Text me a code");
      submit.dataset.i18n = key; submit.textContent = t(key);
      status.textContent = message ? t(message,{county:current.name}) : "";
    }
    form.updateLanguage = show;
    restart.onclick = () => {
      handle = ""; message = ""; check.hidden = restart.hidden = code.disabled = true;
      code.value = ""; code.required = contact.readOnly = false; show(); contact.focus();
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = restart.disabled = true; contact.readOnly = true;
      message = "Sending…"; show();
      try {
        if (handle) {
          const result = await request("confirm", {challenge:handle, code:code.value, contact:contact.value});
          if (version !== generation) return;
          if (!result.active) throw Error("Unavailable");
          message = email ? "Email alerts are on for {county}." : "Text alerts are on for {county}.";
          contact.value = code.value = ""; check.hidden = submit.hidden = restart.hidden = contact.hidden = label.hidden = true;
          if (result.stopKey) {
            const stop = element("a", form, "Stop these alerts");
            stop.href = api + "/stop?key=" + encodeURIComponent(result.stopKey);
            stop.referrerPolicy = "no-referrer";
          }
        } else {
          const result = await request("request", {channel, contact:contact.value, county:current.county, language:current.language});
          if (version !== generation) return;
          if (!result.challenge) throw Error("Unavailable");
          handle = result.challenge; check.hidden = restart.hidden = code.disabled = false; code.required = true;
          message = "Enter the code we sent. It expires in 10 minutes."; code.focus();
        }
      } catch (error) {
        if (version !== generation) return;
        contact.readOnly = Boolean(handle);
        message = error.status === 429 ? "Too many requests. Try again later." : error.status === 400 ?
          (handle ? "Check the code or request a new one." : "Check the contact details and try again.") : "Could not connect. Try again.";
      } finally {
        if (version === generation) {submit.disabled = restart.disabled = false; show();}
      }
    };
    show();
  }
  function setArea(county, name, language) {
    if (!host) return;
    if (current?.county === county && current?.name === name && current?.language === language) {
      for (const form of host.querySelectorAll("form")) form.updateLanguage?.();
      return;
    }
    const version = ++generation;
    current = {county, name, language};
    const wasOpen = host.querySelector("details")?.open;
    host.replaceChildren();
    if (!county) return;
    const details = element("details", host);
    element("summary", details, "Get alerts by email or text");
    const intro = element("p", details);
    const body = element("div", details);
    let loading = false, loaded = false;
    const redraw = () => {intro.textContent = t("Get weather alerts for {county}, even when this website is closed.", {county:current.name});};
    details.updateLanguage = redraw;
    redraw();
    const load = async () => {
      if (!details.open || loaded || loading) return;
      loading = true; body.setAttribute("aria-busy","true");
      body.replaceChildren();
      try {
        const status = api ? await request("status") : {channels:{}};
        if (version !== generation) return;
        const channels = status.channels || {};
        if (!channels.email && !channels.sms) element("p", body, status.feed === "stale" ?
          "Signup is paused until the weather feed updates." : "Email and text signup is currently unavailable.");
        else {
          for (const channel of ["email","sms"]) {
            if (channels[channel]) channelForm(body, channel, version);
            else element("p", body, channel === "email" ? "Email alerts are currently unavailable." : "Text alerts are currently unavailable.");
          }
          element("p", body, "Each alert has a link to stop messages. Text message rates may apply.");
        }
        loaded = channels.email || channels.sms || !api;
      } catch {
        if (version !== generation) return;
        element("p", body, "Could not connect. Try again.");
        const retry = element("button", body, "Try again"); retry.type = "button"; retry.onclick = load;
      } finally {loading = false; body.removeAttribute("aria-busy");}
    };
    details.addEventListener("toggle", load);
    details.open = Boolean(wasOpen);
  }
  // Refresh only labels, preserving contact details and in-progress verification.
  function updateLabels() {
    host?.querySelector("details")?.updateLanguage?.();
    for (const form of host?.querySelectorAll("form") || []) form.updateLanguage?.();
  }
  window.addEventListener("alertgap:language", updateLabels);
  window.addEventListener("alertgap:copy", updateLabels);
  return {setArea};
})();
