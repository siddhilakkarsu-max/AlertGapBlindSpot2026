// Only complete snapshots replace the displayed feed. An update or cancellation
// supersedes its referenced messages even if they appear later in the response.
window.AlertGapLive = (() => {
  const endpoint = "https://api.weather.gov/alerts/active?status=actual&region_type=land";
  const canonical = id => String(id || "").replace(/^https:\/\/api\.weather\.gov\/alerts\//, "");
  // True if an alert is real (not a test), current, and hasn't expired or ended.
  function active(alert, now = Date.now()) {
    return alert?.status === "Actual" && ["Alert","Update"].includes(alert.messageType) &&
      ![alert.ends, alert.expires].some(time => Date.parse(time) <= now);
  }
  // The soonest time any of these alerts expires, so the page can refresh then.
  function nextExpiry(alerts) {
    let soonest = Infinity;
    for (const a of alerts) {
      for (const value of [a.ends, a.expires]) {
        const date = Date.parse(value);
        if (Number.isFinite(date)) soonest = Math.min(soonest,date);
      }
    }
    return soonest;
  }
  // Groups active alerts by county, dropping ones replaced by an update or cancellation.
  function index(features) {
    const actual = features.map(f => f.properties).filter(a => a?.status === "Actual");
    const superseded = new Set();
    for (const a of actual) {
      if (["Update", "Cancel"].includes(a.messageType)) {
        for (const ref of a.references || []) superseded.add(canonical(ref.identifier || ref["@id"]));
      }
    }
    const byCounty = new Map(), seen = new Set();
    for (const a of actual) {
      const id = canonical(a.id || a["@id"]);
      if (!["Update","Alert"].includes(a.messageType) || !active(a) || (id && (seen.has(id) || superseded.has(id)))) continue;
      if (id) seen.add(id);
      for (const fips of new Set((a.geocode?.SAME || []).filter(s => /^\d{6}$/.test(s)).map(s => s.slice(1)))) {
        if (!byCounty.has(fips)) byCounty.set(fips, []);
        byCounty.get(fips).push(a);
      }
    }
    return byCounty;
  }
  // Fetches a URL with a time limit, failing if the server doesn't answer in time.
  async function read(url, accept, method, timeout) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),timeout);
    try {
      const response = await fetch(url,{headers:{Accept:accept},cache:"no-cache",signal:controller.signal});
      if (!response.ok) throw Error("Feed unavailable");
      return await response[method]();
    } finally { clearTimeout(timer); }
  }
  // Reads every page of warnings for the selected state, or nationwide for the planning table.
  async function snapshot(state) {
    const seen = new Set(), features = [];
    let url = state ? "https://api.weather.gov/alerts/active?status=actual&area=" + encodeURIComponent(state) : endpoint;
    while (url) {
      const page = new URL(url);
      const activePage = page.pathname === "/alerts/active" || (page.pathname === "/alerts" && page.searchParams.get("active") === "true");
      if (page.origin !== "https://api.weather.gov" || !activePage || seen.has(page.href)) throw Error("Invalid alert page");
      seen.add(page.href);
      const data = await read(page.href,"application/geo+json","json",20000);
      if (!Array.isArray(data.features)) throw Error("Invalid alert data");
      features.push(...data.features);
      url = data.pagination?.next;
    }
    return index(features);
  }
  return {active, nextExpiry, snapshot, read};
})();
