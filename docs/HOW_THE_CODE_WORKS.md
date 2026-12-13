# How the code works

This explains the AlertGap code for the team. It covers what each file does, how data
moves through the site, and where to look when you want to change something.

The public site uses plain HTML, CSS and JavaScript with no build step. Email and text
delivery uses a separate optional service. To run the website on its own, open a terminal
in the repo folder, run python -m http.server 8000, and go to
http://localhost:8000. Opening the HTML files directly (double-clicking) won't work,
because browsers block pages opened that way from loading the data files.


## The big picture

There are two halves.

The data half is one Python script, scripts/build_data.py. It downloads Census and FEMA
data, works out the language gap for every county, and writes data/counties.json. You only
run it when the source data changes. The result is committed to the repo, so the site never
needs to run Python.

The main pages are:

- index.html: the entry point, which opens Live alerts and preserves links to older pages
- alerts.html, resident-page.js and resident-alerts.js: county selection and live weather alerts
- map.html and app.js: the gap map
- welcome.html: Home, with a bilingual example and links to the tools
- check.html and check.js: the translation checker
- practice.html and practice.js: the practice alert
- translate.html and library.js: the translation library
- brief.html and brief.js: the county gap brief and the national brief with the FCC draft
- about.html: text only, no JavaScript

Two files are shared. style.css styles every page. records.js holds the rules for
translation records and is loaded by both the library and the practice alert, so the two
pages always agree on what counts as approved.


## The data files

data/counties.json is the main data file, made by build_data.py. It has three parts.
"source" says where the data came from. "groups" describes the 12 census language groups:
each group's name, whether the FCC alert languages cover it, and a short note. "counties"
is a list with one entry per county (3,222 in all, including Puerto Rico municipios and
Connecticut planning regions).

Each county entry has:

- fips: the 5-digit county code, for example 15009 for Maui
- name: for example "Maui County, Hawaii"
- pop5: residents age 5 and older
- documented: people in the two language groups no FCC template covers. "e" is the
  estimate, "m" is the margin of error, and "groups" lists each group as
  [group code, estimate, margin of error].
- possible: the same, for the three groups that mix covered and uncovered languages
- covered_e: people in groups the FCC templates do cover
- risk_score and risk_rating: FEMA's overall risk (0 to 100) and its rating word.
  Both are null or "Insufficient Data" when FEMA has no rating.
- hazards: FEMA scores for five hazards shown on the county card
- top_hazards: the three highest of FEMA's 18 hazards
- priority: documented estimate times risk score divided by 100. Null when there is no
  FEMA rating. The list is sorted by this, highest first.

data/fcc_templates.json holds the FCC's 18 official English alert templates, copied from
the FCC's January 8, 2025 template document. The parts in brackets, like [LOCATION], are
filled in by officials when they send an alert.

data/local_evidence.json holds named languages from local sources, keyed by county code.
Right now it has one entry: Ilocano in Maui, from the Hawaii Department of Health. It is
kept separate from the census numbers and never added to them.

data/counties-albers-10m.json holds the county shapes for the map: the Census Bureau's 2023
cartographic boundaries, already projected to fit the map, from the us-atlas-2023 package.
It includes Connecticut's planning regions. It leaves out Puerto Rico, so
data/pr-albers.json holds Puerto Rico's 78 municipios, projected into a small inset at the
bottom right by scripts/make_pr_inset.mjs (a Node script; run it only if the shapes change). The vendor folder holds d3 and topojson-client, the two libraries the map uses.
They are copied into the repo so the site works without loading anything from another
website.


## scripts/build_data.py

Run it with python scripts/build_data.py to download everything fresh (needs the requests
package), or python scripts/build_data.py combined.csv to rebuild from a saved CSV.

download() fetches Census table C16001 for 2020-2024 and FEMA's National Risk Index county
table. C16001 counts people age 5 and older who speak English less than "very well," split
into 12 language groups, with a margin of error for each number.

The GROUPS dictionary near the top labels each group as covered, uncovered or mixed. This
is the key judgment in the whole project: if the FCC language list changes, this is the
place to update.

county_record() builds one county entry. It adds up the uncovered groups (documented gap)
and the mixed groups (possible gap). Margins of error for a sum use the Census rule: the
square root of the sum of the squared margins (moe_sum). If FEMA has no rating for a
county, risk and priority are left null instead of zero, so missing data never looks like
low risk.

