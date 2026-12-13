// County IDs stay stable even when multiple rows share a display name.
window.AlertGapCounties = (() => {
  const examples = {
    "032": ["Japanese", "Hmong", "Khmer", "Thai", "Lao", "Ilocano", "Samoan", "Hawaiian",
      "Chamorro", "Marshallese", "Tamil", "Telugu"],
    "038": ["Navajo", "Somali", "Amharic", "Tigrinya", "Hebrew", "Yoruba", "Swahili"],
    "017": ["Persian (Farsi)", "Armenian", "Punjabi", "Urdu", "Bengali", "Gujarati", "Greek"],
    "014": ["Polish", "Ukrainian", "Serbo-Croatian"],
    "011": ["Yiddish", "Pennsylvania Dutch"]
  };
  const normalize = text => text.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  // Adds county suggestions to a search box. Returns helpers to read the chosen county and label it.
  function attach(input, list, counties, include = () => true) {
    const counts = new Map();
    counties.forEach(c => counts.set(c.name, (counts.get(c.name) || 0) + 1));
    const label = c => counts.get(c.name) > 1 ? c.name + " (" + c.fips + ")" : c.name;
    const rows = counties.map(county => ({ county, name: label(county), key: normalize(label(county)) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    const matches = value => rows.filter(r => include(r.county) && (r.key.includes(value) || r.county.fips === value));
    // Refreshes the suggestion list as the user types (at most 50 matches).
    function suggest() {
      const value = normalize(input.value);
      list.replaceChildren(...matches(value).slice(0, 50).map(r => new Option(r.name)));
    }
    input.addEventListener("input", suggest);
    suggest();
    // Returns the county the box points to: an exact match, or the only match. Otherwise null.
    function resolve() {
      const value = normalize(input.value);
      if (!value) return null;
      const found = matches(value);
      const exact = found.find(r => r.key === value || r.county.fips === value);
      return exact?.county || (found.length === 1 ? found[0].county : null);
    }
    return { resolve, label, suggest };
  }
  return { attach, examples };
})();
