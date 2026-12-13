// Main browser test run against a local copy of the site with Playwright
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const site = new URL(process.env.ALERTGAP_URL || 'http://127.0.0.1:8000/');
const county = 'Maui County, Hawaii';
const city = 'Wailuku';
const type = 'Fire Warning';
const navigationPaths = ['welcome.html', 'alerts.html', 'check.html', 'map.html', 'translate.html', 'practice.html', 'brief.html', 'about.html'];

// Opens pick a warning and chooses one and checks the panel closes
async function pickWarning(page, warning) {
  const toggle = page.locator('#warning-toggle');
  await toggle.click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
  await page.locator('#warning-list button[data-type="' + warning + '"]').click();
  assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(await page.locator('#example-title').evaluate(el => el === document.activeElement), true);
}

// Fills in the county and city and language on the check page and picks a warning
async function choose(page, language) {
  assert.equal(await page.locator('#county').isVisible(), true);
  await page.locator('#county').fill(county);
  await page.locator('#county').press('Tab');
  await page.locator('#city').fill(city);
  await page.locator('#language').fill(language);
  await page.locator('#show-templates').click();
  await pickWarning(page, type);
}

// Checks the page does not scroll sideways on a phone
async function verifyPhoneLayout(page) {
  const overflow = await page.evaluate(() =>
    document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  assert.ok(overflow <= 1, 'The review page overflows the phone horizontally');
}

// Opens a folded section if it is closed
async function openDetails(page, id) {
  const disclosure = page.locator(id);
  if (!await disclosure.evaluate(element => element.open)) await disclosure.locator('summary').click();
}

// Checks the main menu links are visible and fit on the screen
async function assertNavigation(page) {
  const links = page.locator('header nav a');
  assert.deepEqual(await links.evaluateAll(items => items.map(a => a.getAttribute('href'))), navigationPaths);
  const current = new URL(page.url()).pathname.split('/').pop() || 'index.html';
  assert.equal(await page.locator('header nav a[aria-current="page"]').getAttribute('href'), current);
  for (const path of navigationPaths) {
    const link = page.locator('header nav a[href="' + path + '"]');
    await link.waitFor({state:'visible'});
    assert.ok((await link.innerText()).trim());
    const bounds = await link.boundingBox();
    assert.ok(bounds.x >= -1 && bounds.x + bounds.width <= page.viewportSize().width + 1);
  }
}

// Bookmarks from older main pages still reach the same tool or section
async function checkBookmarks(page) {
  for (const [from, to] of [
    ['welcome.html#tools', 'welcome.html#tools'],
    ['index.html#tools-heading', 'welcome.html#tools'],
    ['index.html#national-gap', 'welcome.html#national-gap'],
    ['index.html#local-alerts', 'alerts.html#local-alerts'],
    ['index.html?county=17001', 'alerts.html?county=17001'],
    ['index.html#rankings', 'map.html#rankings']
  ]) {
    await page.goto(new URL(from, site).href);
    await page.waitForURL(new URL(to, site).href);
    if (to.includes('county=17001')) {
      await page.locator('#current-area').getByText(/Adams County, Illinois/).waitFor();
    }
  }
  await page.getByRole('navigation').getByRole('link', {name:'Home', exact:true}).click();
  await page.locator('#site-language').selectOption('Arabic');
  await page.setViewportSize({width:320,height:750});
  await page.locator('html').evaluate(el => { el.style.fontSize = '200%'; });
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  await assertNavigation(page);
  await verifyPhoneLayout(page);
}

// Checks each page menu and heading switch to Ilocano and back
async function checkLocalizedPages(page) {
  // Goes back to the checker last so the resident can finish the same review
  for (const path of [...navigationPaths.filter(route => route !== 'check.html'), 'check.html']) {
    await page.locator('header nav a[href="' + path + '"]').click();
    await page.reload();
    await page.waitForFunction(() => document.documentElement.lang === 'ilo');
    assert.equal(await page.locator('#site-language').inputValue(), 'Ilocano');
    await assertNavigation(page);
    assert.notEqual(await page.locator('header nav a[href="map.html"]').innerText(), 'Gap map');
    const heading = page.locator('main h1, main h2').first();
    const localizedHeading = await heading.innerText();
    await page.locator('#site-language').selectOption('English');
    assert.notEqual(localizedHeading, await heading.innerText(), 'Heading should be translated on ' + path);
    await page.locator('#site-language').selectOption('Ilocano');
    assert.equal(await heading.innerText(), localizedHeading);
    if (path === 'map.html') {
      await page.locator('#map-picture').waitFor();
      // Rankings can be opened on the map page
      await openDetails(page, '#rankings');
      await page.locator('#top-table tbody tr').first().waitFor();
      await page.locator('#search').fill(county);
      await page.locator('#search').press('Tab');
      const details = await page.locator('#details').innerText();
      assert.match(details, /Maui/);
      assert.doesNotMatch(details, /Residents aged five or older|low reliability/i);
    }
  }
}

// Checks the FCC and FEMA and Census source links are on the page
async function verifySources(page) {
  const sources = page.locator('footer#sources');
  await sources.waitFor();
  for (const domain of ['fcc.gov', 'fema.gov', 'census.gov']) {
    const links = page.locator('a[href*="' + domain + '"]');
    assert.ok(await links.count() > 0, 'Expected a source for ' + domain);
    assert.ok(await links.evaluateAll(nodes => nodes.every(node => node.closest('#sources'))),
      'Found a source in the interaction area for ' + domain);
  }
}

// Selects a word in the translation like a reviewer pointing at a phrase
async function selectPhrase(page) {
  return page.locator('#translated-text').evaluate(element => {
    const text = element.firstChild;
    const phrase = text.textContent.match(/BALLAAG|[\p{L}]{4,}/u)[0];
    const index = text.textContent.indexOf(phrase);
    const range = new Range();
    range.setStart(text, index);
    range.setEnd(text, index + phrase.length);
    const selection = getSelection();
    selection.removeAllRanges();
    selection.addRange(range);
    return selection.toString();
  });
}

// Checks the Canada pilot with country search and provinces and cities and both languages
async function checkCanada(page) {
  await page.goto(new URL('check.html', site).href);
  await page.locator('#site-language').selectOption('English');
  const country = page.locator('#country');
  await page.locator('#country-toggle').click();
  const countries = page.locator('#country-options [role="option"]');
  assert.ok(await countries.count() > 190, 'The picker should list worldwide locations');
  await country.fill('Canad');
  await country.press('ArrowDown');
  await country.press('Enter');
  await page.locator('#region').selectOption('ON');
  assert.match(await page.locator('label[for="region"]').innerText(), /province/i);
  assert.equal(await page.locator('#county').isVisible(), false);
  await page.locator('#city').fill('Toronto');
  await page.locator('#language').fill('French');
  await page.locator('#show-templates').click();
  await pickWarning(page, 'Blizzard Warning');
  await openDetails(page, '#english-disclosure');
  assert.match(await page.locator('#original-text').innerText(), /Toronto[\s\S]+poor visibility/);
  assert.match(await page.locator('#translated-text').innerText(), /Toronto[\s\S]+mauvaise visibilité/);
  assert.match(await page.locator('#template-source').getAttribute('href'), /^https:\/\/www\.canada\.ca\//);
  assert.match(await page.locator('#translation-source').getAttribute('href'), /canada\.ca\/fr\//);
  assert.equal(await page.locator('#sources a[href*="fcc.gov"]:visible, #sources a[href*="fema.gov"]:visible').count(), 0);
  await page.locator('#report').click();
  await page.locator('#correction').fill('Canadian pilot feedback');
  await page.locator('#save-report').click();
  await page.locator('#feedback').getByText(/Canadian pilot feedback/).first().waitFor();
  await page.reload();
  await openDetails(page, '#feedback-details');
  assert.match(await page.locator('#feedback').innerText(), /Canadian pilot feedback/);
  assert.equal(await page.locator('#region').inputValue(), 'ON');
  assert.equal(await page.locator('#city').inputValue(), 'Toronto');
  assert.equal(await page.locator('#language').inputValue(), 'French');
  await page.locator('#warning-toggle').click();
  assert.equal(await page.locator('#warning-list button').count(), 2);
  await page.locator('#close-warnings').click();
  assert.equal(await page.locator('#warning-toggle').getAttribute('aria-expanded'), 'false');
  await page.locator('#language').fill('QA Canada language');
  await page.locator('#show-templates').click();
  assert.equal(await page.locator('#review-panel').isVisible(), true);
  assert.equal(await page.locator('#match').isDisabled(), true);
  await page.locator('#library-link').click();
  await page.waitForURL(/translate\.html/);
  const source = page.locator('#english');
  await source.waitFor();
  await page.waitForFunction(() => document.querySelector('#english').value.includes('poor visibility'));
  assert.equal(await page.locator('#language').inputValue(), 'QA Canada language');
  await page.locator('#submitter').fill('Canadian test writer');
  await page.locator('#translation').fill('[LOCATION] Canadian pilot test wording.');
  await page.locator('#add-form button[type="submit"]').click();
  await page.locator('.entry').filter({hasText:'Canadian pilot test wording.'}).waitFor();
  await page.locator('#back-check').click();
  await page.waitForFunction(() => document.querySelector('#translated-text').textContent.includes('Canadian pilot test wording.'));
  assert.match(await page.locator('#translated-text').innerText(), /Toronto/);
  await country.fill('Brazil');
  await country.press('Enter');
  await page.locator('#site-language').selectOption('English');
  await pickWarning(page, 'Heat Warning');
  await openDetails(page, '#english-disclosure');
  assert.match(await page.locator('#original-text').innerText(), /Brazil/);
  assert.equal(await page.locator('#city').inputValue(), '');
  await page.locator('#language').fill('Portuguese');
  await page.locator('#show-templates').click();
  assert.match(await page.locator('#translated-text').innerText(), /calor/i);
  assert.equal(await page.locator('#translation-status span').first().getAttribute('data-i18n'), 'Draft — needs review');
  await page.locator('#report').click();
  await page.locator('#correction').fill('Check the Brazil demo wording');
  await page.locator('#save-report').click();
  await page.locator('#feedback').getByText(/Check the Brazil demo wording/).first().waitFor();
  await page.reload();
  await openDetails(page, '#feedback-details');
  assert.match(await page.locator('#feedback').innerText(), /Brazil demo wording/);
  assert.equal(await country.inputValue(), 'Brasil');
  await page.locator('#library-link').click();
  await page.locator('.entry').filter({hasText:'Check the Brazil demo wording'}).waitFor();
  await page.goto(new URL('translate.html?country=AR', site).href);
  assert.equal(await page.locator('.entry').filter({hasText:'Check the Brazil demo wording'}).count(), 0);
  await page.goto(new URL('map.html', site).href);
  await openDetails(page, '#rankings');
  await page.locator('#top-table tbody tr').first().waitFor();
  assert.equal(await page.locator('#map').isVisible(), false);
  assert.equal(await page.locator('#map-coverage').isVisible(), true);
  for (const path of ['welcome.html','alerts.html','about.html','map.html']) {
    await page.locator('header nav a[href="' + path + '"]').click();
    await page.waitForURL(url => url.pathname.endsWith('/' + path));
    await assertNavigation(page);
    assert.equal(await page.locator('main').isVisible(), true);
  }
}

// Checks a county with no city chosen still shows its warnings
async function checkCountyWithoutCity(page) {
  await page.goto(new URL('check.html?country=US&region=06&county=06085&lang=English&template=Fire%20Warning', site).href);
  await page.locator('#workspace').waitFor();
  assert.equal(await page.locator('#county').inputValue(), 'Santa Clara County, California');
  assert.equal(await page.locator('#city').inputValue(), '');
  assert.equal(await page.locator('#city').evaluate(el => el.required), false);
  assert.match(await page.locator('label[for=city]').innerText(), /optional/i);
  assert.match(await page.locator('#translated-text').innerText(), /Santa Clara County/);
  const [color, background] = await page.locator('#warning-toggle').evaluate(el => {
    const style = getComputedStyle(el);
    return [style.color, style.backgroundColor];
  });
  assert.equal(color, 'rgb(255, 255, 255)');
  assert.ok(background !== color && background !== 'rgba(0, 0, 0, 0)');
  await page.locator('#city').fill('Sunnyvale');
  await page.locator('#city').press('Tab');
  assert.match(await page.locator('#translated-text').innerText(), /Sunnyvale/);
  await page.locator('#city').fill('');
  await page.locator('#city').press('Tab');
  assert.match(await page.locator('#translated-text').innerText(), /Santa Clara County/);
  assert.doesNotMatch(await page.locator('#translated-text').innerText(), /Sunnyvale/);
}

// Checks the check page still works while county data loads slowly
async function checkSlowCountyLoad(browser) {
  const page = await browser.newPage({viewport: {width: 390, height: 844}});
  let resume;
  const delay = new Promise(resolve => { resume = resolve; });
  await page.route('**/data/counties.json', async route => { await delay; await route.continue(); });
  try {
    await page.goto(new URL('check.html?country=US', site).href);
    await page.locator('#county').fill(county);
    await page.locator('#city').fill(city);
    await page.locator('#language').fill('Ilocano');
    await page.locator('#show-templates').click();
    resume();
    await pickWarning(page, type);
    assert.match(await page.locator('#translated-text').innerText(), /Wailuku/);
  } finally {
    resume();
    await page.close();
  }
}

// A linked county may finish loading between focus and the user's first keystroke.
async function checkFocusedCountyLoad(browser) {
  const page = await browser.newPage({viewport: {width: 390, height: 844}});
  let resume;
  const delay = new Promise(resolve => { resume = resolve; });
  await page.route('**/data/counties.json', async route => { await delay; await route.continue(); });
  try {
    await page.goto(new URL('check.html?country=US&county=15009', site).href);
    const field = page.locator('#county');
    await field.focus();
    resume();
    await page.locator('#workspace').waitFor({timeout:5000});
    await page.keyboard.insertText(county);
    assert.equal(await field.inputValue(), county);
  } finally {
    resume();
    await page.close();
  }
}

// The main walkthrough through the main page and checker and reviews and languages and library
async function exercise(page) {
  // Live alerts opens first. Home and the translation checker stay reachable by name.
  await page.goto(site.href);
  await page.waitForURL(url => url.pathname.endsWith('/alerts.html'));
  await page.locator('#resident-heading').waitFor();
  await assertNavigation(page);
  assert.deepEqual(await page.locator('header nav a').allInnerTexts(), [
    'Home', 'Live alerts', 'Check a translation', 'Gap map', 'Translation library', 'Practice alert', 'Gap brief', 'About'
  ]);
  // Both first time paths start at the main page by opening the checker or the county alerts
  await page.getByRole('navigation').getByRole('link', {name:'Check a translation', exact:true}).click();
  await page.locator('#country').waitFor();
  await page.getByRole('navigation').getByRole('link', {name:'Home', exact:true}).click();
  await page.getByRole('main').getByRole('link', {name:'View local alerts', exact:true}).click();
  await page.waitForURL(url => url.pathname.endsWith('/alerts.html'));
  await page.locator('#resident-heading').waitFor();
  assert.equal(await page.locator('main #map').count(), 0);
  await page.locator('header nav a[href="map.html"]').click();
  assert.equal(await page.locator('#details a[href^="check.html"]:visible').count(), 0);
  await page.locator('#search').fill(county);
  await page.locator('#search').press('Enter');
  await page.locator('#details a[href^="check.html?"]').click();
  await choose(page, 'Ilocano');
  await openDetails(page, '#english-disclosure');
  assert.equal(await page.locator('#original-text').getAttribute('lang'), 'en');
  const original = await page.locator('#original-text').innerText();
  const translation = await page.locator('#translated-text').innerText();
  assert.match(original, /Wailuku/);
  assert.match(translation, /Wailuku/);
  assert.doesNotMatch(original + translation, /Maui County/);
  assert.notEqual(original, translation);
  assert.doesNotMatch(original + translation, /\[(LOCATION|SENDING AGENCY|TIME|URL)\]/);
  // Ilocano alerts no longer switch the whole site into Ilocano
  // This now follows the selected alert language.
  assert.equal(await page.locator('html').getAttribute('lang'), 'ilo');
  assert.equal(await page.locator('#reviewer, #scope, #change-settings').count(), 0);
  assert.equal(await page.locator('#county').isVisible(), true);
  await verifySources(page);
  assert.match(await page.locator('#template-source').getAttribute('href'), /^https:\/\/[^/]*fcc\.gov\//);
  await page.locator('#warning-toggle').click();
  const localFire = page.locator('#warning-list button[data-type="Fire Warning"]');
  assert.equal(await localFire.getAttribute('aria-pressed'), 'true');
  assert.ok((await localFire.boundingBox()).height >= 44, 'A warning row should be easy to tap');
  const instructionSize = await page.locator('#rank-note').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  assert.ok(instructionSize >= 18, 'The warning selection instructions should be at least 18px');
  const choices = page.locator('#warning-list button[data-type]:visible');
  assert.equal(await choices.evaluateAll(nodes => new Set(nodes.map(node => node.dataset.type)).size), 18);
  await page.waitForFunction(() => document.querySelector('.reader').getBoundingClientRect().right <=
    document.querySelector('#template-panel').getBoundingClientRect().left + 2);
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#warning-toggle').evaluate(el => el === document.activeElement), true);
  const atNormalSize = await page.locator('#translated-text').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  await page.locator('html').evaluate(el => { el.style.fontSize = '200%'; });
  const largeSize = await page.locator('#translated-text').evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  assert.ok(largeSize >= atNormalSize * 1.99, 'Warning text must enlarge at 200%');
  await verifyPhoneLayout(page);
  await page.setViewportSize({ width: 320, height: 720 });
  await verifyPhoneLayout(page);
  await page.setViewportSize({ width: 390, height: 844 });

  const examplePhrase = await selectPhrase(page);
  await page.locator('#report').click();
  assert.equal(await page.locator('#phrase').inputValue(), examplePhrase);
  assert.equal(await page.locator('#reason').evaluate(el => el.required), false);
  await page.locator('#correction').fill('Please recheck the local wording.');
  // A delayed interface translation must never affect wording, highlighting or reviewer input.
  await page.evaluate(() => { AlertLocale.apply(); window.dispatchEvent(new Event('alertgap:copy')); });
  assert.equal(await page.locator('#correction').inputValue(), 'Please recheck the local wording.');
  assert.equal(await page.locator('#phrase').inputValue(), examplePhrase);
  assert.equal(await page.locator('#translated-text').innerText(), translation);
  await page.locator('#save-report').click();
  await openDetails(page, '#feedback-details');
  await page.locator('#feedback').getByText(/Please recheck the local wording/).first().waitFor();
  await page.reload();
  await openDetails(page, '#feedback-details');
  await page.locator('#feedback').getByText(/Please recheck the local wording/).first().waitFor();
  const issueLink = new URL(await page.locator('#feedback a[href*="issues/new"]').first().getAttribute('href'));
  assert.equal(issueLink.pathname, '/siddhilakkarsu-max/AlertGapBlindSpot2026/issues/new');
  assert.ok(issueLink.searchParams.get('body').includes('Please recheck the local wording.'));
  assert.ok(issueLink.searchParams.get('body').includes(examplePhrase));
  const exported = page.waitForEvent('download');
  await page.locator('#feedback button').first().click();
  const attachment = await exported;
  assert.equal(attachment.suggestedFilename(), 'alertgap-translation-report.json');
  const chunks = [];
  for await (const chunk of await attachment.createReadStream()) chunks.push(chunk);
  const report = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  assert.equal(report.problem, '');
  assert.equal(report.checkedPart, examplePhrase);
  assert.equal(report.suggestion, 'Please recheck the local wording.');
  for (const phrase of ['', examplePhrase]) {
    if (phrase) await selectPhrase(page);
    await page.locator('#match').click();
    assert.equal(await page.locator('#phrase').inputValue(), phrase);
    await page.locator('#save-report').click();
  }
  const entry = await page.evaluate(id => window.AlertGapReviews.list().find(item => item.id === id), report.translationId);
  const checks = entry.feedback.filter(event => event.kind === 'approve');
  assert.deepEqual(checks.map(event => event.phrase), ['', examplePhrase]);
  assert.ok(checks.every(event => event.anonymous && event.version === report.version));
  assert.equal(entry.approvals.length, 0);
  assert.equal(await page.locator('#county').inputValue(), county);
  assert.equal(await page.locator('#city').inputValue(), city);
  assert.equal(await page.locator('#language').inputValue(), 'Ilocano');
  assert.equal(await localFire.getAttribute('aria-pressed'), 'true');
  // The site language is only chosen with the header menu
  // The header should already reflect the checker choice without another click.
  assert.equal(await page.locator('#site-language').inputValue(), 'Ilocano');
  await checkLocalizedPages(page);
  const sidebar = page.locator('#area-sidebar');
  assert.equal(await sidebar.isVisible(), true);
  await sidebar.locator('#region').selectOption('06');
  await sidebar.locator('#county').fill('Contra Costa County, California');
  await sidebar.locator('#county').press('Tab');
  await sidebar.locator('#city').fill('Richmond');
  await sidebar.locator('#show-templates').click();
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem('alertgap-check-preferences')).county === '06013');
  await sidebar.locator('#region').selectOption('15');
  await choose(page, 'Ilocano');
  await page.waitForFunction(() =>
    JSON.parse(localStorage.getItem('alertgap-check-preferences')).county === '15009');
  const competing = await page.context().newPage();
  const formUrl = new URL('translate.html', site);
  formUrl.search = new URLSearchParams({ county: '15009', name: county, template: type, lang: 'Spanish' });
  await competing.goto(formUrl.href);
  await checkLibraryRules(competing);
  await competing.close();
  await choose(page, 'Español');
  // Spanish alerts and the site keeps its own language
  // Native names now switch the site as well.
  assert.equal(await page.locator('#site-language').inputValue(), 'Spanish');
  assert.match(await page.locator('#translated-text').innerText(), /ADVERTENCIA DE INCENDIO/);
  assert.match(await page.locator('#translated-text').innerText(), /Wailuku/);
  assert.doesNotMatch(await page.locator('#feedback').innerText(), /Please recheck the local wording/);
  await page.locator('#report').click();
  await openDetails(page, '#explanation');
  await page.locator('#reason').fill('Spanish alias test report');
  await page.locator('#save-report').click();
  await openDetails(page, '#feedback-details');
  await page.locator('#feedback').getByText(/Spanish alias test report/).first().waitFor();
  await choose(page, 'Spanish');
  await openDetails(page, '#feedback-details');
  await page.locator('#feedback').getByText(/Spanish alias test report/).first().waitFor();
  for (const width of [320, 1280, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await verifyPhoneLayout(page);
    if (width === 1280) {
      await page.waitForFunction(() => getComputedStyle(document.querySelector('.reader')).transform === 'none');
      const aside = await page.locator('#area-sidebar').boundingBox();
      const warning = await page.locator('#comparison').boundingBox();
      assert.ok(aside.x + aside.width <= warning.x + 1 || warning.x + warning.width <= aside.x + 1,
        'The settings should sit beside the warning on a wide screen');
    }
  }
  await choose(page, 'Arabic');
  // Arabic alerts read right to left and the site keeps its own language and direction
  // Now the page and the warning should both read right to left.
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl');
  assert.equal(await page.locator('#translated-text').evaluate(el => getComputedStyle(el).direction), 'rtl');
  assert.equal(await page.locator('#translated-text').getAttribute('lang'), 'ar');
  await verifyPhoneLayout(page);

  const missingLanguage = 'QA missing language';
  await page.locator('#site-language').selectOption('English');
  await choose(page, missingLanguage);
  // An alert language with no interface translation leaves the site alone
  assert.equal(await page.locator('html').getAttribute('lang'), 'en');
  assert.match(await page.locator('#translation-status').innerText(), /no translation|unavailable|missing/i);
  assert.equal(await page.locator('#match').isVisible(), true);
  assert.equal(await page.locator('#match').isDisabled(), true);
  await page.locator('#library-link').click();
  await page.waitForURL(/translate\.html/);
  await page.reload();
  assert.equal(await page.locator('#site-language').inputValue(), missingLanguage);
  await page.waitForFunction(expected => document.querySelector('#language').value === expected, missingLanguage);
  assert.equal(await page.locator('#language').inputValue(), missingLanguage);
  await checkLibraryRules(page);
  await checkCanada(page);
  await page.goto(new URL('map.html', site).href);
  await page.locator('#site-language').selectOption('English');
  // The national warning table on the map page loads when opened
  await page.locator('#live summary').click();
  await page.locator('#live-table tbody tr').first().waitFor();
  const live = await page.locator('#live-table tbody').innerText();
  assert.match(live, /Flood Warning/);
  assert.doesNotMatch(live, /Fire Warning|Demo only|Regression test|Phone tester/i);
  for (const fail of [route => route.abort(), route => route.fulfill({ status: 503, json: { detail: 'Offline' } })]) {
    await page.route('https://api.weather.gov/**', fail);
    await page.reload();
    await page.locator('#live summary').click();
    await page.locator('#live-status').getByText(/reach the National Weather Service/i).waitFor();
    assert.equal(await page.locator('#live-table tbody tr').count(), 0);
    await page.unroute('https://api.weather.gov/**', fail);
  }
}

// Checks the library rules where self approval is blocked and two approvals are needed and edits
// reset reviews
async function checkLibraryRules(page) {
  await page.waitForFunction(expected => document.querySelector('#alert-type').value === expected, type);
  const english = await page.locator('#english').inputValue();
  const slots = english.match(/\[[^\]]+\]/g).join(' ');
  // This wording only exists in the test browser storage
  await page.locator('#submitter').fill('Test writer');
  await page.locator('#translation').fill('Regression test wording with missing fields.');
  await page.locator('#add-form button[type=submit]').click();
  assert.equal(await page.locator('.entry').filter({ hasText: 'Regression test wording with missing fields.' }).count(), 0);
  assert.ok((await page.locator('#add-msg').innerText()).trim().length > 0);
  await page.locator('#translation').fill('Regression test wording. ' + slots);
  await page.locator('#add-form button[type=submit]').click();
  const entry = page.locator('.entry').filter({ hasText: 'Regression test wording.' });
  await entry.waitFor();
  // Approves or flags or revises one library entry as the given reviewer
  async function libraryAction(name, kind, revised) {
    const button = entry.locator('button[data-kind="' + kind + '"]');
    if (!await button.isVisible()) await entry.locator('details summary').first().click();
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
  assert.ok((await entry.locator('[role="status"]').innerText()).trim().length > 0);
  await entry.locator('.approved').waitFor();
  await libraryAction('Speaker C', 'revise', 'Regression test wording. Revised. ' + slots);
  await entry.locator('.pending').waitFor();
  assert.match(await entry.locator('.entry-head').innerText(), /2/);
  await libraryAction('Speaker C', 'approve');
  await libraryAction('Speaker D', 'approve');
  assert.equal(await entry.locator('.approved').count(), 0, 'The editor must not count toward approval');
  await libraryAction('Speaker E', 'approve');
  await entry.locator('.approved').waitFor();
}

async function checkColdStartRetry(browser) {
  const page = await browser.newPage({serviceWorkers:'block'});
  let firstLoad = true;
  for (const file of ['counties.json', 'fcc_translation_wording.json', 'translations.json']) {
    await page.route('**/data/' + file, route => firstLoad
      ? route.fulfill({status:503, body:'Temporarily unavailable'}) : route.continue());
  }
  try {
    await page.goto(new URL('check.html?county=06085&lang=French&template=Boil+Water+Advisory',site).href);
    await page.locator('#retry').waitFor();
    firstLoad = false;
    await page.locator('#retry').click();
    await page.locator('#translated-text').filter({hasText:/EAU/i}).waitFor({timeout:4000});
    assert.equal(await page.locator('#example-title').textContent(), 'Avis d’ébullition de l’eau');
    assert.equal(await page.locator('#wording-load-note').isVisible(), false);
    assert.equal(await page.locator('#shared-load-note').isVisible(), false);
  } finally { await page.close(); }
}

// Starts a phone sized browser and runs every check
async function main() {
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || undefined });
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    });
    const errors = [];
    const page = await context.newPage();
    // Capture the failing route as well as the error during this multi-page test.
    page.on('pageerror', error => errors.push(page.url() + ' ' + error.stack));
    page.setDefaultTimeout(8000);
    // Keep this workflow deterministic if an optional network translation is unavailable.
    await context.route('https://api.mymemory.translated.net/**', route => route.fulfill({status:503, body:'Offline'}));
    // A fixed fake live feed so the test gives the same result every time
    await context.route('https://api.weather.gov/**', route => route.fulfill({
      json: { features: [{ properties: {
        status: 'Actual', messageType: 'Alert', geocode: { SAME: ['015009'] },
        event: 'Flood Warning', language: 'en-US', senderName: 'Mock feed for browser test',
      } }] },
    }));
    await checkColdStartRetry(browser);
    await exercise(page);
    await checkCountyWithoutCity(page);
    await checkSlowCountyLoad(browser);
    await checkFocusedCountyLoad(browser);
    await page.locator('#site-language').selectOption('English');
    await checkBookmarks(page);
    assert.deepEqual(errors, [], 'The browser reported an uncaught error');
    console.log('Passed: county-only and country-only demos, city overrides, country-specific reviews, map coverage, localized navigation, warning drawer, 200% text, and live-feed isolation.');
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
