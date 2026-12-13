const assert = require("node:assert/strict");
const {test} = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const {runInNewContext} = require("node:vm");
const context = {window:{}};
runInNewContext(fs.readFileSync(path.join(__dirname, "../alert-summary.js"), "utf8"), context);
const {bullets} = context.window.AlertGapSummary;

test("advisory bullets retain two time windows, temperature ranges, warnings and exceptions", () => {
  const wording = {
    event:"Cold Weather Advisory", areaDesc:"All forecast zones of the Bay Area",
    description:"* WHAT...Saturday night, upper 20s to mid 30s.\nSunday night, low to mid 30s in urban areas.\n\n" +
      "* WHERE...Interior valleys, except the northern coast.\n* WHEN...For the first Cold Weather Advisory, from 11 PM Saturday to 9 AM Sunday. " +
      "For the second Cold Weather Advisory, from 11 PM Sunday to 9 AM Monday.\n\n" +
      "* IMPACTS...Prolonged exposure can cause hypothermia.\n\n* ADDITIONAL DETAILS...Cold continues into Monday morning.",
    instruction:"Check portable heaters. Do not use generators indoors.\r\n\r\nCheck local warming centers."
  };
  const rows = Array.from(bullets(wording, wording, "en-US"));
  assert.deepEqual(rows.map(row => row.label), ["What", "Where", "When", "Impacts", "Additional details", "What to do"]);
  assert.match(rows[0].text, /upper 20s to mid 30s\. Sunday night, low to mid 30s in urban areas/);
  assert.equal(rows[1].text,"Interior valleys, except the northern coast.");
  assert.equal(rows[2].text,"First period: from 11 PM Saturday to 9 AM Sunday. Second period: from 11 PM Sunday to 9 AM Monday.");
  assert.equal(rows[5].text,"Check portable heaters. Do not use generators indoors.");
  assert.match(wording.instruction, /Check local warming centers\./);
  assert.match(wording.description, /\* WHEN\.\.\.For the first Cold Weather Advisory/);
});

const en = {description:"* WHAT...Freezing temperatures.\n\n* WHERE...Inland valleys.\n\n* WHEN...After sunset."};

test("the agency's own titles determine meaning even when sections are reordered", () => {
  const es = {description:"DÓNDE: Valles interiores.\nQUÉ… Temperaturas bajo cero.\nCUÁNDO... Después de la puesta del sol."};
  const rows = Array.from(bullets(en, es, "es"));
  assert.deepEqual(rows.map(row => row.label), ["Where", "What", "When"]);
  assert.equal(rows[0].text, "Valles interiores.");
  assert.equal(rows[1].text, "Temperaturas bajo cero.");
});

test("aligned machine wording can omit all three headings", () => {
  const fr = {description:"Températures glaciales.\n\nVallées intérieures.\n\nAprès le coucher du soleil."};
  const rows = Array.from(bullets(en, fr, "fr", true));
  assert.deepEqual(rows.map(row => row.label), ["What", "Where", "When"]);
  assert.equal(rows[2].text, "Après le coucher du soleil.");
  assert.equal(rows.some(row => row.text.includes("sunset")), false);
});

test("a translated section heading appears once and keeps its language", () => {
  const de = {description:"* WAS… Frost erwartet.\n\n* WO… In den Tälern.\n\n* WANN… Nach Sonnenuntergang."};
  const rows = Array.from(bullets(en, de, "de", true));
  assert.deepEqual(rows.map(row => row.label), ["What", "Where", "When"]);
  assert.equal(rows[2].displayLabel, "WANN");
  assert.equal(rows[2].text, "Nach Sonnenuntergang.");
});

test("unstructured agency wording or a translation with a changed layout cannot inherit source labels or English text", () => {
  const ar = {headline:"تنبيه الصقيع", description:"بعد غروب الشمس.\n\nفي الوديان.", areaDesc:"الساحل"};
  for (const aligned of [false, true]) {
    const rows = Array.from(bullets(en, ar, "ar", aligned));
    assert.deepEqual(rows.map(row => row.label), ["What", "Additional details", "Where"]);
    assert.equal(rows[0].text, ar.headline);
    assert.equal(rows[1].text, "بعد غروب الشمس.");
    assert.equal(rows[2].text, ar.areaDesc);
  }
  assert.equal(bullets(en, {}, "ar").length,0);
  assert.equal(bullets(en, null, "ar").length,0);
});

test("prose, time stamps and quoted URLs cannot become section titles", () => {
  const plain = {description:"Where rivers meet, stay alert.\nRoad closures: in effect at 12:30. See https://example.test."};
  const rows = Array.from(bullets(plain, plain, "en"));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].label, "Additional details");
  assert.equal(rows[0].text, "Where rivers meet, stay alert. Road closures: in effect at 12:30. See https://example.test.");
});
