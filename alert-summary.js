window.AlertGapSummary = (() => {
  const headings = {
    What: ["what", "hazard", "qué", "que", "peligro", "quoi", "danger", "ماذا", "الخطر", "ania"],
    Where: ["where", "dónde", "donde", "où", "أين", "المكان", "sadino", "ayanna"],
    When: ["when", "cuándo", "cuando", "quand", "متى", "الوقت", "kaano"],
    Impacts: ["impacts", "impact", "impactos", "impacto", "conséquences", "الآثار", "التأثيرات", "dagiti epekto", "epekto"],
    "Additional details": ["additional details", "detalles adicionales", "détails supplémentaires", "تفاصيل إضافية", "dagiti kanayonan a detalye"],
    "What to do": ["what to do", "precautionary/preparedness actions", "qué hacer", "que faire", "ماذا تفعل", "ania ti aramiden"]
  };
  const labels = new Map(Object.entries(headings).flatMap(([label, names]) => names.map(name => [name, label])));
  const compact = value => typeof value === "string" ? value.replace(/\s+/gu, " ").trim() : "";
  const bulletMarker = /^[ \t]*[*•-][ \t]+/u;
  const headingSyntax = /^([\p{L}\p{M}][\p{L}\p{M} /-]{0,45}?)[ \t]*[?؟]?[ \t]*(?:\.{2,}|…+|[:：])[ \t]*(.*)$/u;

  function heading(line) {
    const match = line.trim().replace(bulletMarker, "").match(headingSyntax);
    if (!match) return null;
    const label = labels.get(compact(match[1]).toLowerCase());
    return label ? {label, text: match[2]} : null;
  }

  function sections(value) {
    const result = [];
    if (typeof value !== "string") return result;
    let current;
    for (const raw of value.split(/\r\n?|\n/u)) {
      const line = raw.trim();
      if (!line) { if (current?.text) current = null; continue; }
      const titled = heading(line);
      if (!current || titled || bulletMarker.test(line)) {
        current = titled || {label: null, text: line.replace(bulletMarker, "")};
        result.push(current);
      } else {
        current.text += " " + line;
      }
    }
    return result.map(part => ({label: part.label, text: compact(part.text)}));
  }

  function bullets(sourceRecord, wording, lang, aligned = false) {
    if (!wording) return [];
    const rows = [];
    const seen = new Set();
    function add(label, value, displayLabel) {
      let text = compact(value || "");
      if (label === "When" && /^en(?:-|$)/i.test(lang) && typeof wording.event === "string") {
        text = text.replace(/(^|[.!?]\s+)For the (first|second|third) ([^,.]+), from /gi,
          (original, start, order, event) => event.toLowerCase() === wording.event.toLowerCase()
            ? start + order[0].toUpperCase() + order.slice(1) + " period: from " : original);
      }
      if (!text || seen.has(text)) return;
      seen.add(text);
      rows.push(displayLabel ? {label, text, displayLabel} : {label, text});
    }

    const parts = sections(wording.description);
    // Only the app's machine translator preserves the order of source paragraphs by contract.
    // An agency can translate, combine or reorder its sections independently.
    if (aligned) {
      const source = sections(sourceRecord?.description);
      if (source.length === parts.length && parts.every((part, i) => !part.label || part.label === source[i].label)) {
        parts.forEach((part, i) => {
          if (part.label || !source[i].label) return;
          part.label = source[i].label;
          const translatedHeading = part.text.match(headingSyntax);
          if (translatedHeading?.[2] && !translatedHeading[2].startsWith("//")) {
            part.displayLabel = translatedHeading[1];
            part.text = translatedHeading[2];
          }
        });
      }
    }

    if (parts.some(part => part.label)) {
      for (const part of parts) add(part.label || "Additional details", part.text, part.displayLabel);
    } else {
      // Headlines often give only the issuance time; keep a complete paragraph about the hazard.
      const headline = compact(wording.headline || "");
      if (headline && headline !== compact(wording.event || "")) add("What", headline);
      if (parts.length) add("Additional details", parts[0].text);
    }
    if (!rows.some(row => row.label === "Where")) add("Where", wording.areaDesc);
    const firstAction = sections(wording.instruction).find(part => part.text);
    if (firstAction) add("What to do", firstAction.text);
    return rows;
  }

  return {bullets};
})();
