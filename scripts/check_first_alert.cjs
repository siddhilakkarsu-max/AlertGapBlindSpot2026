const assert = require("node:assert/strict");
const { chromium } = require("playwright");

const base = process.env.ALERTGAP_URL || "http://127.0.0.1:8000/";
const examples = [
  {fips:"06085", language:"Arabic", code:"ar", event:"Cold Weather Advisory", title:"تنبيه الطقس البارد"},
  {fips:"51001", language:"French", code:"fr", event:"Wind Advisory", title:"Avis de vent"},
  {fips:"51001", language:"Ilocano", code:"ilo", event:"Wind Advisory", title:"Pammagbaga maipapan iti angin"}
];

async function firstVisit(browser, example, onDevice) {
  const {fips,language,code,event,title} = example;
  const context = await browser.newContext({viewport:{width:390,height:844}, serviceWorkers:"block"});
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror",e => errors.push(e.message));
    const prefix = {ar:"ترجمة",fr:"Traduction",ilo:"Patarus"}[code];
    const headline = "Fixture warning for tonight", instruction = "Fixture instruction for residents.";
    const description = "First official paragraph.\n\nSecond official paragraph.";
    const word = s => s === event ? title : prefix+" "+s;
    const lookup = Object.fromEntries([event,headline,instruction,description,"First official paragraph.","Second official paragraph.","Coastal area"].map(s=>[s,word(s)]));
    await page.addInitScript(({onDevice,lookup,prefix})=>{
      window.creations = 0;
      let installed = false;
      Object.defineProperty(window,"Translator",{configurable:true,value:onDevice ? {
        availability: async () => installed ? "available" : "downloadable",
        create: async () => {
          if (!installed && !navigator.userActivation.isActive) throw new DOMException("Gesture needed","NotAllowedError");
          installed = true;
          window.creations++;
          return {translate:async s => lookup[s] || prefix+" "+s,destroy(){}};
        }
      } : undefined});
    },{onDevice,lookup,prefix});
    let release;
    const pending = new Promise(resolve=>{release=resolve;});
    const offset=fips==="06085" ? "-08:00" : "-05:00";
    const now=Date.now(), stamp=min=>new Date(now+(min+Number(offset.slice(0,3))*60)*60000)
      .toISOString().replace("Z",offset);
    const props = {id:"urn:test:first",status:"Actual",messageType:"Alert",language:"en-US",senderName:"NWS",
      event,headline,description,instruction,areaDesc:"Coastal area",sent:stamp(-1),onset:stamp(1),ends:stamp(11),
      expires:stamp(20),geocode:{SAME:["0"+fips]}};
    const second = {...props,id:"urn:test:second",onset:stamp(25),ends:stamp(36),expires:stamp(40)};
    await page.route("https://api.weather.gov/alerts/active**",async route=>{
      await pending;
      await route.fulfill({json:{features:[props,props,second].map(properties=>({properties}))}});
    });
    await page.route("https://api.weather.gov/alerts/urn:**",route=>route.fulfill({contentType:"application/cap+xml",body:"<alert/>"}));
    const remote=[];
    let hold, releaseTranslation, rejectTranslations = false;
    await page.route("https://api.mymemory.translated.net/**", async route=>{
      const params=new URL(route.request().url()).searchParams, q=params.get("q") || "";
      remote.push(q);
      if (hold) await hold;
      if (rejectTranslations) return route.fulfill({status:503,body:"Unavailable"});
      const requested=params.get("langpair").split("|")[1];
      const result=requested===code ? lookup[q]||word(q) : requested+" "+q;
      return route.fulfill({json:{responseStatus:200,matches:[{id:0,"created-by":"MT!",source:"en-GB",target:requested,segment:q,translation:result}]}});
    });
    await page.goto(base);
    await page.locator("#search").fill(fips);
    await page.locator("#county-matches button").first().click();
    await page.locator("#save-lang").fill(language);
    await page.getByRole("option",{name:language,exact:true}).click();
    // The first feed can arrive long after the language-selection gesture expires.
    await page.waitForTimeout(5100);
    release();
    const cards = page.locator("#resident-list article");
    await cards.first().getByRole("heading",{name:title,exact:true}).waitFor({timeout:7500});
    assert.equal(await cards.count(),2);
    for (const card of await cards.all()) {
      const summary = card.locator(".alert-summary");
      await summary.waitFor();
      assert.match(await summary.innerText(),new RegExp(prefix));
      const full = card.locator("details.alert-full");
      assert.equal(await summary.evaluate((node,detailsSelector) =>
        !!(node.compareDocumentPosition(node.closest("article").querySelector(detailsSelector)) & Node.DOCUMENT_POSITION_FOLLOWING),
        "details.alert-full"),true);
      if (!(await full.evaluate(el=>el.open))) await full.locator("summary").click();
      await full.getByText(word(headline),{exact:true}).waitFor();
      await full.getByText(word(instruction),{exact:true}).waitFor();
      assert.ok((await full.locator(".alert-verbatim").allTextContents())
        .includes(word("First official paragraph.")+"\n\n"+word("Second official paragraph.")));
      assert.ok((await card.innerText()).includes("UTC"+offset));
      if (code === "ar") {
        assert.equal(await card.getByRole("heading",{name:title,exact:true}).evaluate(
          heading=>getComputedStyle(heading).direction),"rtl");
      }
      assert.equal(await card.getByText(event,{exact:true}).count(),0);
      assert.equal(await card.getByText(instruction,{exact:true}).count(),0);
      assert.equal(await card.getByText("Original alert",{exact:false}).count(),0);
    }
    assert.notEqual(await cards.first().innerText(),await cards.last().innerText());
    if(onDevice) { assert.ok(await page.evaluate(()=>creations>0)); assert.equal(remote.length,0); }
    else assert.ok(remote.length);
    await page.reload();
    await cards.first().getByRole("heading",{name:title,exact:true}).waitFor();
    assert.equal(await page.locator("#save-lang").inputValue(),language);
    if (!onDevice) {
      const pick=async name=>{
        await page.locator("#save-lang").fill(name);
        await page.locator("#save-lang").press("Enter");
      };
      hold=new Promise(resolve=>{releaseTranslation=resolve;});
      const started=page.waitForRequest(r=>r.url().includes("mymemory") && new URL(r.url()).searchParams.get("langpair")==="en|fr");
      await pick("French");
      await started;
      await pick("English");
      releaseTranslation();
      hold=null;
      await cards.first().locator(".alert-summary").filter({hasText:instruction}).waitFor();
      assert.equal(await cards.first().getByText("fr "+event,{exact:true}).count(),0);
      rejectTranslations=true;
      await pick("Arabic");
      await cards.first().locator(".alert-summary").getByText(/الترجمة غير متاحة/).waitFor();
      assert.ok((await cards.first().locator(".alert-summary").innerText()).includes("UTC"+offset),
        "The warning period is still available when translation fails.");
      assert.equal(await cards.first().getByText(instruction,{exact:true}).count(),0);
      assert.equal(await cards.first().locator("a").getAttribute("href"),"https://api.weather.gov/alerts/urn:test:first");
      rejectTranslations=false;
      await page.locator("#refresh-live").click();
      await cards.first().getByRole("heading",{name:"ar "+event,exact:true}).waitFor();
      await pick("Siksiká");
      await cards.first().locator(".alert-summary").getByText(/Translation unavailable in Siksiká/).waitFor();
    }
    assert.deepEqual(errors,[]);
  } finally { await context.close(); }
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
  try {
    for (const [i,example] of examples.entries()) await firstVisit(browser,example,i!==2);
    console.log("First visit, delayed feed, source fallback, distinct time windows, translated summary and reload passed.");
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
