// AlertGap wrote these conditional examples for translation review. IFRC is the
// source of the safety guidance, not the author or issuer of an AlertGap alert.
// See source catalog G025, "IFRC and Save the Children • disaster safety messages".
window.AlertGapWorld = (() => {
  const examples = [
    {
      type: "Flood Warning",
      version: "AlertGap global flood example v1",
      url: "https://www.ifrc.org/floods",
      wording: {
        English: "If a road is flooded, take another route. Do not walk or drive through floodwater.",
        Spanish: "Si una carretera está inundada, toma otra ruta. No cruces el agua de la inundación a pie ni en vehículo.",
        French: "Si une route est inondée, prenez un autre chemin. Ne traversez pas l’eau de l’inondation à pied ni en voiture.",
        Arabic: "إذا غمرت المياه طريقًا، فاسلك طريقًا آخر. لا تعبر مياه الفيضان سيرًا على الأقدام أو بالسيارة.",
        Ilocano: "No nalayus ti kalsada, agdalan iti sabali a dalan. Dika agballasiw iti danum ti layus babaen ti panagna wenno panagmaneho.",
        Portuguese: "Se uma estrada estiver inundada, siga por outro caminho. Não atravesse a água da inundação a pé nem de carro.",
        Hindi: "अगर सड़क पर बाढ़ का पानी भरा है, तो दूसरा रास्ता लें। बाढ़ के पानी को पैदल या गाड़ी से पार न करें।",
        "Chinese (Simplified)": "如果道路被淹，请改走其他路线。不要步行或开车穿过洪水。",
        "Chinese (Traditional)": "如果道路被淹，請改走其他路線。不要步行或開車穿過洪水。",
        Tagalog: "Kung baha ang kalsada, dumaan sa ibang ruta. Huwag tumawid sa baha nang naglalakad o sakay ng sasakyan.",
        German: "Wenn eine Straße überflutet ist, nehmen Sie einen anderen Weg. Durchqueren Sie das Hochwasser weder zu Fuß noch mit dem Auto.",
        Japanese: "道路が冠水していたら、別の道を通ってください。徒歩でも車でも、冠水した場所を通らないでください。",
        Russian: "Если дорога затоплена, выберите другой путь. Не переходите затопленный участок пешком и не проезжайте через него на машине.",
        Swahili: "Ikiwa barabara imefurika, tumia njia nyingine. Usivuke maji ya mafuriko kwa miguu au kwa gari."
      }
    },
    {
      type: "Heat Warning",
      version: "AlertGap global heat example v1",
      url: "https://www.ifrc.org/our-work/disasters-climate-and-crises/what-disaster/heat-waves",
      wording: {
        English: "During extreme heat, spend the hottest hours in a cool place. Drink water regularly.",
        Spanish: "En caso de calor extremo, pasa las horas de más calor en un lugar fresco. Bebe agua con frecuencia.",
        French: "En cas de chaleur extrême, passez les heures les plus chaudes dans un endroit frais. Buvez de l’eau régulièrement.",
        Arabic: "عند اشتداد الحر، اقضِ أشد ساعات اليوم حرًا في مكان بارد. اشرب الماء بانتظام.",
        Ilocano: "No napalalo ti pudot, agtalinaedka iti nalamiis a lugar kadagiti kapudotan nga oras. Uminumka a masansan iti danum.",
        Portuguese: "Em caso de calor extremo, passe as horas mais quentes num local fresco. Beba água regularmente.",
        Hindi: "भीषण गर्मी में दिन के सबसे गर्म घंटे किसी ठंडी जगह पर बिताएँ। समय-समय पर पानी पिएँ।",
        "Chinese (Simplified)": "天气酷热时，在凉爽的地方度过一天中最热的时段。记得经常喝水。",
        "Chinese (Traditional)": "天氣酷熱時，在涼爽的地方度過一天中最熱的時段。記得經常喝水。",
        Tagalog: "Kapag matindi ang init, manatili sa isang malamig na lugar sa pinakamainit na oras ng araw. Uminom ng tubig nang regular.",
        German: "Verbringen Sie bei extremer Hitze die heißesten Stunden an einem kühlen Ort. Trinken Sie regelmäßig Wasser.",
        Japanese: "猛暑のときは、一日のうちで最も暑い時間帯を涼しい場所で過ごしてください。こまめに水を飲んでください。",
        Russian: "В сильную жару проводите самые жаркие часы в прохладном месте. Регулярно пейте воду.",
        Swahili: "Wakati wa joto kali, kaa mahali penye ubaridi wakati wa saa zenye joto zaidi. Kunywa maji mara kwa mara."
      }
    }
  ];

  const withArea = wording => "[LOCATION]\n\n" + wording;
  const templates = examples.map(({type, version, wording}) => ({type, version, english: withArea(wording.English)}));
  const languages = Object.keys(examples[0].wording);
  const find = type => examples.find(example => example.type === type);
  const languageAliases = {
    en: "English", ingles: "English", inglês: "English", anglais: "English",
    ja: "Japanese", 日本語: "Japanese", sw: "Swahili", kiswahili: "Swahili"
  };

  // The source of the safety guidance behind an example warning (IFRC).
  function source(type) {
    const example = find(type);
    return example ? {agency: "IFRC preparedness guidance", url: example.url} : null;
  }

  // An example warning in the given language: the English original or an AI draft for review.
  function translation(type, language) {
    const example = find(type);
    if (!example) return null;
    const name = (window.AlertTemplates?.canonicalLanguage(language) || language).trim().toLowerCase();
    const exact = languages.find(label => label.toLowerCase() === name);
    const alias = Object.hasOwn(languageAliases, name) ? languageAliases[name] : null;
    const value = exact || alias;
    if (!value) return null;
    const original = value === "English";
    return {kind: original ? "example" : "draft", version: example.version, text: withArea(example.wording[value]),
      source: original ? "AlertGap" : "AI draft translation (needs speaker review)", url: example.url};
  }

  // Puts the chosen area into the example warning text.
  function render(text, area) {
    return text.replaceAll("[LOCATION]", () => area);
  }

  // These examples carry no claim about a country's forecast or measured risk.
  function ranks(place, list = templates) {
    return list.map(template => ({template, hazard: null, score: null}));
  }
  return {templates, languages, source, translation, render, ranks};
})();
