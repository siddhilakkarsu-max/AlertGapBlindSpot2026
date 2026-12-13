// County brief page for emergency managers and a national summary with a draft FCC comment and
// nothing is sent anywhere

const $ = id => document.getElementById(id);
// Formats a number or shows not available
const fmt = n => n == null ? "n/a" : Number(n).toLocaleString("en-US");
// Makes text safe to put into the page
const esc = s => String(s).replace(/[&<>"']/g, ch =>
  ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
const today = new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" });
const params = new URLSearchParams(location.search);

// Keep numbers, dates and local evidence out of translation requests. The template
// stays in English in the markup so changing languages never translates a translation.
function phrase(key, values = {}) {
  return `<span data-i18n="${esc(key)}" data-i18n-vars="${esc(JSON.stringify(values))}"></span>`;
}

// Census method for the margin of error of a sum
const moeSum = ms => Math.round(Math.sqrt(ms.reduce((a, m) => a + (m || 0) ** 2, 0)));
// True when the margin of error is more than half the estimate
const lowReliability = x => x.e > 0 && x.m > x.e / 2;
const HIGH_RISK = ["Relatively High", "Very High"];

const SOURCES = `
  <h3 data-i18n>Sources</h3>
  <ul class="sources">
    <li>US Census Bureau, American Community Survey 2020–2024 5-year estimates, table C16001
      (language spoken at home by ability to speak English, age 5+).</li>
    <li>FEMA National Risk Index v1.20 (December 2025), county table.</li>
    <li>FCC, Required Multilingual Wireless Emergency Alert Templates (January 8, 2025);
      PS Docket Nos. 15-91 and 15-94. Compliance deadline June 12, 2028.</li>
  </ul>`;

const LIMITS = `
  <p class="note" data-i18n>Estimates are survey-based five-year averages with margins of error (±, 90% confidence).
  The census reports language groups at county level, so this brief can't name every language;
  named languages come only from cited local sources. FEMA scores are relative to other counties, not
  predictions. Full limitations: AlertGap About page.</p>`;

// Starts here by loading the data and then drawing the county brief or the national brief
Promise.all([
  fetch("data/counties.json").then(r => r.json()),
  fetch("data/local_evidence.json").then(r => r.json()).catch(() => ({ counties: {} })),
]).then(([data, local]) => {
  const fips = params.get("county");
  if (fips) {
    const c = data.counties.find(x => x.fips === fips);
    if (c) $("back-map").href = "map.html?" + new URLSearchParams({county:c.fips});
    $("brief").innerHTML = c ? countyBrief(c, data, local.counties[fips] || [])
                             : `<p>${phrase("No county with code {code}.",{code:fips})} <a href="brief.html" data-i18n>See the national brief.</a></p>`;
    if (c) document.title = `AlertGap brief: ${c.name}`;
  } else {
    $("brief").innerHTML = nationalBrief(data, local.counties);
    wireComment();
  }
  const selected = fips && data.counties.find(c => c.fips === fips);
  AlertLocale.registerTemplates($("brief"));
  const residents = selected ? selected.documented.e : data.counties.reduce((sum,c) => sum+c.documented.e,0);
  const margin = selected ? selected.documented.m : moeSum(data.counties.map(c => c.documented.m));
  // Shows a short summary line in the site language when the site is not in English
  function translateSummary() {
    const translated = AlertLocale.code() !== "en" && (!fips || selected);
    $("brief-summary").hidden = !translated;
    if (translated) {
      const format = new Intl.NumberFormat(AlertLocale.code());
      $("brief-summary").textContent = [selected?.name || AlertLocale.t("United States"),
        AlertLocale.t("Documented gap"), format.format(residents)+" ±"+format.format(margin)].join(" · ");
    }
    AlertLocale.apply($("brief"));
  }
  translateSummary();
  window.addEventListener("alertgap:language",translateSummary);
  window.addEventListener("alertgap:copy",translateSummary);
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

// The print button opens the browser print window and print styles hide the menu
$("print").addEventListener("click", () => window.print());

// County brief

// Table rows for the census language groups with margins of error and reliability flags
function groupRows(groups, info) {
  const rows = groups.filter(([, e]) => e > 0).map(([code, e, m]) => ({ ...info[code], e, m }));
  if (!rows.length) return `<tr><td colspan="2" data-i18n>None reported</td></tr>`;
  return rows.map(g => `<tr>
      <td>${esc(g.name)}${g.note ? `<br><span class="note">${esc(g.note)}</span>` : ""}</td>
      <td class="num">${fmt(g.e)} <span class="moe">±${fmt(g.m)}</span>${lowReliability(g) ? ' <span class="flag" data-i18n>low reliability</span>' : ""}</td>
    </tr>`).join("");
}

// The county brief with headline numbers and rank and language groups and risk and next steps
function countyBrief(c, data, evidence) {
  const ranked = data.counties.filter(x => x.priority != null);
  const rank = ranked.findIndex(x => x.fips === c.fips) + 1;
  const share = c.pop5 ? (100 * c.documented.e / c.pop5) : null;
  const langs = evidence.map(x => x.language);
  const risk = c.risk_score == null
    ? `<p><strong data-i18n>No FEMA data.</strong> <span data-i18n>FEMA's National Risk Index rates this area "Insufficient Data".
         Missing is not the same as low risk.</span></p>`
    : `<p><span data-i18n>Overall FEMA risk:</span> <strong>${c.risk_score}</strong> ${phrase("of 100 ({rating}), relative to other counties.",{rating:c.risk_rating})}
         ${c.top_hazards.length ? `<span data-i18n>Highest hazards:</span> ${c.top_hazards.map(([h, s]) => `${esc(h)} (${s})`).join(", ")}.` : ""}</p>`;

  return `
    <p class="kicker">${phrase("Emergency alert language gap · prepared {date}",{date:today})}</p>
    <h2>${esc(c.name)}</h2>
    <p class="for" data-i18n>For the county emergency manager and community partners.</p>

    <div class="headline">
      <p class="big">${fmt(c.documented.e)} <span class="moe">±${fmt(c.documented.m)}</span></p>
      <p>${phrase('residents age 5+ speak English less than "very well" and speak a language that none of the FCC\'s required multilingual phone-alert templates will cover, even after the June 2028 deadline.')}${share != null ? " " + phrase("({share}% of residents age 5+)",{share:share.toFixed(1)}) : ""}
        ${lowReliability(c.documented) ? '<span class="flag" data-i18n>low reliability</span>' : ""}</p>
      ${c.possible.e ? `<p>${phrase("Up to {estimate} more speak languages in groups that mix covered and uncovered languages (possible gap).",{estimate:fmt(c.possible.e)+" ±"+fmt(c.possible.m)})}</p>` : ""}
      ${rank ? `<p>${phrase("Outreach priority rank: {rank} of {total} counties (documented gap × FEMA risk).",{rank:fmt(rank),total:fmt(ranked.length)})}</p>` : `<p data-i18n>Not ranked: no FEMA risk data.</p>`}
    </div>

    <h3 data-i18n>Who is in the gap</h3>
    <table class="brief-table">
      <thead><tr><th data-i18n>Census language group (documented gap)</th><th class="num" data-i18n>Residents</th></tr></thead>
      <tbody>${groupRows(c.documented.groups, data.groups)}</tbody>
    </table>
    <table class="brief-table">
      <thead><tr><th data-i18n>Mixed groups (possible gap)</th><th class="num" data-i18n>Residents</th></tr></thead>
      <tbody>${groupRows(c.possible.groups, data.groups)}</tbody>
    </table>

    ${evidence.length ? `<h3 data-i18n>Named languages from local sources</h3>` + evidence.map(x => `
      <p><strong>${esc(x.language)}:</strong> ${esc(x.evidence)}<br>
        <span class="note">Source: ${esc(x.source)} (${esc(x.dates)}), <a href="${esc(x.url)}">${esc(x.url)}</a></span></p>`).join("")
      : `<h3 data-i18n>Named languages</h3><p data-i18n>No local source yet names a specific language for this county. Local
        community organizations, schools and clinics usually know which languages are spoken.</p>`}

    <h3 data-i18n>Disaster risk</h3>
    ${risk}

    <h3 data-i18n>What you can do now</h3>
    <ol>
      <li><strong data-i18n>Confirm the languages.</strong> <span data-i18n>Ask community organizations, school districts and clinics
        which languages residents in this gap actually speak</span>${langs.length ? `, starting with ${langs.map(esc).join(", ")}` : ""}.</li>
      <li><strong data-i18n>Prepare reviewed translations before a disaster.</strong> <span data-i18n>The 18 FCC alert templates can be
        translated and checked by two speakers in AlertGap's translation library, with the fill-in parts
        ([LOCATION], [TIME], [SENDING AGENCY], [URL]) kept intact.</span></li>
      <li><strong data-i18n>Plan how they reach people.</strong> <span data-i18n>Phones will not display these languages as alert
        templates, so plan local channels: community partners, radio, social media, door-to-door and shelters.</span></li>
      <li><strong data-i18n>Tell the FCC.</strong> <span data-i18n>Dockets 15-91 and 15-94 govern the template languages. County data like
        this shows which languages are concentrated where risk is high.</span></li>
    </ol>

    <p class="no-print">
      ${(langs.length ? langs : ["Another language"]).map(l => `<a class="lang-chip" href="translate.html?${new URLSearchParams(
        l === "Another language" ? { county: c.fips, name: c.name } : { county: c.fips, name: c.name, lang: l })}">${l === "Another language" ? phrase("Translate alerts") : phrase("Translate alerts into {language}",{language:l})}</a>`).join(" ")}
      <a class="lang-chip" href="brief.html" data-i18n>National brief and FCC comment draft</a>
    </p>

    ${LIMITS}
    ${SOURCES}`;
}

// National brief

// The national brief with totals and the top ten counties and the draft FCC comment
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
    <p class="kicker">${phrase("Emergency alert language gap · national summary · prepared {date}",{date:today})}</p>
    <h2 data-i18n>Who 2028 phone alerts will still miss</h2>

    <div class="headline">
      <p class="big">${fmt(total.e)} <span class="moe">±${fmt(total.m)}</span></p>
      <p data-i18n>US residents age 5+ speak English less than "very well" and speak a language in a census group that
        no required FCC alert template covers.</p>
      <p>${phrase("{estimate} of them live in the {count} counties FEMA rates relatively high or very high risk.",{estimate:fmt(inHigh.e)+" ±"+fmt(inHigh.m),count:fmt(stats.highRiskCount)})}
        ${phrase("{count} counties have at least 1,000 people in this gap. {high} of those are high-risk.",{count:fmt(stats.over1k),high:fmt(stats.over1kHigh)})}</p>
    </div>

    <h3 data-i18n>Top 10 counties by outreach priority</h3>
    <table class="brief-table">
      <thead><tr><th>#</th><th data-i18n>County</th><th class="num" data-i18n>Documented gap</th><th class="num" data-i18n>FEMA risk</th><th class="no-print"></th></tr></thead>
      <tbody>${top.map((c, i) => `<tr><td>${i + 1}</td><td>${esc(c.name)}</td>
        <td class="num">${fmt(c.documented.e)} <span class="moe">±${fmt(c.documented.m)}</span></td>
        <td class="num">${c.risk_score}</td>
        <td class="no-print"><a href="brief.html?county=${c.fips}" data-i18n>County brief</a></td></tr>`).join("")}</tbody>
    </table>

    ${named.length ? `<h3 data-i18n>Named languages from local sources</h3>` + named.map(x =>
      `<p><strong>${esc(x.language)}, ${esc(x.county)}:</strong> ${esc(x.evidence)}
        <span class="note">(${esc(x.source)})</span></p>`).join("") : ""}

    <h3 data-i18n>Draft comment for the FCC</h3>
    <p class="no-print note" data-i18n>A starting point for an emergency manager, community organization or resident.
      Edit it, put your own name and organization in it, and check that the docket is accepting comments
      before filing through the FCC's Electronic Comment Filing System (ECFS). You are responsible for what you file.</p>
    <label for="comment" class="no-print" data-i18n>Edit your FCC comment</label>
    <textarea id="comment" lang="en" dir="auto" class="no-print comment" rows="22">${esc(commentText(stats))}</textarea>
    <div id="print-comment" lang="en" dir="auto"></div>
    <p class="no-print">
      <button type="button" id="copy" data-i18n>Copy text</button>
      <button type="button" class="secondary" id="download" data-i18n>Download as .txt</button>
      <a href="https://www.fcc.gov/ecfs">FCC Electronic Comment Filing System</a>
      <span id="copy-msg" class="note" role="status"></span>
    </p>

    ${LIMITS}
    ${SOURCES}`;
}

// Rounds big numbers for sentences such as one point eight three million
const approx = n => n >= 1e6 ? `${(n / 1e6).toFixed(2)} million` : fmt(Math.round(n / 1000) * 1000);

// Builds the draft FCC comment from the national numbers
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

// Connects the copy and download buttons under the FCC draft
function wireComment() {
  // Copies the comment box text into the printed version
  const syncPrint = () => { $("print-comment").textContent = $("comment").value; };
  syncPrint();
  $("comment").addEventListener("input",syncPrint);
  window.addEventListener("beforeprint",syncPrint);
  $("copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText($("comment").value); $("copy-msg").textContent = AlertLocale.t("Copied."); }
    catch (e) { $("comment").select(); $("copy-msg").textContent = AlertLocale.t("Press Ctrl+C (or Cmd+C) to copy."); }
  });
  $("download").addEventListener("click", () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([$("comment").value], { type: "text/plain" }));
    a.download = "alertgap-fcc-comment-draft.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  });
}
