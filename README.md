# AlertGap: emergency alerts in your language

**Live site:** https://siddhilakkarsu-max.github.io/AlertGapBlindSpot2026/

## Summary

AlertGap maps where emergency phone alerts will still miss people because of language, and gives communities a reviewed way to translate those alerts before the next disaster.

## Problem

From June 2028, US phone alerts must be available in English and 13 more languages. That still leaves out languages like Ilocano, Hmong, Samoan, Marshallese, Navajo and Somali. Combining Census language data for all 3,222 counties with FEMA's National Risk Index, we found 1.8 million people with limited English who speak a language the 2028 alerts won't cover, 1.2 million of them in high-risk counties. Machine translation is weakest in exactly these less common languages. We found no public, nationwide map of this gap next to disaster risk, and no open, reviewed translations of the FCC's 18 official alert messages.

## What it does

Search any county, town or ZIP code to see its gap, with margins of error, and its biggest hazards. See the official alerts in your language, check a translation side by side, and contribute one. A translation counts only after two different fluent speakers approve it, and nobody can approve their own wording. AlertGap also shows live National Weather Service warnings, a ranked national map, and a one-page county brief with a draft FCC comment.

## Who it helps

Residents with limited English, community translators who want to protect their neighbors, and emergency managers deciding where to start.

## What it can't do yet

Census data groups languages, so we map groups, not single languages, and the numbers are survey estimates. Community translations are not official. Our Ilocano examples are AI drafts that no speaker has reviewed yet, and a planned Maui pilot has no partner yet. AI tools wrote most of our code; we directed, tested and can explain it. The full list is under "What it can't do yet" below.

## How to run it

The easiest way: open the live site link above. Nothing to install.

To run it on your own computer, you need Python 3. From the repository folder:

```bash
python -m http.server 8000
```

Then open http://localhost:8000 in a browser. All data files are included, so no downloads or keys are needed. "Run it" further down explains how to rebuild the data and run the tests.

## Details

**Who will US emergency alerts still miss?**

After the 2023 Maui wildfire, the FCC voted to send Wireless Emergency Alerts in 13
more languages. The deadline is now **June 12, 2028**, and until then alerts go out in
English and Spanish only. Even in 2028, the 13 languages are the most common
*nationwide*, so languages concentrated in specific disaster-prone places are left out.

**Home** (`index.html`) opens with a bilingual warning example. Select **View local alerts** to choose a U.S. county and read its current weather warnings on `alerts.html`. Use **Check a translation** in the main navigation to go straight to the checker.

1. **Gap map** (`map.html`): ranks US counties by how many residents speak a
   language the FCC's alerts won't cover, speak English less than "very well," and face
   high disaster risk. Also lists live NWS alerts in counties with a gap.
2. **Practice alert** (`practice.html`): shows a fictional local example with official or
   reviewed wording where available. A resident can listen with a matching device voice and
   check the danger, action, affected place and deadline that appear in the example.
3. **Community translation library** (`translate.html`): native speakers translate the 18
   official alert templates. A translation is approved only after two other people check
   it, and it can't be submitted or approved if it breaks the fill-in parts
   ([LOCATION], [TIME], [SENDING AGENCY], [URL]).
4. **Gap brief** (`brief.html`): a printable brief for a county's emergency manager, and a
   national summary with a draft comment for FCC dockets 15-91 and 15-94.
5. **Check a translation** (`check.html`): compare a local warning example with its English
   original, highlight wording and save feedback about that version.

## Key phrase: "After the headlines"

After the Maui wildfire, the FCC promised emergency alerts in 13 more languages, then
pushed the deadline to 2028, and even that fix skips languages concentrated in disaster
zones. We mapped the high-risk counties where residents will still get no alert in their
language and built a peer-reviewed way for those communities to translate alerts themselves.

## Data

