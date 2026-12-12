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
| Language groups × English ability, by county | US Census ACS 2019–2023, table C16001 (summary file) |
| Detailed languages × English ability, by state | US Census ACS 2019–2023, table B16001 (summary file) |
| Disaster risk by county | FEMA National Risk Index v1.20 (December 2025) |
| Languages covered by 2028 alerts | FCC multilingual WEA rule |
| Official English wording of the 18 alerts | FCC Required Multilingual WEA Templates (Jan 8, 2025) → `data/fcc_templates.json` |

**Method:** the census only publishes 12 language groups per county. We split each county's
mixed groups using its state's detailed language mix, drop languages the FCC covers, and add up
the rest. This is an **estimate**.

**Priority score** = estimated people speaking an uncovered language with limited English × FEMA risk score ÷ 100.

## Run it

```bash
python -m http.server 8000        # then open http://localhost:8000
```

The data file `data/counties.json` is included. To rebuild it from the public sources:

```bash
pip install requests
python scripts/build_data.py
```

## What it can't do yet

- County numbers are estimates that assume each county's language mix matches its state's.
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
