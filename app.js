// Main page map that loads the county numbers and county shapes and colors each county by priority

const COUNTY_SHAPES = "data/counties-albers-10m.json";   // 2023 Census shapes, 50 states + DC
const PR_SHAPES = "data/pr-albers.json";  // Puerto Rico inset shapes
const NO_RISK_FILL = "#c9ced6";  // Counties FEMA did not rate are shown apart from counties with no gap

const statusEl = document.getElementById("status");
const detailsEl = document.getElementById("details");
const searchEl = document.getElementById("search");

const t = AlertLocale.t;
// Formats a number for the site language
const fmt = value => value.toLocaleString(AlertLocale.code());
// Translates a label and makes it safe for the page
// Mark only the copy so delayed translations leave the selected county and open panels intact.
const ui = (key, args) => `<span data-i18n="${escapeText(key)}"${args ? ` data-i18n-vars="${escapeText(JSON.stringify(args))}"` : ""}>${escapeText(t(key, args))}</span>`;

// The map can finish loading after the page jumps to a linked section so keep that section in view
// until the visitor scrolls
let initialSection = location.hash.slice(1);
if (initialSection) {
  // Stops keeping the linked section in view
  const stopFollowing = () => { initialSection = ""; };
  for (const event of ["pointerdown", "keydown", "wheel", "hashchange"]) {
    window.addEventListener(event, stopFollowing, {once:true, passive:true});
  }
}
// Scrolls to the section named in the link and opens it if it is folded
function alignLinkedSection() {
  const target = initialSection && document.getElementById(initialSection);
  if (!target) return;
  const details = target.closest("details");
  if (details) details.open = true;
  requestAnimationFrame(() => { if (initialSection) target.scrollIntoView(); });
}

// Fetches a data file and tells the caller if it is missing
function getJSON(path) {
  return fetch(path).then(response => {
    if (!response.ok) throw Error("Unavailable: " + path);
    return response.json();
  });
}

const BY_FIPS = new Map();
let GROUP_INFO = {};
let shownFips = null;
let countyPicker;
let localEvidence;

getJSON("data/counties.json").then(draw).catch(() => {
  statusEl.dataset.i18n = "County data could not load. Reload to try again.";
  AlertLocale.apply(statusEl);
  const retry = document.getElementById("retry-data");
  retry.href = location.href;
  retry.hidden = false;
});

