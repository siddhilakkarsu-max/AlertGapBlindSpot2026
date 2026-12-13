// Short bilingual excerpts from published Canadian warning examples and never a live warning
// source
window.AlertGapCanada = (() => {
  const agency = "Environment and Climate Change Canada";
  const geographySource = {
    title: "Government of Canada · Provinces, territories and cities",
    url: "https://www.canada.ca/en/immigration-refugees-citizenship/corporate/publications-manuals/discover-canada/read-online/canadas-regions.html"
  };
  // Example Canadian cities including each provincial and territorial capital
  const regions = [
    {code:"AB", name:"Alberta", cities:["Calgary", "Edmonton"]},
    {code:"BC", name:"British Columbia", cities:["Vancouver", "Victoria"]},
    {code:"MB", name:"Manitoba", cities:["Winnipeg"]},
    {code:"NB", name:"New Brunswick", cities:["Fredericton", "Moncton", "Saint John"]},
    {code:"NL", name:"Newfoundland and Labrador", cities:["St. John's"]},
    {code:"NT", name:"Northwest Territories", cities:["Yellowknife"]},
    {code:"NS", name:"Nova Scotia", cities:["Halifax"]},
    {code:"NU", name:"Nunavut", cities:["Iqaluit"]},
    {code:"ON", name:"Ontario", cities:["Ottawa", "Toronto"]},
    {code:"PE", name:"Prince Edward Island", cities:["Charlottetown"]},
    {code:"QC", name:"Quebec", cities:["Montréal", "Québec City"]},
    {code:"SK", name:"Saskatchewan", cities:["Regina", "Saskatoon"]},
    {code:"YT", name:"Yukon", cities:["Whitehorse"]}
  ];

  const examples = [
    {
      type: "Tornado Warning",
      english: "[LOCATION]\n\nTake immediate cover in a basement or interior room if weather threat approaches.",
      french: "[LOCATION]\n\nRefugiez-vous sans tarder au sous-sol ou dans une pièce sans fenêtre en cas de temps menaçant.",
      version: "ECCC · Alert Ready example, figure 3 · 2026-08-12",
      url: "https://www.canada.ca/en/services/environment/weather/severeweather/severe-thunderstorms-tornadoes.html",
      frenchUrl: "https://www.canada.ca/fr/services/environnement/meteo/conditionsdangereuses/orages-violents-tornades.html"
    },
    {
      type: "Blizzard Warning",
      english: "[LOCATION]\n\nBlizzard conditions with poor visibility in snow and blowing snow are expected.",
      french: "[LOCATION]\n\nDes conditions de blizzard sont prévues, avec une mauvaise visibilité dans la neige et la poudrerie.",
      version: "ECCC · WeatherCAN example, figure 2 · 2026-08-12",
      url: "https://www.canada.ca/en/services/environment/weather/severeweather/weather-alerts.html",
      frenchUrl: "https://www.canada.ca/fr/services/environnement/meteo/conditionsdangereuses/alertes-meteo.html"
    }
  ];
  const templates = examples.map(({type, english, version}) => ({type, english, version}));

  // The government source for a Canadian example warning
  function source(type) {
    const example = examples.find(entry => entry.type === type);
    return example ? {agency, url: example.url} : null;
  }

  // The English or French wording of a Canadian example or nothing for other languages
  function translation(type, language) {
    const example = examples.find(entry => entry.type === type);
    if (!example) return null;
    const name = language.trim().toLowerCase();
    const french = ["fr", "fr-ca", "français", "french"].includes(name);
    if (!french && !["en", "en-ca", "english", "anglais"].includes(name)) return null;
    return {
      kind: "official", source: agency, version: example.version,
      text: french ? example.french : example.english,
      url: french ? example.frenchUrl : example.url
    };
  }

  // Puts the chosen place into the example warning
  function render(text, city) {
    return text.replaceAll("[LOCATION]", () => city);
  }

  // Canada gives these examples but no city level risk rankings
  function ranks(place, list = templates) {
    return list.map(template => ({template, hazard: null, score: null}));
  }

  return {regions, templates, geographySource, languages:["English", "French"], source, translation, render, ranks};
})();
