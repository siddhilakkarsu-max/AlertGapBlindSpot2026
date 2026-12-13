// Simulated incoming alert for practice that shows an English phone style emergency alert
// and opens AlertGap to read or translate it
// It never sends anything to anyone and every view of it says it is a simulation

(() => {
  const box = document.getElementById("alert-sim");
  if (!box) return;

  // The disasters a visitor can simulate and the official FCC message used for each
  const disasters = [
    ["Fire Warning", "Wildfire"],
    ["Tsunami Warning", "Tsunami"],
    ["Earthquake Warning", "Earthquake"],
    ["Flash Flood Warning", "Flash flood"],
    ["Hurricane Warning", "Hurricane"],
    ["Tornado Warning", "Tornado"]
  ];
  const fallbackArea = {county: "15009", name: "Maui County, Hawaii"};
  let templates = null;

  // Translates a label when the site language has a translation
  const t = text => window.AlertLocale?.t ? window.AlertLocale.t(text) : text;

  // Builds the small form with a disaster choice and the simulate button
  box.innerHTML = `
    <h2 data-i18n>Practice: simulate an incoming alert</h2>
    <p class="note" data-i18n>See what an English-only emergency alert looks like on a phone, then open it in AlertGap to read or translate it. Nothing is sent to anyone.</p>
    <div class="alert-sim-controls">
      <label for="alert-sim-type" data-i18n>Disaster</label>
      <select id="alert-sim-type">${disasters.map(([type, label]) => `<option value="${type}" data-i18n>${label}</option>`).join("")}</select>
      <button id="alert-sim-start" type="button" data-i18n>Simulate an incoming alert</button>
    </div>
    <label class="alert-sim-device"><input id="alert-sim-notify" type="checkbox"> <span data-i18n>Also show it as a notification on this device</span></label>
    <p id="alert-sim-status" class="note" role="status"></p>`;
  window.AlertLocale?.apply?.(box);

  // The area and alert language the visitor chose on this page or saved before
  function area() {
    const live = typeof lastLiveArea === "function" ? lastLiveArea() : null;
    const typed = document.getElementById("save-lang")?.value.trim();
    const place = live || fallbackArea;
    return {county: place.county, name: place.name, language: typed || live?.language || ""};
  }

  // Loads the eighteen official English messages once
  async function loadTemplates() {
    if (templates) return templates;
    const response = await fetch("data/fcc_templates.json");
    if (!response.ok) throw new Error("templates " + response.status);
    templates = (await response.json()).templates;
    return templates;
  }

  // Fills the bracketed parts with demo values for the chosen area
  function fill(text, place) {
    const end = new Date(Date.now() + 3 * 3600 * 1000).toLocaleTimeString("en-US", {hour: "numeric", minute: "2-digit"});
    const values = {"SENDING AGENCY": "AlertGap Practice Office", LOCATION: place.name, TIME: end, URL: "ready.gov"};
    return text.replace(/\[(SENDING AGENCY|LOCATION|TIME|URL)\]/g, (_, slot) => values[slot]);
  }

  // The AlertGap pages that read or translate this exact message
  function links(type, place) {
    const check = new URLSearchParams({country: "US", county: place.county, template: type});
    const library = new URLSearchParams({county: place.county, name: place.name, template: type});
    if (place.language && !/^english$/i.test(place.language)) {
      check.set("lang", place.language);
      library.set("lang", place.language);
    }
    return {check: "check.html?" + check, translate: "translate.html?" + library};
  }

  // Shows the alert as a device notification when the browser allows it
  async function deviceNotice(text, url) {
    if (!("Notification" in window) || Notification.permission !== "granted") return false;
    const options = {body: "SIMULATION. " + text.slice(0, 160), tag: "alertgap-simulation", requireInteraction: true, data: {url: new URL(url, location.href).href}};
    const title = "Emergency Alert (AlertGap simulation)";
    try {
      const registration = await navigator.serviceWorker?.getRegistration();
      if (registration) {
        await registration.showNotification(title, options);
        return true;
      }
      const notice = new Notification(title, options);
      notice.onclick = () => { window.focus(); location.href = url; };
      return true;
    } catch {
      return false;
    }
  }

  // Draws the phone style alert on the page
  function showOverlay(text, type, place, url) {
    document.getElementById("alert-sim-overlay")?.remove();
    const overlay = document.createElement("div");
    overlay.id = "alert-sim-overlay";
    overlay.innerHTML = `
      <div class="alert-sim-phone" role="alertdialog" aria-modal="true" aria-labelledby="alert-sim-title" aria-describedby="alert-sim-text">
        <p class="alert-sim-badge">${t("Simulation · not a real alert")}</p>
        <div class="alert-sim-head">
          <span class="alert-sim-mark" aria-hidden="true">!</span>
          <div><strong id="alert-sim-title" lang="en">Emergency Alert</strong><span lang="en">Extreme</span></div>
        </div>
        <p id="alert-sim-text" lang="en" dir="ltr"></p>
        <div class="alert-sim-actions">
          <a class="alert-sim-open" href="${url.check}">${t("Read it in my language")}</a>
          <a class="alert-sim-translate" href="${url.translate}">${t("Translate it")}</a>
          <button type="button" class="secondary alert-sim-close">${t("Dismiss")}</button>
        </div>
      </div>`;
    overlay.querySelector("#alert-sim-text").textContent = text;
    overlay.addEventListener("click", event => {
      if (event.target === overlay || event.target.closest(".alert-sim-close")) close();
    });
    // Closes the alert and puts keyboard focus back on the button
    function close() {
      overlay.remove();
      document.removeEventListener("keydown", onKey);
      document.getElementById("alert-sim-start")?.focus();
    }
    // Escape closes the alert
    function onKey(event) { if (event.key === "Escape") close(); }
    document.addEventListener("keydown", onKey);
    document.body.append(overlay);
    overlay.querySelector(".alert-sim-open").focus();
    navigator.vibrate?.([300, 150, 300, 150, 300]);
  }

  // Waits a few seconds and then delivers the simulated alert
  document.getElementById("alert-sim-start").addEventListener("click", async () => {
    const status = document.getElementById("alert-sim-status");
    const type = document.getElementById("alert-sim-type").value;
    const wantsDevice = document.getElementById("alert-sim-notify").checked;
    if (wantsDevice && "Notification" in window && Notification.permission === "default") {
      await Notification.requestPermission().catch(() => {});
    }
    let list;
    try {
      list = await loadTemplates();
    } catch {
      status.textContent = t("The alert messages could not load. Try again.");
      return;
    }
    const template = list.find(item => item.type === type);
    const place = area();
    const text = fill(template.english, place);
    const url = links(type, place);
    const delay = wantsDevice ? 5 : 2;
    status.textContent = t("Incoming alert in a few seconds") + " (" + place.name + ")";
    setTimeout(async () => {
      status.textContent = "";
      if (wantsDevice) {
        const shown = await deviceNotice(text, url.check);
        if (!shown) status.textContent = t("This device did not allow notifications, so the alert shows on the page.");
      }
      showOverlay(text, type, place, url);
    }, delay * 1000);
  });
})();
