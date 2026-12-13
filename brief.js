// AlertGap gap brief.
//   brief.html?county=15009  -> one-page brief for that county's emergency manager
//   brief.html               -> national summary and a draft comment for the FCC dockets
// Uses only data/counties.json and data/local_evidence.json; nothing is sent anywhere.

const $ = id => document.getElementById(id);
const fmt = n => n == null ? "n/a" : Number(n).toLocaleString("en-US");
const esc = s => String(s).replace(/[&<>"']/g, ch =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
const params = new URLSearchParams(location.search);

// Census approximation for the margin of error of a sum.
const moeSum = ms => Math.round(Math.sqrt(ms.reduce((a, m) => a + (m || 0) ** 2, 0)));
const lowReliability = x => x.e > 0 && x.m > x.e / 2;
const HIGH_RISK = ["Relatively High", "Very High"];

const SOURCES = `
  <h3>Sources</h3>
  <ul class="sources">
    <li>US Census Bureau, American Community Survey 2020–2024 5-year estimates, table C16001
      (language spoken at home by ability to speak English, age 5+).</li>
    <li>FEMA National Risk Index v1.20 (December 2025), county table.</li>
    <li>FCC, Required Multilingual Wireless Emergency Alert Templates (January 8, 2025);
      PS Docket Nos. 15-91 and 15-94. Compliance deadline June 12, 2028.</li>
  </ul>`;

const LIMITS = `
  <p class="note">Estimates are survey-based five-year averages with margins of error (±, 90% confidence).
  The census reports language <em>groups</em> at county level, so this brief can't name every language;
  named languages come only from cited local sources. FEMA scores are relative to other counties, not
  predictions. Full limitations: AlertGap About page.</p>`;

// Start here: load the data, then draw the county brief or the national brief depending on the address.
Promise.all([
  fetch("data/counties.json").then(r => r.json()),
  fetch("data/local_evidence.json").then(r => r.json()).catch(() => ({ counties: {} })),
]).then(([data, local]) => {
  const fips = params.get("county");
  if (fips) {
    const c = data.counties.find(x => x.fips === fips);
    if (c) $("back-map").href = "map.html?" + new URLSearchParams({county:c.fips});
    $("brief").innerHTML = c ? countyBrief(c, data, local.counties[fips] || [])
                             : `<p>No county with code ${esc(fips)}. <a href="brief.html">See the national brief.</a></p>`;
    if (c) document.title = `AlertGap brief: ${c.name}`;
  } else {
    $("brief").innerHTML = nationalBrief(data, local.counties);
    wireComment();
  }
  const selected = fips && data.counties.find(c => c.fips === fips);
  const residents = selected ? selected.documented.e : data.counties.reduce((sum,c) => sum+c.documented.e,0);
  const margin = selected ? selected.documented.m : moeSum(data.counties.map(c => c.documented.m));
  // Shows a short summary line in the site language when the site isn't in English.
  function translateSummary() {
    const translated = AlertLocale.code() !== "en" && (!fips || selected);
    $("brief-summary").hidden = !translated;
    $("brief-language").hidden = !translated;
    if (translated) {
      const format = new Intl.NumberFormat(AlertLocale.code());
      $("brief-summary").textContent = [selected?.name || AlertLocale.t("United States"),
        AlertLocale.t("Documented gap"), format.format(residents)+" ±"+format.format(margin)].join(" · ");
    }
    AlertLocale.apply($("brief"));
  }
  translateSummary();
  window.addEventListener("alertgap:language",translateSummary);
  for (const table of $("brief").querySelectorAll("table")) {
    const scroll = document.createElement("div");
    scroll.className = "brief-table-wrap";
    scroll.tabIndex = 0;
    scroll.setAttribute("role","region");
    scroll.setAttribute("aria-label",table.querySelector("th").textContent === "#" ? "County rankings" : table.querySelector("th").textContent);
    table.replaceWith(scroll);
    scroll.append(table);
  }
  $("print").disabled = !$("brief").querySelector("h2");
}).catch(() => { $("brief").innerHTML = '<p>Could not load the brief. <a href="">Try again</a></p>'; });

// "Print or save as PDF" opens the browser's print dialog; print styles hide the site navigation.
$("print").addEventListener("click", () => window.print());

// County brief

// Table rows for census language groups, with margins of error and reliability flags.
function groupRows(groups, info) {
  const rows = groups.filter(([, e]) => e > 0).map(([code, e, m]) => ({ ...info[code], e, m }));
  if (!rows.length) return `<tr><td colspan="2">None reported</td></tr>`;
  return rows.map(g => `<tr>
      <td>${esc(g.name)}${g.note ? `<br><span class="note">${esc(g.note)}</span>` : ""}</td>
      <td class="num">${fmt(g.e)} <span class="moe">±${fmt(g.m)}</span>${lowReliability(g) ? ' <span class="flag">low reliability</span>' : ""}</td>
    </tr>`).join("");
}

// The county brief: headline numbers, rank, census groups, named languages, FEMA risk, next steps.
function countyBrief(c, data, evidence) {
  const ranked = data.counties.filter(x => x.priority != null);
  const rank = ranked.findIndex(x => x.fips === c.fips) + 1;
  const share = c.pop5 ? (100 * c.documented.e / c.pop5) : null;
  const langs = evidence.map(x => x.language);
  const risk = c.risk_score == null
    ? `<p><strong>No FEMA data.</strong> FEMA's National Risk Index rates this area "Insufficient Data".
         Missing is not the same as low risk.</p>`
    : `<p>Overall FEMA risk: <strong>${c.risk_score}</strong> of 100 (${esc(c.risk_rating)}), relative to other counties.
         ${c.top_hazards.length ? `Highest hazards: ${c.top_hazards.map(([h, s]) => `${esc(h)} (${s})`).join(", ")}.` : ""}</p>`;

  return `
    <p class="kicker">Emergency alert language gap · prepared ${today}</p>
    <h2>${esc(c.name)}</h2>
    <p class="for">For the county emergency manager and community partners.</p>

    <div class="headline">
      <p class="big">${fmt(c.documented.e)} <span class="moe">±${fmt(c.documented.m)}</span></p>
      <p>residents age 5+ speak English less than "very well" <strong>and</strong> speak a language
        that none of the FCC's required multilingual phone-alert templates will cover, even after the
        June 2028 deadline${share != null ? ` (${share.toFixed(1)}% of residents age 5+)` : ""}.
        ${lowReliability(c.documented) ? '<span class="flag">low reliability</span>' : ""}</p>
      ${c.possible.e ? `<p>Up to <strong>${fmt(c.possible.e)}</strong> <span class="moe">±${fmt(c.possible.m)}</span>
        more speak languages in groups that mix covered and uncovered languages (possible gap).</p>` : ""}
      ${rank ? `<p>Outreach priority rank: <strong>${fmt(rank)}</strong> of ${fmt(ranked.length)} counties
        (documented gap × FEMA risk).</p>` : `<p>Not ranked: no FEMA risk data.</p>`}
    </div>

    <h3>Who is in the gap</h3>
    <table class="brief-table">
      <thead><tr><th>Census language group (documented gap)</th><th class="num">Residents</th></tr></thead>
      <tbody>${groupRows(c.documented.groups, data.groups)}</tbody>
    </table>
    <table class="brief-table">
      <thead><tr><th>Mixed groups (possible gap)</th><th class="num">Residents</th></tr></thead>
      <tbody>${groupRows(c.possible.groups, data.groups)}</tbody>
    </table>

    ${evidence.length ? `<h3>Named languages from local sources</h3>` + evidence.map(x => `
      <p><strong>${esc(x.language)}:</strong> ${esc(x.evidence)}<br>
        <span class="note">Source: ${esc(x.source)} (${esc(x.dates)}), <a href="${esc(x.url)}">${esc(x.url)}</a></span></p>`).join("")
      : `<h3>Named languages</h3><p>No local source yet names a specific language for this county. Local
        community organizations, schools and clinics usually know which languages are spoken.</p>`}

    <h3>Disaster risk</h3>
    ${risk}

    <h3>What you can do now</h3>
    <ol>
      <li><strong>Confirm the languages.</strong> Ask community organizations, school districts and clinics
        which languages residents in this gap actually speak${langs.length ? `, starting with ${langs.map(esc).join(", ")}` : ""}.</li>
      <li><strong>Prepare reviewed translations before a disaster.</strong> The 18 FCC alert templates can be
        translated and checked by two speakers in AlertGap's translation library, with the fill-in parts
        ([LOCATION], [TIME], [SENDING AGENCY], [URL]) kept intact.</li>
      <li><strong>Plan how they reach people.</strong> Phones will not display these languages as alert
        templates, so plan local channels: community partners, radio, social media, door-to-door and shelters.</li>
      <li><strong>Tell the FCC.</strong> Dockets 15-91 and 15-94 govern the template languages. County data like
        this shows which languages are concentrated where risk is high.</li>
    </ol>

    <p class="no-print">
      ${(langs.length ? langs : ["Another language"]).map(l => `<a class="lang-chip" href="translate.html?${new URLSearchParams(
        l === "Another language" ? { county: c.fips, name: c.name } : { county: c.fips, name: c.name, lang: l })}">Translate alerts${l === "Another language" ? "" : " into " + esc(l)}</a>`).join(" ")}
      <a class="lang-chip" href="brief.html">National brief and FCC comment draft</a>
    </p>

    ${LIMITS}
    ${SOURCES}`;
}

// National brief

// The national brief: totals across all counties, the top 10, named languages and the FCC draft.
function nationalBrief(data, local) {
  const cs = data.counties;
  const total = { e: cs.reduce((a, c) => a + c.documented.e, 0), m: moeSum(cs.map(c => c.documented.m)) };
  const highRisk = cs.filter(c => HIGH_RISK.includes(c.risk_rating));
  const inHigh = { e: highRisk.reduce((a, c) => a + c.documented.e, 0), m: moeSum(highRisk.map(c => c.documented.m)) };
  const over1k = cs.filter(c => c.documented.e >= 1000);
  const over1kHigh = over1k.filter(c => HIGH_RISK.includes(c.risk_rating));
  const top = cs.filter(c => c.priority != null).slice(0, 10);
  const named = Object.entries(local).flatMap(([f, xs]) =>
    xs.map(x => ({ ...x, county: (cs.find(c => c.fips === f) || {}).name || f })));

  const stats = { total, inHigh, highRiskCount: highRisk.length, over1k: over1k.length, over1kHigh: over1kHigh.length, top, named };

  return `
    <p class="kicker">Emergency alert language gap · national summary · prepared ${today}</p>
    <h2>Who 2028 phone alerts will still miss</h2>

    <div class="headline">
      <p class="big">${fmt(total.e)} <span class="moe">±${fmt(total.m)}</span></p>
      <p>US residents age 5+ speak English less than "very well" and speak a language in a census group that
        <strong>no</strong> required FCC alert template covers.</p>
      <p><strong>${fmt(inHigh.e)}</strong> <span class="moe">±${fmt(inHigh.m)}</span> of them live in the
        ${fmt(stats.highRiskCount)} counties FEMA rates relatively high or very high risk.
        ${fmt(stats.over1k)} counties have at least 1,000 people in this gap; ${fmt(stats.over1kHigh)} of those are high-risk.</p>
    </div>

    <h3>Top 10 counties by outreach priority</h3>
    <table class="brief-table">
      <thead><tr><th>#</th><th>County</th><th class="num">Documented gap</th><th class="num">FEMA risk</th><th class="no-print"></th></tr></thead>
      <tbody>${top.map((c, i) => `<tr><td>${i + 1}</td><td>${esc(c.name)}</td>
        <td class="num">${fmt(c.documented.e)} <span class="moe">±${fmt(c.documented.m)}</span></td>
        <td class="num">${c.risk_score}</td>
        <td class="no-print"><a href="brief.html?county=${c.fips}">County brief</a></td></tr>`).join("")}</tbody>
    </table>

    ${named.length ? `<h3>Named languages from local sources</h3>` + named.map(x =>
      `<p><strong>${esc(x.language)}, ${esc(x.county)}:</strong> ${esc(x.evidence)}
        <span class="note">(${esc(x.source)})</span></p>`).join("") : ""}

    <h3>Draft comment for the FCC</h3>
    <p class="no-print note">A starting point for an emergency manager, community organization or resident.
      Edit it, put your own name and organization in it, and check that the docket is accepting comments
      before filing through the FCC's Electronic Comment Filing System (ECFS). You are responsible for what you file.</p>
    <label for="comment" class="no-print" data-i18n>Edit your FCC comment</label>
    <textarea id="comment" class="no-print comment" rows="22">${esc(commentText(stats))}</textarea>
    <div id="print-comment"></div>
    <p class="no-print">
      <button type="button" id="copy" data-i18n>Copy text</button>
      <button type="button" class="secondary" id="download" data-i18n>Download as .txt</button>
      <a href="https://www.fcc.gov/ecfs">FCC Electronic Comment Filing System</a>
      <span id="copy-msg" class="note" role="status"></span>
    </p>

    ${LIMITS}
    ${SOURCES}`;
}

// Rounded for prose: 1,831,037 -> "1.83 million", 15,676 -> "16,000".
const approx = n => n >= 1e6 ? `${(n / 1e6).toFixed(2)} million` : fmt(Math.round(n / 1000) * 1000);

// Builds the draft FCC comment text from the national numbers.
function commentText(s) {
  const topList = s.top.slice(0, 5).map(c =>
    `  - ${c.name}: ${fmt(c.documented.e)} (±${fmt(c.documented.m)}), FEMA risk ${c.risk_score}`).join("\n");
  const namedList = s.named.map(x => `  - ${x.language} in ${x.county}: ${x.source}.`).join("\n");
  return `Before the Federal Communications Commission
PS Docket No. 15-91 (Wireless Emergency Alerts) and PS Docket No. 15-94 (Emergency Alert System)

Comment of [YOUR NAME / ORGANIZATION]
[DATE]

We support the Commission's multilingual alert templates and ask it to plan for the residents those templates will still leave out.

1. The gap is large and measurable. Using the Census Bureau's American Community Survey 2020-2024 (table C16001), about ${approx(s.total.e)} (margin of error ±${approx(s.total.m)}) US residents age 5 and older speak English less than "very well" and speak a language in a census group that none of the required templates covers. About ${approx(s.inHigh.e)} (±${approx(s.inHigh.m)}) of them live in counties that FEMA's National Risk Index rates relatively high or very high risk.

2. The gap is local, not national. Languages chosen by nationwide speaker counts miss languages concentrated in particular counties. The counties with the largest such gap, weighted by FEMA risk, include:
${topList}
${namedList ? `\n3. Local agencies have already had to translate disaster information into such languages. For example:\n${namedList}\n` : ""}
${namedList ? "4" : "3"}. We ask the Commission to:
  (a) establish a periodic, data-driven process to review and add template languages, using county-level language data together with hazard risk, not only national totals;
  (b) explain how alert originators should reach residents who speak languages without templates in the meantime; and
  (c) consider how community-reviewed translations of the template text could support that work.

The underlying county estimates, margins of error and method are available at [LINK TO ALERTGAP].

Respectfully submitted,
[NAME]
[ORGANIZATION, CITY, STATE]`;
}

// Connects the "Copy text" and "Download as .txt" buttons under the FCC draft.
function wireComment() {
  const syncPrint = () => { $("print-comment").textContent = $("comment").value; };
  syncPrint();
  $("comment").addEventListener("input",syncPrint);
  window.addEventListener("beforeprint",syncPrint);
  $("copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("comment").value); $("copy-msg").textContent = "Copied."; }
    catch (e) { $("comment").select(); $("copy-msg").textContent = "Press Ctrl+C (or Cmd+C) to copy."; }
  });
  $("download").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([$("comment").value], { type: "text/plain" }));
    a.download = "alertgap-fcc-comment-draft.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  });
}
