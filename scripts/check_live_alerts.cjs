// Run against the local static site with Playwright. All alert fixtures stay inside the test browser.
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

(async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const now = new Date("2026-01-01T00:00:00Z");
    await page.clock.install({time:now});
    const make = (id, extra) => ({id:"urn:test:"+id, event:"Flood Warning", status:"Actual",
      language:"en-US",messageType:"Alert",geocode:{SAME:["015009"]},senderName:"Test agency",
      areaDesc:"East Maui",description:"Fixture description",instruction:"Fixture instruction",
      expires:"2026-01-01T03:00:00Z",...extra});
    const original = make("one");
    const update = make("two",{messageType:"Update",description:"Revised fixture",references:[{identifier:original.id}]});
    let data = [original,make("wrong",{geocode:{SAME:["006085"]}}),make("test",{status:"Test"}),
      make("expired",{expires:"2025-01-01T00:00:00Z"})], offline = false;
    await page.route("https://api.weather.gov/alerts/active**", route => offline ? route.abort()
      : route.fulfill({json:{features:data.map(properties => ({properties}))}}));
    await page.route("https://api.weather.gov/alerts/urn:**", route => offline ? route.abort() : route.fulfill({contentType:"application/cap+xml",
      body:'<alert><identifier>urn:test:one</identifier><info><language>ilo</language><description>Ilocano fixture</description><instruction>Instruction fixture</instruction></info></alert>'}));
    const base = process.env.ALERTGAP_URL || "http://127.0.0.1:8000/";
    // The site root sends first-time visitors to welcome.html; these checks are on the home page.
    await page.goto(new URL("index.html", base).href);
    await page.evaluate(() => {
      localStorage.setItem("alertgap-check-preferences",JSON.stringify({country:"US",county:"15009",language:"Ilocano"}));
      // The site language is its own setting now; choose Ilocano so the Ilocano status text is tested.
      localStorage.setItem("alertgap-interface-language","Ilocano");
    });
    await page.reload();
    const cards = page.locator("#resident-list article");
    const has = value => page.locator("#resident-list").getByText(value,{exact:true}).first().waitFor();
    await has("Ilocano fixture");
    assert.equal(await cards.count(),1);
    await has("Fixture instruction");
    await page.waitForFunction(() => document.querySelector("#resident-status").textContent.includes("Maui"));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    offline = true;
    await page.reload();
    await has("Ilocano fixture");
    await page.waitForFunction(() => document.querySelector("#resident-status").textContent.includes("Saan a maala"));
    offline = false;
    data = [original, update];
    await page.clock.fastForward(61000);
    await has("Revised fixture");
    assert.equal(await cards.count(),1);
    await page.evaluate(() => {
      // Stand-in for an installed on-device language pack.
      Object.defineProperty(window,"Translator",{configurable:true,value:{
        availability:async () => "available",
        create:async () => ({translate:async s => "Translated fixture: "+s,destroy(){}})
      }});
      AlertLocale.setLanguage("French");
    });
    await has("Translated fixture: Revised fixture");
    await has("Revised fixture");
    await page.evaluate(() => AlertLocale.setLanguage("Ilocano"));
    offline = true;
    await page.reload();
    await has("Revised fixture");
    await page.waitForFunction(() => document.querySelector("#resident-status").textContent.includes("Saan a maala"));
    offline = false;
    data = [original,update,make("cancel",{messageType:"Cancel",references:[{identifier:update.id}]})];
    await page.clock.fastForward(61000);
    await page.waitForFunction(() => !document.querySelector("#resident-list article"));
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("alertgap-last-local-alerts-v1")).alerts.length),0);
    data = [make("expiring",{expires:"2026-01-01T00:03:00Z"})];
    await page.clock.fastForward(31000);
    await page.locator("#refresh-live").click();
    await has("Fixture description");
    offline = true;
    await page.clock.fastForward(61000);
    await page.waitForFunction(() => !document.querySelector("#resident-list article"));
    await page.evaluate(() => {
      localStorage.setItem("alertgap-check-preferences",JSON.stringify({country:"CA",language:"English"}));
      localStorage.setItem("alertgap-interface-language","English");
    });
    await page.reload();
    await page.getByText("Live weather coverage is currently US only.").waitFor();
    assert.equal(await cards.count(),0);
    // A newer international choice must hide any old US saved-place banner.
    await page.evaluate(() => localStorage.setItem("alertgap-my-place",JSON.stringify({fips:"06085",name:"Santa Clara County, California",lang:"Spanish"})));
    await page.reload();
    assert.equal(await page.locator("#my-place").isVisible(),false);
    const requested = [];
    page.on("request",r => requested.push(r.url()));
    const search = page.locator("#town-or-zip");
    await page.locator("#lookup-place summary").click();
    assert.ok(!requested.some(url => url.includes("town-counties.json") || url.includes("zip-counties.json")));
    await search.fill("Springfield");
    await page.locator("#find-counties").click();
    await page.locator("#place-matches button").first().waitFor();
    assert.ok(await page.locator("#place-matches button").count() > 1);
    assert.equal(await page.locator("#search").inputValue(),"");
    await search.fill("96793");
    await page.locator("#find-counties").click();
    await page.locator("#place-matches").getByRole("button",{name:"Maui County, Hawaii",exact:true}).click();
    await page.locator("#save-lang").fill("Spanish");
    await page.locator("#save-place button").click();
    await page.locator("#map path.county").first().waitFor({state:"visible"});
    assert.equal((await page.locator("#map path.county").count()),3222);
    await page.waitForFunction(() => document.querySelector("#my-place").textContent.includes("Maui"));
    assert.ok((await page.locator("#details a[href^='practice.html']").first().getAttribute("href")).includes("lang=Spanish"));
    await page.locator("#forget-place").click();
    assert.equal(await page.locator("#my-place").isVisible(),false);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("alertgap-check-preferences")).county),"");
    assert.deepEqual(errors,[]);
    console.log("Passed saved county, agency translation, original, update, cancellation, expiry, offline reload, coverage and phone layout.");
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode=1;});
