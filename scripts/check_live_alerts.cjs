// Browser test for live alerts with fake alerts that stay inside the test browser
const assert = require("node:assert/strict");
const { chromium } = require("playwright");

async function isolateTranslation(context) {
  await context.route("https://api.mymemory.translated.net/**", route => route.fulfill({status:503, body:"Test service unavailable"}));
  await context.addInitScript(() => {
    Object.defineProperty(window,"Translator",{configurable:true,value:{
      availability:async ({targetLanguage}) => targetLanguage === "es" ? "available" : "unavailable",
      create:async ({targetLanguage}) => {
        if (targetLanguage !== "es") throw new Error("Fixture language pack unavailable");
        return {translate:async value => "ES fixture: " + value, destroy(){}};
      }
    }});
  });
}

async function checkConcurrentAreas(browser, base) {
  const context = await browser.newContext({serviceWorkers:"block"});
  try {
    await isolateTranslation(context);
    await context.route("https://api.weather.gov/**",route => route.fulfill({json:{features:[]}}));
    const first = await context.newPage(), second = await context.newPage();
    const url = new URL("alerts.html",base).href;
    await Promise.all([first.goto(url),second.goto(url)]);
    async function choose(page, fips) {
      await page.locator("#search").fill(fips);
      await page.locator("#county-matches button").first().click();
    }
    await Promise.all([choose(first,"17001"),choose(second,"51001")]);
    await Promise.all([first.locator("#save-area").click(),second.locator("#save-area").click()]);
    for (const page of [first,second]) {
      await page.waitForFunction(() => document.querySelectorAll("#saved-area-list button").length === 2);
    }
    assert.match(await first.locator("#current-area").innerText(),/Adams/);
    assert.match(await second.locator("#current-area").innerText(),/Accomack/);
    await first.locator("#add-area").click();
    assert.equal(await first.locator("#place-memory").isVisible(),false);
    assert.equal(await first.locator("#result").isVisible(),false);
    await first.locator("#cancel-area").click();
    assert.match(await first.locator("#current-area").innerText(),/Adams/);
    await first.locator("#save-lang").fill("Hmong");
    await first.locator("#save-lang").press("Enter");
    await second.locator("#save-lang").fill("Arabic");
    await second.locator("#save-lang").press("Enter");
    await second.locator("#save-area").click();
    await first.locator('[data-county="51001"]').filter({hasText:"Arabic"}).waitFor();
    assert.equal(await first.locator("#save-lang").inputValue(),"Hmong","A save in another tab preserves the current language draft.");
    assert.equal(await first.locator("#site-language").inputValue(),"Hmong");
    await first.locator("#save-area").click();
    await second.locator('[data-county="17001"]').filter({hasText:"Hmong"}).waitFor();
  } finally { await context.close(); }
}

