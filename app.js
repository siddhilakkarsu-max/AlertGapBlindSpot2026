// AlertGap map: loads data/counties.json (made by scripts/build_data.py)
// and US county shapes, then shades each county by its priority score.

const COUNTY_SHAPES = "data/counties-albers-10m.json";

const statusEl = document.getElementById("status");
const detailsEl = document.getElementById("details");
const searchEl = document.getElementById("search");

const t = AlertLocale.t;
const fmt = value => value.toLocaleString(AlertLocale.code());
const ui = (key, args) => escapeText(t(key, args));
const statusText = (el, key, args) => {
  el.removeAttribute("data-i18n");
  el.textContent = t(key, args);
};

d3.json("data/counties.json")
  .then(data => {
    statusEl.removeAttribute("data-i18n");
    statusEl.textContent = "";
    draw(data);
  })
  .catch(() => {
    statusEl.dataset.i18n = "County data could not load. Reload to try again.";
    AlertLocale.apply(statusEl);
  });

function draw(data) {
  GROUP_INFO = data.groups;
  const byFips = new Map(data.counties.map(c => [c.fips, c]));
  const maxPriority = d3.max(data.counties, c => c.priority) || 1;

  // Log scale, because a few big counties would otherwise wash out everything.
  const color = d3.scaleSequentialLog(d3.interpolateOrRd).domain([1, maxPriority]);

  let pictureState = "empty";
  const picture = document.getElementById("map-picture");
  const coverage = document.getElementById("map-coverage");
  const pictureError = document.getElementById("map-error");
  function updatePicture() {
    let country;
    try { country = JSON.parse(localStorage.getItem("alertgap-check-preferences"))?.country; } catch { /* Default map. */ }
    const covered = !country || country === "US";
    coverage.hidden = covered;
    picture.hidden = !covered || pictureState !== "ready";
    pictureError.hidden = !covered || pictureState !== "failed";
    if (!covered || pictureState !== "empty") return;
    pictureState = "loading";
    d3.json(COUNTY_SHAPES).then(us => {
      drawCountyShapes(us, byFips, color);
      pictureState = "ready";
      updatePicture();
    }).catch(() => { pictureState = "failed"; updatePicture(); });
  }

  updatePicture();
  window.addEventListener("pageshow", updatePicture);
  window.addEventListener("storage", event => {
    if (event.key === "alertgap-check-preferences" || event.key === null) updatePicture();
  });
  drawLegend(color, maxPriority);
  loadLive(byFips);
  fillSearch(data.counties);
  fillTable(data.counties.slice(0, 25));
  window.addEventListener("alertgap:language", () => {
    drawLegend(color, maxPriority);
    fillTable(data.counties.slice(0, 25));
    if (shownFips) showCounty(byFips.get(shownFips), true);
    else if (searchEl.value.trim()) showCounty(null);
  });
}

function drawCountyShapes(us, byFips, color) {
  const svg = d3.select("#map");
  const path = d3.geoPath();   // shapes are already projected (Albers USA)

  const shapes = topojson.feature(us, us.objects.counties).features;

  svg.append("g")
    .selectAll("path")
    .data(shapes)
    .join("path")
    .attr("class", "county")
    .attr("d", path)
    .attr("fill", d => {
      const c = byFips.get(d.id);
      return c && c.priority > 0 ? color(c.priority) : "#eeeeee";
    })
    .on("click", (event, d) => showCounty(byFips.get(d.id)))
    .append("title");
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

}

function moe(x) {
  return x.m ? ` <span class="moe">±${fmt(x.m)}</span>` : "";
}

