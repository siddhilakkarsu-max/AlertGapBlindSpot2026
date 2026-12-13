const assert = require("node:assert/strict");
const test = require("node:test");
const {readFileSync} = require("node:fs");
const {join} = require("node:path");
const {runInNewContext} = require("node:vm");

const browser = {window:{}};
runInNewContext(readFileSync(join(__dirname, "../alert-groups.js"), "utf8"), browser);
const {group} = browser.window.AlertGapGroups;
const stem = "urn:oid:2.49.0.1.840.0.6b14aa4ac68b3a4987f449846991c4c479f726af.001";

function advisory(day) {
  return {
    id: stem + "." + (day - 11), "@id": "https://api.weather.gov/alerts/" + stem + "." + (day - 11),
    sent: "2026-12-12T17:05:00-08:00", status: "Actual", messageType: "Update",
    sender: "w-nws.webmaster@noaa.gov", senderName: "NWS San Francisco CA",
    event: "Cold Weather Advisory", severity:"Minor", areaDesc:"Santa Clara Valley",
    geocode:{SAME:["006085"], UGC:["CAZ513"]}, geometry:null,
    onset: `2026-12-${day}T23:00:00-08:00`, ends: `2026-12-${day + 1}T09:00:00-08:00`,
    headline: `Cold Weather Advisory issued December 12 at 5:05PM PST until December ${day + 1} at 9:00AM PST by NWS San Francisco CA`,
    description: "* WHAT...Much colder conditions are expected on both nights.",
    instruction: "Dress in layers if outdoors.",
    parameters:{WMOidentifier:["WWUS76 KMTR 130105"], AWIPSidentifier:["NPWMTR"],
      VTEC:[`/O.CON.KMTR.CW.Y.00${day + 5}.2612${day + 1}T0700Z-2612${day + 1}T1700Z/`],
      eventEndingTime:[`2026-12-${day + 1}T09:00:00-08:00`]}
  };
}

test("two warning windows share a summary and retain every original record", () => {
  const first = advisory(12), second = advisory(13), unrelated = {...first, event:"Flood"};
  const result = group([first, unrelated, second]);
  assert.equal(result.length, 2);
  assert.equal(result[0].length, 2);
  assert.equal(result[0][0], first);
  assert.equal(result[0][1], second);
  assert.equal(result[1][0], unrelated);
  assert.notEqual(first.ends, second.ends);
});

test("an independent bulletin or a change to material warning text, timing of issuance, or coverage stays separate", () => {
  const first = advisory(12), second = advisory(13);
  for (const patch of [
    {id: second.id.replace(".001.", ".002.")}, {sent:"2026-12-12T17:15:00-08:00"},
    {geocode:{SAME:["006085"], UGC:["CAZ512"]}}, {areaDesc:"Different valley"},
    {geometry:{type:"Point", coordinates:[-121,37]}}, {geometry:undefined},
    {severity:"Severe"}, {sender:"another agency"}, {language:"es"},
    {headline:second.headline + " — Evacuate now"}, {instruction:"Stay indoors."},
    {description:"Temperatures could drop below freezing."},
    {parameters:{...second.parameters, WMOidentifier:["WWUS76 KMTR 130200"]}},
    {parameters:{...second.parameters, VTEC:[second.parameters.VTEC[0].replace(".CON.", ".NEW.")]}},
    {parameters:{...second.parameters, VTEC:[]}}, {onset:"unknown"},
    {agencyVariants:[{language:"es", instruction:"Quédese en casa."}]}
  ]) {
    assert.equal(group([first, {...second, ...patch}]).length, 2, JSON.stringify(patch));
  }
});

test("generic, incomplete, or foreign IDs do not group solely on shared text", () => {
  assert.equal(group([]).length, 0);
  assert.equal(group([{},{}]).length, 2);
  assert.equal(group([advisory(12), {...advisory(13),id:"other-office.001.2"}]).length, 2);
});
