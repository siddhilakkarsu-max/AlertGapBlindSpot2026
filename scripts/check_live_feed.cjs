const assert = require("node:assert/strict");
const {test} = require("node:test");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const script = fs.readFileSync(path.join(__dirname, "../live-feed.js"), "utf8");

function load(fetch) {
  const context = {window:{},fetch,URL,AbortController,setTimeout,clearTimeout};
  vm.runInNewContext(script, context);
  return context.window.AlertGapLive;
}

const county = "06085";
const base = {event:"Cold Weather Advisory",status:"Actual",messageType:"Alert",
  sender:"NWS",senderName:"NWS San Francisco",areaDesc:"Santa Clara Valley",language:"en-US",
  sent:"2099-12-12T17:05:00-08:00",onset:"2099-12-12T23:00:00-08:00",
  ends:"2099-12-13T09:00:00-08:00",expires:"2099-12-13T09:00:00-08:00",
  description:"Cold conditions are expected.",instruction:"Check local warming centers.",
  parameters:{VTEC:["/O.CON.KMTR.CW.Y.0017.991213T0700Z-991213T1700Z/"]},
  geocode:{SAME:["006085","006085"],UGC:["CAZ513"]}};
const feature = (id, extra={}) => ({id:"https://api.weather.gov/alerts/urn:test:"+id,
  geometry:null,properties:{...base,id:"urn:test:"+id,...extra}});
async function index(features) {
  return load(async () => ({ok:true,json:async () => ({features})})).snapshot("CA");
}

test("repeated pages and exact copies of a bulletin yield one entry per county",async () => {
  const one = feature("a"), copy = feature("b");
  copy.properties = Object.fromEntries(Object.entries(copy.properties).reverse());
  const countyAlerts = (await index([one,one,copy])).get(county);
  assert.equal(countyAlerts.length,1);
  assert.equal(countyAlerts[0].id,"urn:test:a");
});
test("separate overnight advisories and distinct zone instructions stay separate",async () => {
  const one = feature("a");
  const two = feature("b",{onset:"2099-12-13T23:00:00-08:00",ends:"2099-12-14T09:00:00-08:00",
    expires:"2099-12-14T09:00:00-08:00",parameters:{VTEC:["/O.CON.KMTR.CW.Y.0018.991214T0700Z-991214T1700Z/"]}});
  const otherZone = feature("c",{geocode:{SAME:["006085"],UGC:["CAZ514"]},instruction:"Separate instruction."});
  const otherEvent = feature("d",{parameters:{VTEC:["/O.CON.KMTR.CW.Y.0019.991213T0700Z-991213T1700Z/"]}});
  assert.equal((await index([one,two,otherZone,otherEvent])).get(county).length,4);
});
test("agency languages share a card without crossing alert areas",async () => {
  const translated = feature("a",{language:"fr",event:"Avis de froid",description:"Texte en français."});
  const outside = feature("a",{language:"es",geocode:{SAME:["006075"],UGC:["CAZ505"]}});
  const result = await index([feature("a"),translated,translated,outside]);
  const cards = result.get(county);
  assert.equal(cards.length,1);
  assert.equal(cards[0].agencyVariants.length,1);
  assert.equal(cards[0].agencyVariants[0].language,"fr");
  assert.equal(cards[0].agencyVariants[0].description,"Texte en français.");
  assert.equal(result.get("06075")[0].language,"es");
});
test("a top-level GeoJSON identifier participates in updates and cancellation",async () => {
  const first = feature("a"); delete first.properties.id;
  const update = feature("b",{messageType:"Update",references:[{"@id":first.id}]});
  const cancel = feature("c",{messageType:"Cancel",references:[{identifier:update.properties.id}]});
  assert.equal((await index([first])).get(county)[0].id,"urn:test:a");
  assert.equal((await index([first,update])).get(county)[0].id,"urn:test:b");
  assert.equal((await index([first,update,cancel])).has(county),false);
});
test("obsolete requests can stop before a response arrives",async () => {
  const caller = new AbortController();
  const feed = load((url,options) => new Promise((resolve,reject) => {
    options.signal.addEventListener("abort",() => reject(new Error("aborted")),{once:true});
  }));
  const pending = feed.read("https://api.weather.gov/alerts/test","application/cap+xml","text",5000,caller.signal);
  caller.abort();
  await assert.rejects(pending,/aborted/);
});
