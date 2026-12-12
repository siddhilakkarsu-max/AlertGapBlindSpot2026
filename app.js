// AlertGap map: loads data/counties.json (made by scripts/build_data.py)
// and US county shapes, then shades each county by its priority score.

const COUNTY_SHAPES = "https://cdn.jsdelivr.net/npm/us-atlas@3/counties-albers-10m.json";

const statusEl = document.getElementById("status");
const detailsEl = document.getElementById("details");
const searchEl = document.getElementById("search");

const fmt = d3.format(",");

Promise.all([d3.json("data/counties.json"), d3.json(COUNTY_SHAPES)])
  .then(([data, us]) => {
    statusEl.textContent = "";
    draw(data, us);
  })
  .catch(() => {
    statusEl.textContent =
      "No data yet. Run  python scripts/build_data.py  to create data/counties.json.";
  });

function draw(data, us) {
  const byFips = new Map(data.counties.map(c => [c.fips, c]));
  const maxPriority = d3.max(data.counties, c => c.priority) || 1;

  // Log scale, because a few big counties would otherwise wash out everything.
  const color = d3.scaleSequentialLog(d3.interpolateOrRd).domain([1, maxPriority]);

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
    .append("title")
    .text(d => {
      const c = byFips.get(d.id);
      return c ? `${c.name}: ${fmt(c.uncovered_lep)} people not covered` : "No data";
    });

  // State borders on top, for orientation.
  svg.append("path")
    .datum(topojson.mesh(us, us.objects.states, (a, b) => a !== b))
    .attr("class", "states")
    .attr("d", path);

  drawLegend(color, maxPriority);
  fillSearch(data.counties, byFips);
  fillTable(data.counties.slice(0, 25));
}

function showCounty(c) {
  if (!c) {
    detailsEl.innerHTML = "<p>No data for this county.</p>";
    return;
  }
  const langs = c.top_uncovered.length
    ? c.top_uncovered.map(([g, n]) => `<li>${g}: ${fmt(n)}</li>`).join("")
    : "<li>None found</li>";
  const hazards = c.top_hazards.length
    ? c.top_hazards.map(([h, s]) => `<li>${h} (risk ${s})</li>`).join("")
    : "<li>No major hazards listed</li>";

  detailsEl.innerHTML = `
    <h3>${c.name}</h3>
    <p class="big">${fmt(c.uncovered_lep)}</p>
    <p>people speak a language the 2028 alerts won't cover and speak English less than "very well".</p>
    <h4>Top uncovered languages</h4><ul>${langs}</ul>
    <h4>Biggest disaster risks</h4><ul>${hazards}</ul>
    <p>Overall FEMA risk: <strong>${c.risk_score}</strong> / 100 ${c.risk_rating ? `(${c.risk_rating})` : ""}</p>
    <p><a href="translate.html">Help translate alerts for these languages →</a></p>
  `;
}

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

function fillTable(rows) {
  const tbody = document.querySelector("#top-table tbody");
  tbody.innerHTML = rows.map((c, i) => `
    <tr>
      <td>${i + 1}</td>
      <td>${c.name}</td>
      <td>${fmt(c.uncovered_lep)}</td>
      <td>${c.top_uncovered.slice(0, 3).map(([g]) => g).join("; ")}</td>
      <td>${c.risk_score}</td>
    </tr>`).join("");
}

function drawLegend(color, max) {
  const stops = [1, 10, 100, 1000, 10000, 100000].filter(v => v <= max);
  document.getElementById("legend").innerHTML =
    "<span>Priority (people not covered × disaster risk):</span>" +
    stops.map(v => `<span class="key"><i style="background:${color(v)}"></i>${fmt(v)}+</span>`).join("") +
    `<span class="key"><i style="background:#eeeeee"></i>none</span>`;
}
