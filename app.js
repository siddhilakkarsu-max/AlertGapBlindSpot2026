// AlertGap map: loads data/counties.json (made by scripts/build_data.py)
// and US county shapes, then shades each county by its priority score.

const COUNTY_SHAPES = "data/counties-albers-10m.json";   // 2023 Census shapes, 50 states + DC
const PR_SHAPES = "data/pr-albers.json";                 // Puerto Rico inset (scripts/make_pr_inset.mjs)
const NO_RISK_FILL = "#c9ced6";   // FEMA has no rating: shown apart from "no gap"

const statusEl = document.getElementById("status");
const detailsEl = document.getElementById("details");
const searchEl = document.getElementById("search");

const fmt = d3.format(",");

// Start here: load the county data and the county shapes together, then draw the map.
// If either file is missing, show a message instead.
Promise.all([d3.json("data/counties.json"), d3.json(COUNTY_SHAPES), d3.json(PR_SHAPES)])
  .then(([data, us, pr]) => {
    statusEl.textContent = "";
    draw(data, us, pr);
  })
  .catch(() => {
    statusEl.textContent =
      "No data yet. Run  python scripts/build_data.py  to create data/counties.json.";
  });

// Draws the map and fills everything that depends on the data:
// county colors, click handling, state borders, legend, live alerts, search box and top-25 table.
function draw(data, us, pr) {
  GROUP_INFO = data.groups;
  const byFips = new Map(data.counties.map(c => [c.fips, c]));
  BY_FIPS = byFips;
  // The highest priority score sets the dark end of the color scale.
  const maxPriority = d3.max(data.counties, c => c.priority) || 1;

  // Log scale, because a few big counties would otherwise wash out everything.
  const color = d3.scaleSequentialLog(d3.interpolateOrRd).domain([1, maxPriority]);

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
    .on("click", (event, d) => showCounty(byFips.get(d.id)))
    .append("title")
    .text(d => {
      const c = byFips.get(d.id);
      return c ? `${c.name}: ${fmt(c.documented.e)} documented gap` : "No data";
    });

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

  drawLegend(color, maxPriority);
  loadLive(byFips);
  fillSearch(data.counties, byFips);
  fillTable(data.counties.slice(0, 25));

  // Open the saved place's card, if there is one. Local evidence loads separately, so wait for it
  // briefly so the card's language suggestions are complete.
  const saved = loadPrefs();
  if (saved && byFips.has(saved.fips)) localReady.then(() => showCounty(byFips.get(saved.fips)));
}

// Returns " ±1,234" for an estimate's margin of error, or nothing if there is none.
function moe(x) {
  return x.m ? ` <span class="moe">±${fmt(x.m)}</span>` : "";
}

// Returns a "low reliability" tag when the margin of error is large compared with the estimate.
function reliability(x) {
  // Census guidance: a margin of error larger than half the estimate means low reliability.
  return x.e > 0 && x.m > x.e / 2 ? ' <span class="flag">low reliability</span>' : "";
}

// ---------------------------------------------------------------- live NWS alerts
const NWS_URL = "https://api.weather.gov/alerts/active?status=actual";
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
  const statusEl2 = document.getElementById("live-status");
  fetch(NWS_URL, { headers: { Accept: "application/geo+json" } })
    .then(r => r.json())
    .then(j => {
      LIVE = {};
      for (const f of j.features || []) {
        const a = f.properties;
        // Skip tests, exercises and cancellations; keep new alerts and updates.
        if (a.status !== "Actual" || !["Alert", "Update"].includes(a.messageType)) continue;
        // SAME codes look like "015009": a leading 0, then state + county FIPS.
        for (const same of (a.geocode && a.geocode.SAME) || []) {
          const fips = same.slice(1);
          if (byFips.has(fips)) (LIVE[fips] = LIVE[fips] || []).push(a);
        }
      }
      const rows = Object.keys(LIVE).map(f => byFips.get(f)).filter(c => c.documented.e > 0)
        .sort((a, b) => b.documented.e - a.documented.e);
      const when = new Date().toLocaleString();
      statusEl2.textContent = `${(j.features || []).length} active NWS alerts as of ${when}. ` +
        `${rows.length} counties with a documented gap are under at least one. Biggest gaps first:`;
      document.querySelector("#live-table tbody").innerHTML = rows.slice(0, 15).map(c => {
        const events = [...new Set(LIVE[c.fips].map(a => a.event))].join(", ");
        const langs = [...new Set(LIVE[c.fips].map(a => a.language || "not stated"))].join(", ");
        return `<tr><td><button class="link" data-fips="${c.fips}">${c.name}</button></td>
          <td>${fmt(c.documented.e)}</td><td>${escapeText(events)}</td><td>${escapeText(langs)}</td></tr>`;
      }).join("");
    })
    .catch(() => { statusEl2.textContent = "Couldn't reach the National Weather Service right now."; });

  // Clicking a county name in the live table opens its card.
  document.getElementById("live-table").addEventListener("click", e => {
    const b = e.target.closest("button[data-fips]");
    if (b) { showCounty(byFips.get(b.dataset.fips)); document.getElementById("panel").scrollIntoView(); }
  });
}

