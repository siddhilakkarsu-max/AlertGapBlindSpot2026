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
const wind = {...first,id:"urn:test:wind",event:"Wind Advisory",headline:"Strong winds",
  description:"Gusts along the coast.",instruction:"Secure outdoor items."};
const spanishEvent = "Aviso de frío";
const spanishBody = "* QUÉ...Temperaturas bajas durante la noche.\n\n* DÓNDE...Valle de Santa Clara.";
function spanishInstruction(alert) {
  return alert.id === first.id ? "Protéjase esta noche.\n\nNo use parrillas en interiores."
    : "Protéjase el domingo.\n\nNo use parrillas en interiores.";
}

async function checkEnglish(page) {
  const cards = page.locator("#resident-list article");
  const cold = cards.filter({has:page.getByRole("heading",{name:common.event,exact:true})});
  const summary = cold.locator(".alert-summary");
  await summary.waitFor();
  assert.equal(await cards.count(),2);
  assert.equal(await cards.getByRole("heading",{name:wind.event,exact:true}).count(),1);
  assert.equal(await summary.count(),1);
  const issue = cold.locator(`time[datetime="${common.sent}"]`).first();
  assert.ok(await issue.isVisible());
  assert.match(await issue.innerText(),/5:05\s*PM|17:05/i);
  const labels = (await summary.locator("li strong").allTextContents()).map(text=>text.trim().replace(/:$/,""));
  for (const label of ["What","Where","When","Impacts","Additional details"]) {
    assert.ok(labels.includes(label),`Summary should include a bold ${label} label`);
  }
  assert.match(await summary.innerText(),/upper 20s to mid 30s/);
  assert.match(await summary.innerText(),/Saturday night and Sunday night/);
  const disclosures = cold.locator("details.alert-full");
  assert.equal(await disclosures.count(),2);
  const periods = await disclosures.locator("summary").allInnerTexts();
  assert.notEqual(periods[0],periods[1],"Each full alert identifies its own time window.");
  for (const [i,source] of [first,second].entries()) {
    const details = disclosures.nth(i);
    if (!(await details.evaluate(el=>el.open))) {
      await details.locator("summary").focus();
      await page.keyboard.press("Enter");
    }
    const wording = await details.locator(".alert-verbatim").allTextContents();
    assert.ok(wording.includes(source.description),"Exact official text keeps its line breaks.");
    assert.ok(wording.includes(source.instruction),"Repeated sentences stay in the full bulletin.");
    await details.getByText(source.headline,{exact:true}).waitFor();
    assert.equal(await cold.locator(`a[href="https://api.weather.gov/alerts/${source.id}"]`).count(),1);
  }
  await page.locator("html").evaluate(el=>{el.style.fontSize="200%";});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
}

async function checkAgencySpanish(page) {
  let releaseSecond;
  const secondTranslation=new Promise(resolve=>{releaseSecond=resolve;});
  await page.route("https://api.weather.gov/alerts/urn:**",async route=>{
    const identifier=decodeURI(new URL(route.request().url()).pathname.split("/").pop());
    const source=[first,second,wind].find(alert=>alert.id===identifier);
    if (source === second) await secondTranslation;
    const isCold=source && source.event===first.event;
    const info=isCold ? `<info><language>es-US</language><event>${spanishEvent}</event><description>${spanishBody}</description><instruction>${spanishInstruction(source)}</instruction></info>`
      : "<info><language>es-US</language><event>Aviso de viento</event><description>Ráfagas de viento.</description><instruction>Asegure los objetos.</instruction></info>";
    return route.fulfill({contentType:"application/cap+xml",body:`<alert><identifier>${identifier}</identifier>${info}</alert>`});
  });
  const language=page.locator("#save-lang");
  await language.fill("Spanish");
  await page.getByRole("option",{name:"Spanish",exact:true}).click();
  const cards=page.locator("#resident-list article");
  const cold=cards.filter({has:page.getByRole("heading",{name:spanishEvent,exact:true})});
  const summary=cold.locator(".alert-summary");
  await summary.filter({hasText:"Temperaturas bajas"}).waitFor();
  const full=cold.locator("details.alert-full");
  const currentList=summary.getByRole("list").filter({hasText:"Protéjase esta noche."});
  try {
    const period=await currentList.evaluate(el=>el.previousElementSibling?.textContent);
    assert.ok(period && (await full.first().locator("summary").innerText()).includes(period),
      "Only the ready translation's time window applies while another translation is pending.");
  } finally {releaseSecond();}
  await summary.filter({hasText:spanishInstruction(first).split("\n\n")[0]})
    .filter({hasText:spanishInstruction(second).split("\n\n")[0]}).waitFor();
  for (const [i,source] of [first,second].entries()) {
    const item=full.nth(i);
    const action=spanishInstruction(source).split("\n\n")[0];
    const list=summary.getByRole("list").filter({hasText:action});
    await list.waitFor();
    const period=await list.evaluate(el=>el.previousElementSibling?.textContent);
    assert.ok(period && (await item.locator("summary").innerText()).includes(period),
      "Instructions specific to one translated bulletin must identify the corresponding period.");
    if (!(await item.evaluate(el=>el.open))) await item.locator("summary").click();
    await item.getByText(spanishInstruction(source),{exact:true}).waitFor();
    assert.ok((await item.locator(".alert-verbatim").allTextContents()).includes(spanishBody));
  }
  assert.doesNotMatch(await cold.textContent(),/Temperatures in the upper 20s|Protect people and pets/);
}

(async()=>{
  const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL || undefined});
  try {
    const page=await browser.newPage({viewport:{width:360,height:800}, serviceWorkers:"block"});
    const errors=[];
    page.on("pageerror",error=>errors.push(error.message));
    await page.clock.install({time:new Date("2026-12-13T08:20:00Z")});
    await page.route("https://api.weather.gov/alerts/active**",route=>route.fulfill({json:{
      features:[first,first,second,wind].map(properties=>({geometry:null,properties}))
    }}));
    await page.goto(new URL("alerts.html",base).href);
    await page.locator("#search").fill("06085");
    await page.locator("#county-matches button").first().click();
    await checkEnglish(page);
    await checkAgencySpanish(page);
    assert.deepEqual(errors,[]);
    console.log("Santa Clara summary, separate periods, distinct hazard, exact English and agency Spanish text, keyboard access and 200% mobile text passed.");
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