county_names() builds readable names from the map files. It handles parishes in Louisiana,
independent cities in Virginia, Baltimore, St. Louis and Carson City, Connecticut's planning
regions, and Puerto Rico's municipios (named from the inset file).

write() sorts by priority and saves the full county data, the resident county-name index
and the national counts used on Home.


## The gap map: map.html and app.js

The map loads county data first, so the county picker works while the shapes load.
The shading shows outreach priority on a log scale. Gray identifies counties with
missing FEMA ratings. Selecting a county by name, shape or table calls openCounty().

showCounty() displays the county's live-alert and translation-review links. Readers
can open the survey estimates and ranges, FEMA risk comparisons and the county report.
Browsing counties on the map preserves the resident's saved place.

Opening the national weather table starts a National Weather Service request.
The table lists counties with active warnings and a documented language gap.
The resident page requests alerts for the chosen county's state and uses the
warning's geographic codes to match the county.

escapeText() makes text safe to put into the page. Use it on anything that comes from
outside, like alert text from the weather service.


## Translation records: records.js

A translation record is one translation of one FCC template into one language. Each record
stores the template type, the template version, the exact English, the language and
dialect, the translation, who wrote it, an optional source link, the version number, the
approvals, the flags, and a history list of every action.

Records are saved in the browser's localStorage under the key "alertgap-translations".
That means they stay in the browser that made them. load() reads them, and upgrade() fills
in missing fields on older records so they still work.

status() decides a record's state. It returns "flagged" (needs fixing) if anyone flagged
it or if its fill-in parts are wrong. It returns "approved" if it has 2 approvals
(APPROVALS_NEEDED). Otherwise it returns "pending" (in review).

placeholderProblems() is the fill-in check. It compares the bracketed parts in the English
with those in the translation. Every bracketed part in the English has to appear in the
translation exactly as written, at least as many times. Any bracketed text that isn't in
the English is an error, for example a translated [LUGAR]. Full-width brackets, which some
Chinese, Japanese and Korean keyboards type, are an error too. It returns a list of
problems in plain words, and an empty list means the translation passes.


## The shared library on GitHub

Shared translations live in GitHub issues, so they are the same for everyone and every reviewer
is a signed-in GitHub account.

.github/ISSUE_TEMPLATE/translation.yml is the form for a new translation: alert type, language,
dialect, translation and source link. The library's "Submit to the shared library" button opens
this form already filled in (githubSubmitUrl in records.js).

Reviewers copy the current /approve CODE command from the shared library into an issue comment.
They can also comment /flag followed by what is wrong, or /revise with new
wording on the lines below it.

.github/workflows/translations.yml runs on every new or changed translation issue or comment. It
runs scripts/build_translations.py, which reads the open issues whose title starts with
"[Translation]" and their comments through the GitHub API and applies the same rules as
records.js: no approving your own version, one review per account per version, a revision resets
the reviews, two approvals means approved, and any flag or broken fill-in part means needs fixing.
It writes data/translations.json and commits it if it changed. Never edit that file by hand.

To test the script without GitHub: python scripts/build_translations.py --fixture
tests/fixture_issues.json. That writes sample records into data/translations.json, so put the
file back (git checkout data/translations.json) before committing.

loadShared() in records.js fetches data/translations.json. The library and the practice alert show
shared records next to this browser's drafts, with a "Shared · reviewed on GitHub" or "This browser
only" badge.


## The translation library: translate.html and library.js

The library page has a form on the left for adding a translation and the list of
translations on the right.

When it opens, it loads the 18 templates into the alert-type dropdown. If the page was
opened from the map, the address carries the county, language and sometimes the template,
for example translate.html?county=15009&name=Maui%20County,%20Hawaii&lang=Ilocano.
showContext() shows the "Translating for..." banner and fills in the language.

showPlaceholderHint() runs as you type and shows a green or red chip for each fill-in part.
The submit handler refuses to save a translation that fails the fill-in check.

review() handles the three review buttons. Approve: the translator can't approve their own
work, the same name can't review twice, and a record that fails the fill-in check can't be
approved. Flag: needs a reason. Save new version: the new wording has to pass the fill-in
check, the version number goes up, and all approvals and flags are cleared so the new
wording gets reviewed from scratch. Every action is added to the record's history.

checklist() shows all 18 templates for the chosen language with their state, and a button
that picks that template in the form.

