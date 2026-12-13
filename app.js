// AlertGap map: loads data/counties.json (made by scripts/build_data.py)
// and US county shapes, then shades each county by its priority score.

const COUNTY_SHAPES = "data/counties-albers-10m.json";   // 2023 Census shapes, 50 states + DC
const PR_SHAPES = "data/pr-albers.json";                 // Puerto Rico inset (scripts/make_pr_inset.mjs)
const NO_RISK_FILL = "#c9ced6";   // FEMA has no rating: shown apart from "no gap"

const statusEl = document.getElementById("status");
const detailsEl = document.getElementById("details");
const searchEl = document.getElementById("search");

const t = AlertLocale.t;
const fmt = value => value.toLocaleString(AlertLocale.code());
const ui = (key, args) => escapeText(t(key, args));
// Puts translated text into an element and stops the language module from overwriting it.
const statusText = (el, key, args) => {
  el.removeAttribute("data-i18n");
  el.textContent = t(key, args);
};

// Fetches a JSON data file, or fails with a clear error if the file is missing.
function getJSON(path) {
  return fetch(path).then(response => {
    if (!response.ok) throw Error("Unavailable: " + path);
    return response.json();
  });
}

getJSON("data/counties.json")
  .then(data => {
    statusEl.removeAttribute("data-i18n");
    statusEl.textContent = "";
    draw(data);
  })
  .catch(() => {
    statusEl.dataset.i18n = "County data could not load. Reload to try again.";
    AlertLocale.apply(statusEl);
  });

// Runs once the county data loads: fills the search, tables and tool links, and starts the map.
function draw(data) {
  GROUP_INFO = data.groups;
  const byFips = BY_FIPS;
  data.counties.forEach(c => byFips.set(c.fips, c));
  // The highest priority score sets the dark end of the color scale.
  const maxPriority = Math.max(1,...data.counties.map(c => c.priority || 0));
  let color;

  let pictureState = "empty";
  const picture = document.getElementById("map-picture");
  const coverage = document.getElementById("map-coverage");
  const pictureError = document.getElementById("map-error");
  // Shows the map for US choices (or a note for other countries), loading the shapes the first time.
  function updatePicture() {
    let country;
    try { country = JSON.parse(localStorage.getItem("alertgap-check-preferences"))?.country; } catch { /* Default map. */ }
    const covered = !country || country === "US";
    coverage.hidden = covered;
    picture.hidden = !covered || pictureState !== "ready";
    pictureError.hidden = !covered || pictureState !== "failed";
    if (!covered || pictureState !== "empty") return;
    pictureState = "loading";
    Promise.all([getJSON(COUNTY_SHAPES), getJSON(PR_SHAPES),
      import("./vendor/d3.min.js"), import("./vendor/topojson-client.min.js")]).then(([us, pr]) => {
      color = d3.scaleSequentialLog(d3.interpolateOrRd).domain([1, maxPriority]);
      drawCountyShapes(us, pr, byFips, color);
      drawLegend(color,maxPriority);
      pictureState = "ready";
      updatePicture();
      jumpToHash();   // the map just made the page taller
    }).catch(() => { pictureState = "failed"; updatePicture(); });
  }

  window.addEventListener("pageshow", updatePicture);
  window.addEventListener("online", () => {
    if (pictureState === "failed") { pictureState = "empty"; updatePicture(); }
  });
  window.addEventListener("alertgap:place", updatePicture);
  window.addEventListener("storage", event => {
    if (event.key === "alertgap-check-preferences" || event.key === null) updatePicture();
  });
  window.dispatchEvent(new Event("alertgap:counties"));
  fillSearch(data.counties);
  attachPlaceLookup(byFips);
  fillTable(data.counties.slice(0, 25));
  updatePicture();
  updateTools(null);
  fillFacts(data.counties);
  jumpToHash();
  const saved = loadPrefs();
  if (saved && byFips.has(saved.fips)) localReady.then(() => {
    if (!shownFips && !searchEl.value.trim()) showCounty(byFips.get(saved.fips));
  });
  window.addEventListener("alertgap:language", () => {
    fillFacts(data.counties);   // number words follow the site language
    if (color) drawLegend(color, maxPriority);
    fillTable(data.counties.slice(0, 25));
    if (shownFips) showCounty(byFips.get(shownFips), true);
    else if (searchEl.value.trim()) showCounty(null);
  });
}

