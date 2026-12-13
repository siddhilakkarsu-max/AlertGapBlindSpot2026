// Practice alert: an official FCC template for a county, with a "Change language" switch.
//
// For each language it shows, honestly, what is available:
//   English                    -> the official FCC template text
//   one of the FCC's 13        -> phones will show the FCC's own version from June 12, 2028
//   any other language         -> an approved community translation from the library, if one
//                                 exists in this browser; otherwise a clear "not yet" and a link
//                                 to help translate.
// Record rules (approval, fill-in check) come from records.js.

const el = id => document.getElementById(id);
const escP = s => String(s).replace(/[&<>"']/g, ch =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

const FCC_LANGUAGES = [
  "Arabic", "Chinese (Simplified)", "Chinese (Traditional)", "French", "German", "Haitian Creole",
  "Hindi", "Italian", "Korean", "Portuguese", "Russian", "Spanish", "Tagalog", "Vietnamese",
];

// County card hazards -> the matching FCC template.
const HAZARD_TEMPLATE = {
  "Wildfire": "Fire Warning", "Hurricane": "Hurricane Warning", "Tornado": "Tornado Warning",
  "Coastal flooding": "Storm Surge Warning", "Inland (river) flooding": "Flash Flood Warning",
};

const params = new URLSearchParams(location.search);
let templates = [], counties = [], local = {};
let county = null;
let records = load();
// records.js names its approval function `status`; alias it so `status` can be a local below.
const status_ = status;

// Start here: load templates, counties and local evidence, then show the alert for the county in the address.
Promise.all([
  fetch("data/fcc_templates.json").then(r => r.json()),
  fetch("data/counties.json").then(r => r.json()),
  fetch("data/local_evidence.json").then(r => r.json()).catch(() => ({ counties: {} })),
]).then(([t, c, l]) => {
  templates = t.templates;
  counties = c.counties;
  local = l.counties;
  templates.forEach(x => el("type").add(new Option(x.type, x.type)));
  counties.forEach(x => el("place-list").appendChild(new Option(x.name)));
  // The county and language come from the address; if there is none, from the saved place.
  const saved = loadPrefs();
  const fips = params.get("county") || (saved && saved.fips);
  const lang = params.get("lang") || (!params.get("county") && saved ? saved.lang : null);
  setCounty(counties.find(x => x.fips === fips) || null, params.get("type"), lang);
  // Add the shared library (GitHub-reviewed) and redraw.
  loadShared().then(r => { records = r.concat(load()); fillLanguages(el("lang").value); show(); });
  // Opened from a live alert on the map: say which real alert this template matches.
  if (params.get("live") && county) {
    el("live-note").innerHTML = `<p class="live-box">The National Weather Service has an active
      <strong>${escP(params.get("live"))}</strong> for ${escP(county.name)}. This is the FCC template for it,
      with practice details. Check the official alert for the real details.</p>`;
  }
}).catch(() => { el("alert-text").textContent = "Could not load the alert templates."; });

// ---------------------------------------------------------------- controls

// Switches to a county (or none), picks its default alert, and redraws.
function setCounty(c, type, lang) {
  county = c;
  el("place").value = c ? c.name : "";
  // Default alert: the requested one, else the county's highest-scoring shown hazard.
  let t = templates.some(x => x.type === type) ? type : null;
  if (!t && c && c.hazards) {
    const top = Object.entries(c.hazards).sort((a, b) => b[1] - a[1]).find(([h, s]) => s > 0 && HAZARD_TEMPLATE[h]);
    if (top) t = HAZARD_TEMPLATE[top[0]];
  }
  el("type").value = t || "Tornado Warning";
  fillLanguages(lang || el("lang").value || "English");
  show();
}

// Fills the "Change language" dropdown: English, the FCC's languages, then community languages
// (named locally for this county, or present in the library).
function fillLanguages(selected) {
  const community = [...new Set([
    ...(county ? (local[county.fips] || []).map(x => x.language) : []),
    ...records.filter(r => (r.country || "US") === "US").map(r => r.language),
    ...(selected && selected !== "English" && !FCC_LANGUAGES.includes(selected) ? [selected] : []),
  ])].sort();
  const opt = l => `<option ${l === selected ? "selected" : ""}>${escP(l)}</option>`;
  el("lang").innerHTML = opt("English") +
    `<optgroup label="Phone alert templates from June 2028">${FCC_LANGUAGES.map(opt).join("")}</optgroup>` +
    (community.length ? `<optgroup label="Not covered: community translations">${community.map(opt).join("")}</optgroup>` : "");
}

// Picking a county, alert or language redraws the alert and updates the address.
el("place").addEventListener("change", () => {
  const c = counties.find(x => x.name.toLowerCase() === el("place").value.trim().toLowerCase());
  if (c) { setCounty(c, null, el("lang").value); updateUrl(); }
});
el("type").addEventListener("change", () => { show(); updateUrl(); });
el("lang").addEventListener("change", () => { show(); updateUrl(); });

// Keeps the address in sync so the current practice alert can be shared as a link.
function updateUrl() {
  const q = new URLSearchParams();
  if (county) q.set("county", county.fips);
  q.set("type", el("type").value);
  q.set("lang", el("lang").value);
  history.replaceState(null, "", "practice.html?" + q);
}

// ---------------------------------------------------------------- the alert

// Practice values for the bracketed parts: who sends it, where, until when, and a link.
function fillIns() {
  const end = new Date(Date.now() + 3 * 3600 * 1000);
  const place = county ? county.name.replace(/,\s*[^,]+$/, "") : "your area";
  return {
    "[SENDING AGENCY]": `${county ? place : "Local"} Emergency Management (practice)`,
    "[LOCATION]": place,
    "[TIME]": end.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }),
    "[URL]": "ready.gov",
  };
}