render() redraws the list, the language filter and the checklist. Most actions end by
calling save() and then render().

Export downloads every record as a JSON file. Import reads such a file and adds new records.
If a record already exists, the import keeps whichever copy has the longer history. This is
how translations move between devices until there is a shared database.


## The practice alert: practice.html and practice.js

The page shows a phone-style alert marked "PRACTICE." It loads the templates, the counties,
the local evidence and the saved translation records.

setCounty() picks the county and the default alert. The default is the template for the
county's highest-scoring hazard among the five on the county card (HAZARD_TEMPLATE), so Maui
gets Fire Warning.

fillIns() makes the practice values for the bracketed parts: the county name, a time three
hours from now, a practice sender name and ready.gov. render() puts them into the text and
highlights them.

show() is the main function. For English it shows the official wording. For one of the
FCC's languages (FCC_LANGUAGES) it says the phone will show the FCC's own version from June
12, 2028. It does not have that text, so it doesn't display it. For any other language it
looks for an approved record for that template and language. If there is one, it shows the
newest approved version with who wrote and approved it. If not, it says there is no
reviewed version yet and links to the library on that county, language and template.

The Listen button uses the browser's built-in speech and reads English only.

updateUrl() keeps the address in sync, so a practice alert can be shared as a link, for
example practice.html?county=15009&type=Fire+Warning&lang=Ilocano.


## The gap brief: brief.html and brief.js

brief.html?county=15009 shows the county brief (countyBrief). It contains the documented
and possible gap, the share of residents, the priority rank among counties that have FEMA
data, the census groups, named local languages, FEMA risk, suggested next steps,
limitations and sources.

brief.html with no county shows the national brief (nationalBrief). It adds up the
documented gap across all counties (margins combined with the same Census rule), the number
of people in counties FEMA rates relatively high or very high risk, counties with 1,000 or
more people in the gap, and the top 10.

commentText() builds the draft FCC comment from those same numbers. It has placeholders in
brackets for the sender's name, date and link. wireComment() connects the copy and download
buttons.

The print styles at the end of style.css hide the navigation and buttons when you print or
save as PDF.


## Common changes

To change which languages count as covered, edit GROUPS in scripts/build_data.py and rerun
the script. Also update FCC_LANGUAGES in practice.js.

To add a named local language for a county, add an entry to data/local_evidence.json with
the language, what the source says, the source name, a link and the dates. It then shows on
the county card, the brief and the practice alert.

To change the number of approvals needed, change APPROVALS_NEEDED in records.js.

To change what the county card shows, edit showCounty() in app.js.

To add a page, copy the header and nav from an existing page, and add the new link to the
nav on every page.


## Testing

With a local server running, set `ALERTGAP_URL` to its address. The four
`scripts/check_*.cjs` Playwright scripts exercise live alerts, translation review,
the shared library, practice warnings and printable reports. Run each with Node.

For the library and practice alert, use a private window or clear site data when you want
to start with no translations, because records stay in the browser.


## Known limits in the code

Drafts saved in this browser have typed, unverified reviewer names; shared translations use GitHub accounts. The live
alert table only uses the National Weather Service feed. Puerto Rico is an inset, not to scale. The full list of limits is on the About page.

## Home, live alerts and the gap map

`index.html` opens Live alerts at `alerts.html`. After a resident chooses a county,
that county and alert language are remembered in their browser. **Save area** also
adds the county to the switchable list. The Home tab (`welcome.html`) contains
the bilingual example, national estimates and links to each tool. Its line icons
are bundled locally under `vendor/LICENSE-lucide.txt`.

The saved-county banner and map links open `alerts.html?county=…` directly.
On `map.html`, selecting a county shows its estimates and links to the warnings
and translation checker. The header also links directly to the checker on every page.

## The simulated alert

`alert-sim.js` adds the "Practice: simulate an incoming alert" box to `alerts.html`. When you press the button it loads the 18 FCC messages from `data/fcc_templates.json`, picks the one for the chosen disaster, and fills in the bracketed parts with the saved county and demo values. After a short wait it shows a phone-style alert marked "Simulation, not a real alert". If you ticked the box and allowed notifications, it also shows a device notification through the offline worker in `home-worker.js`. Tapping it runs the worker's `notificationclick` handler, which opens the checker for that alert. Both versions link to `check.html` and `translate.html` with the county, language and alert type in the address. Nothing is sent to a server.