function reliability(x) {
  // Census guidance: a margin of error larger than half the estimate means low reliability.
  return x.e > 0 && x.m > x.e / 2 ? ` <span class="flag">${ui("low reliability")}</span>` : "";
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

function loadLive(byFips) {
  let renderFeed = () => {};
  window.addEventListener("alertgap:language", () => renderFeed());
  const statusEl2 = document.getElementById("live-status");
  fetch(NWS_URL, { headers: { Accept: "application/geo+json" } })
    .then(r => {
      if (!r.ok) throw Error("NWS unavailable");
      return r.json();
    })
    .then(j => {
      if (!Array.isArray(j.features)) throw Error("Missing live alert data");
      LIVE = {};
      for (const f of j.features || []) {
        const a = f.properties;
        if (a.status !== "Actual" || !["Alert", "Update"].includes(a.messageType)) continue;
        // SAME codes look like "015009": a leading 0, then state + county FIPS.
        for (const same of (a.geocode && a.geocode.SAME) || []) {
          const fips = same.slice(1);
          if (byFips.has(fips)) (LIVE[fips] = LIVE[fips] || []).push(a);
        }
      }
      const rows = Object.keys(LIVE).map(f => byFips.get(f)).filter(c => c.documented.e > 0)
        .sort((a, b) => b.documented.e - a.documented.e);
      const checkedAt = new Date();
      renderFeed = () => {
        statusText(statusEl2, "{count} NWS alerts at {time}. Affected counties with a documented gap: {areas}.",
          {count:fmt(j.features.length), time:checkedAt.toLocaleString(AlertLocale.code()), areas:fmt(rows.length)});
        document.querySelector("#live-table tbody").innerHTML = rows.slice(0, 15).map(c => {
          const events = [...new Set(LIVE[c.fips].map(a => a.event))].join(", ");
          const langs = [...new Set(LIVE[c.fips].map(a => a.language || t("not stated")))].join(", ");
          return `<tr><td><button class="link" data-fips="${c.fips}">${c.name}</button></td>
            <td>${fmt(c.documented.e)}</td><td>${escapeText(events)}</td><td>${escapeText(langs)}</td></tr>`;
        }).join("");
      };
      renderFeed();
      if (shownFips) showCounty(byFips.get(shownFips), true);
    })
    .catch(() => {
      renderFeed = () => statusText(statusEl2, "Couldn't reach the National Weather Service right now.");
      renderFeed();
    });

  document.getElementById("live-table").addEventListener("click", e => {
    const b = e.target.closest("button[data-fips]");
    if (b) { showCounty(byFips.get(b.dataset.fips)); document.getElementById("panel").scrollIntoView(); }
  });
}

function escapeText(s) {
  return String(s).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

function liveAlerts(fips, name) {
  const list = LIVE[fips];
  if (!list || !list.length) return "";
  const items = list.map(a => {
    const tpl = FCC_MATCH[a.event];
    return `<li><strong>${escapeText(a.event)}</strong> · ${escapeText(a.senderName || "")}
      ${a.expires ? `· ${ui("Until {time}", {time:new Date(a.expires).toLocaleString(AlertLocale.code())})}` : ""}
      · ${ui("Alert language")} · ${escapeText(a.language || t("not stated"))}
      ${tpl ? `<br><a href="translate.html?${new URLSearchParams({ county: fips, name: name || fips, template: tpl })}">${ui("View template translations")}</a>`
            : `<br><span class="note">${ui("No FCC template for this warning.")}</span>`}</li>`;
  }).join("");
  return `<div class="live-box"><h4>${ui("Active NWS alerts")}</h4><ul>${items}</ul></div>`;
}

let GROUP_INFO = {};   // group code -> {name, class, note}, from counties.json
let LOCAL = {};        // county fips -> named-language evidence, from local_evidence.json

fetch("data/local_evidence.json").then(r => r.json()).then(d => { LOCAL = d.counties; }).catch(() => {});

// Example languages inside each census group (national examples, not county counts).
// Spellings match the language list in the translation library.
const GROUP_EXAMPLES = AlertGapCounties.examples;

function translateLink(c, lang) {
  const q = new URLSearchParams({ county: c.fips, name: c.name, lang });
  return `<a class="lang-chip" href="translate.html?${q}">${escapeText(lang)}</a>`;
}

function translateLinks(c) {
  // Named local evidence first, then example languages from groups with people in this county.
  const named = (LOCAL[c.fips] || []).map(x => x.language);
  const fromGroups = c.documented.groups.concat(c.possible.groups)
    .filter(([code, e]) => e > 0 && GROUP_EXAMPLES[code])
    .flatMap(([code]) => GROUP_EXAMPLES[code]);
  const langs = [...new Set(named.concat(fromGroups))];
  if (!langs.length) return `<p><a href="translate.html">${ui("Add a translation")}</a></p>`;
  return `<h4>${ui("Help translate alerts for {county}", {county:c.name})}</h4>
    <p class="note">${named.length ? ui("Local sources mention {names}.", {names:named.join(", ")}) : ""}
      ${ui("Other suggestions are examples from Census groups. Choose the language you speak.")}</p>
    <p>${langs.map(l => translateLink(c, l)).join(" ")}
      <a class="lang-chip other" href="translate.html?${new URLSearchParams({ county: c.fips, name: c.name })}">${ui("Another language…")}</a></p>`;
}

function localEvidence(fips) {
  const items = LOCAL[fips];
  if (!items) return "";
  return `<div class="evidence"><h4>${ui("Locally documented languages")}</h4>` + items.map(x => `
      <p><strong>${x.language}:</strong> ${ui(x.evidence)}
      <br><a href="${x.url}">${ui("Read the local source")}</a> (${ui(x.dates)})</p>`).join("") +
    `<p class="note">${ui("This local evidence is separate from the Census estimate.")}</p></div>`;
}

function groupList(groups) {
  const rows = groups.map(([code, e, m]) => ({ ...GROUP_INFO[code], e, m })).filter(g => g.e > 0);
  if (!rows.length) return `<li>${ui("None reported")}</li>`;
  return rows.map(g => `<li><strong>${ui(g.name)}</strong>: ${fmt(g.e)}${moe(g)}${reliability(g)}
    ${g.note ? `<br><span class="note">${ui(g.note)}</span>` : ""}</li>`).join("");
}

let shownFips = null;
function showCounty(c, force = false) {
  // Redrawing the same county would swallow a click on its links (search box blur fires "change").
  if (!force && c && c.fips === shownFips) return;
  shownFips = c ? c.fips : null;
  if (!c) {
    detailsEl.textContent = t("No data for this county.");
    return;
  }
  const hz = Object.entries(c.hazards)
    .map(([h, s]) => `<li>${ui(h)}: <strong>${s}</strong></li>`).join("");
  const top = c.top_hazards.length
    ? c.top_hazards.map(([h, s]) => `${ui(h)} (${s})`).join(", ") : ui("None reported");

  detailsEl.innerHTML = `
    <h3>${c.name}</h3>
    <p><a class="check-link" href="check.html?county=${encodeURIComponent(c.fips)}">${ui("Check an alert translation")}</a></p>
    ${liveAlerts(c.fips, c.name)}
    <p class="big">${fmt(c.documented.e)}${moe(c.documented)}</p>
    <p>${ui("Residents aged five or older with limited English whose language group is outside FCC coverage.")}${reliability(c.documented)}</p>
    <ul>${groupList(c.documented.groups)}</ul>
    ${localEvidence(c.fips)}

    <h4>${ui("Possible gap")}: ${fmt(c.possible.e)}${moe(c.possible)}</h4>
    <p class="note">${ui("These groups include languages with and without FCC templates.")}</p>
    <ul>${groupList(c.possible.groups)}</ul>

    <h4>${ui("Disaster risk compared with other counties (0–100)")}</h4>
    <p>${ui("Overall score")}: <strong>${c.risk_score}</strong>${c.risk_rating ? ` (${ui(c.risk_rating)})` : ""}</p>
    <ul>${hz}</ul>
    <p class="note">${ui("Highest local risk")}: ${top}</p>
    ${translateLinks(c)}
  `;
}

function fillSearch(counties) {
  const list = document.getElementById("county-list");
  const countySearch = AlertGapCounties.attach(searchEl, list, counties);
  searchEl.addEventListener("change", () => {
    showCounty(countySearch.resolve());
  });
}

function fillTable(rows) {
  const tbody = document.querySelector("#top-table tbody");
  tbody.innerHTML = rows.map((c, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${c.name}</td>
      <td>${fmt(c.documented.e)} <span class="moe">±${fmt(c.documented.m)}</span></td>
      <td>${fmt(c.possible.e)}</td>
      <td>${c.risk_score}</td>
    </tr>`).join("");
}

function drawLegend(color, max) {
  const stops = [1, 10, 100, 1000, 10000, 100000].filter(v => v <= max);
  document.getElementById("legend").innerHTML =
    `<span>${ui("Outreach priority (documented gap × FEMA risk)")}</span>` +
    stops.map(v => `<span class="key"><i style="background:${color(v)}"></i>${fmt(v)}+</span>`).join("") +
    `<span class="key"><i style="background:#eeeeee"></i>${ui("No score")}</span>`;
}
