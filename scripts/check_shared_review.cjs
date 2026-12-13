// Run against a local static server. Shared translations below are browser-only fixtures.
const assert = require("node:assert/strict");
const {chromium} = require("playwright");

(async () => {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage({viewport:{width:390,height:844}});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    const site = new URL(process.env.ALERTGAP_URL || "http://127.0.0.1:8000/");
    const data = await (await page.request.get(new URL("data/fcc_templates.json",site).href)).json();
    const tpl = data.templates.find(t => t.type === "Fire Warning");
    const slots = tpl.english.match(/\[[^\]]+\]/g).join(" ");
    const record = {id:"gh-42",shared:true,githubUrl:"https://github.com/siddhilakkarsu-max/AlertGapBlindSpot2026/issues/42",
      ...tpl,language:"Ilocano",translation:"Browser fixture "+slots,version:1,reviewCode:"123456abcdef",
      submitter:"Writer", approvals:[{name:"Speaker 1"},{name:"Speaker 2"}],flags:[],history:[]};
    await page.route("**/data/translations.json", r => r.fulfill({json:{records:[record]}}));
    const query = new URLSearchParams({county:"15009",lang:"Ilocano",template:tpl.type});
    await page.goto(new URL("check.html?"+query,site).href);
    await page.waitForFunction(() => document.querySelector("#translated-text").textContent.includes("Browser fixture"));
    assert.match(await page.locator("#translation-source").getAttribute("href"), /issues\/42$/);
    await page.locator("#report").click();
    await page.locator("#phrase").fill("Browser fixture");
    await page.locator("#correction").fill("Revised fixture");
    await page.locator("#save-report").click();
    await page.waitForFunction(() => document.querySelector("#feedback").textContent.includes("Revised fixture"));
    await page.reload();
    await page.waitForFunction(() => document.querySelector("#feedback").textContent.includes("Revised fixture"));
    record.version++;
    record.reviewCode = "abcdef123456";
    await page.reload();
    await page.waitForFunction(() => document.querySelector("#translated-text").textContent.includes("Browser fixture"));
    assert.equal(await page.locator("#feedback li").count(),0);
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("alertgap-check-preferences")).countyName), "Maui County, Hawaii");
    await page.locator("#library-link").click();
    await page.locator("#translation-gh-42").waitFor();
    assert.match(await page.locator("#translation-gh-42").innerText(),/\/approve abcdef123456/);
    const invalid = await page.evaluate(() => {
      const sample = {approvals:[{name:"Writer"},{name:"reader"},{name:" READER "}],
        submitter:"Writer", flags:[], english:"[LOCATION]", translation:"[LOCATION]"};
      return [AlertGapReviews.status(sample),placeholderProblems("[TIME]", "[TIME] [TIME]").length];
    });
    assert.deepEqual(invalid,["pending",1]);
    record.approvals = [];
    await page.reload();
    await page.locator("#translation-gh-42").waitFor();
    await page.locator('#progress button[data-record="gh-42"]').click();
    assert.equal(await page.evaluate(() => document.activeElement.className),"shared-review-link");
    record.language = "French";
    record.approvals = [{name:"Speaker 1"},{name:"Speaker 2"}];
    query.set("lang","French");
    await page.goto(new URL("check.html?"+query,site).href);
    await page.waitForFunction(() => document.querySelector("#translated-text").textContent.trim());
    assert.doesNotMatch(await page.locator("#translated-text").innerText(), /Browser fixture/);
    assert.match(await page.locator("#translation-source").getAttribute("href"),/fcc\.gov/);
    await page.route("**/data/fcc_translation_wording.json", r => r.abort());
    await page.unroute("**/data/translations.json");
    await page.route("**/data/translations.json",r => r.abort());
    query.set("lang","English");
    await page.goto(new URL("check.html?"+query,site).href);
    await page.locator("#wording-load-note").waitFor();
    await page.locator("#shared-load-note").waitFor();
    await page.waitForFunction(() => document.querySelector("#translated-text").textContent.trim());
    assert.equal(await page.locator("#translated-text").textContent(),await page.locator("#original-text").textContent());
    await page.route("**/data/fcc_templates.json",route => route.fulfill({status:503,body:"Unavailable"}));
    await page.goto(new URL("translate.html?country=US",site).href);
    await page.locator("#template-error").waitFor();
    assert.equal(await page.locator("#submit-local").isDisabled(),true);
    assert.equal(await page.locator("#submit-github").isDisabled(),true);
    await page.getByText("How to use this page",{exact:true}).click();
    assert.equal(await page.locator("details[open] ol li").first().isVisible(),true);
    await page.locator("#language").fill("Ilocano");
    const draft = "Draft to keep while reconnecting";
    await page.locator("#translation").fill(draft);
    await page.unroute("**/data/fcc_templates.json");
    await page.locator("#retry-templates").click();
    await page.locator("#alert-type option").first().waitFor({state:"attached"});
    assert.equal(await page.locator("#submit-local").isEnabled(),true);
    assert.equal(await page.locator("#submit-github").isEnabled(),true);
    assert.equal(await page.locator("#template-error").isVisible(),false);
    assert.equal(await page.locator("#language").inputValue(),"Ilocano");
    assert.equal(await page.locator("#translation").inputValue(),draft);
    assert.deepEqual(errors,[]);
    console.log("Passed shared translation selection, official precedence, versioned reports, county context, review links, library help, and recovery with draft retained.");
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode=1; });
