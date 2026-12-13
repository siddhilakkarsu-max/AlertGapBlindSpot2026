// Shared by the template library and the local warning preview. Nothing here
// sends an alert or changes a government-issued message.
window.AlertGapReviews = (() => {
  const recordsKey = "alertgap-translations";
  const referenceKey = "alertgap-reference-feedback";
  const templateVersion = "FCC Required Multilingual WEA Templates, January 8, 2025";
  const now = () => new Date().toISOString();
  const clean = value => typeof value === "string" ? value.trim() : "";
  const identity = value => clean(value).normalize("NFKC").replace(/\s+/g, " ").toLowerCase();

  // Reads a list saved in this browser, or an empty list.
  function read(key) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) return [];
      const data = JSON.parse(raw);
      if (Array.isArray(data)) return data;
    } catch { /* Storage may be blocked or contain unreadable data. */ }
    throw Error("Saved review data could not be read.");
  }

  // Saves a list in this browser, or explains that it couldn't.
  function write(key, data) {
    try {
      localStorage.setItem(key, JSON.stringify(data));
    } catch {
      throw Error("This browser could not save your changes. Keep this page open and try again.");
    }
  }

  // Keeps a link only if it's an ordinary web address (http or https).
  function safeUrl(value) {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? url.href : "";
    } catch { return ""; }
  }

  // Checks a saved or imported translation record and fills in fields that older records lack.
  function upgrade(item) {
    if (!item || !Number.isSafeInteger(item.id) || !clean(item.type) || !clean(item.english) ||
        !clean(item.language) || !clean(item.translation) || !clean(item.submitter)) {
      throw Error("The file contains an incomplete translation record.");
    }
    const version = item.version ?? 1;
    if (!Number.isSafeInteger(version) || version < 1) throw Error("Invalid translation version.");
    const history = item.history ?? [{at: new Date(item.id).toISOString(), by: item.submitter, action: "submitted"}];
    if (!Array.isArray(history) || !history.every(h => clean(h?.at) && clean(h.by) && clean(h.action))) {
      throw Error("Invalid translation history.");
    }
    // Checks a list of approvals or flags: each needs a name.
    const reviews = value => {
      const rows = value ?? [];
      if (!Array.isArray(rows) || !rows.every(r => clean(r?.name))) throw Error("Invalid review list.");
      return rows;
    };
    let editedBy = clean(item.editedBy);
    if (!editedBy && version > 1) {
      const revision = history.slice().reverse().find(h => h.action.startsWith("revised"));
      editedBy = clean(revision?.by);
    }
    return {...item, version, editedBy, dialect: clean(item.dialect), sourceUrl: safeUrl(item.sourceUrl),
      templateVersion: clean(item.templateVersion) || templateVersion,
      history, approvals: reviews(item.approvals), flags: reviews(item.flags),
      feedback: reviews(item.feedback)};
  }

  // All translation records saved in this browser.
  function list() { return read(recordsKey).map(upgrade); }

  // A record's status: approved, in review or needs fixing (rules in records.js).
  function status(item) {
    return window.AlertGapRecordStatus(item);
  }

  // Rejects an empty translation or one with broken fill-in parts.
  function validateText(english, translation) {
    if (!clean(translation)) throw Error("Enter the translation.");
    if (placeholderProblems(english, translation).length) {
      throw Error("Keep every bracketed field from the original, including repeated fields.");
    }
  }

  // Saves a new translation as version 1 (or reuses the saved copy of an AI draft).
  function insert(draft, key) {
    const rows = list();
    const text = clean(draft.translation);
    const english = clean(draft.english);
    if (key) {
      const existing = rows.find(i => i.seedKey === key && i.seedText === text && i.english === english &&
        identity(i.language) === identity(draft.language) && i.type === draft.type);
      if (existing) return existing;
    }
    if (!clean(draft.type) || !clean(draft.language) || !english || !clean(draft.submitter)) {
      throw Error("Choose a template and enter a language and translator name.");
    }
    validateText(english, text);
    const submitter = clean(draft.submitter);
    let id = Date.now();
    while (rows.some(i => i.id === id)) id++;
    const item = upgrade({id, country: draft.country || "US", type: clean(draft.type), english, translation: text, language: clean(draft.language),
      dialect: clean(draft.dialect), submitter, sourceUrl: draft.sourceUrl, templateVersion: draft.templateVersion,
      ...(key ? {seedKey: key, seedText: text} : {}),
      history: [{at: now(), by: submitter, action: "submitted"}]});
    write(recordsKey, [...rows, item]);
    return item;
  }

  // Changes one record, but only if nobody changed it since it was shown.
  function update({id, version}, change) {
    const rows = list();
    const item = rows.find(r => r.id === id);
    if (!item || item.version !== version) throw Error("This wording has changed. Open the current version and check it again.");
    change(item);
    write(recordsKey, rows);
    return item;
  }

  // Builds one review entry (a check or a report) from the review form.
  function feedback(input, text) {
    const {kind} = input;
    const anonymous = input.anonymous === true;
    const name = anonymous ? "Anonymous" : clean(input.name);
    const reason = clean(input.reason);
    const phrase = clean(input.phrase);
    const rendered = clean(input.rendered) || text;
    if (!name) throw Error("Enter your reviewer name.");
    if (!["approve","flag"].includes(kind)) throw Error("Choose a review action.");
    if (kind === "flag" && !anonymous && !reason) throw Error("Explain what needs to change.");
    if (phrase && !rendered.includes(phrase)) throw Error("Select words from the displayed translation.");
    return {kind, name, anonymous, reason, phrase, rendered, correction: clean(input.correction),
      country: clean(input.country) || "US", region: clean(input.region), city: clean(input.city), county: clean(input.county), at: now()};
  }

  // Adds an approval or a report to a record. The writer can't approve their own wording.
  function review(input) {
    return update(input, item => {
      const event = feedback(input, item.translation);
      const who = identity(event.name);
      if (!event.anonymous && (who === identity(item.submitter) || who === identity(item.editedBy))) {
        throw Error("A different speaker must check your wording.");
      }
      if (event.kind === "approve" && !event.phrase && !event.anonymous) {
        if (item.approvals.some(r => identity(r.name) === who)) throw Error("You already approved this version.");
        validateText(item.english, item.translation);
        item.approvals.push({name: event.name, at: event.at});
      } else if (event.kind === "flag") {
        item.flags.push(event);
      }
      event.version = item.version;
      item.feedback.push(event);
      const action = event.kind === "flag" ? "reported a problem with" : (event.phrase ? "checked a phrase in" : event.anonymous ? "checked" : "approved");
      item.history.push({at: event.at, by: event.name, action: action + " version " + item.version});
    });
  }

  // Saves new wording as a new version and clears the earlier reviews.
  function revise(input) {
    return update(input, item => {
      const name = clean(input.name);
      const text = clean(input.translation);
      if (!name) throw Error("Enter the name of the person revising the wording.");
      if (text === item.translation) throw Error("Change the wording first.");
      validateText(item.english, text);
      item.history.push({at: now(), by: name, action: "revised version " + item.version,
        previous: {version: item.version, translation: item.translation, approvals: item.approvals, flags: item.flags}});
      item.translation = text;
      item.version++;
      item.editedBy = name;
      item.approvals = [];
      item.flags = [];
    });
  }

  // Saves a check or report about wording that isn't a saved record (official, AI draft or shared).
  function reviewReference(input) {
    if (!clean(input.key) || !clean(input.english) || !clean(input.translation) || !clean(input.language) ||
        !clean(input.type) || !["official","draft","example","shared"].includes(input.source)) throw Error("Select an alert and language first.");
    const event = {...feedback(input, input.translation), key: input.key, english: input.english, translation: input.translation,
      type: input.type, language: input.language, source: input.source, templateVersion: input.templateVersion || templateVersion};
    const rows = read(referenceKey);
    if (event.kind === "approve" && rows.some(r => r.key === event.key && r.translation === event.translation &&
      r.english === event.english && identity(r.name) === identity(event.name) && r.phrase === event.phrase && r.kind === "approve")) {
      throw Error("You already checked this wording.");
    }
    write(referenceKey, [...rows, event]);
    return event;
  }

  // Merges records from an exported file: adds new ones and keeps the longer history for the rest.
  function importRecords(records) {
    if (!Array.isArray(records)) throw Error("Choose an AlertGap export.");
    const rows = list();
    let added = 0, updated = 0, conflicts = 0;
    for (const record of records.map(upgrade)) {
      const index = rows.findIndex(i => i.id === record.id);
      if (index === -1) {rows.push(record); added++;}
      else {
        const local = rows[index];
        const sameOrigin = (local.country || "US") === (record.country || "US") &&
          ["type","language","english","submitter","templateVersion","dialect"].every(k => local[k] === record[k]);
        if (!sameOrigin || (record.version === local.version &&
            (record.translation !== local.translation || identity(record.editedBy) !== identity(local.editedBy)))) {
          conflicts++;
          continue;
        }
        const merged = {...(record.version > local.version ? record : local)};
        const other = record.version > local.version ? local : record;
        if (merged.version !== other.version) {
          // For different versions, merge reviews only into the archived wording
          // they apply to. An old vote can never approve newer wording.
          const prior = merged.history.find(h => h.previous?.version === other.version);
          if (!prior || prior.previous.translation !== other.translation) {
            conflicts++;
            continue;
          }
          merged.history = merged.history.map(h => h === prior
            ? {...h, previous: {...h.previous,
              approvals: join(h.previous.approvals, other.approvals, r => identity(r.name)),
              flags: join(h.previous.flags, other.flags)}} : h);
        } else {
          merged.approvals = join(local.approvals, record.approvals, r => identity(r.name));
          merged.flags = join(local.flags, record.flags);
        }
        merged.feedback = join(merged.feedback, other.feedback);
        merged.history = join(merged.history, other.history, h => JSON.stringify([h.at,h.by,h.action]));
        if (JSON.stringify(merged) !== JSON.stringify(local)) {
          rows[index] = merged;
          updated++;
        }
      }
    }
    write(recordsKey, rows);
    return {added, updated, conflicts};
  }

  // Combines two lists without repeating entries.
  function join(a, b, key = JSON.stringify) {
    const result = a.slice();
    const seen = new Set(a.map(entry => key(entry)));
    for (const entry of b) {
      const id = key(entry);
      if (!seen.has(id)) {result.push(entry); seen.add(id);}
    }
    return result;
  }

  return {list, status, review, revise, reviewReference, importRecords, submit: draft => insert(draft, ""),
    ensureDraft: draft => {
      if (!clean(draft.key)) throw Error("Missing draft identifier.");
      return insert(draft, draft.key);
    },
    referenceFeedback: (key, translation) => read(referenceKey).filter(r => r.key === key &&
      (translation === undefined || r.translation === translation))};
})();
