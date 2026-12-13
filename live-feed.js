// Only a complete feed replaces what is shown and updates or cancellations replace the alerts they
// point to
window.AlertGapLive = (() => {
  const endpoint = "https://api.weather.gov/alerts/active?status=actual&region_type=land";
  // A short form of an alert id
  const canonical = id => String(id || "").replace(/^https:\/\/api\.weather\.gov\/alerts\//, "");
  // True if an alert is real and current and not expired
  function active(alert, now = Date.now()) {
    return alert?.status === "Actual" && ["Alert","Update"].includes(alert.messageType) &&
      ![alert.ends, alert.expires].some(time => Date.parse(time) <= now);
  }
  // The soonest time any alert expires so the page can refresh then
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
  const segmentId = /^(urn:oid:2\.49\.0\.1\.840\.0\.[a-f\d]{40}\.\d+)\.\d+$/i;
  const vtec = /^(\/[A-Z]\.[A-Z]{3}\.[A-Z\d]{4}\.[A-Z]{2}\.[A-Z])\.\d{4}\.\d{6}T\d{4}Z-\d{6}T\d{4}Z\/$/;
  const headlineDeadline = / until (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2} at \d{1,2}:\d{2}[AP]M [A-Z]{2,5}(?= by )/;
  const sharedHeadline = headline => (headline || "").replace(headlineDeadline, "");

  function sortedObject(key, value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(name => [name, value[name]]));
  }

  function periodGroupKey(alert) {
    const {id, "@id": url, onset, ends, expires, headline, parameters, agencyVariants, ...shared} = alert;
    const product = segmentId.exec(id || "");
    if (!product || !parameters?.WMOidentifier?.[0] || !alert.sender ||
        !alert.event || !alert.description?.trim() || !Number.isFinite(Date.parse(alert.sent)) ||
        !Number.isFinite(Date.parse(onset || alert.effective)) || !Number.isFinite(Date.parse(ends || expires)) ||
        !alert.geocode?.SAME?.length || alert.geometry === undefined) return null;

    const {VTEC, eventEndingTime, expiredReferences, ...sharedParameters} = parameters;
    if (!Array.isArray(VTEC) || VTEC.length !== 1) return null;
    const hazard = vtec.exec(VTEC[0]);
    if (!hazard) return null;

    // NWS can publish several CAP records for one product segment, one for each
    // warning window. Only ignore its changing identifiers and deadline fields.
    return JSON.stringify([product[1], hazard[1], shared, sharedHeadline(headline), sharedParameters], sortedObject);
  }

  function group(alerts) {
    const groups = [], summaries = new Map();
    for (const alert of alerts) {
      const key = periodGroupKey(alert);
      if (key && summaries.has(key)) {
        summaries.get(key).push(alert);
        continue;
      }
      const records = [alert];
      groups.push(records);
      if (key) summaries.set(key, records);
    }
    return groups;
  }

  function copyKey(feature, alert) {
    // Compare the publication and its full footprint. One VTEC event can have
    // different instructions for different forecast zones in the same county.
    if (!alert.sent || !alert.event || !(alert.sender || alert.senderName) ||
        !(alert.description || alert.instruction)) return null;
    const {id, "@id": resource, ...publication} = alert;
    return JSON.stringify([publication,feature.geometry ?? null],sortedObject);
  }
  function bulletinKey(id, feature, alert) {
    if (!id) return null;
    const sorted = values => [...new Set(values || [])].sort();
    return JSON.stringify([id, sorted(alert.geocode?.SAME), sorted(alert.geocode?.UGC),
      sorted(alert.affectedZones), sorted(alert.parameters?.VTEC), feature.geometry ?? null,
      alert.eventCode, alert.category, alert.severity, alert.urgency, alert.certainty,
      alert.effective, alert.onset, alert.ends, alert.expires]);
  }
  function attachVariant(entry, alert) {
    const language = (alert.language || "en-US").toLowerCase();
    if (language === (entry.alert.language || "en-US").toLowerCase() ||
        entry.alert.agencyVariants?.some(item => item.language.toLowerCase() === language)) return;
    const {event,headline,description,instruction,areaDesc,senderName} = alert;
    const variant = {language:alert.language || "en-US",event,headline,description,instruction,areaDesc,senderName};
    entry.alert.agencyVariants = [...(entry.alert.agencyVariants || []), variant];
  }
  // Groups active alerts by county and drops ones replaced by an update or cancellation
  function index(features) {
    const actual = features.filter(f => f?.properties?.status === "Actual");
    const superseded = new Set();
    for (const {properties:a} of actual) {
      if (["Update", "Cancel"].includes(a.messageType)) {
        for (const ref of a.references || []) superseded.add(canonical(ref.identifier || ref["@id"]));
      }
    }
    const byCounty = new Map(), byBulletin = new Map(), byCopy = new Map();
    for (const feature of actual) {
      const a = feature.properties, id = canonical(a.id || a["@id"] || feature.id);
      if (!active(a) || (id && superseded.has(id))) continue;
      const bulletin = bulletinKey(id,feature,a), copy = copyKey(feature,a);
      let entry = byBulletin.get(bulletin) || byCopy.get(copy);
      if (!entry) entry = {alert:{...a, geometry:feature.geometry ?? null, ...(id ? {id} : {})}, counties:new Set()};
      else if (byBulletin.has(bulletin)) attachVariant(entry,a);
      if (bulletin) byBulletin.set(bulletin,entry);
      if (copy) byCopy.set(copy,entry);
      for (const zone of a.geocode?.SAME || []) {
        if (!/^\d{6}$/.test(zone)) continue;
        const fips = zone.slice(1);
        if (entry.counties.has(fips)) continue;
        entry.counties.add(fips);
        if (!byCounty.has(fips)) byCounty.set(fips, []);
        byCounty.get(fips).push(entry.alert);
      }
    }
    return byCounty;
  }
  // Fetches a link with a time limit
  async function read(url, accept, method, timeout, signal) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) abort();
    else signal?.addEventListener("abort",abort,{once:true});
    const timer = setTimeout(() => controller.abort(),timeout);
    try {
      const response = await fetch(url,{headers:{Accept:accept},cache:"no-cache",signal:controller.signal});
      if (!response.ok) throw Error("Feed unavailable");
      return await response[method]();
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener("abort",abort);
    }
  }
  // Reads every page of warnings for the state or for the whole country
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
  return {active, nextExpiry, snapshot, read, group, sharedHeadline};
})();