// Walks through the live alerts page as a resident picking a county
async function checkResidentJourney(browser, base) {
  const page = await browser.newPage({viewport:{width:320,height:750}});
  try {
    await isolateTranslation(page.context());
    const adams = "Adams County, Illinois", accomack = "Accomack County, Virginia";
    let release;
    const delayed = new Promise(resolve => {release = resolve;});
    let available = true;
    const areasRequested = [];
    await page.route("https://api.weather.gov/alerts/urn:**", route => route.fulfill({
      contentType:"application/cap+xml", body:"<alert><info><language>en-US</language></info></alert>"
    }));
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
    const language = page.locator("#save-lang");
    const options = page.locator("#warning-languages");
    const saved = page.locator("#saved-area-list");
    const savedAdams = saved.locator('button[data-county="17001"]');
    const savedAccomack = saved.locator('button[data-county="51001"]');
    await page.goto(base);
    await page.waitForURL(url => url.pathname.endsWith("/alerts.html"));
    await page.locator("#resident-heading").waitFor();
    assert.equal(await page.locator("main #map").count(),0);
    assert.deepEqual(areasRequested,[]);
    await choose(adams);
    await status.filter({hasText:/checking|loading/i}).waitFor();
    await language.fill("Spa");
    release();
    await page.locator("#resident-list article").getByText("Adams fixture instruction",{exact:true}).waitFor();
    assert.match(await status.innerText(), /Adams/);
    assert.equal(await language.inputValue(), "Spa", "The feed update preserves a language being typed.");
    assert.equal(await saved.getByRole("button").count(), 0, "A preview stays unsaved.");
    await options.getByRole("option",{name:"Spanish",exact:true}).click();
    assert.equal(await language.inputValue(), "Spanish");
    assert.equal(await page.locator("#site-language").inputValue(), "Spanish");
    assert.equal(await page.locator("html").getAttribute("lang"), "es");
    assert.equal(await options.isVisible(), false);
    // Opening a county bookmark is a preview. Returning to the site restores the
    // resident's own choice, even before they add it to their saved areas.
    await page.goto(new URL("index.html?county=51001",base).href);
    await page.locator("#current-area").filter({hasText:accomack}).waitFor();
    assert.equal(await saved.getByRole("button").count(),0);
    await page.goto(base);
    await page.waitForURL(url => url.pathname.endsWith("/alerts.html"));
    await page.locator("#current-area").filter({hasText:adams}).waitFor();
    assert.equal(await language.inputValue(),"Spanish");
    assert.equal(await saved.getByRole("button").count(),0);
    await page.locator("#save-area").click();
    await savedAdams.waitFor();
    await page.locator("#add-area").click();
    await choose(accomack);
    // The status switches to the selected language along with the rest of the page.
    await page.locator('#resident-status[data-state="clear"]').waitFor();
    assert.equal(await status.innerText(),await page.evaluate(county => AlertLocale.t("No active weather alerts found for {county}.",{county}),accomack));
    assert.match(await page.locator("#current-area").innerText(),/Accomack/);
    assert.equal(await page.locator("#resident-list article").count(),0);
    assert.equal(await saved.getByRole("button").count(), 1);
    await page.locator("#toggle-languages").click();
    await options.getByRole("option",{name:"Ilocano",exact:true}).waitFor();
    await language.fill("Iloc");
    await language.press("ArrowDown");
    await language.press("Enter");
    assert.equal(await language.inputValue(), "Ilocano");
    await page.locator("#save-area").click();
    await savedAccomack.waitFor();
    await page.reload();
    await page.locator('#resident-status[data-state="clear"]').waitFor();
    assert.ok(areasRequested.includes("IL") && areasRequested.includes("VA"));
    assert.ok(areasRequested.every(area => area === "IL" || area === "VA"));
    assert.match(await page.locator("#current-area").innerText(),/Accomack/);
    assert.equal(await language.inputValue(), "Ilocano");
    assert.equal(await saved.getByRole("button").count(), 2);
    const counts = await page.evaluate(() => [0,1].map(count => AlertLocale.t("Active alerts: {count}",{count})));
    await savedAdams.filter({hasText:counts[1]}).waitFor();
    await savedAccomack.filter({hasText:counts[0]}).waitFor();
    await page.setViewportSize({width:1280,height:800});
    const resultBox = await page.locator("#local-alerts").boundingBox();
    const areasBox = await page.locator("#saved-areas").boundingBox();
    assert.ok(areasBox.x >= resultBox.x + resultBox.width - 1, "Saved areas sit beside the results on desktop.");
    await page.setViewportSize({width:320,height:750});
    await savedAdams.click();
    assert.equal(await page.locator("#site-language").inputValue(),"Spanish");
    await page.locator("#resident-list article").getByText("ES fixture: Adams fixture instruction",{exact:true}).waitFor();
    assert.equal(await page.locator("#resident-list article").getByText("Adams fixture instruction",{exact:true}).count(),0);
    assert.equal(await language.inputValue(), "Spanish");
    await language.fill("Siksiká");
    await language.press("Enter");
    await page.locator("#save-area").click();
    assert.equal(await saved.getByRole("button").count(), 2, "Editing a saved area keeps one copy.");
    await savedAccomack.click();
    await savedAdams.click();
    assert.equal(await language.inputValue(), "Siksiká");
    await savedAccomack.click();
    await page.locator('#resident-status[data-state="clear"]').waitFor();
    available = false;
    await page.locator("#refresh-live").click();
    await page.locator('#resident-status[data-state="unavailable"]').waitFor();
    assert.equal(await status.innerText(),await page.evaluate(() => AlertLocale.t("Feed unavailable. Current warnings are unknown.")));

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
    await page.locator("#resident-list article").getByRole("link").waitFor();
    await page.locator("#resident-list article").getByText(/translation unavailable.*Siksiká/i).waitFor();
    assert.equal(await page.locator("#resident-list article").getByText("Adams fixture instruction",{exact:true}).count(),0);
    assert.match(await page.locator("#current-area").innerText(),/Adams/);
    await savedAdams.click();
    // Warm the offline shell, then reopen Home and follow its primary action offline.
    // Loads the offline copy and then reopens the main page and follows its main button while
    // offline
    // The site root also restores live alerts when the device is offline.
    await page.waitForFunction(() => !!navigator.serviceWorker?.controller);
    available = false;
    await page.context().setOffline(true);
    await page.goto(base);
    await page.waitForURL(url => url.pathname.endsWith("/alerts.html"));
    await status.filter({hasText:/unavailable|unknown/i}).waitFor();
    await page.locator('header nav a[href="welcome.html"]').click();
    await page.locator('main a.primary-action[href="alerts.html"]').click();
    await status.filter({hasText:/unavailable|unknown/i}).waitFor();
    assert.match(await page.locator("#current-area").innerText(),/Adams/);
    await page.locator("#forget-place").click();
    assert.equal(await savedAdams.count(), 0);
    assert.equal(await savedAccomack.count(), 1, "Removing one place keeps the other.");
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined,
    args:["--host-resolver-rules=MAP api.mymemory.translated.net ~NOTFOUND, MAP api.weather.gov ~NOTFOUND"]});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    await isolateTranslation(page.context());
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
    await page.goto(new URL("welcome.html",base).href);
    await page.evaluate(() => {
      localStorage.setItem("alertgap-check-preferences",JSON.stringify({country:"US",county:"15009",language:"Ilocano"}));
      // The site language is its own setting so pick Ilocano to test the Ilocano text
      localStorage.setItem("alertgap-interface-language","Ilocano");
    });
    // The main page is also where a returning resident starts
    // Legacy county and language settings still work on a return visit.
    await page.goto(base);
    await page.waitForURL(url => url.pathname.endsWith("/alerts.html"));
    const cards = page.locator("#resident-list article");
    // True when a value shows in the warning list
    const has = value => page.locator("#resident-list").getByText(value,{exact:true}).first().waitFor();
    await has("Ilocano fixture");
    assert.equal(await cards.count(),1);
    await has("Instruction fixture");
    assert.equal(await cards.getByText("Fixture instruction",{exact:true}).count(),0);
    await page.waitForFunction(() => document.querySelector("#resident-status").textContent.includes("Maui"));
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),true);
    offline = true;
    await page.reload();
    await has("Ilocano fixture");
    await page.waitForFunction(() => document.querySelector("#resident-status").textContent.includes("Saan a maala"));
    offline = false;
    data = [original, update];
    await page.clock.fastForward(61000);
    const missingIlocano = await page.evaluate(() =>
      AlertLocale.inLanguage("ilo","Translation unavailable in {language}.",{language:"Ilocano"}));
    await has(missingIlocano);
    assert.equal(await cards.getByText("Ilocano fixture",{exact:true}).count(),0);
    assert.equal(await cards.getByText("Revised fixture",{exact:true}).count(),0);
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
    assert.equal(await cards.getByText("Revised fixture",{exact:true}).count(),0);
    await page.evaluate(() => AlertLocale.setLanguage("Ilocano"));
    offline = true;
    await page.reload();
    await has(missingIlocano);
    assert.equal(await cards.getByText("Revised fixture",{exact:true}).count(),0);
    await page.waitForFunction(() => document.querySelector("#resident-status").textContent.includes("Saan a maala"));
    offline = false;
    data = [original,update,make("cancel",{messageType:"Cancel",references:[{identifier:update.id}]})];
    await page.clock.fastForward(61000);
    await page.waitForFunction(() => !document.querySelector("#resident-list article"));
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("alertgap-last-local-alerts-v1")).alerts.length),0);
    await page.evaluate(() => AlertLocale.setLanguage("English"));
    data = [make("expiring",{expires:"2026-01-01T00:03:00Z"})];
    await page.clock.fastForward(31000);
    await page.locator("#refresh-live").click();
    await has("Fixture description");
    offline = true;
    await page.clock.fastForward(61000);
    await page.waitForFunction(() => !document.querySelector("#resident-list article"));
    await page.evaluate(() => {
      localStorage.removeItem("alertgap-last-live-area-v1");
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
    await page.locator("#save-area").click();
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
    await page.locator("#current-area").filter({hasText:/Maui/}).waitFor();
    assert.equal(await page.locator("#save-lang").inputValue(),"Spanish");
    await page.locator("#forget-place").click();
    await page.locator("#search").waitFor();
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("alertgap-check-preferences")).county),"");
    assert.deepEqual(errors,[]);
    await checkResidentJourney(browser, base);
    await checkConcurrentAreas(browser, base);
    console.log("Passed saved-area switching, independent languages, typed and listed language selection, removal, reload, feed states, map handoff, 200% text, agency translation, update, cancellation, expiry and offline reload.");
  } finally { await browser.close(); }
})().catch(error => {console.error(error); process.exitCode=1;});
