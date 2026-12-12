# AlertGap

**Who will US emergency alerts still miss?**

After the 2023 Maui wildfire, the FCC voted to send Wireless Emergency Alerts in 13
more languages. The deadline is now **June 12, 2028**, and until then alerts go out in
English and Spanish only. Even in 2028, the 13 languages are the most common
*nationwide*, so languages concentrated in specific disaster-prone places are left out.

AlertGap has two parts:

1. **Gap map:** ranks every US county by how many residents speak a language the
   FCC's alerts won't cover, speak English less than "very well," and face high
   disaster risk.
2. **Community translation library:** native speakers translate official English
   alert wording into those languages. A translation is approved only after two
   other people check it.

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

**Method:** each of the 12 census language groups is labeled covered, uncovered or mixed.
The **documented gap** is the uncovered groups; the **possible gap** is the mixed groups, kept
separate. Sums carry a Census-method margin of error. We do not assign state or regional language
detail to counties.

**Outreach priority** = documented gap × FEMA risk score ÷ 100. It ranks where to start; it does
not count people who will miss a future alert.

## Run it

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
- The translation library saves to one browser in this demo. Next step: a shared database.

## Who else works on this (what we searched)

- Washington State Emergency Management has a language map for its own counties, without disaster risk.
- FEMA analyzes the languages of affected areas after each disaster, internally.
- Translators Without Borders does volunteer humanitarian translation.

We did not find a public, nationwide map crossing disaster risk with languages
the 2028 alerts won't cover.

## AI tools used

Claude (Anthropic) was used for research on the problem and data sources, and to help
write the code. All data comes from the public sources above.