// A line icon from the sprite at the top of index.html, e.g. icon("smartphone").
function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

// The key facts under the main heading: people left out nationwide, and how many of them live in
// counties FEMA rates relatively high or very high risk. Rounded, e.g. "1.8 million".
function fillFacts(counties) {
  const total = counties.reduce((sum, c) => sum + c.documented.e, 0);
  const risky = counties.filter(c => c.risk_rating === "Relatively High" || c.risk_rating === "Very High")
    .reduce((sum, c) => sum + c.documented.e, 0);
  const short = n => new Intl.NumberFormat(AlertLocale.code(), { notation: "compact", compactDisplay: "long", maximumFractionDigits: 1 }).format(n);
  const set = (id, n) => { const el = document.getElementById(id); if (el) el.textContent = short(n); };
  set("fact-total", total);
  set("fact-risk", risky);
}

// Links like index.html#gap-map (from the welcome page) jump before the data and the map load and
// the page grows. Jump again once they have, at most three times, all during loading.
let hashJumps = 0;
function jumpToHash() {
  if (location.hash.length < 2 || ++hashJumps > 3) return;
  requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
}

// Draws every county on the map, colored by outreach priority, with a hover title for each.
function drawCountyShapes(us, pr, byFips, color) {
  const svg = d3.select("#map");
  const path = d3.geoPath();   // shapes are already projected (Albers USA)

  // Turn the compact map files into one shape per county, Puerto Rico's municipios included.
  const shapes = topojson.feature(us, us.objects.counties).features
    .concat(topojson.feature(pr, pr.objects.counties).features);

  // County color: priority if FEMA rated it, a separate gray if FEMA has no rating, light gray if no gap.
  const fill = c => !c ? "#eeeeee" : c.priority == null ? NO_RISK_FILL : c.priority > 0 ? color(c.priority) : "#eeeeee";

  svg.append("g")
    .selectAll("path")
    .data(shapes)
    .join("path")
    .attr("class", "county")
    .attr("d", path)
    .attr("fill", d => fill(byFips.get(d.id)))
    .on("click", (event, d) => { const c = byFips.get(d.id); if (c) openCounty(c, true); })
    .append("title");
  // Sets each county's hover title in the current site language.
  function renderTitles() {
    svg.selectAll(".county title").text(d => {
      const c = byFips.get(d.id);
      return c ? t("{county}: documented gap {count}", {county:c.name, count:fmt(c.documented.e)}) : t("No data");
    });
  }
  renderTitles();
  window.addEventListener("alertgap:language", renderTitles);

  // State borders on top, for orientation.
  svg.append("path")
    .datum(topojson.mesh(us, us.objects.states, (a, b) => a !== b))
    .attr("class", "states")
    .attr("d", path);

  // Puerto Rico inset: outline, a frame and a label (not to scale with the rest of the map).
  svg.append("path")
    .datum(topojson.merge(pr, pr.objects.counties.geometries))
    .attr("class", "states")
    .attr("d", path);
  svg.append("rect").attr("class", "inset-frame").attr("x", 850).attr("y", 548).attr("width", 112).attr("height", 54);
  svg.append("text").attr("class", "inset-label").attr("x", 854).attr("y", 559).text("Puerto Rico");

}

// Returns " ±1,234" for an estimate's margin of error, or nothing if there is none.
function moe(x) {
  return x.m ? ` <span class="moe">±${fmt(x.m)}</span>` : "";
}

// Returns a "low reliability" tag when the margin of error is large compared with the estimate.
function reliability(x) {
  // Census guidance: a margin of error larger than half the estimate means low reliability.
  return x.e > 0 && x.m > x.e / 2 ? ` <span class="flag">${ui("low reliability")}</span>` : "";
}

// Live NWS alerts

// The map and saved-place panel share a single NWS snapshot.
let LIVE = {};          // county fips -> active NWS alerts touching it

