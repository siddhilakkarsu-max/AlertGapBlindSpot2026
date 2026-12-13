// Browser test for live alerts with fake alerts that stay inside the test browser
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

// Walks through the live alerts page as a resident picking a county
async function checkResidentJourney(browser, base) {
  const page = await browser.newPage({viewport:{width:320,height:750}});
  try {
    const adams = "Adams County, Illinois", accomack = "Accomack County, Virginia";
    let release;
    const delayed = new Promise(resolve => {release = resolve;});
    let available = true;
    const areasRequested = [];
    await page.route("https://api.weather.gov/alerts/active**", async route => {
      areasRequested.push(new URL(route.request().url()).searchParams.get("area"));
      await delayed;
      if (!available) return route.abort();
      return route.fulfill({json:{features:[{properties:{
        id:"urn:test:adams", status:"Actual", messageType:"Alert", event:"Flood Warning",
        areaDesc:adams, language:"en", senderName:"Test agency", geocode:{SAME:["017001"]},
        description:"Adams fixture description", instruction:"Adams fixture instruction",
        expires:new Date(Date.now() + 3600000).toISOString()
      }}]}});
    });
    // Picks a county by name
    const choose = async name => {
      await page.locator("#search").fill(name.split(",")[0]);
      await page.locator("#county-matches").getByRole("button",{name,exact:true}).click();
    };
    const status = page.locator("#resident-status");
    await page.goto(base);
    await page.getByRole("main").getByRole("link",{name:"View local alerts",exact:true}).click();
    await page.waitForURL(url => url.pathname.endsWith("/alerts.html"));
    await page.locator("#resident-heading").waitFor();
    assert.equal(await page.locator("main #map").count(),0);
    assert.deepEqual(areasRequested,[]);
    await choose(adams);
    await status.filter({hasText:/checking|loading/i}).waitFor();
    release();
    await page.locator("#resident-list article").getByText("Adams fixture instruction",{exact:true}).waitFor();
    assert.match(await status.innerText(), /Adams/);
    await page.locator("#change-area").click();
    await choose(accomack);
    await status.filter({hasText:/no active/i}).waitFor();
    assert.match(await page.locator("#current-area").innerText(),/Accomack/);
    assert.equal(await page.locator("#resident-list article").count(),0);
    await page.reload();
    await status.filter({hasText:/no active/i}).waitFor();
    assert.ok(areasRequested.includes("IL") && areasRequested.includes("VA"));
    assert.ok(areasRequested.every(area => area === "IL" || area === "VA"));
    assert.match(await page.locator("#current-area").innerText(),/Accomack/);
    available = false;
    await page.locator("#refresh-live").click();
    await status.filter({hasText:/unavailable|unknown|could not|couldn.t/i}).waitFor();
    assert.doesNotMatch(await status.innerText(),/no active/i);

    await page.locator("html").evaluate(el => { el.style.fontSize = "200%"; });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),true);
    await page.locator("header nav a[href='map.html']").click();
    assert.equal(await page.locator("#details a[href^='check.html']:visible").count(),0);
    await choose(adams);
    await page.locator("#county-live-link").waitFor();
    assert.equal(await page.locator("#details a[href^='check.html']:visible").count(),1);
    assert.equal(new URL(await page.locator("#county-check-link").getAttribute("href"),base).searchParams.get("county"),"17001");
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("alertgap-check-preferences")).county),"51001");
    available = true;
    await page.locator("html").evaluate(el => { el.style.fontSize = "200%"; });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),true);
    await page.locator("#county-live-link").click();
    await page.locator("#resident-list article").getByText("Adams fixture instruction",{exact:true}).waitFor();
    assert.match(await page.locator("#current-area").innerText(),/Adams/);
    // Loads the offline copy and then reopens the main page and follows its main button while
    // offline
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller);
    available = false;
    await page.context().setOffline(true);
    await page.goto(base);
    await page.getByRole("main").getByRole("link",{name:"View local alerts",exact:true}).click();
    await status.filter({hasText:/unavailable|unknown/i}).waitFor();
    assert.match(await page.locator("#current-area").innerText(),/Adams/);
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const now = new Date("2026-01-01T00:00:00Z");
    await page.clock.install({time:now});
    // Makes a fake alert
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
    await page.goto(base);
    await page.evaluate(() => {
      localStorage.setItem("alertgap-check-preferences",JSON.stringify({country:"US",county:"15009",language:"Ilocano"}));
      // The site language is its own setting so pick Ilocano to test the Ilocano text
      localStorage.setItem("alertgap-interface-language","Ilocano");
    });
    // The main page is also where a returning resident starts
    await page.goto(base);
    await page.locator("main a.primary-action[href='alerts.html']").click();
    const cards = page.locator("#resident-list article");
    // True when a value shows in the warning list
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
      // Stands in for a language pack installed on the device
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
    // A newer choice outside the United States must hide the old saved place banner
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
    await page.locator("#save-lang").press("Tab");
    await page.waitForFunction(() => JSON.parse(localStorage.getItem("alertgap-check-preferences")).language === "Spanish");
    assert.match(await page.locator("#current-area").innerText(),/Maui/);
    await page.goto(new URL("map.html?county=15009",base).href);
    await page.locator("#map path.county").first().waitFor({state:"visible"});
    assert.equal((await page.locator("#map path.county").count()),3222);
    await page.locator("header nav a[href='practice.html']").click();
    await page.locator("#place").waitFor();
    await page.waitForFunction(() => document.getElementById("place")?.value.includes("Maui") &&
      document.getElementById("lang")?.value === "Spanish");
    await page.goto(new URL("map.html?county=15009",base).href);
    await page.locator("#county-live-link").click();
    assert.equal(await page.locator("#save-lang").inputValue(),"Spanish");
    await page.locator("#forget-place").click();
    await page.locator("#search").waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("alertgap-check-preferences")).county),"");
    assert.deepEqual(errors,[]);
    await checkResidentJourney(browser, base);
    console.log("Passed Adams and Accomack county selection, active/empty/unavailable states, map handoff, 200% text, saved settings, agency translation, update, cancellation, expiry and offline reload.");
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode=1;});
