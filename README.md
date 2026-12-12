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
| Language spoken at home × English ability, by county | US Census ACS 5-year, table B16001 |
| Disaster risk by county | FEMA National Risk Index |
| Languages covered by 2028 alerts | FCC multilingual WEA rule |

**Priority score** = people speaking an uncovered language with limited English × FEMA risk score ÷ 100.

## Run it

```bash
pip install requests
python scripts/build_data.py      # creates data/counties.json
python -m http.server 8000        # then open http://localhost:8000
```

If the FEMA download fails, save the NRI county table CSV from
https://hazards.fema.gov/nri/data-resources as `data/NRI_Table_Counties.csv` and run again.

## What it can't do yet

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