// NWS event names that match one of the FCC's 18 multilingual templates.
const FCC_MATCH = {
  "Tornado Warning": "Tornado Warning", "Flash Flood Warning": "Flash Flood Warning",
  "Severe Thunderstorm Warning": "Severe Thunderstorm Warning", "Snow Squall Warning": "Snow Squall Warning",
  "Dust Storm Warning": "Dust Storm Warning", "Hurricane Warning": "Hurricane Warning",
  "Storm Surge Warning": "Storm Surge Warning", "Extreme Wind Warning": "Extreme Wind Warning",
  "Tsunami Warning": "Tsunami Warning", "Avalanche Warning": "Avalanche Warning",
  "Fire Warning": "Fire Warning", "Hazardous Materials Warning": "Hazardous Materials Warning",
  "911 Telephone Outage Emergency": "911 Outage Alert", "Earthquake Warning": "Earthquake Warning",
  "Boil Water Advisory": "Boil Water Advisory",
};

// Fetches active National Weather Service alerts, matches each one to the counties it covers,
// and fills the "Live now" table with counties that have a documented gap, biggest gap first.
function loadLive(byFips) {
  let snapshot = new Map(), checked = null, failed = false, busy = false, lastAttempt = 0;
  const status = document.getElementById("live-status");
  const table = document.querySelector("#live-table tbody");
  const retry = document.getElementById("refresh-live");
  const renderPersonal = () => ResidentAlerts.render(byFips, snapshot, checked, failed);
  let expiryTimer;
  // Redraws the live warnings: the saved county's list, the live table and the county card box.
  function render() {
    clearTimeout(expiryTimer);
    let nextExpiry = renderPersonal();
    LIVE = {};
    for (const [fips, records] of failed ? [] : snapshot) {
      const active = records.filter(a => AlertGapLive.active(a));
      if (active.length && byFips.has(fips)) {
        LIVE[fips] = active;
        nextExpiry = Math.min(nextExpiry,AlertGapLive.nextExpiry(active));
      }
    }
    const rows = Object.keys(LIVE).map(f => byFips.get(f)).filter(c => c.documented.e > 0)
      .sort((a,b) => b.documented.e - a.documented.e).slice(0,15);
    if (failed) {
      statusText(status, "Couldn't reach the National Weather Service right now.");
      if (checked) status.textContent += " " + t("Last checked {time}.", {time:new Date(checked).toLocaleString(AlertLocale.code())});
    }
    else if (checked) statusText(status,"Last checked {time}.",{time:new Date(checked).toLocaleString(AlertLocale.code())});
    table.innerHTML = rows.map(c => {
      const alerts = LIVE[c.fips];
      const events = [...new Set(alerts.map(a => a.event))].join(", ");
      const langs = [...new Set(alerts.map(a => a.language || t("not stated")))].join(", ");
      return `<tr><td><button class="link" data-fips="${c.fips}">${escapeText(c.name)}</button></td>
        <td>${fmt(c.documented.e)}</td><td>${escapeText(events)}</td><td>${escapeText(langs)}</td></tr>`;
    }).join("");
    if (Number.isFinite(nextExpiry)) expiryTimer = setTimeout(render, Math.min(2147483647, Math.max(1,nextExpiry - Date.now())));
    const liveBox = document.getElementById("county-live");
    if (liveBox && shownFips) liveBox.innerHTML = liveAlerts(shownFips, byFips.get(shownFips)?.name);
  }
  // Fetches the latest warnings from the National Weather Service, at most once every 30 seconds.
  async function refresh() {
    renderPersonal();
    if (busy || Date.now() - lastAttempt < 30000) return;
    busy = true;
    retry.disabled = true;
    lastAttempt = Date.now();
    try {
      snapshot = await AlertGapLive.snapshot();
      checked = Date.now();
      failed = false;
    } catch { failed = true; }
    finally {
      busy = false;
      render();
      setTimeout(() => { retry.disabled = false; }, Math.max(0, 30000 - (Date.now() - lastAttempt)));
    }
  }
  retry.onclick = refresh;
  window.addEventListener("online", refresh);
  window.addEventListener("pageshow", renderPersonal);
  window.addEventListener("storage", event => {
    if (event.key === "alertgap-check-preferences" || event.key === null) render();
  });
  window.addEventListener("alertgap:counties", render);
  window.addEventListener("alertgap:place", render);
  window.addEventListener("alertgap:language", render);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  setInterval(() => { if (!document.hidden) refresh(); }, 60000);
  refresh();

  // Clicking a county name in the live table opens its card.
  document.getElementById("live-table").addEventListener("click", e => {
    const b = e.target.closest("button[data-fips]");
    if (b) openCounty(byFips.get(b.dataset.fips), true);
  });
}

