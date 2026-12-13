const assert = require("node:assert/strict");
const {chromium} = require("playwright");

const base = process.env.ALERTGAP_URL || "http://127.0.0.1:8000/";
const id = "urn:oid:2.49.0.1.840.0.6b14aa4ac68b3a4987f449846991c4c479f726af.001.";
const common = {
  status:"Actual", messageType:"Update", category:"Met", severity:"Moderate", urgency:"Expected",
  certainty:"Likely", language:"en-US", event:"Cold Weather Advisory",
  sender:"w-nws.webmaster@noaa.gov", senderName:"NWS San Francisco CA",
  sent:"2026-12-12T17:05:00-08:00", effective:"2026-12-12T17:05:00-08:00",
  areaDesc:"Santa Clara Valley Including San Jose", geocode:{SAME:["006085"],UGC:["CAZ513"]},
  affectedZones:["https://api.weather.gov/zones/forecast/CAZ513"],
  description:"* WHAT...Temperatures in the upper 20s to mid 30s.\n\n* WHERE...Santa Clara Valley.\n\n* WHEN...Saturday night and Sunday night.\n\n* IMPACTS...Cold poses a risk\nto people and animals.\n\n* ADDITIONAL DETAILS...Valley floors will be colder.",
  instruction:"Protect people and pets.\n\nDo not use grills indoors.\n\nProtect people and pets."
};

function period(number, start, end, code) {
  return {...common, id:id + number, onset:start, ends:end, expires:end,
    headline:`Cold Weather Advisory issued December 12 at 5:05PM PST until December ${number===1 ? 13 : 14} at 9:00AM PST by NWS San Francisco CA`,
    parameters:{AWIPSidentifier:["NPWMTR"], WMOidentifier:["WWUS76 KMTR 130105"],
      VTEC:[`/O.CON.KMTR.CW.Y.00${code}.${number === 1 ? "261213T0700Z-261213T1700Z" : "261214T0700Z-261214T1700Z"}/`]}};
}
const first = period(1,"2026-12-12T23:00:00-08:00","2026-12-13T09:00:00-08:00",17);
const second = period(2,"2026-12-13T23:00:00-08:00","2026-12-14T09:00:00-08:00",18);
const wind = {...first,id:"urn:test:wind",event:"Wind Advisory",headline:"Wind Advisory",instruction:"Secure outdoor items."};

(async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage({viewport:{width:375,height:812},serviceWorkers:"block"});
    await page.clock.install({time:new Date("2026-12-13T08:20:00Z")});
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    let feed = [first,first,second];
    await page.route("https://api.weather.gov/alerts/active**",route => route.fulfill({json:{
      features:feed.map(properties => ({geometry:null,properties}))
    }}));
    let distinct = false;
    await page.route("https://api.weather.gov/alerts/urn:**",route => {
      const identifier = decodeURI(new URL(route.request().url()).pathname.split("/").pop());
      const instruction = distinct && identifier === second.id ? "Entre antes del domingo." : "Abríguese.";
      return route.fulfill({contentType:"application/cap+xml",body:
        `<alert><identifier>${identifier}</identifier><info><language>es-US</language><event>Aviso de frío</event><description>Temperaturas bajas en ambos períodos.</description><instruction>${instruction}</instruction></info></alert>`});
    });
    await page.goto(new URL("alerts.html",base).href);
    await page.locator("#search").fill("06085");
    await page.locator("#county-matches button").first().click();
    const cards = page.locator("#resident-list article");
    const cold = cards.first();
    await cold.getByRole("heading",{name:common.event}).waitFor();
    assert.equal(await cards.count(),1);
    assert.equal(await cold.getByText("Protect people and pets.",{exact:true}).count(),1);
    assert.equal(await cold.getByRole("link").count(),2);
    const dates = await cold.getByRole("link").evaluateAll(links => links.map(link => link.parentNode.textContent));
    assert.match(dates[0],/12\/12\/2026.*12\/13\/2026/);
    assert.match(dates[1],/12\/13\/2026.*12\/14\/2026/);
    await page.locator("#save-area").click();
    await page.locator("#saved-area-list").getByText(/Active alerts: 1/).waitFor();

    async function pickLanguage(language) {
      await page.locator("#save-lang").fill(language);
      await page.locator("#warning-languages").getByRole("option",{name:language,exact:true}).click();
    }
    await pickLanguage("Spanish");
    await cold.getByText("Abríguese.",{exact:true}).waitFor();
    await page.waitForFunction(() => document.querySelectorAll("#resident-list h3").length === 1 &&
      document.querySelectorAll("#resident-list a").length === 2 && document.querySelector("#resident-list small"));
    assert.equal(await cards.count(),1);
    assert.equal(await cold.getByText("Abríguese.",{exact:true}).count(),1);
    assert.equal(await cold.getByText("Protect people and pets.",{exact:true}).count(),0);

    await pickLanguage("English");
    distinct = true;
    await page.evaluate(() => localStorage.removeItem("alertgap-last-local-alerts-v1"));
    await pickLanguage("Spanish");
    await cold.getByText("Entre antes del domingo.",{exact:true}).waitFor();
    const laterURL = await cold.getByText("Entre antes del domingo.",{exact:true})
      .evaluate(node => node.closest("div[lang]").parentNode.querySelector("a").href);
    assert.ok(laterURL.endsWith(second.id));
    assert.equal(await cards.count(),1);
    await cold.getByText("Abríguese.",{exact:true}).waitFor();

    await pickLanguage("English");
    feed = [first,second,wind];
    await page.locator("#refresh-live").click();
    await cards.getByRole("heading",{name:"Wind Advisory"}).waitFor();
    assert.equal(await cards.count(),2);
    await page.clock.setSystemTime(new Date("2026-12-13T18:30:00Z"));
    await page.locator("#refresh-live").click();
    await page.waitForFunction(() => document.querySelectorAll("#resident-list article").length === 1 &&
      document.querySelectorAll("#resident-list a").length === 1);
    assert.ok((await cold.getByRole("link").getAttribute("href")).endsWith(second.id));
    assert.deepEqual(errors,[]);
    console.log("Phone replay passed: one card, both nights, saved count, localized instructions, separate hazards, and expiry.");
  } finally { await browser.close(); }
})().catch(error => {console.error(error);process.exitCode = 1;});
