// Run against the local static site with Playwright. Fixtures stay in this browser.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const templates = require('../data/fcc_templates.json').templates;
const base = process.env.ALERTGAP_URL || 'http://127.0.0.1:8000/';
(async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  try {
    const page = await browser.newPage({viewport:{width:320,height:720}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const go = route => page.goto(new URL(route,base).href);
    const fire = templates.find(t => t.type === 'Fire Warning');
    const reviewed = {id:'gh-99', shared:true, githubUrl:'https://github.com/siddhilakkarsu-max/AlertGapBlindSpot2026/issues/99',
      type:fire.type, english:fire.english, translation:'Ilocano fixture. '+fire.english, language:'Ilocano',version:2,
      templateVersion:'FCC Required Multilingual WEA Templates, January 8, 2025',submitter:'Writer',
      history:[],approvals:[{name:'One'},{name:'Two'}],flags:[]};
    await page.route('**/data/translations.json',r => r.fulfill({json:{records:[reviewed]}}));
    await page.addInitScript(() => {
      Object.defineProperty(window,'speechSynthesis',{value:{cancel(){},speak(u){window.spoken=u.lang},
        addEventListener(){},getVoices(){return [{lang:'es-US'}];}}});
      Object.defineProperty(window,'SpeechSynthesisUtterance',{value:class {}});
    });
    await go('practice.html?county=15009&type=Fire+Warning&lang=Ilocano');
    await page.locator('#alert-text').filter({hasText:'Ilocano fixture'}).waitFor();
    assert.equal(await page.locator('#listen').isDisabled(),true);
    await page.locator('#lang').fill('Spanish');
    await page.locator('#lang').press('Tab');
    await page.locator('#listen').click();
    assert.equal(await page.evaluate(()=>window.spoken),'es-US');
    assert.match(await page.locator('#alert-text').innerText(),/INCENDIO/i);
    await page.locator('#check-start').click();
    for(const [name,value] of [['danger','fire'],['action','leave'],['place','Maui County'],['deadline','18:00 (demo day)']]) {
      await page.locator('input[name="'+name+'"][value="'+value+'"]').check();
    }
    await page.locator('#check-done').click();
    // Picking Spanish alerts keeps the site in English (the site language is a separate menu).
    assert.match(await page.locator('#check').innerText(),/4 of 4/);
    await page.reload();
    await page.locator('#check-summary').filter({hasText:'1 of 1'}).waitFor();
    await page.locator('#type').selectOption('Earthquake Warning');
    await page.locator('#check-start').click();
    assert.equal(await page.locator('#check fieldset').count(),2);
    await page.locator('#lang').fill('Ilocano');
    await page.locator('#lang').press('Tab');
    assert.equal(await page.locator('#check-start').isDisabled(),true);
    await page.locator('#place').fill('unknown county');
    await page.locator('#place').press('Tab');
    assert.equal(await page.locator('#alert-text').innerText(),'');
    await go('brief.html');
    await page.locator('#comment').waitFor();
    // Choosing Ilocano alerts on the practice page leaves the site language as it was.
    assert.equal(await page.locator('#site-language').inputValue(),'English');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
    await page.locator('#comment').fill('Test comment');
    await page.emulateMedia({media:'print'});
    assert.equal(await page.locator('#print-comment').innerText(),'Test comment');
    assert.equal(await page.locator('#comment').isVisible(),false);
    await page.emulateMedia({media:'screen'});
    const download = page.waitForEvent('download');
    await page.locator('#download').click();
    assert.equal((await download).suggestedFilename(),'alertgap-fcc-comment-draft.txt');
    await go('brief.html?county=72001');
    await page.getByText('No FEMA data.',{exact:true}).waitFor();
    await page.getByRole('link',{name:'Back to the map',exact:true}).click();
    assert.equal(new URL(page.url()).pathname.split('/').pop(),'map.html');
    assert.equal(new URL(page.url()).searchParams.get('county'),'72001');
    await page.locator('#details').filter({hasText:/Adjuntas/i}).waitFor();
    await go('translate.html?county=17001');
    await page.locator('#context').getByText(/Adams County/i).waitFor();
    await page.getByRole('link',{name:'Back to the map',exact:true}).click();
    assert.equal(new URL(page.url()).searchParams.get('county'),'17001');
    await page.locator('#details').filter({hasText:/Adams County/i}).waitFor();
    await go('about.html');
    assert.deepEqual(await page.locator('header nav a').evaluateAll(items => items.map(item=>item.getAttribute('href'))),
      ['index.html','map.html','welcome.html','about.html']);
    await page.locator('#coverage').waitFor();
    await page.locator('header nav a[href="welcome.html"]').click();
    const paths = await page.locator('main a:visible').evaluateAll(items => items.map(a=>new URL(a.href).pathname.split('/').pop()));
    for (const route of ['index.html','map.html','practice.html','translate.html','brief.html']) {
      assert.ok(paths.includes(route),'The home directory should include '+route);
    }
    await page.locator('#country-demos summary').click();
    const otherCountries = page.locator('#demo-country');
    await otherCountries.selectOption('CA');
    await page.locator('#open-demo').click();
    await page.locator('#workspace').waitFor();
    assert.equal(await page.locator('#country').inputValue(),'Canada');
    assert.match(await page.locator('#comparison .demo-label').innerText(),/demo/i);
    assert.deepEqual(errors,[]);
    console.log('Passed practice language, reviewed wording, audio routing, quiz persistence, mobile brief, download, missing risk and coverage.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
