// Country choice uses the bundled country list and needs no network
window.AlertGapArea = (() => {
  const $ = id => document.getElementById(id);
  // Simple form of a name for matching without accents or case
  const normalize = value => value.trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const catalog = window.AlertGapCountryList;
  const codes = new Set(catalog.map(row => row[0]));

  // Guesses the visitor country from the browser language settings
  function suggestedCountry() {
    for (const tag of navigator.languages || [navigator.language]) {
      try {
        const region = new Intl.Locale(tag).region;
        if (codes.has(region)) return region;
      } catch { /* A language alone does not identify a country. */ }
    }
    return "US";
  }

  // The type to search country box and its list
  function countryPicker(initial, onEdit, onCommit) {
    const input = $("country"), toggle = $("country-toggle"), list = $("country-options");
    const message = $("country-message"), locale = window.AlertLocale;
    let code = initial, rows = [], matches = [], active = -1, editing = false;

    // Country names in one language or nothing if the browser cannot give them
    function names(language) {
      try { return new Intl.DisplayNames([language], {type: "region"}); }
      catch { return null; }
    }
    // Builds the searchable country list from local names and English names and codes
    function loadLabels() {
      const local = names(locale.code()), english = names("en");
      rows = catalog.map(([id, iso3, original]) => {
        const label = local?.of(id) || original;
        const keys = [label, original, english?.of(id) || original, iso3, id];
        if (id === "GB") keys.push("UK");
        return {id, label, keys: keys.map(normalize)};
      }).sort((a,b) => a.label.localeCompare(b.label, locale.code()));
      if (!editing) input.value = rows.find(row => row.id === code).label;
    }
    // Closes the country list
    function close() {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      active = -1;
    }
    // Shows the countries that match what was typed
    function show(query) {
      const key = normalize(query);
      matches = rows.filter(row => row.keys.some(k => k.includes(key)));
      active = -1;
      input.removeAttribute("aria-activedescendant");
      const options = matches.map(row => {
        const li = document.createElement("li");
        li.id = "country-option-" + row.id;
        li.dataset.country = row.id;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", "false");
        li.textContent = row.label;
        return li;
      });
      list.replaceChildren(...options);
      list.hidden = !matches.length;
      input.setAttribute("aria-expanded", String(matches.length > 0));
      toggle.setAttribute("aria-expanded", String(matches.length > 0));
      message.textContent = matches.length ? "" : locale.t("No matching countries.");
    }
    // Picks a country from the list
    function select(row) {
      const previous = code;
      editing = false;
      code = row.id;
      input.value = row.label;
      input.setCustomValidity("");
      message.textContent = "";
      close();
      onCommit(code, previous);
    }
    // When the box loses focus it accepts an exact match or asks the user to pick one
    function finish() {
      close();
      if (!editing) return;
      const key = normalize(input.value);
      const row = rows.find(r => r.keys.includes(key));
      if (row) { select(row); return; }
      message.textContent = locale.t("Choose a country from the list.");
      input.setCustomValidity(message.textContent);
    }
    // Moves the keyboard highlight in the country list
    function highlight(index) {
      if (!matches.length) return;
      list.children[active]?.setAttribute("aria-selected", "false");
      active = Math.max(0, Math.min(matches.length - 1, index));
      const next = list.children[active];
      next.setAttribute("aria-selected", "true");
      input.setAttribute("aria-activedescendant", next.id);
      next.scrollIntoView({block: "nearest"});
    }
    loadLabels();
    input.addEventListener("focus", () => input.select());
    input.addEventListener("input", () => {
      editing = true;
      input.setCustomValidity("");
      onEdit();
      show(input.value);
    });
    input.addEventListener("change", () => { if (editing) finish(); });
    input.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (list.hidden) show(editing ? input.value : "");
        highlight(active < 0 ? (event.key === "ArrowDown" ? 0 : matches.length - 1)
          : active + (event.key === "ArrowDown" ? 1 : -1));
      } else if (event.key === "Enter" && (!list.hidden || editing)) {
        event.preventDefault();
        const key = normalize(input.value);
        const row = matches[active] || matches.find(r => r.keys.includes(key)) || matches[0];
        if (row) select(row);
        else finish();
      } else if (event.key === "Escape" && (editing || !list.hidden)) {
        event.preventDefault();
        select(rows.find(row => row.id === code));
      }
    });
    toggle.addEventListener("click", () => {
      input.focus();
      if (list.hidden) show("");
      else close();
    });
    list.addEventListener("mousedown", event => event.preventDefault());
    list.addEventListener("click", event => {
      const option = event.target.closest("[data-country]");
      if (!option) return;
      select(rows.find(row => row.id === option.dataset.country));
      input.focus();
    });
    $("country-picker").addEventListener("focusout", event => {
      if (!$("country-picker").contains(event.relatedTarget)) finish();
    });
    window.addEventListener("alertgap:language", () => {
      loadLabels();
      if (!list.hidden) show(editing ? input.value : "");
    });
    return () => editing ? "" : code;
  }

  // Connects the whole place form with country and state and county and city
  function attach(initialCounties, saved = {}) {
    const locale = window.AlertLocale;
    const initial = codes.has(saved.country) ? saved.country : suggestedCountry();
    const form = $("lookup"), region = $("region"), county = $("county"), city = $("city");
    const regionText = $("region-text"), hint = $("city-hint");
    // Tells the page the place changed
    function emit(type) {
      updateHint();
      form.dispatchEvent(new CustomEvent("alertgap:area-" + type, {bubbles: true}));
    }
    // Canadian provinces and territories
    const canada = () => window.AlertGapCanada?.regions || [];
    let activeCountry = initial, regions = [], countySearch, countiesReady = false;
    let lastCounty = saved.county || "", previousRegion = "", canRestore = true;
    const search = {
      resolve: () => activeCountry === "US" ? countySearch?.resolve() || null : null,
      label: c => countySearch?.label(c) || c.name,
      suggest: () => countySearch?.suggest()
    };
    // Suggests city names for the chosen Canadian province
    function updateCities() {
      const names = canada().find(r => r.code === region.value)?.cities || [];
      $("city-list").replaceChildren(...(activeCountry === "CA" ? names : []).map(name => new Option(name)));
    }
    // The city typed using the listed spelling for Canadian cities
    function cityName() {
      const value = city.value.trim();
      if (activeCountry !== "CA") return value;
      return canada().find(r => r.code === region.value)?.cities.find(name => normalize(name) === normalize(value)) || value;
    }
    // The chosen state or province
    function regionValue() {
      return region.hidden ? regionText.value.trim() : region.value;
    }
    // Fills in the state when a county is picked first
    function fillCountyState(place) {
      if (place && !region.value) {
        region.value = place.fips.slice(0, 2);
        previousRegion = region.value;
      }
    }
    // The most specific place chosen so far
    function broaderPlace() {
      const countyMatch = search.resolve();
      if (countyMatch) return countyMatch.name;
      if (regionValue()) return region.hidden ? regionValue() : region.selectedOptions[0].text;
      return $("country").value.trim();
    }
    // Shows a hint under the city box when it helps
    function updateHint() {
      const place = broaderPlace();
      hint.hidden = !place || Boolean(city.value.trim()) || $("us-fields").hidden;
      hint.textContent = hint.hidden ? "" : locale.t("Leave blank to use {place}.", {place});
    }
    // Shows the right state or province list for the country or a plain text box
    function regionOptions(selected) {
      const isCanada = activeCountry === "CA";
      const hasOptions = isCanada || activeCountry === "US";
      region.hidden = region.disabled = !hasOptions;
      regionText.hidden = regionText.disabled = hasOptions;
      const label = $("region-label");
      label.htmlFor = hasOptions ? region.id : regionText.id;
      label.dataset.i18n = isCanada ? "Province or territory (optional)" :
        (hasOptions ? "State or territory (optional)" : "Region (optional)");
      locale.apply(label);
      if (!hasOptions) {
        regionText.value = selected || "";
        region.replaceChildren();
        previousRegion = regionText.value;
        return;
      }
      const prompt = isCanada ? "All provinces and territories" : "All states and territories";
      const empty = new Option(locale.t(prompt), "");
      empty.dataset.i18n = prompt;
      const options = (isCanada ? canada() : regions).map(r =>
        new Option(isCanada && locale.code() === "fr" ? locale.t(r.name) : r.name, r.code));
      region.replaceChildren(empty, ...options);
      region.value = [...region.options].some(o => o.value === selected) ? selected : "";
      previousRegion = region.value;
    }
    // Shows the fields for the chosen country and its weather agencies
    function showFields(code) {
      const active = codes.has(code);
      const authorityList = $("country-authorities");
      const records = window.AlertGapWmoAuthorities[code] || [];
      authorityList.replaceChildren(...records.map(([id, name]) => {
        const li = document.createElement("li"), link = document.createElement("a");
        const directory = document.createElement("span");
        directory.dataset.i18n = "WMO directory";
        directory.textContent = locale.t("WMO directory");
        link.href = "https://alertingauthority.wmo.int/authorities.php?recId=" + id;
        link.append(name + " · ", directory);
        li.append(link);
        return li;
      }));
      authorityList.hidden = records.length === 0;
      $("us-fields").hidden = !active;
      $("us-fields").disabled = !active;
      $("county-row").hidden = code !== "US";
      county.disabled = code !== "US";
      if (code === "CA") {
        city.setAttribute("list", "city-list");
      } else {
        city.removeAttribute("list");
      }
    }
    const country = countryPicker(initial, () => {
      showFields("");
      emit("input");
    }, (code, previous) => {
      activeCountry = code;
      showFields(code);
      if (code !== previous) {
        canRestore = false;
        county.value = city.value = lastCounty = "";
        regionOptions("");
        search.suggest();
        updateCities();
      }
      emit("change");
    });
    showFields(initial);
    regionOptions(saved.region);
    window.addEventListener("alertgap:language", () => {
      if (activeCountry === "CA") regionOptions(region.value);
      updateHint();
    });
    city.value = saved.city || "";
    updateCities();
    updateHint();
    // Adds the United States counties to the county search once they load
    function setCounties(counties) {
      if (countiesReady || !counties.length) return;
      countiesReady = true;
      const stateNames = new Map();
      for (const c of counties) {
        const code = c.fips.slice(0,2);
        if (stateNames.has(code)) continue;
        stateNames.set(code, {"09":"Connecticut","72":"Puerto Rico"}[code] || c.name.split(", ").pop());
      }
      regions = [...stateNames].map(([code,name]) => ({code,name})).sort((a,b) => a.name.localeCompare(b.name));
      countySearch = window.AlertGapCounties.attach(county, $("county-list"), counties,
        c => c.fips.startsWith(region.value));
      if (activeCountry !== "US") return;
      const place = canRestore && counties.find(c => c.fips === saved.county);
      regionOptions(canRestore && (!place || place.fips.startsWith(saved.region || "")) ? saved.region : region.value);
      if (place && !county.value) {
        county.value = search.label(place);
        // A slow county download can finish between focus and the first keystroke.
        // Select the restored value so typing replaces it instead of appending a second county.
        if (document.activeElement === county) county.select();
      }
      fillCountyState(search.resolve());
      search.suggest();
      updateHint();
    }
    region.addEventListener("change", () => {
      canRestore = false;
      const moved = previousRegion && region.value && previousRegion !== region.value;
      if (activeCountry === "CA" || !search.resolve()) {
        if (moved || county.value) city.value = "";
        county.value = lastCounty = "";
      }
      previousRegion = region.value;
      search.suggest();
      updateCities();
      emit("change");
    });
    regionText.addEventListener("input", () => emit(regionText.value.trim() ? "input" : "change"));
    regionText.addEventListener("change", () => {
      if (previousRegion && regionValue() && previousRegion !== regionValue()) city.value = "";
      previousRegion = regionValue();
      emit("change");
    });
    county.addEventListener("input", () => { canRestore = false; emit(county.value.trim() ? "input" : "change"); });
    county.addEventListener("change", () => {
      const place = search.resolve();
      fillCountyState(place);
      search.suggest();
      if (lastCounty && place && place.fips !== lastCounty) city.value = "";
      lastCounty = place?.fips || "";
      emit("change");
    });
    city.addEventListener("input", () => emit(city.value.trim() ? "input" : "change"));
    city.addEventListener("change", () => {
      const name = cityName();
      if (name) city.value = name;
      emit("change");
    });
    setCounties(initialCounties);
    return {country, region: regionValue, city: cityName, placeName: () => cityName() || broaderPlace(), search, setCounties};
  }
  return {attach};
})();
