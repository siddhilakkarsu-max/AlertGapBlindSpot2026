// Browser test for the practice and brief pages with test data that stays in this browser
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const templates = require('../data/fcc_templates.json').templates;
const base = process.env.ALERTGAP_URL || 'http://127.0.0.1:8000/';

async function checkApprovalUpdates(browser) {
  const context = await browser.newContext({serviceWorkers:'block'});
  try {
    const library = await context.newPage();
    const practice = await context.newPage();
    const checker = await context.newPage();
    const lang = 'Test language';
    const type = 'Fire Warning';
    const query = new URLSearchParams({county:'15009', lang, template:type, type});
    await library.goto(new URL('translate.html?' + query, base).href);
    const slots = templates.find(t => t.type === type).english.match(/\[[^\]]+\]/g).join(' ');
    await library.locator('#submitter').fill('Writer');
    await library.locator('#translation').fill('Review fixture ' + slots);
    await library.locator('#submit-local').click();
    const entry = library.locator('.entry').filter({hasText:'Review fixture'});
    const approve = async name => {
      await entry.locator('summary').first().click();
      await entry.locator('input[id^="rv-name-"]').fill(name);
      await entry.locator('button[data-kind="approve"]').click();
    };
    await approve('Reviewer One');
    await practice.goto(new URL('practice.html?' + query, base).href);
    await practice.locator('#alert-text').filter({hasText:'FIRE WARNING'}).waitFor();
    assert.equal(await practice.locator('#check-start').isDisabled(),true);
    await checker.goto(new URL('check.html?' + query, base).href);
    await checker.locator('#translation-status').filter({hasText:'Draft'}).waitFor();
    await approve('Reviewer Two');
    await practice.locator('#alert-text').filter({hasText:'Review fixture'}).waitFor({timeout:4000});
    assert.equal(await practice.locator('#check-start').isEnabled(),true);
    await checker.locator('#translation-status').filter({hasText:'Community-reviewed'}).waitFor({timeout:4000});
    await checker.locator('#report').click();
    await checker.locator('#correction').fill('Feedback on version one');
    await entry.locator('summary').first().click();
    await entry.locator('input[id^="rv-name-"]').fill('Editor');
    await entry.locator('textarea[id^="rv-text-"]').fill('Edited fixture ' + slots);
    await entry.locator('button[data-kind="revise"]').click();
    await practice.locator('#alert-text').filter({hasText:'FIRE WARNING'}).waitFor();
    assert.equal(await practice.locator('#check-start').isDisabled(),true);
    assert.equal(await checker.locator('#correction').inputValue(), 'Feedback on version one');
    await checker.locator('#save-report').click();
    await checker.locator('#review-status').filter({hasText:'wording has changed'}).waitFor();
    await checker.locator('#cancel-review').click();
    await checker.locator('#translated-text').filter({hasText:'Edited fixture'}).waitFor();
    assert.match(await checker.locator('#translation-status').innerText(), /Draft/);
  } finally { await context.close(); }
}

async function checkPracticeLayout(page) {
  for (const [width, direction, textSize] of [[1280, 'ltr', '100%'], [1280, 'rtl', '100%'], [320, 'ltr', '200%']]) {
    await page.setViewportSize({width, height: 720});
    await page.evaluate(([dir, size]) => {
      document.documentElement.dir = dir;
      document.documentElement.style.fontSize = size;
    }, [direction, textSize]);
    const [settings, warning, start, questions] = await Promise.all(
      ['.practice-controls', '.phone', '#check-start', '#check'].map(selector => page.locator(selector).boundingBox())
    );
    assert.ok(warning.y >= settings.y + settings.height - 1, 'The practice warning follows its settings.');
    assert.ok(start.y >= warning.y + warning.height - 1, 'Check understanding follows the warning.');
    assert.ok(questions.y >= start.y + start.height - 1, 'The questions open below the button.');
    assert.ok(Math.abs(warning.x - questions.x) < 2, 'The quiz shares the warning column.');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'Practice fits the viewport.');
  }
  await page.evaluate(() => {
    document.documentElement.dir = 'ltr';
    document.documentElement.style.removeProperty('font-size');
  });
}
(async () => {
  const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || undefined});
  try {
    await checkApprovalUpdates(browser);
    const page = await browser.newPage({viewport:{width:320,height:720}});
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    // Opens a page of the local site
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
    await checkPracticeLayout(page);
    for(const [name,value] of [['danger','fire'],['action','leave'],['place','Maui County'],['deadline','18:00 (demo day)']]) {
      await page.locator('input[name="'+name+'"][value="'+value+'"]').check();
    }
    // A delayed batch must not shuffle the quiz or clear checked answers.
    await page.evaluate(() => { AlertLocale.apply(); window.dispatchEvent(new Event('alertgap:copy')); });
    assert.equal(await page.locator('#check input:checked').count(), 4);
    await page.locator('#check-done').click();
    // Picking Spanish alerts keeps the site in English
    // The shared preference now includes the quiz, the saved score, and the header.
    assert.equal(await page.locator('#site-language').inputValue(),'Spanish');
    assert.match(await page.locator('#check').innerText(),/4 de 4/);
    await page.reload();
    await page.locator('#check-summary').filter({hasText:'1 de 1'}).waitFor();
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
    // Picking Ilocano alerts on the practice page leaves the site language alone
    // The brief now follows practice. Switch back explicitly for the English text checks.
    assert.equal(await page.locator('#site-language').inputValue(),'Ilocano');
    await page.locator('#site-language').selectOption('English');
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
    // A blank contribution follows the site language. A work in progress keeps its own language.
    await page.locator('#site-language').selectOption('Japanese');
    assert.equal(await page.locator('#language').inputValue(), 'Japanese');
    await page.locator('#translation').fill('Draft in progress');
    await page.locator('#site-language').selectOption('English');
    assert.equal(await page.locator('#language').inputValue(), 'Japanese');
    assert.equal(await page.locator('#translation').inputValue(), 'Draft in progress');
    await page.getByRole('link',{name:'Back to the map',exact:true}).click();
    assert.equal(new URL(page.url()).searchParams.get('county'),'17001');
    await page.locator('#details').filter({hasText:/Adams County/i}).waitFor();
    await go('about.html');
    await page.locator('#coverage').waitFor();
    await page.locator('header nav a[href="welcome.html"]').click();
    const paths = await page.locator('main a:visible').evaluateAll(items => items.map(a=>new URL(a.href).pathname.split('/').pop()));
    for (const route of ['alerts.html','check.html','map.html','practice.html','translate.html','brief.html']) {
      assert.ok(paths.includes(route),'Home should link to '+route);
    }
    await page.locator('#country-demos summary').click();
    const otherCountries = page.locator('#demo-country');
    await otherCountries.selectOption('CA');
    await page.locator('#open-demo').click();
    await page.locator('#workspace').waitFor();
    assert.equal(await page.locator('#country').inputValue(),'Canada');
    assert.match(await page.locator('#comparison .demo-label').innerText(),/demo/i);
    assert.deepEqual(errors,[]);
    console.log('Passed practice language, reviewed wording, audio routing, quiz persistence, practice layout at desktop, RTL and 200% mobile, mobile brief, download, missing risk and coverage.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
