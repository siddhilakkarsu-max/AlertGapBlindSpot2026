// Only complete snapshots replace the displayed feed. An update or cancellation
// supersedes its referenced messages even if they appear later in the response.
window.AlertGapLive = (() => {
  const endpoint = "https://api.weather.gov/alerts/active?status=actual";
  const canonical = id => String(id || "").replace(/^https:\/\/api\.weather\.gov\/alerts\//, "");
  function active(alert, now = Date.now()) {
    return ![alert.ends, alert.expires].some(time => Date.parse(time) <= now);
  }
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
  async function snapshot() {
    const seen = new Set(), features = [];
    let url = endpoint;
    while (url) {
      const page = new URL(url);
      if (page.origin !== "https://api.weather.gov" || page.pathname !== "/alerts/active" || seen.has(page.href)) throw Error("Invalid alert page");
      seen.add(page.href);
      const r = await fetch(page.href, {headers:{Accept:"application/geo+json"}, cache:"no-cache", signal:AbortSignal.timeout(20000)});
      if (!r.ok) throw Error("Feed unavailable");
      const data = await r.json();
      if (!Array.isArray(data.features)) throw Error("Invalid alert data");
      features.push(...data.features);
      url = data.pagination?.next;
    }
    return index(features);
  }
  return {active, snapshot};
})();
