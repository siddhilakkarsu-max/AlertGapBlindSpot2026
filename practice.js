// Practice always uses an example. URL parameters only select a template or place.
(() => {
  const el = id => document.getElementById(id);
  const t = AlertLocale.t;
  const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const params = new URLSearchParams(location.search);
  const catalog = AlertTemplates;
  let templates = [], counties = [], localEvidence = {}, records = [], county = null, search, current;
  let chosenLanguage = "", placeValid = true, officialUnavailable = false;
  const speechCodes = {English:"en",Arabic:"ar",French:"fr",German:"de",Hindi:"hi",Italian:"it",Korean:"ko",
    "Haitian Creole":"ht",Portuguese:"pt",Russian:"ru",Spanish:"es",Tagalog:"fil",Vietnamese:"vi",
    "Chinese (Simplified)":"zh-Hans","Chinese (Traditional)":"zh-Hant",Ilocano:"ilo",Hmong:"hmn",Somali:"so",Navajo:"nv"};
  // The language tag the browser's voices use for a language name, e.g. "Spanish" -> "es".
  function languageTag(name) {
    if (speechCodes[name]) return speechCodes[name];
    if (/^[a-z]{2,3}(-[a-zA-Z0-9]{2,8})*$/.test(name)) return name;
    // Saved community languages can be written as names, e.g. "Japanese".
    try {
      const names = new Intl.DisplayNames(["en"], {type:"language",fallback:"none"});
      for (const v of window.speechSynthesis?.getVoices() || []) {
        if (names.of(v.lang.split("-")[0])?.toLowerCase() === name.toLowerCase()) return v.lang;
      }
    } catch { /* Invalid or unavailable voice tags. */ }
    return "";
  }
  // Redraws the alert when the alert language changes (here or in another tab).
  const languageChanged = () => {
    if (!search) return;
    chosenLanguage = catalog.canonicalLanguage(AlertLocale.language());
    el("lang").value = chosenLanguage;
    suggestions();
    for (const opt of el("type").options) opt.textContent = t(opt.value);
    show();
    updateUrl();
  };
  window.addEventListener("alertgap:language", languageChanged);

  // Fetches a JSON data file, or fails if it's missing.
  async function json(url) {
    const r = await fetch(url);
    if (!r.ok) throw Error("Unavailable");
    return r.json();
  }
  // Loads the data, picks the county and language from the address or the saved place, and shows the alert.
  async function start() {
    const [library, geography, evidence, shared] = await Promise.all([
      json("data/fcc_templates.json"),json("data/counties.json"),
      json("data/local_evidence.json").catch(() => ({counties:{}})), loadShared(),
      catalog.load().catch(() => { officialUnavailable = true; })
    ]);
    templates = library.templates; counties = geography.counties; localEvidence = evidence.counties;
    records = shared.concat(load());
    const saved = loadPrefs();
    let settings = {};
    try { settings = JSON.parse(localStorage.getItem("alertgap-check-preferences")) || {}; } catch { /* Browser storage optional. */ }
    const id = params.has("county") ? params.get("county") : settings.country ? (settings.country === "US" && settings.county) : saved?.fips;
    county = counties.find(c => c.fips === id) || null;
    chosenLanguage = catalog.canonicalLanguage(params.get("lang") || settings.language || saved?.lang || AlertLocale.language());
    search = AlertGapCounties.attach(el("place"), el("place-list"), counties);
    el("place").value = county ? search.label(county) : "";
    templates.forEach(x => el("type").add(new Option(t(x.type),x.type)));
    el("type").disabled = false;
    el("lang").disabled = false;
    setTemplate(params.get("type"));
    if (AlertLocale.language() !== chosenLanguage) AlertLocale.setLanguage(chosenLanguage);
    languageChanged();
  }
  // Picks the alert to show: the one asked for, else the riskiest one for the county.
  function setTemplate(type) {
    const best = catalog.ranks(county,templates).find(item => item.score != null);
    el("type").value = templates.some(x => x.type === type) ? type : best?.template.type || "Tornado Warning";
  }
  // Language suggestions for the language box.
  function suggestions() {
    const named = (localEvidence[county?.fips] || []).map(x => x.language);
    const languages = new Set([...named,chosenLanguage,"English",...catalog.languages,...records.filter(r => (r.country || "US") === "US").map(r => r.language)]);
    el("practice-languages").replaceChildren(...[...languages].map(l => new Option(l)));
  }
  // Keeps the address in sync so the current practice alert can be shared as a link.
  function updateUrl() {
    const q = new URLSearchParams({type:el("type").value, lang:chosenLanguage});
    if (county) q.set("county",county.fips);
    history.replaceState(null,"","practice.html?"+q);
  }
  el("place").addEventListener("change", () => {
    if (!search) return;
    county = search.resolve();
    placeValid = !!county || !el("place").value.trim();
    el("place-status").textContent = placeValid ? "" : t("Choose a county from the list.");
    if (county) el("place").value = search.label(county);
    suggestions(); setTemplate(); show(); updateUrl();
  });
  el("type").addEventListener("change", () => { show(); updateUrl(); });
  el("lang").addEventListener("change", () => {
    const name = catalog.canonicalLanguage(el("lang").value || chosenLanguage);
    AlertLocale.setLanguage(name);
    el("lang").value = AlertLocale.language();
  });

  // Shows the alert in the chosen language: official wording, an approved community translation, or English.
  function show() {
    window.speechSynthesis?.cancel();
    current = null;
    el("check").hidden = true;
    el("check-start").disabled = true;
    el("check-summary").textContent = "";
    el("alert-text").textContent = "";
    el("alert-status").replaceChildren();
    const tpl = templates.find(x => x.type === el("type").value);
    if (!tpl || !placeValid) { audioState(); return; }
    const lang = chosenLanguage, place = county?.name.split(",")[0] || "Demo County";
    const english = catalog.render(tpl.english,place);
    const official = catalog.translation(tpl.type,lang);
    const reviewed = records.filter(r => (r.country || "US") === "US" && r.type === tpl.type && r.english === tpl.english &&
      r.templateVersion === TEMPLATE_VERSION && catalog.canonicalLanguage(r.language).toLowerCase() === lang.toLowerCase() && status(r) === "approved")
      .sort((a,b) => Number(!!b.shared)-Number(!!a.shared) || b.version-a.version)[0];
    let wording = tpl.english, source = "Official FCC wording", version = "official", recordId = null, translated = true;
    if (lang !== "English") {
      if (official?.kind === "official") {
        wording = official.text; version = official.version;
      } else if (reviewed) {
        wording = reviewed.translation; version = reviewed.version; recordId = reviewed.id; source = "Community translation";
      } else {
        translated = false;
        source = officialUnavailable ? "Could not check official translations. Showing English." : "No reviewed translation in {language}. Showing English.";
      }
    }
    const node = el("alert-text");
    node.textContent = catalog.render(wording,place);
    node.lang = translated ? languageTag(lang) || "und" : "en";
    el("alert-status").innerHTML = "<p>"+esc(t(source,{language:lang}))+"</p>";
    if (officialUnavailable && lang !== "English") {
      const retry = document.createElement("button"); retry.textContent = t("Try again"); retry.onclick = () => location.reload();
      el("alert-status").append(retry);
    }
    if (lang !== "English" && translated) {
      el("alert-status").insertAdjacentHTML("beforeend",'<details><summary>'+esc(t("English original"))+'</summary><p lang="en" dir="ltr">'+esc(english)+'</p></details>');
    } else if (!translated) {
      const q = new URLSearchParams({country:"US",lang,template:tpl.type});
      if (county) q.set("county",county.fips);
      const link = document.createElement("a");
      link.href = "check.html?"+q;
      link.textContent = t("Check a translation");
      el("alert-status").append(link);
    }
    current = {type:tpl.type,lang,version,recordId,english:tpl.english,place,translated};
    el("check-start").disabled = !translated;
    audioState(); showCheckSummary();
  }

  // A browser voice that can read the current alert's language, or null.
  function voiceForCurrent() {
    if (!current?.translated || !("SpeechSynthesisUtterance" in window)) return null;
    const tag = languageTag(current.lang).toLowerCase();
    return window.speechSynthesis?.getVoices().find(v => {
      let code = v.lang.toLowerCase().replaceAll("_","-");
      if (code.startsWith("tl")) code = code.replace(/^tl\b/,"fil");
      if (tag.startsWith("zh-")) {
        try { return new Intl.Locale(code).maximize().script?.toLowerCase() === tag.split("-")[1] && code.startsWith("zh"); }
        catch { return false; }
      }
      return tag && (code === tag || code.startsWith(tag+"-"));
    });
  }
  // Turns the Listen button on or off depending on whether a voice exists.
  function audioState() {
    const voice = voiceForCurrent();
    el("listen").disabled = !voice;
    el("audio-status").textContent = !voice && current ? t("Audio unavailable in this language.") : "";
  }
  window.speechSynthesis?.addEventListener("voiceschanged",audioState);
  el("listen").addEventListener("click", () => {
    const voice = voiceForCurrent();
    if (!voice) { audioState(); return; }
    speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(t("Demo only")+". "+el("alert-text").textContent);
    utterance.voice = voice; utterance.lang = voice.lang;
    utterance.onerror = e => { if (!["interrupted","canceled"].includes(e.error)) el("audio-status").textContent = t("Audio unavailable in this language."); };
    speechSynthesis.speak(utterance);
  });
  window.addEventListener("pagehide", () => window.speechSynthesis?.cancel());

const DANGERS = {
  tornado: ["🌪️", "Tornado"], flood: ["🌧️", "Flooding"], storm: ["⛈️", "Storm or strong wind"],
  hurricane: ["🌀", "Hurricane"], snow: ["❄️", "Snow and ice"], dust: ["🌫️", "Dust, can't see"],
  tsunami: ["🌊", "Tsunami"], quake: ["🏚️", "Earthquake"], fire: ["🔥", "Fire"],
  chemicals: ["☣️", "Dangerous chemicals"], water: ["🚰", "Unsafe tap water"],
  phone: ["☎️", "911 not working"], avalanche: ["🏔️", "Avalanche"], test: ["✅", "Just a test"],
};
const ACTIONS = {
  shelter: ["🏠", "Go inside a sturdy building, away from windows"],
  notravel: ["🚫", "Slow down or delay travel"], pullover: ["🅿️", "Pull off the road and park"],
  avoidTravel: ["🏠", "Avoid travel unless fleeing flooding or under evacuation orders"],
  prepare: ["🎒", "Get supplies ready and follow officials"], highground: ["⛰️", "Move to high ground or inland"],
  dropcover: ["🛡️", "Drop, cover and hold on"], leave: ["🏃", "Leave the area now"],
  boil: ["♨️", "Boil water before using it"], calllocal: ["📞", "Call emergency services at their local number"],
  nothing: ["👍", "Nothing, no action needed"],
};
// The right answers for each FCC template, taken from the template's own wording.
const ANSWERS = {
  "Tornado Emergency": ["tornado", "shelter"], "Tornado Warning": ["tornado", "shelter"],
  "Flash Flood Emergency": ["flood", "avoidTravel"], "Flash Flood Warning": ["flood", "avoidTravel"],
  "Severe Thunderstorm Warning": ["storm", "shelter"], "Snow Squall Warning": ["snow", "notravel"],
  "Dust Storm Warning": ["dust", "pullover"], "Hurricane Warning": ["hurricane", "prepare"],
  "Storm Surge Warning": ["flood", "prepare"], "Extreme Wind Warning": ["storm", "shelter"],
  "Test Alert": ["test", "nothing"], "Tsunami Warning": ["tsunami", "highground"],
  "Earthquake Warning": ["quake", "dropcover"], "Boil Water Advisory": ["water", "boil"],
  "911 Outage Alert": ["phone", "calllocal"], "Avalanche Warning": ["avalanche", "leave"],
  "Fire Warning": ["fire", "leave"], "Hazardous Materials Warning": ["chemicals", "leave"],
};


  // A shuffled copy of a list.
  function shuffled(items) {
    const out = items.slice();
    for (let i=out.length-1;i>0;i--) {
      const j = Math.floor(Math.random()*(i+1));
      [out[i],out[j]] = [out[j],out[i]];
    }
    return out;
  }
  // One understanding-check question: the right answer plus three others, shuffled.
  function question(key,label,answer,choices) {
    const distractors = shuffled(Object.keys(choices).filter(k => k !== answer)).slice(0,3);
    return '<fieldset class="check-q"><legend>'+esc(t(label))+"</legend>"+shuffled([answer,...distractors]).map(k =>
      '<label class="pic"><input type="radio" name="'+esc(key)+'" value="'+esc(k)+'"><span aria-hidden="true">'+esc(choices[k][0])+
      '</span><span>'+esc(t(choices[k][1]))+"</span></label>").join("")+"</fieldset>";
  }
  el("check-start").addEventListener("click", () => {
    if (!current?.translated) return;
    const [danger,action] = ANSWERS[current.type];
    const quiz = [
      ["danger","What is the danger?",danger,DANGERS],
      ["action","What should you do?",action,ACTIONS]
    ];
    if (current.english.includes("[LOCATION]")) {
      const places = Object.fromEntries([current.place,...["Demo Valley","Demo Harbor","Demo Ridge"].filter(p => p!==current.place)].map(p => [p,["",p]]));
      quiz.push(["place","Which place is affected?",current.place,places]);
    }
    // Hazmat gives the release time, not a deadline.
    if (/until \[TIME\]/i.test(current.english)) {
      const deadline = catalog.render("[TIME]",current.place);
      const times = Object.fromEntries([deadline,"08:00 (demo day)","12:00 (demo day)","21:00 (demo day)"].map(x => [x,["",x]]));
      quiz.push(["deadline","When does the warning end?",deadline,times]);
    }
    el("check").hidden = false;
    el("check").innerHTML = quiz.map(args => question(...args)).join("")+
      '<button type="button" id="check-done">'+esc(t("Done"))+'</button><p id="check-result" role="status"></p>';
    el("check-done").onclick = () => {
      const result = {type:current.type,lang:current.lang,version:current.version,recordId:current.recordId,at:new Date().toISOString()};
      const missed = [];
      for (const [key,label,answer,options] of quiz) {
        const selected = el("check").querySelector('input[name="'+key+'"]:checked');
        if (!selected) { el("check-result").textContent = t("Choose one answer for each question."); return; }
        result[key] = selected.value === answer;
        if (!result[key]) missed.push(t(label)+" "+t(options[answer][1]));
      }
      const stored = saveCheck(result);
      el("check").replaceChildren();
      const message = document.createElement("p");
      message.setAttribute("role","status");
      message.textContent = t("{right} of {total} correct.",{right:quiz.length-missed.length,total:quiz.length})+" "+missed.join(" ")+
        (stored ? "" : " "+t("This device could not save the result."));
      el("check").append(message);
      showCheckSummary();
    };
  });
  // Shows how many understanding checks on this device got every answer right.
  function showCheckSummary() {
    if (!current?.translated) return;
    const s = checkSummary(current.type,current.lang,current.version,current.recordId);
    el("check-summary").textContent = s.total ? t("On this device, {right} of {total} checks got every answer right.",{right:s.bothRight,total:s.total}) : "";
  }
  start().catch(() => {
    el("alert-status").textContent = t("Could not load the practice alert.");
    const button = document.createElement("button"); button.textContent = t("Try again"); button.onclick = () => location.reload();
    el("alert-status").append(" ",button);
  });
})();
