// County codes stay the same even when two counties share a name
window.AlertGapCounties = (() => {
  const examples = {
    "032": ["Japanese", "Hmong", "Khmer", "Thai", "Lao", "Ilocano", "Samoan", "Hawaiian",
      "Chamorro", "Marshallese", "Tamil", "Telugu"],
    "038": ["Navajo", "Somali", "Amharic", "Tigrinya", "Hebrew", "Yoruba", "Swahili"],
    "017": ["Persian (Farsi)", "Armenian", "Punjabi", "Urdu", "Bengali", "Gujarati", "Greek"],
    "014": ["Polish", "Ukrainian", "Serbo-Croatian"],
    "011": ["Yiddish", "Pennsylvania Dutch"]
  };
  // Simple form of a name for matching without accents or case
  const normalize = text => text.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const states = {
    "01":"AL","02":"AK","04":"AZ","05":"AR","06":"CA","08":"CO","09":"CT","10":"DE","11":"DC",
    "12":"FL","13":"GA","15":"HI","16":"ID","17":"IL","18":"IN","19":"IA","20":"KS","21":"KY",
    "22":"LA","23":"ME","24":"MD","25":"MA","26":"MI","27":"MN","28":"MS","29":"MO","30":"MT",
    "31":"NE","32":"NV","33":"NH","34":"NJ","35":"NM","36":"NY","37":"NC","38":"ND","39":"OH",
    "40":"OK","41":"OR","42":"PA","44":"RI","45":"SC","46":"SD","47":"TN","48":"TX","49":"UT",
    "50":"VT","51":"VA","53":"WA","54":"WV","55":"WI","56":"WY","72":"PR"
  };
  // The state for a county code
  const stateCode = fips => states[fips.slice(0, 2)];
  // Adds county suggestions to a search box and gives back helpers to read the chosen county
  function attach(input, list, counties, include = () => true) {
    const counts = new Map();
    counties.forEach(c => counts.set(c.name, (counts.get(c.name) || 0) + 1));
    // County name with its code added when two counties share a name
    const label = c => counts.get(c.name) > 1 ? c.name + " (" + c.fips + ")" : c.name;
    const rows = counties.map(county => ({ county, name: label(county), key: normalize(label(county)) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    // Counties whose name contains what was typed
    const matches = value => rows.filter(r => include(r.county) && (r.key.includes(value) || r.county.fips === value));
    // Refreshes the suggestions as the user types and shows at most fifty
    function suggest() {
      const value = normalize(input.value);
      list.replaceChildren(...matches(value).slice(0, 50).map(r => new Option(r.name)));
    }
    input.addEventListener("input", suggest);
    suggest();
    // Returns the county the box points to or nothing if it is unclear
    function resolve() {
      const value = normalize(input.value);
      if (!value) return null;
      const found = matches(value);
      const exact = found.find(r => r.key === value || r.county.fips === value);
      return exact?.county || (found.length === 1 ? found[0].county : null);
    }
    return { resolve, label, suggest };
  }
  // Real buttons so picking a county works on keyboards and phones
  function attachPicker(input, box, onPick, counties, announce) {
    const counts = new Map();
    counties.forEach(c => counts.set(c.name, (counts.get(c.name) || 0) + 1));
    // County name with its code added when two counties share a name
    const label = c => counts.get(c.name) > 1 ? c.name + " (" + c.fips + ")" : c.name;
    const rows = counties.map(county => {
      const name = label(county), key = normalize(name);
      return {county, name, key, words:(key + " " + (stateCode(county.fips) || "").toLowerCase()).split(/[^\p{L}\p{N}]+/u)};
    }).sort((a,b) => a.name.localeCompare(b.name));
    let matches = [];
    const limit = 12;
    // Empties the suggestion list
    function clear() {
      input.value = "";
      box.replaceChildren();
      matches = [];
      announce("");
    }
    // Picks a suggested county
    function choose(row) {
      clear();
      input.value = row.name;
      onPick(row.county);
    }
    // Shows suggestions for what was typed
    function suggest() {
      const term = normalize(input.value);
      const words = term.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
      matches = words.length ? rows.filter(row => row.county.fips === term || words.every(word => row.words.some(part => part.startsWith(word)))) : [];
      box.replaceChildren(...matches.slice(0,limit).map(row => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "secondary";
        button.textContent = row.name;
        button.onclick = () => choose(row);
        return button;
      }));
      announce(!term ? "" : !matches.length ? "No county found. Try a different spelling."
        : matches.length > limit ? "Add a state to narrow the list." : "Choose your county below.");
    }
    input.addEventListener("input", suggest);
    // The county that exactly matches the box
    function exact() {
      const term = normalize(input.value);
      return matches.find(row => row.key === term || row.county.fips === term);
    }
    input.addEventListener("change", () => { const row = exact(); if (row) choose(row); });
    input.form.addEventListener("submit", event => {
      event.preventDefault();
      suggest();
      const row = exact() || (matches.length === 1 && matches[0]);
      if (row) choose(row);
      else if (matches.length) box.querySelector("button").focus();
      else input.focus();
    });
    return {clear, label};
  }

  // Town and ZIP code search that finds which county a place is in
  function attachPlaceLookup(byFips, onPick) {
    // Shortcut to find a page element
    const byId = id => document.getElementById(id);
    const input = byId("town-or-zip"), box = byId("place-matches"), status = byId("place-match-status");
    const indexes = {};
    let request = 0, statusKey = "";
    // Shows a status message
    function announce(key) { statusKey = key; status.textContent = AlertLocale.t(key); }
    // Clears the box and the results
    function clear() { request++; input.value = ""; box.replaceChildren(); announce(""); }
    byId("find-counties").disabled = false;
    window.addEventListener("alertgap:language", () => announce(statusKey));
    input.addEventListener("input", () => { request++; box.replaceChildren(); announce(""); });
    input.form.addEventListener("submit", async event => {
      event.preventDefault();
      const key = normalize(input.value), kind = /^\d{5}$/.test(key) ? "zip" : "town";
      const token = ++request;
      box.replaceChildren();
      announce("Finding counties…");
      try {
        indexes[kind] ||= fetch("data/" + kind + "-counties.json").then(response => {
          if (!response.ok) throw Error("Lookup unavailable");
          return response.json();
        }).catch(error => { delete indexes[kind]; throw error; });
        const index = await indexes[kind];
        if (token !== request) return;
        const rows = (Object.hasOwn(index,key) ? index[key] : []).map(id => byFips.get(id)).filter(Boolean)
          .sort((a,b) => a.name.localeCompare(b.name));
        announce(rows.length ? "Choose your county below." : "No match. Try the county search above.");
        box.replaceChildren(...rows.map(c => {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "secondary";
          button.textContent = c.name;
          button.onclick = () => { byId("lookup-place").open = false; clear(); onPick(c); };
          return button;
        }));
      } catch { if (token === request) announce("Lookup unavailable. Try again or search by county."); }
    });
    return {clear};
  }
  return { attach, attachPicker, attachPlaceLookup, stateCode, examples };
})();
