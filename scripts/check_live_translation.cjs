// Checks first-use language packs and the public-alert fallback without contacting a provider.
const assert = require("node:assert/strict");
const path = require("node:path");
const {chromium} = require("playwright");

(async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage();
    await page.addScriptTag({path:path.join(__dirname,"../live-translation.js")});
    const result = await page.evaluate(async () => {
      const warning = {status:"Actual", messageType:"Alert", id:"urn:test:fixture", event:"Wind Advisory",
        description:"Coastal winds.\nLater gusts.\n\n* Another paragraph.", instruction:"Read the warning."};
      const remoteCalls = [];
      let behavior = "normal";
      window.fetch = async (url, options) => {
        const word = url.searchParams.get("q"), target = url.searchParams.get("langpair").split("|")[1];
        remoteCalls.push({word,target,creds:options.credentials,referrer:options.referrerPolicy});
        const match = {id:0,"created-by":"MT!",segment:word,translation:target+" «"+word+"»",source:"en-GB",target};
        if (behavior === "fuzzy") match.segment += " Different action.";
        if (behavior === "wrongLanguage") match.target = "de-DE";
        if (behavior === "echo" || (behavior === "partial" && word === "One paragraph stayed in English.")) match.translation = word;
        if (behavior === "community") match["created-by"] = "Someone";
        return new Response(JSON.stringify({responseStatus:200, matches:[match]}),{status:200});
      };
      const {prepare,translate} = AlertGapTranslation;
      let clicked = false, packCreatedDuringClick = false, packs = 0;
      Object.defineProperty(window,"Translator",{configurable:true,value:{
        availability:async () => "downloadable",
        create:() => {
          packs++;
          packCreatedDuringClick = clicked;
          return Promise.resolve({translate:async s => "fr «"+s+"»",destroy() {}});
        }
      }});
      clicked = true;
      prepare("en","fr");
      clicked = false;
      const local = await translate(warning,"en-US","fr");
      const before = remoteCalls.length;
      Object.defineProperty(window,"Translator",{configurable:true,value:undefined});
      const remote = await translate(warning,"en-US","ilo");
      const count = remoteCalls.length;
      await translate(warning,"en","ilo");
      const cached = count === remoteCalls.length;
      const translated = await translate({...warning,description:"Long word. ".repeat(101)},"en","ar");
      let refused = 0;
      for (const mode of ["fuzzy","wrongLanguage","community","echo"]) {
        behavior = mode;
        try { await translate({...warning,description:mode},"en","es"); } catch { refused++; }
      }
      behavior = "partial";
      try {
        await translate({...warning,description:"Other text.\n\nOne paragraph stayed in English."},"en","de");
      } catch { refused++; }
      behavior = "normal";
      const retry = await translate({...warning,description:"Other text.\n\nOne paragraph stayed in English."},"en","de");
      const oldCount = remoteCalls.length;
      for (const invalid of [{status:"Test"},{id:"unrelated"}]) {
        try { await translate({...warning,...invalid},"en","ilo"); } catch { refused++; }
      }
      return {packCreatedDuringClick,packs,local,remote,before,cached,translated,retry,refused,
        noPrivateRequests:oldCount===remoteCalls.length,remoteCalls};
    });
    assert.equal(result.packCreatedDuringClick,true);
    assert.equal(result.packs,1);
    assert.equal(result.before,0);
    assert.match(result.local.instruction,/^fr/);
    assert.match(result.remote.description,/Coastal winds\. Later gusts\.»\n\nilo/);
    assert.equal(result.cached,true);
    assert.match(result.translated.description,/ar/);
    assert.equal(result.refused,7);
    assert.match(result.retry.description,/de «One paragraph stayed in English\./);
    assert.equal(result.noPrivateRequests,true);
    assert.ok(result.remoteCalls.every(r => Buffer.byteLength(r.word) <= 500 &&
      r.creds === "omit" && r.referrer === "no-referrer"));
    console.log("First-use, cached, unsupported, formatting, quota-sized segmentation and source checks passed.");
  } finally { await browser.close(); }
})().catch(e => {console.error(e); process.exitCode=1;});