| Data | Source |
|---|---|
| Language groups × English ability, by county, with margins of error | US Census ACS 2020–2024, table C16001 (summary file) |
| Disaster risk by county (overall + 5 hazards) | FEMA National Risk Index v1.20 (December 2025) |
| Languages covered by 2028 alerts | FCC multilingual WEA rule |
| Official English wording of the 18 alerts | FCC Required Multilingual WEA Templates (Jan 8, 2025) → `data/fcc_templates.json` |
| County shapes (incl. Connecticut planning regions; Puerto Rico as an inset) | US Census Bureau 2023 cartographic boundaries, via us-atlas-2023 → `data/counties-albers-10m.json`, `data/pr-albers.json` |

**Method:** each of the 12 census language groups is labeled covered, uncovered or mixed.
The **documented gap** is the uncovered groups; the **possible gap** is the mixed groups, kept
separate. Sums carry a Census-method margin of error. We do not assign state or regional language
detail to counties.

**Outreach priority** = documented gap × FEMA risk score ÷ 100. It ranks where to start; it does
not count people who will miss a future alert.
Where FEMA has no rating ("Insufficient Data", which covers all 78 Puerto Rico municipios in
v1.20), risk and priority are left empty and shown as "No FEMA data". Those places are listed
after the ranked counties, never ranked as low risk.

## Live alerts for my area

Town and ZIP search uses US Census 2020 place and ZIP-area boundaries. The resident picks
the county when a search returns multiple matches. Postal-only ZIP codes and newer boundaries
may be missing. The search downloads only the requested lookup file.

Choose a county on the live alerts page to see its weather warnings. The page remembers the
county on this device and checks the National Weather Service while the page is open.
Choosing a county on the gap map opens its planning information. Its **View live alerts**
link takes that county directly to the warnings page. The live result shows the agency's wording and affected area.
County matches use NWS SAME codes. A missing match does not establish that an area is safe.

The panel checks the same alert's CAP message for agency wording in the selected language.
If none is available, supported browsers can translate on the device. Machine wording is
labeled and the original stays visible. The last successful county result is saved on this
device. Once the home and live-alert pages have been cached on a supported browser, reopening
**Live alerts** offline shows the last saved check and marks current conditions as unknown. This feed does not cover all
local evacuation orders or send closed-app notifications.

Run `node scripts/check_live_alerts.cjs` against a local server using the same Playwright
environment as the review-flow test.

## Shared translation library (how reviews work)

Each shared translation is a GitHub issue made with the "Translation of an FCC alert" form. The
library's "Submit to the shared library" button fills that form in. Reviewers comment with the
version-specific `/approve CODE` shown in the library, or `/flag <what is wrong>`.
Anyone can comment `/revise` with new wording below it, which starts a
new version and clears the reviews. A translation is approved after two approvals of the current
version from two GitHub accounts other than the people who wrote it, and only if its fill-in parts
are intact. The workflow `.github/workflows/translations.yml` runs `scripts/build_translations.py`
after every issue or comment and commits `data/translations.json`, which the site reads.

Approved corrections improve the shared translation library. AlertGap does not use review submissions to train a model.

## Run it

Open **Check a translation** from the main navigation and choose a place and language. You can also open it for a specific county from the gap map, or pick a country under **Try a demo outside the U.S.** on Home.
All 250 entries in the source catalog have examples. The US and Canada use government wording. The other 248 use AlertGap flood and heat examples based on IFRC preparedness guidance. Their bundled translations start as drafts for community review.
For 126 other countries and areas, Sources links to the issuing agency's record in the World Meteorological Organization directory.
In the US, adding a county sorts the 18 warnings by available local hazard scores. The Canadian city field suggests 20 cities and also accepts typed names.
**Pick a warning** opens a side panel with every example for that country. Choosing one returns to the warning in the selected language.
The checker remembers the city, language and warning. Other language choices without interface translations use an
explicit English interface fallback. Warning translation availability is tracked separately.
The new interface translations are AI-assisted and still need review by fluent speakers.
The checker creates fictional examples on the device. Live NWS alerts use a separate feed.

