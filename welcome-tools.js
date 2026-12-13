// Loads the international list only when someone opens it
(() => {
  const disclosure = document.getElementById("country-demos");
  const select = document.getElementById("demo-country");
  const error = document.getElementById("country-load-error");
  let loading = false;
  // Fills the country list
  function showCountries() {
    const countries = window.AlertGapCountryList;
    if (!countries) return;
    const selected = select.value;
    const lang = document.documentElement.lang;
    const names = typeof Intl.DisplayNames === "function" ? new Intl.DisplayNames([lang], {type:"region"}) : null;
    const options = countries.filter(([code]) => code !== "US").map(([code, , name]) => {
      const local = names?.of(code);
      return new Option(local && local !== code ? local : name, code);
    }).sort((a, b) => a.text.localeCompare(b.text, lang));
    select.replaceChildren(select.options[0], ...options);
    select.value = selected;
  }
  disclosure.addEventListener("toggle", () => {
    if (!disclosure.open || loading || window.AlertGapCountryList) return;
    loading = true;
    error.hidden = true;
    const script = document.createElement("script");
    script.src = "country-list.js";
    script.onload = () => {
      loading = false;
      showCountries();
    };
    script.onerror = () => {
      loading = false;
      error.hidden = false;
      script.remove();
    };
    document.head.append(script);
  });
  window.addEventListener("alertgap:language", showCountries);
})();

// Loads the national numbers only when someone asks for them
(() => {
  const details = document.getElementById("national-gap");
  const result = document.getElementById("national-estimate");
  let counts, loading = false, failed = false;
  // Shows the national numbers or an error
  function render() {
    if (failed) {
      result.textContent = AlertLocale.t("Couldn’t load the estimates. Reopen this section to try again.");
    } else if (counts) {
      const format = new Intl.NumberFormat(AlertLocale.code(), {maximumFractionDigits: 0});
      // Rounds to the nearest thousand
      const rounded = n => format.format(Math.round(n / 1000) * 1000);
      result.textContent = AlertLocale.t("About {total} U.S. residents speak limited English and use a language outside the planned templates. About {high} of them live in counties FEMA rates at relatively high or very high disaster risk.", {
        total: rounded(counts.documented), high: rounded(counts.highRisk)
      });
    }
  }
  details.addEventListener("toggle", async () => {
    if (!details.open || loading || counts) return;
    loading = true;
    failed = false;
    result.textContent = "";
    try {
      const response = await fetch("data/national-counts.json");
      if (!response.ok) throw Error();
      counts = await response.json();
    } catch {
      failed = true;
    } finally {
      loading = false;
      render();
    }
  });
  window.addEventListener("alertgap:language", render);
  window.addEventListener("alertgap:copy", render);
})();
