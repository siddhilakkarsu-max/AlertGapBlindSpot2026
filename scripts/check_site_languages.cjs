// Check every listed language and exercise both translation paths without sending data.
const assert = require("node:assert/strict");
const {chromium} = require("playwright");
const base = process.env.ALERTGAP_URL || "http://127.0.0.1:8000/";
const pages = ["alerts","welcome","check","map","translate","practice","brief","about"];

async function run() {
  const browser = await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
  try {
    const context = await browser.newContext({viewport:{width:375,height:812}, serviceWorkers:"block"});
    const problems = [], requests = [];
    // Isolate government feeds and stay offline for third-party translation until requested.
    let provider = false;
    await context.route("**/*",async route => {
      const url = new URL(route.request().url());
      if (url.origin === new URL(base).origin) return route.continue();
      if (url.hostname === "api.weather.gov") return route.fulfill({json:{features:[]}});
      if (url.hostname !== "api.mymemory.translated.net" || !provider) return route.abort();
      const key = url.searchParams.get("q");
      requests.push(key);
      const target = url.searchParams.get("langpair").split("|")[1];
      const translation = key.split(" ||| ").map(s => target+" "+s).join(" ||| ");
      return route.fulfill({json:{responseStatus:200,matches:[
        {id:0,"created-by":"MT!",segment:key,source:"en",target,translation}
      ]}});
    });
    await context.addInitScript(() => Object.defineProperty(window,"Translator",{configurable:true,value:undefined}));
    const page = await context.newPage();
    page.setDefaultTimeout(6500);
    page.on("pageerror",error => problems.push(error.message));
    const go = async name => {
      await page.goto(new URL(name+".html",base).href);
      await page.waitForSelector("#site-language");
    };
    await go("alerts");
    const site = page.locator("#site-language");
    const field = page.locator("#save-lang");
    await page.locator("#search").fill("06085");
    await page.locator("#county-matches button").first().click();
    await page.locator("#toggle-languages").click();
    // Both controls must expose the same languages, including the two Chinese scripts.
    const options = await page.locator("#warning-languages li").allTextContents();
    assert.equal(options.length,24);
    assert.deepEqual(await site.locator("option").evaluateAll(opts=>opts.map(o=>o.value)),options);
    await page.locator("#warning-languages li").filter({hasText:"Japanese"}).click();
    assert.equal(await site.inputValue(),"Japanese");
    assert.equal(await page.locator("h1").innerText(),"お使いの言語で最新の警報を表示");
    await page.reload();
    assert.equal(await field.inputValue(),"Japanese");
    await field.fill("繁體中文");
    await field.press("Enter");
    assert.equal(await site.inputValue(),"Chinese (Traditional)");
    assert.equal(await page.locator("html").getAttribute("lang"),"zh-Hant");
    await site.selectOption("Urdu");
    assert.equal(await field.inputValue(),"Urdu");
    await page.reload();
    assert.equal(await site.inputValue(),"Urdu");
    assert.equal(await page.locator("html").getAttribute("dir"),"rtl");
    // Use the same tab on each page to catch stale preferences overriding a recent choice.
    for (const name of pages) {
      await go(name);
      if (name === "practice") await page.waitForSelector("#type:enabled");
      if (name === "check") await page.waitForSelector("#language:enabled");
      assert.equal(await site.inputValue(),"Urdu",name);
      const results = await page.evaluate(() => {
        const failures = [];
        const picker = document.getElementById("site-language");
        const elements = () => [...document.querySelectorAll("header nav a, h1")].map(n => n.textContent.trim());
        const select = name => {
          picker.value = name;
          picker.dispatchEvent(new Event("change"));
        };
        select("English");
        const en = elements();
        for (const {name,code} of AlertLocale.languages) {
          select(name);
          const values = elements();
          if (AlertLocale.language() !== name || document.documentElement.lang !== code ||
              document.documentElement.dir !== (["ar","ur"].includes(code) ? "rtl" : "ltr")) failures.push([name,"setting"]);
          if (code !== "en" && values.some((s,i)=>!s || en[i]===s)) failures.push([name,values.filter((s,i)=>!s || s===en[i])]);
          if (document.documentElement.scrollWidth > innerWidth+1) failures.push([name,"overflow",document.documentElement.scrollWidth]);
        }
        select("Urdu");
        return failures;
      });
      assert.deepEqual(results,[],name+": "+JSON.stringify(results));
    }
    await go("alerts");
    await field.fill("Siksiká");
    await field.press("Enter");
    assert.equal(await site.inputValue(),"Siksiká");
    assert.equal(await page.locator("html").getAttribute("lang"),"en");
    assert.ok(await page.locator("[data-language-notice]").isVisible());
    // User-entered values stay local. Translate an extra typed language, then reuse its cache.
    provider = true;
    await page.evaluate(()=> {
      AlertLocale.setLanguage("Tamil");
      AlertLocale.t("This PRIVATE_VALUE is not public");
      AlertLocale.t("Last checked {time}.",{time:"PRIVATE_VALUE"});
    });
    await page.waitForFunction(()=>document.querySelector("#jump-to-saved").textContent.startsWith("ta "));
    assert.ok(requests.length>0 && requests.length<20);
    assert.ok(requests.every(s=>!s.includes("PRIVATE_VALUE") && !s.includes("Santa Clara") && Buffer.byteLength(s)<=500));
    provider = false;
    await page.reload();
    assert.equal(await site.inputValue(),"Tamil");
    assert.match(await page.locator("#jump-to-saved").textContent(),/^ta /);
    // A delayed device result must not repaint another language or erase input.
    await page.evaluate(()=>{
      Object.defineProperty(window,"Translator",{value:{
        availability:async()=>"available",create:async({targetLanguage})=>({
          translate:async key => {if (targetLanguage==="de") await new Promise(r=>setTimeout(r,250));return targetLanguage+" "+key;}
        })
      }});
    });
    await site.selectOption("German");
    await page.waitForTimeout(140);
    await site.selectOption("Italian");
    await page.waitForFunction(()=>document.querySelector("#jump-to-saved").textContent.startsWith("it "));
    await page.waitForTimeout(350);
    assert.equal(await field.inputValue(),"Italian");
    assert.match(await page.locator("#jump-to-saved").textContent(),/^it /);
    // Delay a report translation while a user is editing the FCC comment.
    await go("brief");
    await page.locator("#comment").fill("PRIVATE_COMMENT");
    provider = true;
    await site.selectOption("Korean");
    await page.waitForFunction(()=>document.querySelector("#brief h2")?.textContent.startsWith("ko "));
    assert.equal(await page.locator("#comment").inputValue(),"PRIVATE_COMMENT");
    assert.ok(requests.every(s=>!s.includes("PRIVATE_COMMENT") && !s.includes("[YOUR NAME")));
    // The long reference material should translate when a reader opens it.
    await go("about");
    await page.locator("details[data-reference] summary").first().click();
    await page.waitForFunction(()=>document.querySelector("details[data-reference] h3")?.textContent.startsWith("ko "));
    assert.deepEqual(problems,[]);
    console.log("Passed 24 languages across eight pages, mobile layout, RTL, reload, unsupported names, cache, privacy and stale replies.");
  } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