// Fill-in parts stay in English and are highlighted, the way officials' systems insert them.
// Puts the practice values into a template or translation and highlights them.
function render(text) {
  const vals = fillIns();
  return escP(text).replace(/\[[A-Z ]+\]/g, p => vals[p] ? `<mark>${escP(vals[p])}</mark>` : p);
}

// A button that opens the library on this county, language and alert.
function libraryLink(lang, label) {
  const q = new URLSearchParams({ lang, template: el("type").value });
  if (county) { q.set("county", county.fips); q.set("name", county.name); }
  return `<a class="lang-chip" href="translate.html?${q}">${label}</a>`;
}

// Draws the alert and the note under it for the chosen language (see the top of this file).
function show() {
  const tpl = templates.find(x => x.type === el("type").value);
  if (!tpl) return;
  const lang = el("lang").value;
  const english = render(tpl.english);
  let status = "", text = english, speakable = true, currentVersion = "official";

  if (lang === "English") {
    status = `<p><span class="badge approved">Official FCC wording</span></p>`;
  } else if (FCC_LANGUAGES.includes(lang)) {
    status = `<p><span class="badge approved">Covered from June 12, 2028</span>
      Phones set to ${escP(lang)} will show the FCC's own ${escP(lang)} version of this alert.
      Until then, this alert goes out in English${lang === "Spanish" ? " or Spanish" : ""}.</p>`;
  } else {
    const mine = records.filter(r => (r.country || "US") === "US" && r.type === tpl.type &&
      r.english === tpl.english && r.language.toLowerCase() === lang.toLowerCase());
    const approved = mine.filter(r => status_(r) === "approved").sort((a, b) => b.version - a.version)[0];
    const pending = mine.find(r => status_(r) === "pending");
    if (approved) {
      text = render(approved.translation);
      currentVersion = approved.version;
      speakable = false;
      const by = approved.approvals.map(a => escP(a.name)).join(" and ");
      status = `<p><span class="badge approved">Community translation</span>
        ${approved.shared ? `<span class="badge shared">Reviewed on GitHub</span>` : `<span class="badge local">This browser only</span>`}
        ${escP(lang)}${approved.dialect ? ` (${escP(approved.dialect)})` : ""}, version ${approved.version},
        translated by ${escP(approved.submitter)}${approved.revisedBy ? `, revised by ${escP(approved.revisedBy)}` : ""}, approved by ${by}${approved.shared ? ` (<a href="${escP(approved.githubUrl)}">see reviews</a>)` : ""}.
        Not official FCC wording, and phones won't show it as an alert template.</p>
        <details><summary>Show the official English</summary><p class="phone-english">${english}</p></details>`;
    } else {
      status = `<p><span class="badge flagged">No reviewed ${escP(lang)} version yet</span>
        ${escP(lang)} is not one of the FCC's alert languages, so even after 2028 a phone would show
        this alert in English.${pending ? ` A ${escP(lang)} translation is in review (${pending.approvals.length} of ${APPROVALS_NEEDED} approvals).` : ""}</p>
        <p>${libraryLink(lang, pending ? `Review the ${escP(lang)} translation` : `Help translate this alert into ${escP(lang)}`)}</p>`;
    }
  }

  // What is on screen now, so an understanding check knows what it tested.
  CURRENT = { type: tpl.type, lang, version: currentVersion };
  el("check").hidden = true;
  showCheckSummary();

  el("alert-text").innerHTML = text;
  el("alert-status").innerHTML = status;
  el("listen").hidden = !speakable || !("speechSynthesis" in window);
}


// "Listen": reads the English alert aloud with the browser's built-in voice.
el("listen").addEventListener("click", () => {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(el("alert-text").textContent);
  u.lang = "en-US";
  speechSynthesis.speak(u);
});

// ---------------------------------------------------------------- understanding check
// A tester who speaks the chosen language reads only the alert on the phone and answers two
// questions by picture: what is the danger, and what should you do. Pictures carry the meaning,
// so a tester who doesn't read English can still answer. Results are saved in this browser
// (records.js) and shown here and on the record in the library.

let CURRENT = null;

