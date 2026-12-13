window.AlertGapGroups = (() => {
  const segmentId = /^(urn:oid:2\.49\.0\.1\.840\.0\.[a-f\d]{40}\.\d+)\.\d+$/i;
  const vtec = /^(\/[A-Z]\.[A-Z]{3}\.[A-Z\d]{4}\.[A-Z]{2}\.[A-Z])\.\d{4}\.\d{6}T\d{4}Z-\d{6}T\d{4}Z\/$/;
  const headlineDeadline = / until (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2} at \d{1,2}:\d{2}[AP]M [A-Z]{2,5}(?= by )/;

  function sortedObject(key, value) {
    if (!value || typeof value !== "object" || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(name => [name, value[name]]));
  }

  function summaryKey(alert) {
    const {id, "@id": url, onset, ends, expires, headline, parameters, ...shared} = alert;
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
    const sharedHeadline = (headline || "").replace(headlineDeadline, "");
    return JSON.stringify([product[1], hazard[1], shared, sharedHeadline, sharedParameters], sortedObject);
  }

  function group(alerts) {
    const groups = [], summaries = new Map();
    for (const alert of alerts) {
      const key = summaryKey(alert);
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

  return {group};
})();
