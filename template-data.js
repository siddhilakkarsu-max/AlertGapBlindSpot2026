/* Government templates and wording for the isolated translation-check demo. */
window.AlertTemplates = (() => {
  const order = "https://docs.fcc.gov/public/attachments/DA-25-12A1.pdf";
  const agency = "Federal Communications Commission (FCC)";
  const page29 = new Set([
    "Tornado Emergency", "Tornado Warning", "Flash Flood Emergency", "Flash Flood Warning",
    "Severe Thunderstorm Warning", "Snow Squall Warning", "Dust Storm Warning",
    "Hurricane Warning", "Storm Surge Warning"
  ]);
  const languagePages = {
    Arabic: 32, "Chinese (Simplified)": 35, "Chinese (Traditional)": 37,
    French: 39, German: 42, "Haitian Creole": 45, Hindi: 47, Italian: 50,
    Korean: 53, Portuguese: 57, Russian: 60, Spanish: 63, Tagalog: 66, Vietnamese: 69
  };
  const aliases = {
    Arabic: ["ar", "العربية"], "Chinese (Simplified)": ["zh-Hans", "简体中文", "Simplified Chinese"],
    "Chinese (Traditional)": ["zh-Hant", "繁體中文", "Traditional Chinese"],
    French: ["fr", "français"], German: ["de", "Deutsch"], "Haitian Creole": ["ht", "Kreyòl ayisyen"],
    Hindi: ["hi", "हिन्दी", "हिंदी"], Italian: ["it", "Italiano"], Korean: ["ko", "한국어"],
    Portuguese: ["pt", "Português"], Russian: ["ru", "русский"], Spanish: ["es", "Español"],
    Tagalog: ["tl", "fil", "Filipino"], Vietnamese: ["vi", "Tiếng Việt"], Ilocano: ["ilo", "Ilokano"]
  };
  const languageNames = new Map();
  const normalize = s => s.trim().normalize("NFKC").toLowerCase();
  for (const [name, alternate] of Object.entries(aliases)) {
    for (const value of [name, ...alternate]) languageNames.set(normalize(value), name);
  }

  // Categories associate a related template with a FEMA risk score. A county's
  // broad flooding score is not a measured frequency of flash floods or surges.
  const templateHazard = {
    "Fire Warning": "Wildfire", "Avalanche Warning": "Avalanche", "Earthquake Warning": "Earthquake",
    "Tsunami Warning": "Tsunami", "Hurricane Warning": "Hurricane", "Tornado Warning": "Tornado",
    "Tornado Emergency": "Tornado", "Flash Flood Warning": "Inland (river) flooding",
    "Flash Flood Emergency": "Inland (river) flooding", "Storm Surge Warning": "Coastal flooding",
    "Extreme Wind Warning": "Strong wind", "Snow Squall Warning": "Winter weather"
  };

  // These drafts exist only for bilingual review. No Hawaiʻi government agency
  // issued these translations. Keep this asset out of live warning code paths.
  const ilocanoDrafts = {
    "Fire Warning": "[SENDING AGENCY]: Adda BALLAAG MAIPAPAN ITI URAM iti [LOCATION] agingga iti [TIME]. Iyakar a dagus ti pamiliam ken dagiti tarakenmo iti natalged a lugar. Dika agtaktak. Marigatanto a makakita iti lugar ken mabalin a maserraan dagiti kalsada. No dika pumanaw ita, mabalin a maibaludka, madangranka, wenno matayka. PANAWAM dagiti lugar nga asideg iti [LOCATION]. Namnamaem a marigatan a makakita, napuskol ti asuk, ken narigat ti panaganges. Agannadka no agmanehoka. Kitaem dagiti agtrabaho para iti kinatalged ti publiko iti lugar ken surotem dagiti bilin da. [URL]",
    "Earthquake Warning": "NADUKTALAN TI GINGGINED! Agrukobka, aglinongka, ken kumapetka. Salaknibam ti bagim. [SENDING AGENCY] [URL]"
  };

  let official = {};
  let version;
  // Loads the FCC's official translations of the 18 alerts.
  async function load() {
    const response = await fetch("data/fcc_translation_wording.json");
    if (!response.ok) throw new Error("Could not load the FCC translations.");
    const data = await response.json();
    official = data.translations;
    version = data.version;
  }

  // The FCC page where an alert's official translations appear.
  function source(type) {
    return { agency, url: order + "#page=" + (page29.has(type) ? 29 : 30) };
  }

  // The official FCC translation of an alert, the Ilocano AI draft for review, or null if neither exists.
  function translation(type, language) {
    const name = languageNames.get(normalize(language));
    if (official[name] && Object.hasOwn(official[name], type)) {
      return { kind: "official", text: official[name][type], version,
        source: agency, url: order + "#page=" + languagePages[name] };
    }
    if (name === "Ilocano" && Object.hasOwn(ilocanoDrafts, type)) {
      return { kind: "draft", text: ilocanoDrafts[type], version: "ilocano-demo-1",
        source: "AlertGap AI draft of the FCC English template", url: source(type).url };
    }
    return null;
  }

  // Ranks the 18 alerts by how risky the county is for each alert's hazard (FEMA scores).
  function ranks(county, templates) {
    const scores = new Map(Object.entries(county?.hazards || {}));
    for (const [hazard, score] of county?.top_hazards || []) scores.set(hazard, score);
    return templates.map(template => {
      const hazard = templateHazard[template.type];
      const score = scores.get(hazard);
      // In the bundled county data a zero can also mean the data is missing.
      const ranked = Number.isFinite(score) && score > 0;
      return {template, hazard: ranked ? hazard : null, score: ranked ? score : null};
    }).sort((a, b) => (b.score || 0) - (a.score || 0));
  }

  // Fills the bracketed parts of an alert with practice values for the given place.
  function render(text, city) {
    const fill = {
      "SENDING AGENCY": "AlertGap Demo Office",
      LOCATION: city,
      TIME: "18:00 (demo day)",
      URL: "ready.gov"   // a real public preparedness site, so the practice link doesn't look broken
    };
    return text.replace(/\[(SENDING AGENCY|LOCATION|TIME|URL)\]/g, (_, slot) => fill[slot]);
  }

  return {load, source, translation, ranks, render,
    canonicalLanguage: name => languageNames.get(normalize(name)) || name.trim(),
    languages: Object.keys(aliases),
    riskSource: {title: "FEMA National Risk Index", url: "https://www.fema.gov/flood-maps/products-tools/national-risk-index"}
  };
})();
