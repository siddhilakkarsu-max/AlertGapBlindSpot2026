// Load the international directory only when someone opens it.
(() => {
  const disclosure = document.getElementById("country-demos");
  const select = document.getElementById("demo-country");
  const error = document.getElementById("country-load-error");
  let loading = false;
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