// Makes outside text (like alert names from the weather service) safe to put into the page.
function escapeText(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

// Address for the practice alert showing the FCC template that matches a live alert, in the
// county's first locally named language if there is one (the page then finds an approved translation).
function practiceParams(fips, tpl, event) {
  const q = { county: fips, type: tpl, live: event };
  const named = (LOCAL[fips] || [])[0];
  if (named) q.lang = named.language;
  return new URLSearchParams(q);
}

// The "Active NWS alerts now" box on a county card: each alert, and whether an FCC template matches it.
function liveAlerts(fips, name) {
  const list = LIVE[fips];
  if (!list || !list.length) return "";
  const items = list.map(a => {
    const tpl = FCC_MATCH[a.event];
    return `<li><strong>${escapeText(a.event)}</strong> · ${escapeText(a.senderName || "")}
      ${a.expires ? `· until ${escapeText(new Date(a.expires).toLocaleString())}` : ""}
      · language: ${escapeText(a.language || "not stated")}
      ${tpl ? `<br><a class="brief-link" href="practice.html?${practiceParams(fips, tpl, a.event)}">See this alert in other languages →</a>
               <br><a href="translate.html?${new URLSearchParams({ county: fips, name: name || fips, template: tpl })}">Add or review translations of the "${escapeText(tpl)}" template</a>`
            : `<br><span class="note">No FCC multilingual template for this alert type.</span>`}</li>`;
  }).join("");
  return `<div class="live-box"><h4>Active NWS alerts now</h4><ul>${items}</ul></div>`;
}

let GROUP_INFO = {};   // group code -> {name, class, note}, from counties.json
let LOCAL = {};        // county fips -> named-language evidence, from local_evidence.json

// Load named languages from local sources (e.g. Ilocano in Maui). If the file fails, cards just skip that box.
const localReady = fetch("data/local_evidence.json").then(r => r.json()).then(d => { LOCAL = d.counties; }).catch(() => {});

// Example languages inside each census group (national examples, not county counts).
// Spellings match the language list in the translation library.
const GROUP_EXAMPLES = {
  "032": ["Japanese", "Hmong", "Khmer", "Thai", "Lao", "Ilocano", "Samoan", "Hawaiian",
          "Chamorro", "Marshallese", "Tamil", "Telugu"],
  "038": ["Navajo", "Somali", "Amharic", "Tigrinya", "Hebrew", "Yoruba", "Swahili"],
  "017": ["Persian (Farsi)", "Armenian", "Punjabi", "Urdu", "Bengali", "Gujarati", "Greek"],
  "014": ["Polish", "Ukrainian", "Serbo-Croatian"],
  "011": ["Yiddish", "Pennsylvania Dutch"],
};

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
  if (!langs.length) return `<p><a href="translate.html">Help translate alerts →</a></p>`;
  return `<h4>Help translate alerts for ${escapeText(c.name)}</h4>
    <p class="note">${named.length ? "Named locally: " + named.map(escapeText).join(", ") + ". " : ""}
      Other suggestions are examples of languages in this county's census groups, not county counts.
      Pick the language your community actually speaks.</p>
    <p>${langs.map(l => translateLink(c, l)).join(" ")}
      <a class="lang-chip other" href="translate.html?${new URLSearchParams({ county: c.fips, name: c.name })}">Another language…</a></p>`;
}

// The "Local evidence (named language)" box on a county card, with its source link.
function localEvidence(fips) {
  const items = LOCAL[fips];
  if (!items) return "";
  return `<div class="evidence"><h4>Local evidence (named language)</h4>` + items.map(x => `
      <p><strong>${x.language}:</strong> ${x.evidence}
      <br><a href="${x.url}">${x.source}</a> (${x.dates})</p>`).join("") +
    `<p class="note">From a local source, kept separate from the Census estimate above.</p></div>`;
}

// List items for census language groups: name, estimate, margin of error, reliability and note.
// Groups with no one in them are left out.
function groupList(groups) {
  const rows = groups.map(([code, e, m]) => ({ ...GROUP_INFO[code], e, m })).filter(g => g.e > 0);
  if (!rows.length) return "<li>None reported</li>";
  return rows.map(g => `<li><strong>${g.name}</strong>: ${fmt(g.e)}${moe(g)}${reliability(g)}
    ${g.note ? `<br><span class="note">${g.note}</span>` : ""}</li>`).join("");
}