// Turns on the county tools as soon as the numbers load before the map is drawn
function draw(data) {
  GROUP_INFO = data.groups;
  const byFips = BY_FIPS;
  data.counties.forEach(c => byFips.set(c.fips, c));
  const msg = document.getElementById("find-msg");
  let message = "", messageArgs = {};
  // Shows a status message under the search box
  function announce(key, args = {}) {
    message = key;
    messageArgs = args;
    msg.textContent = key ? t(key, args) : "";
  }
  countyPicker = AlertGapCounties.attachPicker(searchEl, document.getElementById("county-matches"),
    c => openCounty(c, true), data.counties, announce);
  searchEl.addEventListener("input", () => {
    if (shownFips && searchEl.value !== countyPicker.label(byFips.get(shownFips))) {
      shownFips = null;
      detailsEl.replaceChildren();
      setCountyInUrl(null);
    }
  });
  searchEl.disabled = false;
  document.querySelector("#find button").disabled = false;
  statusEl.removeAttribute("data-i18n");
  statusEl.textContent = "";
  AlertGapCounties.attachPlaceLookup(byFips, c => openCounty(c, true));
  const linked = new URLSearchParams(location.search).get("county");
  if (byFips.has(linked)) openCounty(byFips.get(linked));
  else if (linked) announce("No data for this county.");
  // The highest priority score sets the darkest map color
  const maxPriority = Math.max(1,...data.counties.map(c => c.priority || 0));
  let color;

  let pictureState = "empty";
  const picture = document.getElementById("map-picture");
  const coverage = document.getElementById("map-coverage");
  const pictureError = document.getElementById("map-error");
  // Shows the map for the United States and keeps county search open for everyone
  function updatePicture() {
    let country;
    try { country = JSON.parse(localStorage.getItem("alertgap-check-preferences"))?.country; } catch { /* Default map. */ }
    const covered = !country || country === "US";
    coverage.hidden = covered;
    document.getElementById("legend").hidden = !covered || pictureState !== "ready";
    picture.hidden = !covered || pictureState !== "ready";
    pictureError.hidden = !covered || pictureState !== "failed";
    if (!covered || pictureState !== "empty") return;
    pictureState = "loading";
    Promise.all([getJSON(COUNTY_SHAPES), getJSON(PR_SHAPES),
      import("./vendor/d3.min.js"), import("./vendor/topojson-client.min.js")]).then(([us, pr]) => {
      color = d3.scaleSequentialLog(d3.interpolateOrRd).domain([1, maxPriority]);
      drawCountyShapes(us, pr, byFips, color);
      drawLegend(color);
      pictureState = "ready";
      updatePicture();
      alignLinkedSection();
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
  fillTable(data.counties.slice(0, 25));
  updatePicture();
  setupLiveTable(byFips);
  alignLinkedSection();
  window.addEventListener("alertgap:language", () => {
    if (color) drawLegend(color);
    fillTable(data.counties.slice(0, 25));
    if (shownFips) showCounty(byFips.get(shownFips));
    if (message) announce(message, messageArgs);
  });
  window.addEventListener("alertgap:copy", () => { if (message) announce(message, messageArgs); });
}

// Draws the counties and gives each shape its name and language gap
function drawCountyShapes(us, pr, byFips, color) {
  const svg = d3.select("#map");
  const path = d3.geoPath();  // The shapes are already projected so no projection is needed here

  // Turns the compact map files into one shape per county including Puerto Rico
  const shapes = topojson.feature(us, us.objects.counties).features
    .concat(topojson.feature(pr, pr.objects.counties).features);

  // County color is priority when FEMA rated it and a separate gray when FEMA did not and light
  // gray when there is no gap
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
  // Updates the hover labels when the site language changes
  let previousTitle;
  function renderTitles() {
    // Thousands of titles share one pattern. Skip unrelated translation batches.
    const title = JSON.stringify([AlertLocale.code(), t("{county}: documented gap {count}"), t("No data")]);
    if (previousTitle === title) return;
    previousTitle = title;
    svg.selectAll(".county title").text(d => {
      const c = byFips.get(d.id);
      return c ? t("{county}: documented gap {count}", {county:c.name, count:fmt(c.documented.e)}) : t("No data");
    });
  }
  renderTitles();
  window.addEventListener("alertgap:language", renderTitles);
  window.addEventListener("alertgap:copy", renderTitles);

  // State borders drawn on top to help people find their way
  svg.append("path")
    .datum(topojson.mesh(us, us.objects.states, (a, b) => a !== b))
    .attr("class", "states")
    .attr("d", path);

  // Puerto Rico inset with an outline and a frame and a label and it is not to scale
  svg.append("path")
    .datum(topojson.merge(pr, pr.objects.counties.geometries))
    .attr("class", "states")
    .attr("d", path);
  svg.append("rect").attr("class", "inset-frame").attr("x", 850).attr("y", 548).attr("width", 112).attr("height", 54);
  svg.append("text").attr("class", "inset-label").attr("x", 854).attr("y", 559).text("Puerto Rico");

}

// Makes text safe to put into the page
function escapeText(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

// Puts the chosen county in the page link so it can be shared
function setCountyInUrl(fips) {
  const url = new URL(location.href);
  if (fips) url.searchParams.set("county", fips);
  else url.searchParams.delete("county");
  history.replaceState(history.state, "", url);
}

// Shows the card for a county and fills in the search box
function openCounty(c, focus = false) {
  countyPicker.clear();
  searchEl.value = countyPicker.label(c);
  if (shownFips !== c.fips) {
    shownFips = c.fips;
    setCountyInUrl(c.fips);
    showCounty(c);
  }
  if (focus) document.getElementById("selected-county").focus();
}

// Low and high survey range from an estimate and its margin of error
function estimateRange(e, m) {
  if (e == null || m == null) return ui("Survey range unavailable");
  return ui("Survey range: {low} to {high} people", {low:fmt(Math.max(0, e - m)), high:fmt(e + m)});
}

// List of language groups with their estimates
function groupList(groups) {
  return `<ul>${groups.map(([code, e, m]) => {
    const group = GROUP_INFO[code];
    const estimate = e == null ? ui("No data") : ui("About {n} people", {n:fmt(e)});
    return `<li><strong>${ui(group.name)}</strong><br>${estimate} · ${estimateRange(e, m)}
      ${group.note ? `<br><span class="note">${ui(group.note)}</span>` : ""}</li>`;
  }).join("")}</ul>`;
}

// Shows live alerts first and then this county numbers and risk
function showCounty(c) {
  const openPanels = [...detailsEl.querySelectorAll("details[open]")].map(el => el.id);
  const sameCounty = detailsEl.querySelector("article")?.dataset.fips === c.fips;
  const lang = AlertLocale.language();
  const check = new URLSearchParams({county:c.fips, country:"US", lang});
  const d = c.documented;
  const hasEstimate = d.groups.every(([, e]) => e != null);
  const hasMargin = hasEstimate && d.groups.every(([, , m]) => m != null);
  const headline = hasEstimate ? ui("The Census estimates {n} residents speak English less than “very well” and use a language outside the planned federal phone alert templates.", {n:fmt(d.e)}) : ui("The survey has incomplete language estimates for this county.");
  const wide = hasMargin && d.m > d.e / 2;
  const risk = c.risk_score == null
    ? `<p>${ui("FEMA has insufficient data to rank this county.")}</p>`
    : `<p><strong>${ui("FEMA score: {score} out of 100", {score:fmt(c.risk_score)})}</strong><br>
        ${ui("About {rank} in every 100 rated U.S. counties have the same or lower overall disaster risk.", {rank:fmt(Math.round(c.risk_score))})}</p>
       <p>${ui("This score compares counties. It does not give the chance of a disaster today.")}</p>
       ${c.top_hazards.length ? `<h4>${ui("Highest local risk")}</h4><ul>${c.top_hazards.map(([name, score]) => `<li>${ui(name)} · ${fmt(score)}/100</li>`).join("")}</ul>` : ""}
       <h4>${ui("Other hazard scores")}</h4><ul>${Object.entries(c.hazards || {}).filter(([name]) => !c.top_hazards.some(([top]) => top === name)).map(([name, score]) => `<li>${ui(name)} · ${score == null ? ui("No FEMA data") : fmt(score) + "/100"}</li>`).join("")}</ul>`;
  detailsEl.innerHTML = `<article class="county-card" data-fips="${c.fips}">
    <h3 id="selected-county" tabindex="-1">${escapeText(c.name)}</h3>
    <div class="county-actions">
      <a id="county-live-link" href="alerts.html?county=${c.fips}">${ui("View live alerts")}</a>
      <a id="county-check-link" href="check.html?${escapeText(check)}">${ui("Check an alert translation")}</a>
    </div>
    <p>${headline}</p>${wide ? `<p class="note">${ui("This estimate is uncertain.")} ${estimateRange(d.e, d.m)}.</p>` : ""}
    <details id="language-detail"><summary>${ui("Who the Census counted")}</summary>
      <p>${ui("These are survey estimates for people aged five or older who speak English less than “very well.” The survey groups languages together.")}</p>
      <h4>${ui("Groups outside the planned templates")}</h4>
      <p>${hasMargin ? estimateRange(d.e,d.m) : ui("Survey range unavailable")}. ${ui("The range uses the Census margin of error at 90% confidence.")}</p>
      ${groupList(d.groups)}
      <h4>${ui("Groups with some covered languages")}</h4>
      <p>${ui("Only some languages in these groups have templates. The survey cannot tell how many people speak each language.")}</p>
      ${groupList(c.possible.groups)}
      <div class="local-evidence"></div>
    </details>
    <details id="risk-detail"><summary>${ui("How this county compares on disaster risk")}</summary>${risk}</details>
    <p><a href="brief.html?county=${c.fips}">${ui("Read the county brief")}</a></p>
  </article>`;
  if (sameCounty) openPanels.forEach(id => { document.getElementById(id).open = true; });
  const box = detailsEl.querySelector(".local-evidence");
  localEvidence ||= getJSON("data/local_evidence.json").catch(() => ({counties:{}}));
  localEvidence.then(data => {
    const rows = data.counties[c.fips] || [];
    if (!box.isConnected || !rows.length) return;
    box.innerHTML = `<h4>${ui("Locally documented languages")}</h4>` + rows.map(x =>
      `<p><strong>${escapeText(x.language)}</strong> · ${ui(x.evidence)}
       <a href="${escapeText(x.url)}">${ui("Read the local source")}</a></p>`).join("");
  });
}

// The national alert feed is only loaded while someone is looking at this table
function setupLiveTable(byFips) {
  const panel = document.getElementById("live");
  const status = document.getElementById("live-status");
  const tbody = document.querySelector("#live-table tbody");
  let busy = false, timer, expiryTimer, checked = null, failed = false, snapshot = new Map();
  // Draws the national live alert table
  function render() {
    clearTimeout(expiryTimer);
    const rows = [];
    let nextExpiry = Infinity;
    if (!failed) for (const [fips, alerts] of snapshot) {
      const county = byFips.get(fips);
      const active = alerts.filter(alert => AlertGapLive.active(alert));
      if (county?.documented.e && active.length) {
        rows.push({county, active});
        nextExpiry = Math.min(nextExpiry, AlertGapLive.nextExpiry(active));
      }
    }
    rows.sort((a, b) => b.county.documented.e - a.county.documented.e);
    let message = failed ? t("Couldn't reach the National Weather Service right now.")
      : !checked ? t("Checking the National Weather Service...") : rows.length ? "" : t("No matching counties in the current feed.");
    if (checked) message += " " + t("Last checked {time}.", {time:new Date(checked).toLocaleString(AlertLocale.code())});
    status.removeAttribute("data-i18n");
    status.textContent = message.trim();
    tbody.innerHTML = rows.slice(0, 15).map(({county, active}) => {
      const events = [...new Set(active.map(a => a.event))].join(", ");
      const langs = [...new Set(active.map(a => a.language || t("not stated")))].join(", ");
      return `<tr><td>${countyButton(county)}</td><td>${fmt(county.documented.e)}</td><td>${escapeText(events)}</td><td>${escapeText(langs)}</td></tr>`;
    }).join("");
    if (panel.open && Number.isFinite(nextExpiry)) {
      expiryTimer = setTimeout(render, Math.min(2147483647, Math.max(1, nextExpiry - Date.now())));
    }
  }
  // Downloads fresh alerts while the table is open and redraws it
  async function refresh() {
    if (busy || !panel.open || document.hidden) return;
    busy = true;
    render();
    try { snapshot = await AlertGapLive.snapshot(); checked = Date.now(); failed = false; }
    catch { failed = true; }
    finally { busy = false; render(); }
  }
  panel.addEventListener("toggle", () => {
    clearInterval(timer);
    clearTimeout(expiryTimer);
    if (panel.open) { refresh(); timer = setInterval(refresh, 60000); }
  });
  document.addEventListener("visibilitychange", refresh);
  window.addEventListener("online", refresh);
  window.addEventListener("alertgap:language", render);
  window.addEventListener("alertgap:copy", () => { if (panel.open) render(); });
  if (panel.open) { refresh(); timer = setInterval(refresh, 60000); }
}

// A button that opens a county
function countyButton(c) {
  return `<button type="button" class="link" data-fips="${c.fips}">${escapeText(c.name)}</button>`;
}

document.querySelector("main").addEventListener("click", event => {
  const button = event.target.closest("button[data-fips]");
  if (button) openCounty(BY_FIPS.get(button.dataset.fips), true);
});

// Fills the top counties table
function fillTable(counties) {
  document.querySelector("#top-table tbody").innerHTML = counties.map((c, i) =>
    `<tr><td>${fmt(i + 1)}</td><td>${countyButton(c)}</td><td>${fmt(c.documented.e)}</td><td>${fmt(c.possible.e)}</td><td>${c.risk_score == null ? ui("No FEMA data") : fmt(c.risk_score)}</td></tr>`
  ).join("");
}

// Draws the map color legend
function drawLegend(color) {
  document.getElementById("legend").innerHTML = [
    [color(1), "Lower priority"], [color(color.domain()[1]), "Higher priority"],
    ["#eee", "Zero priority"], [NO_RISK_FILL, "No FEMA data"]
  ].map(([fill, label]) => `<span class="key"><i style="background:${fill}"></i>${ui(label)}</span>`).join("");
}
