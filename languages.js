// One catalog for the interface, the warning feed and the translation tools.
window.AlertGapLanguages = (() => {
  const rows = [
    ["English","en","English","en-us"],
    ["Spanish","es","Español"],
    ["Ilocano","ilo","Ilokano"],
    ["French","fr","Français","fr-ca","fr-fr"],
    ["Arabic","ar","العربية"],
    ["Chinese (Simplified)","zh-Hans","简体中文","zh-cn","zh-sg","Simplified Chinese","Chinese","zh"],
    ["Chinese (Traditional)","zh-Hant","繁體中文","zh-tw","zh-hk","Traditional Chinese"],
    ["German","de","Deutsch"],
    ["Haitian Creole","ht","Kreyòl ayisyen"],
    ["Hawaiian","haw","ʻŌlelo Hawaiʻi","Olelo Hawaii"],
    ["Hindi","hi","हिन्दी","हिंदी"],
    ["Hmong","hmn","Hmoob"],
    ["Italian","it","Italiano"],
    ["Japanese","ja","日本語"],
    ["Korean","ko","한국어"],
    ["Marshallese","mh","Kajin M̧ajeļ"],
    ["Navajo","nv","Diné bizaad"],
    ["Portuguese","pt","Português"],
    ["Russian","ru","Русский"],
    ["Samoan","sm","Gagana Samoa"],
    ["Somali","so","Soomaali"],
    ["Tagalog","tl","Tagalog"],
    ["Urdu","ur","اردو"],
    ["Vietnamese","vi","Tiếng Việt"]
  ];
  const fold = s => s.trim().normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase();
  const names = new Map();
  function register([name,code,label,...aliases]) {
    const entry = {name,code,label,aliases};
    for (const key of [name,code,label,...aliases]) names.set(fold(key),entry);
    return entry;
  }
  const choices = rows.map(register);
  // Extra names can be typed even if they aren't in the suggested list.
  [
    ["Filipino","fil","Filipino"],["Bengali","bn","বাংলা","Bangla"],["Tamil","ta","தமிழ்"],
    ["Telugu","te","తెలుగు"],["Lao","lo","ລາວ"],["Khmer","km","ខ្មែរ"],
    ["Persian","fa","فارسی","Farsi","Persian (Farsi)"],["Punjabi","pa","ਪੰਜਾਬੀ"],
    ["Armenian","hy","Հայերեն"],["Swahili","sw","Kiswahili"],["Hebrew","he","עברית"],
    ["Thai","th","ไทย"],["Gujarati","gu","ગુજરાતી"],["Ukrainian","uk","Українська"],
    ["Polish","pl","Polski"],["Greek","el","Ελληνικά"],["Nepali","ne","नेपाली"],
    ["Burmese","my","မြန်မာ"],["Chamorro","ch","Chamoru"],["Yoruba","yo","Yorùbá"],
    ["Amharic","am","አማርኛ"],["Tigrinya","ti","ትግርኛ"],["Yiddish","yi","ייִדיש"]
  ].forEach(register);
  // Resolve free-typed names lazily. Only scan assigned two-letter codes, and
  // keep a single index so re-rendering a warning never repeats this work.
  const otherCodes = "aa ab ae af ak am an ar as av ay az ba be bg bh bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ug uk ur uz ve vi vo wa wo xh yi yo za zh zu";
  let extras;
  function lookup(value) {
    if (typeof value !== "string" || !value.trim()) return;
    const key = fold(value);
    if (names.has(key)) return names.get(key);
    if (/^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i.test(key)) {
      try {
        const tag = new Intl.Locale(key), code = tag.toString();
        // Regional spellings can share labels, but the warning still uses the exact tag.
        const base = names.get(fold(tag.language + (tag.script ? "-" + tag.script : "")));
        return names.get(fold(code)) || {name:value.trim(),code,label:value.trim(),base:base?.code};
      } catch { return; }
    }
    if (!extras && Intl.DisplayNames) {
      extras = new Map();
      const english = new Intl.DisplayNames(["en"], {type:"language",fallback:"none"});
      for (const code of otherCodes.split(" ")) {
        const name = english.of(code);
        if (name) extras.set(fold(name), {name,code,label:name});
      }
    }
    return extras?.get(key);
  }
  return {choices, lookup};
})();
