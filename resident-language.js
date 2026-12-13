// A searchable alert-language list. People can also enter a language outside the list.
window.ResidentLanguagePicker = (() => {
  const languages = [
    ["English"], ["Spanish", "Español"], ["Ilocano", "Ilokano"], ["French", "Français"],
    ["Arabic", "العربية"], ["Chinese (Simplified)", "简体中文"], ["Chinese (Traditional)", "繁體中文"],
    ["German", "Deutsch"], ["Haitian Creole", "Kreyòl ayisyen"], ["Hawaiian", "ʻŌlelo Hawaiʻi"],
    ["Hindi", "हिन्दी"], ["Hmong"], ["Italian", "Italiano"], ["Japanese", "日本語"],
    ["Korean", "한국어"], ["Marshallese", "Kajin M̧ajeļ"], ["Navajo", "Diné bizaad"],
    ["Portuguese", "Português"], ["Russian", "Русский"], ["Samoan", "Gagana Samoa"],
    ["Somali", "Soomaali"], ["Tagalog"], ["Vietnamese", "Tiếng Việt"]
  ];
  const fold = s => s.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const canonical = value => languages.find(names => names.some(name => fold(name) === fold(value)))?.[0] || value.trim();

  function attach(onSelect) {
    const input = document.getElementById("save-lang");
    const toggle = document.getElementById("toggle-languages");
    const list = document.getElementById("warning-languages");
    const field = input.closest(".resident-language");
    let county, committed = "", active = -1;

    function close() {
      list.hidden = true;
      input.setAttribute("aria-expanded", "false");
      toggle.setAttribute("aria-expanded", "false");
      input.removeAttribute("aria-activedescendant");
      active = -1;
    }
    function highlight(index) {
      const options = list.children;
      if (active >= 0 && options[active]) options[active].setAttribute("aria-selected", "false");
      active = index;
      if (active < 0) { input.removeAttribute("aria-activedescendant"); return; }
      const option = options[active];
      option.setAttribute("aria-selected", "true");
      input.setAttribute("aria-activedescendant", option.id);
      // Scroll only the list, so opening it never moves the whole page.
      const row = option.getBoundingClientRect(), box = list.getBoundingClientRect();
      if (row.bottom > box.bottom) list.scrollTop += row.bottom - box.bottom;
      if (row.top < box.top) list.scrollTop += row.top - box.top;
    }
    function open(query = "") {
      const search = fold(query);
      const matches = languages.filter(names => names.some(name => fold(name).includes(search))).map(names => names[0]);
      if (search && !matches.includes(canonical(query))) matches.push(query.trim());
      if (!search && committed && !matches.includes(committed)) matches.unshift(committed);
      active = -1;
      list.replaceChildren(...matches.map((name, index) => {
        const option = document.createElement("li");
        option.id = "alert-language-option-" + index;
        option.setAttribute("role", "option");
        option.setAttribute("aria-selected", "false");
        option.dir = "auto";
        option.textContent = name;
        return option;
      }));
      input.removeAttribute("aria-activedescendant");
      list.hidden = false;
      input.setAttribute("aria-expanded", "true");
      toggle.setAttribute("aria-expanded", "true");
      list.scrollTop = 0;
    }
    function commit(value) {
      const name = canonical(value) || committed;
      input.value = name;
      close();
      if (name && name !== committed) {
        committed = name;
        onSelect(name);
      }
    }
    input.addEventListener("click", () => { if (list.hidden) open(input.value === committed ? "" : input.value); });
    input.addEventListener("input", () => open(input.value));
    toggle.addEventListener("click", () => {
      input.focus();
      if (list.hidden) { open(); input.select(); } else close();
    });
    list.addEventListener("mousedown", event => event.preventDefault());
    list.addEventListener("click", event => {
      const option = event.target.closest('[role="option"]');
      if (option) { input.focus(); commit(option.textContent); }
    });
    input.addEventListener("keydown", event => {
      if (event.isComposing) return;
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        if (list.hidden) open(input.value === committed ? "" : input.value);
        const last = list.children.length - 1;
        highlight(event.key === "ArrowDown" ? Math.min(active + 1, last) : (active < 0 ? last : Math.max(0, active - 1)));
      } else if (event.key === "Enter" || event.key === "Tab") {
        if (event.key === "Enter") event.preventDefault();
        commit(active >= 0 ? list.children[active].textContent : input.value);
      } else if (event.key === "Escape") {
        event.preventDefault();
        input.value = committed;
        close();
      }
    });
    field.addEventListener("focusout", event => {
      if (!field.contains(event.relatedTarget)) commit(input.value);
    });
    document.addEventListener("pointerdown", event => {
      if (!list.hidden && !field.contains(event.target)) commit(input.value);
    });
    return {
      setValue(language, area) {
        const name = language || "English";
        if (committed !== name || county !== area) {
          committed = name;
          county = area;
          input.value = name;
          close();
        }
      }
    };
  }
  return {attach};
})();
