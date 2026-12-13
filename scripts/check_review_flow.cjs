// Start the app with the README's static server, then run with Playwright installed:
// ALERTGAP_URL=http://127.0.0.1:8000 node scripts/check_review_flow.cjs
// Optionally set BROWSER_CHANNEL=chrome for an installed Chrome browser.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const site = new URL(process.env.ALERTGAP_URL || 'http://127.0.0.1:8000/');
const county = 'Maui County, Hawaii';
const type = 'Fire Warning';

async function choose(page, language) {
  await page.locator('#county').fill(county);
  await page.locator('#county').press('Tab');
  await page.locator('#language').fill(language);
  await page.locator('#show-templates').click();
  await page.locator('#alert-type').selectOption(type);
}

async function verifyPhoneLayout(page) {
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  assert.ok(overflow <= 1, 'The review page overflows the phone horizontally');
}

async function exercise(page) {
  await page.goto(site.href);
  await page.getByRole('link', { name: 'Check an alert translation', exact: true }).first().click();
  await choose(page, 'Ilocano');
  const original = await page.locator('#original-text').innerText();
  const translation = await page.locator('#translated-text').innerText();
  assert.match(original, /Maui/);
  assert.match(translation, /Maui/);
  assert.notEqual(original, translation);
  assert.doesNotMatch(original + translation, /\[(LOCATION|SENDING AGENCY|TIME|URL)\]/);
  assert.match(await page.locator('main').innerText(), /Demo only/i);
  assert.match(await page.locator('#template-source').getAttribute('href'), /^https:\/\/[^/]*fcc\.gov\//);
  assert.match(await page.locator('#rank-note').innerText(), /risk/i);
  const localFire = page.locator('#alert-type optgroup[label="Highest local risk"] option[value="Fire Warning"]');
  const countyData = await (await page.request.get(new URL('data/counties.json', site).href)).json();
  const risk = countyData.counties.find(row => row.fips === '15009').hazards.Wildfire;
  assert.ok((await localFire.innerText()).includes('Wildfire ' + risk));
  assert.equal(await page.locator('#alert-type option').evaluateAll(options =>
    new Set(options.map(option => option.value).filter(Boolean)).size), 18);
  await verifyPhoneLayout(page);

  const examplePhrase = translation.match(/[\p{L}]{4,}/u)[0];
  await page.locator('#reviewer').fill('Phone tester');
  await page.locator('#scope').selectOption('phrase');
  await page.locator('#phrase').fill(examplePhrase);
  await page.locator('#report').click();
  await page.locator('#reason').fill('Test concern about this word');
  await page.locator('#correction').fill('Please recheck the local wording.');
  await page.locator('#save-report').click();
  await page.locator('#feedback').getByText(/Test concern about this word/).first().waitFor();
  await page.reload();
  await page.locator('#feedback').getByText(/Test concern about this word/).first().waitFor();
  const issueLink = new URL(await page.getByRole('link', { name: 'Review report on GitHub before sending' }).getAttribute('href'));
  assert.equal(issueLink.pathname, '/siddhilakkarsu-max/AlertGapBlindSpot2026/issues/new');
  assert.ok(issueLink.searchParams.get('body').includes('Test concern about this word'));
  assert.ok(issueLink.searchParams.get('body').includes(examplePhrase));
  const exported = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Download report' }).click();
  assert.equal((await exported).suggestedFilename(), 'alertgap-translation-report.json');
  assert.equal(await page.locator('#county').inputValue(), county);
  assert.equal(await page.locator('#language').inputValue(), 'Ilocano');
  assert.equal(await page.locator('#alert-type').inputValue(), type);
  await page.locator('#country').selectOption('other');
  assert.equal(await page.locator('#coverage').isVisible(), true);
  assert.equal(await page.locator('#review-panel').isVisible(), false);
  await page.locator('#country').selectOption('US');
  const competing = await page.context().newPage();
  const formUrl = new URL('translate.html', site);
  formUrl.search = new URLSearchParams({ county: '15009', name: county, template: type, lang: 'Spanish' });
  await competing.goto(formUrl.href);
  await checkLibraryRules(competing);
  await competing.close();
  await choose(page, 'Español');
  assert.match(await page.locator('#translation-status').innerText(), /official/i);
  assert.match(await page.locator('#translated-text').innerText(), /ADVERTENCIA DE INCENDIO/);
  assert.match(await page.locator('#translated-text').innerText(), /Maui/);
  assert.doesNotMatch(await page.locator('#feedback').innerText(), /Test concern about this word/);
  await page.locator('#reviewer').fill('Official wording reader');
  await page.locator('#report').click();
  await page.locator('#reason').fill('Spanish alias test report');
  await page.locator('#save-report').click();
  await page.locator('#feedback').getByText(/Spanish alias test report/).first().waitFor();
  await choose(page, 'Spanish');
  await page.locator('#feedback').getByText(/Spanish alias test report/).first().waitFor();
  for (const width of [320, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await verifyPhoneLayout(page);
  }

  const missingLanguage = 'QA missing language';
  await choose(page, missingLanguage);
  assert.match(await page.locator('#translation-status').innerText(), /no translation|unavailable|missing/i);
  assert.equal(await page.locator('#match').isVisible(), false);
  await page.locator('#library-link').click();
  await page.waitForURL(/translate\.html/);
  await page.waitForFunction(expected => document.querySelector('#language').value === expected, missingLanguage);
  assert.equal(await page.locator('#language').inputValue(), missingLanguage);
  await checkLibraryRules(page);
  await page.goto(site.href);
  await page.locator('#live-table tbody tr').first().waitFor();
  const live = await page.locator('#live-table tbody').innerText();
  assert.match(live, /Flood Warning/);
  assert.doesNotMatch(live, /Fire Warning|Demo only|Regression test|Phone tester/i);
  for (const fail of [route => route.abort(), route => route.fulfill({ status: 503, json: { detail: 'Offline' } })]) {
    await page.route('https://api.weather.gov/**', fail);
    await page.reload();
    await page.locator('#live-status').getByText(/reach the National Weather Service/i).waitFor();
    assert.equal(await page.locator('#live-table tbody tr').count(), 0);
    await page.unroute('https://api.weather.gov/**', fail);
  }
}

async function checkLibraryRules(page) {
  await page.waitForFunction(expected => document.querySelector('#alert-type').value === expected, type);
  const english = await page.locator('#english').inputValue();
  const slots = english.match(/\[[^\]]+\]/g).join(' ');
  // This wording only exists in the isolated browser's test storage.
  await page.locator('#submitter').fill('Test writer');
  await page.locator('#translation').fill('Regression test wording with missing fields.');
  await page.locator('#add-form button[type=submit]').click();
  assert.equal(await page.locator('.entry').filter({ hasText: 'Regression test wording with missing fields.' }).count(), 0);
  assert.match(await page.locator('#add-form').innerText(), /bracketed field/i);
  await page.locator('#translation').fill('Regression test wording. ' + slots);
  await page.locator('#add-form button[type=submit]').click();
  const entry = page.locator('.entry').filter({ hasText: 'Regression test wording.' });
  await entry.waitFor();
  async function libraryAction(name, kind, revised) {
    const button = entry.locator('button[data-kind="' + kind + '"]');
    if (!await button.isVisible()) await entry.getByText('Review or revise', { exact: true }).click();
    await entry.locator('input[id^="rv-name-"]').fill(name);
    if (revised) await entry.locator('textarea[id^="rv-text-"]').fill(revised);
    await button.click();
  }
  await libraryAction('Test writer', 'approve');
  assert.equal(await entry.locator('.approved').count(), 0);
  await libraryAction('Speaker A', 'approve');
  await libraryAction('speaker a', 'approve');
  assert.equal(await entry.locator('.approved').count(), 0);
  await libraryAction('Speaker B', 'approve');
  await entry.locator('.approved').waitFor();
  await libraryAction('Speaker C', 'revise', 'Regression test wording. Missing fields.');
  assert.match(await entry.locator('[role="status"]').innerText(), /bracketed field/i);
  await entry.locator('.approved').waitFor();
  await libraryAction('Speaker C', 'revise', 'Regression test wording. Revised. ' + slots);
  await entry.locator('.pending').waitFor();
  assert.match(await entry.locator('.entry-head').innerText(), /version 2/i);
  await libraryAction('Speaker C', 'approve');
  await libraryAction('Speaker D', 'approve');
  assert.equal(await entry.locator('.approved').count(), 0, 'The editor must not count toward approval');
  await libraryAction('Speaker E', 'approve');
  await entry.locator('.approved').waitFor();
}

async function main() {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    });
    const errors = [];
    const page = await context.newPage();
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(8000);
    // Deterministic live feed, including a real-shaped alert different from our demo.
    await context.route('https://api.weather.gov/**', route => route.fulfill({
      json: { features: [{ properties: {
        status: 'Actual', messageType: 'Alert', geocode: { SAME: ['015009'] },
        event: 'Flood Warning', language: 'en-US', senderName: 'Mock feed for browser test',
      } }] },
    }));
    await exercise(page);
    assert.deepEqual(errors, [], 'The browser reported an uncaught error');
    console.log('Review, agency priority, versioning, and feed isolation passed in headless Chromium. Layout passed at 320, 390, and 1280 pixels.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