// Makes outside text (like alert names from the weather service) safe to put into the page.
function escapeText(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

// Address for the practice alert showing the FCC template that matches a live alert, in the
// county's first locally named language if there is one (the page then finds an approved translation).
function practiceParams(fips, tpl, event) {
  const q = { county:fips, type:tpl, live:event, lang:loadPrefs()?.lang || AlertLocale.language() };
  return new URLSearchParams(q);
}

// The "Active NWS alerts now" box on a county card: each alert, and whether an FCC template matches it.
function liveAlerts(fips, name) {
  const list = LIVE[fips];
  if (!list || !list.length) return "";
  const lang = (BY_FIPS.get(fips) && cardLanguage(BY_FIPS.get(fips))) || AlertLocale.language();
  const items = list.map(a => {
    const tpl = FCC_MATCH[a.event];
    const q = new URLSearchParams({ county: fips, type: tpl || "", live: a.event, lang });
    return `<li><strong>${escapeText(a.event)}</strong>${a.expires ? " · " + ui("Until {time}", {time:new Date(a.expires).toLocaleString(AlertLocale.code(), {weekday:"short", hour:"numeric", minute:"2-digit"})}) : ""}
      ${tpl ? ` · <a href="practice.html?${q}">${ui("See it in {language}", {language: lang})}</a>` : ` · <span class="note">${ui("No FCC template for this warning.")}</span>`}</li>`;
  }).join("");
  return `<div class="live-box"><h4>${ui("Happening now (National Weather Service)")}</h4><ul>${items}</ul></div>`;
}

let GROUP_INFO = {};   // group code -> {name, class, note}, from counties.json
let LOCAL = {};        // county fips -> named-language evidence, from local_evidence.json

// Load named languages from local sources (e.g. Ilocano in Maui). If the file fails, cards just skip that box.
const localReady = fetch("data/local_evidence.json").then(r => r.json()).then(d => { LOCAL = d.counties; }).catch(() => {});

// Example languages inside each census group (national examples, not county counts).
// Spellings match the language list in the translation library.
const GROUP_EXAMPLES = AlertGapCounties.examples;

// One language button that opens the translation library for this county and language.
function translateLink(c, lang) {
  const q = new URLSearchParams({ county: c.fips, name: c.name, lang });
  return `<a class="lang-chip" href="translate.html?${q}">${escapeText(lang)}</a>`;
}

// The row of language buttons on a county card.
function translateLinks(c) {
  // Named local evidence first, then example languages from groups with people in this county.
  const named = (LOCAL[c.fips] || []).map(x => x.language);
  const fromGroups = c.documented.groups.concat(c.possible.groups)
    .filter(([code, e]) => e > 0 && GROUP_EXAMPLES[code])
    .flatMap(([code]) => GROUP_EXAMPLES[code]);
  const langs = [...new Set(named.concat(fromGroups))];
  if (!langs.length) return `<p><a href="translate.html?${new URLSearchParams({county:c.fips,name:c.name,lang:AlertLocale.language()})}">${ui("Add a translation")}</a></p>`;
  return `<h4>${ui("Help translate alerts for {county}", {county:c.name})}</h4>
    <p class="note">${named.length ? ui("Local sources mention {names}.", {names:named.join(", ")}) : ""}
      ${ui("Other suggestions are examples from Census groups. Choose the language you speak.")}</p>
    <p>${langs.map(l => translateLink(c, l)).join(" ")}
      <a class="lang-chip other" href="translate.html?${new URLSearchParams({ county: c.fips, name: c.name })}">${ui("Another language…")}</a></p>`;
}

// The "Local evidence (named language)" box on a county card, with its source link.
function localEvidence(fips) {
  const items = LOCAL[fips];
  if (!items) return "";
  return `<div class="evidence"><h4>${ui("Locally documented languages")}</h4>` + items.map(x => `
      <p><strong>${x.language}:</strong> ${ui(x.evidence)}
      <br><a href="${x.url}">${ui("Read the local source")}</a> (${ui(x.dates)})</p>`).join("") +
    `<p class="note">${ui("This local evidence is separate from the Census estimate.")}</p></div>`;
}

// List items for census language groups: name, estimate, margin of error, reliability and note.
// Groups with no one in them are left out.
function groupList(groups) {
  const rows = groups.map(([code, e, m]) => ({ ...GROUP_INFO[code], e, m })).filter(g => g.e > 0);
  if (!rows.length) return `<li>${ui("None reported")}</li>`;
  return rows.map(g => `<li><strong>${ui(g.name)}</strong>: ${fmt(g.e)}${moe(g)}${reliability(g)}
    ${g.note ? `<br><span class="note">${ui(g.note)}</span>` : ""}</li>`).join("");
}

// Which county card is showing now, so the same card isn't redrawn.
let shownFips = null;
const BY_FIPS = new Map();
loadLive(BY_FIPS);
// Writes the county card: headline number, local language, risk, language form, buttons and details.
function showCounty(c, force = false) {
  // Redrawing the same county would swallow a click on its links (search box blur fires "change").
  if (!force && c && c.fips === shownFips) return;
  shownFips = c ? c.fips : null;
  if (!c) {
    detailsEl.textContent = t("No data for this county.");
    updateTools(null);
    return;
  }
  const named = (LOCAL[c.fips] || []).map(x => x.language);
  const lang = cardLanguage(c);
  const d = c.documented;

  // The headline in plain words, with the exact Census estimate beside it.
  const headline = d.e > 0
    ? `<p class="big">${ui("About {n} people", {n: fmt(roughly(d.e))})}</p>
       <p>${ui("here speak English less than very well and speak a language phone alerts won't cover, even after 2028.")}
         <span class="note">(${ui("Census estimate")} ${fmt(d.e)}${moe(d)}${reliability(d)})</span></p>`
    : `<p class="big">${ui("Few or none")}</p>
       <p>${ui("The Census finds almost no one here with limited English whose language the 2028 alerts won't cover.")}</p>`;

  // Disaster risk in one line, in everyday words.
  const RATING = { "Very High": "very high", "Relatively High": "high", "Relatively Moderate": "medium",
                   "Relatively Low": "low", "Very Low": "very low" };
  const riskLine = c.risk_score == null
    ? ui("Disaster risk: no FEMA data (not the same as low risk)")
    : ui("Disaster risk: {level}", {level: t(RATING[c.risk_rating] || c.risk_rating)}) +
      (c.top_hazards.length ? ", " + ui("mostly {list}", {list: c.top_hazards.map(([h]) => t(h).toLowerCase()).join(", ")}) : "");

  const risk = c.risk_score == null
    ? `<p>${ui("No FEMA data")}. ${ui("FEMA has insufficient data to rank this county.")}</p>`
    : `<p>${ui("Overall score")}: <strong>${c.risk_score}</strong>${c.risk_rating ? ` (${ui(c.risk_rating)})` : ""}</p>
       <ul>${Object.entries(c.hazards || {}).map(([h, s]) => `<li>${ui(h)}: <strong>${s == null ? ui("No FEMA data") : fmt(s)}</strong></li>`).join("")}</ul>`;

  detailsEl.innerHTML = `
    <article class="county-card">
      <h3>${c.name}</h3>
      <div id="county-live">${liveAlerts(c.fips, c.name)}</div>
      ${headline}
      <ul class="facts">
        ${named.length ? `<li>${icon("languages")}<span>${ui("Language named by local sources")}: <strong>${named.map(escapeText).join(", ")}</strong></span></li>` : ""}
        <li>${icon("triangle-alert")}<span>${riskLine}</span></li>
      </ul>

      ${saveForm(c, lang)}

      <div class="actions">
        <a class="big-button" id="card-practice">${icon("smartphone")}${ui("See the alert they'd get")}</a>
        <a class="big-button" id="card-translate">${icon("pen-line")}${ui("Help translate")}</a>
        <a class="big-button secondary" id="card-brief">${icon("file-text")}${ui("Brief for officials")}</a>
      </div>

      <details class="more">
        <summary>${ui("More details about this county")}</summary>
        <h4>${ui("Language groups (Census)")}</h4>
        <ul>${groupList(d.groups)}</ul>
        ${localEvidence(c.fips)}
        <h4>${ui("Possible gap")}: ${fmt(c.possible.e)}${moe(c.possible)}</h4>
        <p class="note">${ui("These groups include languages with and without FCC templates.")}</p>
        <ul>${groupList(c.possible.groups)}</ul>
        <h4>${ui("Disaster risk compared with other counties (0–100)")}</h4>
        ${risk}
      </details>
    </article>`;
  updateTools(c, lang);
}

// Rounds for the headline: 8,169 -> 8,200; 406 -> 410; 7 -> 7.
function roughly(n) {
  const step = n >= 1000 ? 100 : n >= 100 ? 10 : 1;
  return Math.round(n / step) * step;
}

// Languages to suggest for a county: named by local sources first, then examples from its Census groups.
function languageOptions(c) {
  const named = (LOCAL[c.fips] || []).map(x => x.language);
  const examples = c.documented.groups.concat(c.possible.groups)
    .filter(([code, e]) => e > 0 && GROUP_EXAMPLES[code]).flatMap(([code]) => GROUP_EXAMPLES[code]);
  return [...new Set(named.concat(examples, ["English", "Spanish"]))];
}

// The language the tools should open in for this county: the saved one, else a chosen alert language
// other than English, else the language local sources name (Maui: Ilocano), else English.
function cardLanguage(c) {
  const saved = loadPrefs();
  if (saved?.fips === c.fips && saved.lang) return saved.lang;
  const chosen = AlertLocale.language();
  if (chosen && chosen !== "English") return chosen;
  return (LOCAL[c.fips] || [])[0]?.language || "English";
}

// Points the card buttons and the "What you can do here" tool cards at this county and language.
// With no county chosen they open on the Maui County, Ilocano example.
function updateTools(c, lang) {
  const fips = c ? c.fips : "15009", name = c ? c.name : "Maui County, Hawaii";
  const language = lang || (c ? "English" : "Ilocano");
  const q = extra => new URLSearchParams({ county: fips, lang: language, ...extra });
  const links = {
    "tool-practice": "practice.html?" + q(), "tool-check": "check.html?" + q({ country: "US" }),
    "tool-translate": "translate.html?" + q({ name }), "tool-brief": "brief.html?county=" + fips,
    "card-practice": "practice.html?" + q(), "card-translate": "translate.html?" + q({ name }),
    "card-brief": "brief.html?county=" + fips,
  };
  for (const [id, href] of Object.entries(links)) { const a = document.getElementById(id); if (a) a.href = href; }
  const forEl = document.getElementById("tools-for");
  if (forEl) forEl.textContent = c ? t("These open for {county} in {language}.", { county: name, language })
                                   : t("Pick a county above, or open any tool with the Maui County, Ilocano example.");
}

// "Your language" and "Save as my county": sets the language the tools open in, and remembers the
// county and language in this browser (the My place bar and "Warnings right now" then use them).
function saveForm(c, lang) {
  const saved = loadPrefs();
  const isSaved = saved?.fips === c.fips && saved.lang === lang;
  return `<form class="save-place card-lang" id="save-place">
      <label for="save-lang">${ui("Your language")}</label>
      <input id="save-lang" list="save-lang-list" value="${escapeText(lang || "")}">
      <datalist id="save-lang-list">${languageOptions(c).map(l => `<option value="${escapeText(l)}"></option>`).join("")}</datalist>
      <button type="submit" class="secondary">${ui("Save as my county and language")}</button>
      <p class="note" id="save-status" role="status">${isSaved ? ui("This is your saved county.") : ui("Saved only in this browser.")}</p>
    </form>`;
}

detailsEl.addEventListener("submit", event => {
  if (event.target.id !== "save-place") return;
  event.preventDefault();
  const c = BY_FIPS.get(shownFips);
  if (!c) return;
  const lang = document.getElementById("save-lang").value.trim();
  savePrefs({ fips: c.fips, name: c.name, lang });
  if (lang) AlertLocale.setLanguage(lang);
  updateTools(c, lang || "English");
  const saved = loadPrefs();
  document.getElementById("save-status").textContent =
    t(saved?.fips === c.fips && saved.lang === lang ? "Saved. The tools below now open for this county and language." : "Could not save your place.");
});

// Connects the county search box: suggestions while typing, "Show me" and the example button.
function fillSearch(counties) {
  const list = document.getElementById("county-list");
  const countySearch = AlertGapCounties.attach(searchEl, list, counties);
  const msg = document.getElementById("find-msg");
  // Exact match first; otherwise the first county whose name starts with, then contains, the text.
  function best(text) {
    const found = countySearch.resolve();
    if (found) return found;
    const q = text.trim().toLowerCase();
    if (!q) return null;
    return counties.find(c => c.name.toLowerCase().startsWith(q)) || counties.find(c => c.name.toLowerCase().includes(q)) || null;
  }
  searchEl.addEventListener("change", () => { const c = countySearch.resolve(); if (c) openCounty(c); });
  document.getElementById("find").addEventListener("submit", event => {
    event.preventDefault();
    const c = best(searchEl.value);
    msg.textContent = c ? "" : t("No county found. Try a shorter name, like “Maui”, or search by town or ZIP below.");
    if (c) openCounty(c, true);
  });
  document.querySelectorAll("button[data-county]").forEach(b => b.addEventListener("click", () => {
    const c = BY_FIPS.get(b.dataset.county);
    if (b.dataset.lang) AlertLocale.setLanguage(b.dataset.lang);
    if (c) openCounty(c, true);
  }));
}

// Shows a county card, puts its name in the search box and brings the card into view.
function openCounty(c, scroll = false) {
  searchEl.value = c.name;
  showCounty(c, true);
  if (scroll) detailsEl.scrollIntoView({ behavior: "smooth", block: "start" });
}

// A five-digit ZIP is a different identifier from a county FIPS code.
function attachPlaceLookup(byFips) {
  const form = document.getElementById("lookup-place-form"), input = document.getElementById("town-or-zip");
  const status = document.getElementById("place-match-status"), matches = document.getElementById("place-matches");
  document.getElementById("find-counties").disabled = false;
  const indexes = {};
  let request = 0;
  let statusKey = "";
  // Shows a status message for the town/ZIP lookup, in the current site language.
  function announce(key) { statusKey = key; status.textContent = t(key); }
  window.addEventListener("alertgap:language", () => { if (statusKey) announce(statusKey); });
  input.addEventListener("input", () => { request++; matches.replaceChildren(); announce(""); });
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const key = input.value.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const kind = /^\d{5}$/.test(key) ? "zip" : "town";
    const token = ++request;
    matches.replaceChildren();
    announce("Finding counties…");
    try {
      if (!indexes[kind]) {
        indexes[kind] = fetch("data/" + kind + "-counties.json").then(r => {
          if (!r.ok) throw Error("Unavailable");
          return r.json();
        }).catch(error => { delete indexes[kind]; throw error; });
      }
      const index = await indexes[kind];
      if (token !== request) return;
      const rows = (Object.hasOwn(index,key) ? index[key] : []).map(id => byFips.get(id)).filter(Boolean)
        .sort((a,b) => a.name.localeCompare(b.name));
      announce(rows.length ? "Choose your county below." : "No match. Try the county search above.");
      matches.replaceChildren(...rows.map(c => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "secondary";
        button.textContent = c.name;
        button.onclick = () => {
          document.getElementById("lookup-place").open = false;
          openCounty(c, true);
        };
        return button;
      }));
    } catch { if (token === request) announce("Lookup unavailable. Try again or search by county."); }
  });
}

// Fills the top-25 table under the map.
function fillTable(rows) {
  const tbody = document.querySelector("#top-table tbody");
  tbody.innerHTML = rows.map((c, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${c.name}</td>
      <td>${fmt(c.documented.e)} <span class="moe">±${fmt(c.documented.m)}</span></td>
      <td>${fmt(c.possible.e)}</td>
      <td>${c.risk_score == null ? ui("No FEMA data") : c.risk_score}</td>
    </tr>`).join("");
}

// Draws the color key under the map.
function drawLegend(color, max) {
  const stops = [1, 10, 100, 1000, 10000, 100000].filter(v => v <= max);
  document.getElementById("legend").innerHTML =
    `<span>${ui("Outreach priority (documented gap × FEMA risk)")}</span>` +
    stops.map(v => `<span class="key"><i style="background:${color(v)}"></i>${fmt(v)}+</span>`).join("") +
    `<span class="key"><i style="background:#eeeeee"></i>${ui("Zero priority")}</span>` +
    `<span class="key"><i style="background:${NO_RISK_FILL}"></i>${ui("No FEMA data")}</span>`;
}
