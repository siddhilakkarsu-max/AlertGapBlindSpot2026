// Practice always uses an example and the link only picks a message or place
(() => {
  // Shortcut to find a page element
  const el = id => document.getElementById(id);
  const t = AlertLocale.t;
  // Makes text safe to put into the page
  const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const params = new URLSearchParams(location.search);
  const catalog = AlertTemplates;
  let templates = [], counties = [], localEvidence = {}, sharedRecords = [], records = [], county = null, search, current;
  let chosenLanguage = "", placeValid = true, officialUnavailable = false;
  // Set a shared-link choice before fetching data so a later manual change always wins.
  if (params.get("lang")) AlertLocale.setLanguage(catalog.canonicalLanguage(params.get("lang")));
  // The language code the browser voices use for a language name
  function languageTag(name) {
    const code = AlertLocale.languageCode(name);
    // Browser voices may use either tl or fil for Tagalog.
    if (code) return code === "tl" ? "fil" : code;
    // Saved languages can be written as names
    try {
      const names = new Intl.DisplayNames(["en"], {type:"language",fallback:"none"});
      for (const v of window.speechSynthesis?.getVoices() || []) {
        if (names.of(v.lang.split("-")[0])?.toLowerCase() === name.toLowerCase()) return v.lang;
      }
    } catch { /* Invalid or unavailable voice tags. */ }
    return "";
  }
  // Redraws the alert when the alert language changes here or in another tab
  const languageChanged = () => {
    if (!search) return;
    chosenLanguage = catalog.canonicalLanguage(AlertLocale.language());
    el("lang").value = chosenLanguage;
    suggestions();
    show();
    updateUrl();
  };
  window.addEventListener("alertgap:language", languageChanged);

  // Fetches a data file or fails if it is missing
  async function json(url) {
    const r = await fetch(url);
    if (!r.ok) throw Error("Unavailable");
    return r.json();
  }
  // Loads the data and picks the county and language and shows the alert
  async function start() {
    const [library, geography, evidence, shared] = await Promise.all([
      json("data/fcc_templates.json"),json("data/counties.json"),
      json("data/local_evidence.json").catch(() => ({counties:{}})), loadShared(),
      catalog.load().catch(() => { officialUnavailable = true; })
    ]);
    templates = library.templates; counties = geography.counties; localEvidence = evidence.counties;
    sharedRecords = shared;
    records = sharedRecords.concat(load());
    const saved = loadPrefs();
    let settings = {};
    try { settings = JSON.parse(localStorage.getItem("alertgap-check-preferences")) || {}; } catch { /* Browser storage optional. */ }
    const id = params.has("county") ? params.get("county") : settings.country ? (settings.country === "US" && settings.county) : saved?.fips;
    county = counties.find(c => c.fips === id) || null;
    search = AlertGapCounties.attach(el("place"), el("place-list"), counties);
    el("place").value = county ? search.label(county) : "";
    templates.forEach(x => {
      const label = x.type.charAt(0) + x.type.slice(1).toLowerCase();
      const option = new Option(t(label),x.type);
      // The value is the stable template ID. Only the visible label changes.
      option.dataset.i18n = label;
      el("type").add(option);
    });
    el("type").disabled = false;
    el("lang").disabled = false;
    setTemplate(params.get("type"));
    languageChanged();
  }
  // Picks the alert to show which is the one asked for or else the riskiest one for the county
  function setTemplate(type) {
    const best = catalog.ranks(county,templates).find(item => item.score != null);
    el("type").value = templates.some(x => x.type === type) ? type : best?.template.type || "Tornado Warning";
  }
  // Language suggestions for the language box
  function suggestions() {
    const named = (localEvidence[county?.fips] || []).map(x => x.language);
    const languages = new Set([...named,chosenLanguage,...AlertLocale.languages.map(l => l.name),
      ...catalog.languages,...records.filter(r => (r.country || "US") === "US").map(r => r.language)]);
    el("practice-languages").replaceChildren(...[...languages].map(l => new Option(l)));
  }
  // Keeps the link in sync so the practice alert can be shared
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

  function reviewedFor(tpl, lang) {
    return records.filter(r => (r.country || "US") === "US" && r.type === tpl.type && r.english === tpl.english &&
      r.templateVersion === TEMPLATE_VERSION && catalog.canonicalLanguage(r.language).toLowerCase() === lang.toLowerCase() && status(r) === "approved")
      .sort((a,b) => Number(!!b.shared)-Number(!!a.shared) || b.version-a.version)[0];
  }

  function refreshLocalReviews() {
    if (!search) return;
    records = sharedRecords.concat(load());
    suggestions();
    if (!current || current.lang === "English" || catalog.translation(current.type,current.lang)?.kind === "official") return;
    const template = templates.find(t => t.type === current.type);
    const reviewed = reviewedFor(template,current.lang);
    if ((reviewed?.id ?? null) !== current.recordId ||
        (reviewed && (reviewed.version !== current.version || catalog.render(reviewed.translation,current.place) !== el("alert-text").textContent))) show();
  }
  window.addEventListener("storage", event => {
    if (event.key === STORE_KEY || event.key === null) refreshLocalReviews();
    if (event.key === CHECKS_KEY || event.key === null) showCheckSummary();
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted) { refreshLocalReviews(); showCheckSummary(); }
  });

  // Shows the alert in the chosen language using official wording or an approved community
  // translation or English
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
    const reviewed = reviewedFor(tpl,lang);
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
    const statusLabel = document.createElement("p");
    statusLabel.dataset.i18n = source;
    statusLabel.dataset.i18nVars = JSON.stringify({language:lang});
    AlertLocale.apply(statusLabel);
    el("alert-status").append(statusLabel);
    if (officialUnavailable && lang !== "English") {
      const retry = document.createElement("button"); retry.dataset.i18n = "Try again"; retry.textContent = t("Try again"); retry.onclick = () => location.reload();
      el("alert-status").append(retry);
    }
    if (lang !== "English" && translated) {
      el("alert-status").insertAdjacentHTML("beforeend",'<details><summary data-i18n="English original">'+esc(t("English original"))+'</summary><p lang="en" dir="ltr">'+esc(english)+'</p></details>');
    } else if (!translated && county) {
      const q = new URLSearchParams({country:"US",lang,template:tpl.type,county:county.fips});
      const link = document.createElement("a");
      link.href = "check.html?"+q;
      link.textContent = t("Check a translation");
      el("alert-status").append(link);
    }
    current = {type:tpl.type,lang,version,recordId,english:tpl.english,place,translated};
    el("check-start").disabled = !translated;
    audioState(); showCheckSummary();
  }

  // A browser voice that can read this language or nothing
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
  // Turns the listen button on or off depending on whether a voice exists
  function audioState() {
    const voice = voiceForCurrent();
    el("listen").disabled = !voice;
    el("audio-status").textContent = !voice && current ? t("Audio unavailable in this language.") : "";
  }
  window.speechSynthesis?.addEventListener("voiceschanged",audioState);
  // Refresh status text only. Rebuilding the warning would discard quiz answers.
  window.addEventListener("alertgap:copy", () => { audioState(); showCheckSummary(); });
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
// The right answers for each FCC message taken from its own wording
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


  // A shuffled copy of a list
  function shuffled(items) {
    const out = items.slice();
    for (let i=out.length-1;i>0;i--) {
      const j = Math.floor(Math.random()*(i+1));
      [out[i],out[j]] = [out[j],out[i]];
    }
    return out;
  }
  // One understanding question with the right answer and three others shuffled
  function question(key,label,answer,choices) {
    const distractors = shuffled(Object.keys(choices).filter(k => k !== answer)).slice(0,3);
    // Place names and demo times must match the wording that the resident just read.
    const localized = key === "danger" || key === "action";
    return '<fieldset class="check-q"><legend data-i18n="'+esc(label)+'">'+esc(t(label))+"</legend>"+shuffled([answer,...distractors]).map(k =>
      '<label class="pic"><input type="radio" name="'+esc(key)+'" value="'+esc(k)+'"><span aria-hidden="true">'+esc(choices[k][0])+
      '</span><span'+(localized ? ' data-i18n="'+esc(choices[k][1])+'"' : "")+'>'+
      esc(localized ? t(choices[k][1]) : choices[k][1])+"</span></label>").join("")+"</fieldset>";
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
    // Hazardous materials alerts give a release time and not a deadline
    if (/until \[TIME\]/i.test(current.english)) {
      const deadline = catalog.render("[TIME]",current.place);
      const times = Object.fromEntries([deadline,"08:00 (demo day)","12:00 (demo day)","21:00 (demo day)"].map(x => [x,["",x]]));
      quiz.push(["deadline","When does the warning end?",deadline,times]);
    }
    el("check").hidden = false;
    el("check").innerHTML = quiz.map(args => question(...args)).join("")+
      '<button type="button" id="check-done" data-i18n="Done">'+esc(t("Done"))+'</button><p id="check-result" role="status"></p>';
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
  // Shows how many understanding checks on this device got every answer right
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