The checker includes 18 English templates and 237 imported wordings across 14 language/script
options from [FCC order DA 25-12, Appendix D](https://docs.fcc.gov/public/attachments/DA-25-12A1.pdf#page=29).
The importer skips rows with mismatched fields and two Spanish warning rows with a severity discrepancy.
See `scripts/import_fcc_translations.py` to reproduce the import. Two Ilocano examples (fire and earthquake)
start as AI drafts. They need fluent-speaker review. County census data suggests language groups;
the resident chooses their language. The Canadian pilot uses bilingual government excerpts for [tornado](https://www.canada.ca/en/services/environment/weather/severeweather/severe-thunderstorms-tornadoes.html) and [blizzard](https://www.canada.ca/en/services/environment/weather/severeweather/weather-alerts.html) warnings.
Canadian examples use the selected area. City-level hazard rankings and live Canadian alerts are outside this pilot.

Reports are saved in the current browser. A reviewer can download a report or open a GitHub issue draft
to send it to the team. Local library approvals use distinct self-entered names. A wording edit starts a
new review version. To run the phone regression test against a running app with Playwright available,
set `ALERTGAP_URL` to its local address and run `node scripts/check_review_flow.cjs`.

See the [code guide](docs/HOW_THE_CODE_WORKS.md) and the [planned Maui County Ilocano pilot](docs/PILOT_MAUI.md).

```bash
python -m http.server 8000        # then open http://localhost:8000
```

The data file `data/counties.json` is included. To rebuild it from the public sources:

```bash
pip install requests
python scripts/build_data.py
```

(`python scripts/build_data.py combined.csv` rebuilds from a saved combined file instead of downloading.)

## What it can't do yet

- It can't name the exact language in each county, only the census language group.
- The census groups some languages (Ilocano is counted with Samoan, Hawaiian and other
  Austronesian languages), so the map shows language **groups**, not single languages.
- Census figures are survey estimates with margins of error.
- Community translations are **not** official FCC wording, and are labeled that way.
- The shared translation library uses GitHub accounts to distinguish reviewers. Language
  skills are self-reported, and needing an account is a barrier.
  Drafts saved "in this browser" stay there.

The full list is on the About page, under Limitations.

## Who else works on this (what we searched)

- **GAO (January 2026):** found that from December 2019 to December 2024 state and local alerting
  authorities mostly sent English-only phone alerts, while NWS sends them in English and Spanish.
  ([GAO-26-107680](https://www.gao.gov/products/gao-26-107680))
- **National Weather Service:** pilots AI translation of some forecasts and warnings into Spanish,
  Simplified Chinese, Vietnamese, French and Samoan, in about a quarter of forecast offices as of
  December 2025 (same GAO report).
- **FCC:** template alerts in English + 13 languages + ASL, required by June 12, 2028.
- **Reviewed message libraries:** Portland PublicAlerts (1,200+ messages, 26–32 languages) and
  California OES (sample messages in 20 languages) already publish reviewed wording. AlertGap links
  to them instead of duplicating them.
- **Washington State Emergency Management** maps languages for its own counties, without disaster risk.
- **FEMA** analyzes the languages of affected areas after each disaster, internally.

**What we didn't find:** a public, nationwide county map that separates languages the 2028 FCC
templates cover from those they don't, set beside FEMA risk, plus an open two-reviewer record for
translating those exact 18 templates.

## AI tools used

Claude (Anthropic) was used for research on the problem and data sources, and wrote most of the
code, tests and documentation, directed and reviewed by the team. OpenAI Codex built and tested the
translation checker and drafted the two Ilocano examples, which are labeled as AI drafts.

## Credits and licences

Every outside library, data source, image and AI tool, with its licence, is listed in [CREDITS.md](CREDITS.md).