// Which county card is showing now, so the same card isn't redrawn.
let shownFips = null;
let BY_FIPS = new Map();   // county fips -> county, set once the data loads
// Writes the county card on the right side of the map page.
function showCounty(c) {
  // Redrawing the same county would swallow a click on its links (search box blur fires "change").
  if (c && c.fips === shownFips) return;
  shownFips = c ? c.fips : null;
  if (!c) {
    detailsEl.innerHTML = "<p>No data for this county.</p>";
    return;
  }
  // FEMA risk part of the card, or a "No FEMA data" note when FEMA has no rating.
  const riskHtml = c.risk_score == null
    ? `<p><strong>No FEMA data.</strong> FEMA's National Risk Index rates this area
        "Insufficient Data", so it is not ranked by outreach priority. Missing is not the same as low risk.</p>`
    : `<p>Overall: <strong>${c.risk_score}</strong>${c.risk_rating ? ` (${c.risk_rating})` : ""}</p>
       <ul>${Object.entries(c.hazards).map(([h, s]) => `<li>${h}: <strong>${s}</strong></li>`).join("")}</ul>
       <p class="note">Highest of all 18 FEMA hazards: ${c.top_hazards.length
         ? c.top_hazards.map(([h, s]) => `${h} (${s})`).join(", ") : "none listed"}</p>`;

  detailsEl.innerHTML = `
    <h3>${c.name}</h3>
    ${liveAlerts(c.fips, c.name)}
    <p class="big">${fmt(c.documented.e)}${moe(c.documented)}</p>
    <p>residents (age 5+) speak English less than "very well" and speak a language
      <strong>no</strong> 2028 FCC alert template covers.${reliability(c.documented)}</p>
    <ul>${groupList(c.documented.groups)}</ul>
    ${localEvidence(c.fips)}

    <h4>Possible gap: ${fmt(c.possible.e)}${moe(c.possible)}</h4>
    <p class="note">These groups mix covered and uncovered languages. The census doesn't say how they split.</p>
    <ul>${groupList(c.possible.groups)}</ul>

    <h4>Disaster risk (FEMA, 0–100, relative to other counties)</h4>
    ${riskHtml}
    <p><a class="brief-link" href="practice.html?${new URLSearchParams({ county: c.fips, ...((LOCAL[c.fips] || [])[0] ? { lang: LOCAL[c.fips][0].language } : {}) })}">See a practice alert for this county →</a><br>
      <a class="brief-link" href="brief.html?county=${c.fips}">Printable gap brief for this county →</a></p>
    ${translateLinks(c)}
    ${saveForm(c)}
  `;
}

// "Save as my place": remembers this county and a preferred language in this browser.
// Suggested languages: ones named locally, then examples from this county's census groups.
function saveForm(c) {
  const saved = loadPrefs();
  const named = (LOCAL[c.fips] || []).map(x => x.language);
  const examples = c.documented.groups.concat(c.possible.groups)
    .filter(([code, e]) => e > 0 && GROUP_EXAMPLES[code]).flatMap(([code]) => GROUP_EXAMPLES[code]);
  const options = [...new Set(named.concat(examples))];
  const current = saved && saved.fips === c.fips ? saved.lang : (named[0] || "");
  return `<form class="save-place" id="save-place">
      <h4>${saved && saved.fips === c.fips ? "This is your saved place" : "Save as my place"}</h4>
      <label for="save-lang">My language</label>
      <input id="save-lang" list="save-lang-list" value="${escapeText(current || "")}" placeholder="e.g. Ilocano, English, Spanish">
      <datalist id="save-lang-list">${options.map(l => `<option value="${escapeText(l)}">`).join("")}</datalist>
      <button type="submit" class="secondary">Save my place and language</button>
      <p class="note">Saved only in this browser. The practice alert and translation library open on it.</p>
    </form>`;
}

// Saving from the county card (one listener for whichever card is showing).
document.getElementById("details").addEventListener("submit", e => {
  if (e.target.id !== "save-place") return;
  e.preventDefault();
  const c = BY_FIPS.get(shownFips);
  if (!c) return;
  savePrefs({ fips: c.fips, name: c.name, lang: document.getElementById("save-lang").value.trim() });
  e.target.querySelector("h4").textContent = "Saved as your place";
});

// Fills the search box suggestions with every county name; picking one opens its card.
function fillSearch(counties, byFips) {
  const list = document.getElementById("county-list");
  const byName = new Map();
  counties.forEach(c => {
    byName.set(c.name.toLowerCase(), c);
    const opt = document.createElement("option");
    opt.value = c.name;
    list.appendChild(opt);
  });
  searchEl.addEventListener("change", () => {
    showCounty(byName.get(searchEl.value.trim().toLowerCase()));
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
      <td>${c.risk_score == null ? "No FEMA data" : c.risk_score}</td>
    </tr>`).join("");
}

// Draws the color key under the map.
function drawLegend(color, max) {
  const stops = [1, 10, 100, 1000, 10000, 100000].filter(v => v <= max);
  document.getElementById("legend").innerHTML =
    "<span>Outreach priority (documented gap × FEMA risk):</span>" +
    stops.map(v => `<span class="key"><i style="background:${color(v)}"></i>${fmt(v)}+</span>`).join("") +
    `<span class="key"><i style="background:#eeeeee"></i>none</span>` +
    `<span class="key"><i style="background:${NO_RISK_FILL}"></i>no FEMA data</span>`;
}
