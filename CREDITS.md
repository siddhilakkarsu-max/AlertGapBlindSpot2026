# Credits and licences

This file lists every significant outside component AlertGap uses, with its licence, and the AI tools used to build it.

## Code libraries bundled in the site

| Component | Used for | Licence |
|---|---|---|
| d3 (vendor/d3.min.js) | Drawing the county map | ISC (vendor/LICENSE-d3.txt) |
| topojson-client (vendor/topojson-client.min.js) | Reading the county shapes | ISC (vendor/LICENSE-topojson.txt) |
| Lucide icons, lucide-static 1.91.0 (copied into welcome.html) | Line icons on Home | ISC (vendor/LICENSE-lucide.txt) |

## Tools used only to build data or run tests

| Component | Used for | Licence |
|---|---|---|
| Python requests | Downloading public data in scripts/build_data.py | Apache 2.0 |
| pytest | Python tests in tests/ | MIT |
| Playwright | Browser tests in scripts/check_*.cjs | Apache 2.0 |
| GitHub Actions: actions/checkout, actions/setup-python | Rebuilding the shared translation library | MIT |

## Data

| Data | Used for | Licence or terms |
|---|---|---|
| US Census ACS 2020-2024, table C16001 | Language groups and English ability by county | US government work, public domain |
| US Census 2020 place and ZIP-area boundaries | Town and ZIP search | US government work, public domain |
| County shapes: Census 2023 cartographic boundaries via the us-atlas package | The map | Census data public domain; us-atlas packaging ISC (data/LICENSE-us-atlas.txt) |
| FEMA National Risk Index v1.20 | Disaster risk by county | US government work, public domain |
| FCC multilingual alert templates (Jan 8, 2025) and translations in FCC order DA 25-12, Appendix D | The 18 official alert messages and their official translations | US government work, public domain |
| National Weather Service alerts (api.weather.gov) | Live warnings for a county | US government work, public domain |
| Government of Canada weather pages (canada.ca) | Short bilingual excerpts in the Canadian pilot, with links | Government of Canada terms: non-commercial reproduction allowed with attribution |
| IFRC flood and heat-wave guidance (ifrc.org) | Reference for the flood and heat examples we wrote ourselves; no text copied | Linked as a source only |
| WMO Alerting Authority directory | Links to each country's alerting agency | Linked only, no data copied |
| GAO-26-107680 | Research on who else works on this | US government work, public domain |

## Images

| Image | Licence |
|---|---|
| Lahaina, Hawaiʻi, coast photo on Home (`assets/welcome-coast.webp`, `assets/welcome-coast-mobile.webp`) | [Photograph by Griffin Wooldridge on Pexels](https://www.pexels.com/photo/town-on-plains-on-sea-shore-16581210/), [Pexels License](https://www.pexels.com/license/). Cropped and resized for the site. |

## AI tools

| Tool | What it was used for |
|---|---|
| Claude (Anthropic) | Research on the problem and data sources. Wrote most of the code, tests and documentation, directed and reviewed by the team. Wrote the non-English interface text. |
| OpenAI Codex | Built and tested the translation checker. Wrote the two Ilocano example drafts. |

AI-written translations are labeled in the site as "AI draft (needs speaker review)". They are not presented as human or official translations. The interface translations also still need review by fluent speakers.

The team chose the problem, the data and the design, tested the site, and can explain how each part works (see docs/HOW_THE_CODE_WORKS.md).