const DANGERS = {
  tornado: ["🌪️", "Tornado"], flood: ["🌧️", "Flooding"], storm: ["⛈️", "Storm or strong wind"],
  hurricane: ["🌀", "Hurricane"], snow: ["❄️", "Snow and ice"], dust: ["🌫️", "Dust, can't see"],
  tsunami: ["🌊", "Tsunami"], quake: ["🏚️", "Earthquake"], fire: ["🔥", "Fire"],
  chemicals: ["☣️", "Dangerous chemicals"], water: ["🚰", "Unsafe tap water"],
  phone: ["☎️", "911 not working"], avalanche: ["🏔️", "Avalanche"], test: ["✅", "Just a test"],
};
const ACTIONS = {
  shelter: ["🏠", "Go inside a sturdy building, away from windows"],
  notravel: ["🚫", "Don't travel or slow down"], pullover: ["🅿️", "Pull off the road and park"],
  prepare: ["🎒", "Get supplies ready and follow officials"], highground: ["⛰️", "Move to high ground or inland"],
  dropcover: ["🛡️", "Drop, cover and hold on"], leave: ["🏃", "Leave the area now"],
  boil: ["♨️", "Boil water before using it"], calllocal: ["📞", "Call emergency services at their local number"],
  nothing: ["👍", "Nothing, no action needed"],
};
// The right answers for each FCC template, taken from the template's own wording.
const ANSWERS = {
  "Tornado Emergency": ["tornado", "shelter"], "Tornado Warning": ["tornado", "shelter"],
  "Flash Flood Emergency": ["flood", "notravel"], "Flash Flood Warning": ["flood", "notravel"],
  "Severe Thunderstorm Warning": ["storm", "shelter"], "Snow Squall Warning": ["snow", "notravel"],
  "Dust Storm Warning": ["dust", "pullover"], "Hurricane Warning": ["hurricane", "prepare"],
  "Storm Surge Warning": ["flood", "prepare"], "Extreme Wind Warning": ["storm", "shelter"],
  "Test Alert": ["test", "nothing"], "Tsunami Warning": ["tsunami", "highground"],
  "Earthquake Warning": ["quake", "dropcover"], "Boil Water Advisory": ["water", "boil"],
  "911 Outage Alert": ["phone", "calllocal"], "Avalanche Warning": ["avalanche", "leave"],
  "Fire Warning": ["fire", "leave"], "Hazardous Materials Warning": ["chemicals", "leave"],
};

// The right answer plus three others, in random order.
function choices(all, right) {
  const others = Object.keys(all).filter(k => k !== right).sort(() => Math.random() - 0.5).slice(0, 3);
  return [right, ...others].sort(() => Math.random() - 0.5);
}

function question(name, title, all, right) {
  return `<fieldset class="check-q"><legend>${title}</legend>${choices(all, right).map(k => `
      <label class="pic"><input type="radio" name="${name}" value="${k}">
        <span class="pic-icon" aria-hidden="true">${all[k][0]}</span><span class="pic-label">${escP(all[k][1])}</span></label>`).join("")}
    </fieldset>`;
}

el("check-start").addEventListener("click", () => {
  const ans = ANSWERS[CURRENT.type];
  if (!ans) return;
  el("check").hidden = false;
  el("check").innerHTML = `
    <p class="note">Ask someone who speaks ${escP(CURRENT.lang)} to read only the alert above, without help,
      then pick a picture for each question.</p>
    ${question("danger", "What is the danger?", DANGERS, ans[0])}
    ${question("action", "What should you do?", ACTIONS, ans[1])}
    <button type="button" id="check-done">Done</button>
    <p id="check-result" role="status"></p>`;
  el("check-done").addEventListener("click", finishCheck);
});

function finishCheck() {
  const pick = n => (document.querySelector(`input[name="${n}"]:checked`) || {}).value;
  const d = pick("danger"), a = pick("action");
  if (!d || !a) { el("check-result").textContent = "Pick one picture for each question."; return; }
  const ans = ANSWERS[CURRENT.type];
  const result = { type: CURRENT.type, lang: CURRENT.lang, version: CURRENT.version,
                   danger: d === ans[0], action: a === ans[1], at: new Date().toISOString() };
  saveCheck(result);
  el("check").innerHTML = `<p><strong>${result.danger && result.action ? "Understood: both answers right."
      : result.danger || result.action ? "Partly understood: one answer right." : "Not understood: both answers wrong."}</strong>
    The alert says: ${DANGERS[ans[0]][0]} ${escP(DANGERS[ans[0]][1])}, ${ACTIONS[ans[1]][0]} ${escP(ACTIONS[ans[1]][1])}.</p>`;
  showCheckSummary();
}

// "Understanding checks for this version, in this browser: 3 of 4 got both answers right."
function showCheckSummary() {
  if (!CURRENT) return;
  const s = checkSummary(CURRENT.type, CURRENT.lang, CURRENT.version);
  const what = CURRENT.version === "official" ? `the ${CURRENT.lang === "English" ? "English" : "English shown for " + CURRENT.lang}`
    : `${CURRENT.lang} version ${CURRENT.version}`;
  el("check-summary").textContent = s.total
    ? `Understanding checks of ${what}, in this browser: ${s.bothRight} of ${s.total} got both answers right.` : "";
}
