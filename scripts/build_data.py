"""
Build data/counties.json for the AlertGap map.

Data (all free, no API key needed):
  1. US Census ACS 2019-2023 5-year table-based summary files
     - C16001 (12 language groups x English ability) for every county
     - B16001 (42 language groups x English ability) for every state
  2. FEMA National Risk Index v1.20, county table (OpenFEMA)
  3. County names: us-atlas county shapes (data/counties-albers-10m.json)

Method
  The FCC's 2028 emergency alerts cover English + 13 languages. The census
  county table only has 12 groups. Three of them ("Other Asian and Pacific Island",
  "Other and unspecified", "Other Indo-European") plus parts of two others
  ("Russian, Polish, or other Slavic", "German or other West Germanic") contain
  languages the FCC does not cover. For each county we split those groups into
  specific languages using that state's detailed (B16001) mix, then drop the
  covered languages (German, Russian, Italian, Portuguese, Hindi). The result is
  an ESTIMATE of residents who speak an uncovered language and speak English
  less than "very well".

Run:  pip install requests
      python scripts/build_data.py
"""

import csv
import io
import json
import os
import zipfile

import requests

SF = ("https://www2.census.gov/programs-surveys/acs/summary_file/2023/"
      "table-based-SF/data/5YRData/acsdt5y2023-{}.dat")
NRI_ZIP = ("https://www.fema.gov/about/reports-and-data/openfema/nri/v120/"
           "NRI_Table_Counties.zip")

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")

# County group column (C16001, "speak English less than very well") -> the
# detailed B16001 language groups inside it, with their B16001 column.
GROUPS = {
    "C16001_E011": {"German": "B16001_E020",
                    "Yiddish, Pennsylvania Dutch or other West Germanic languages": "B16001_E023"},
    "C16001_E014": {"Russian": "B16001_E029", "Polish": "B16001_E032",
                    "Serbo-Croatian": "B16001_E035",
                    "Ukrainian or other Slavic languages": "B16001_E038"},
    "C16001_E017": {"Italian": "B16001_E014", "Portuguese": "B16001_E017",
                    "Greek": "B16001_E026", "Armenian": "B16001_E041",
                    "Persian (incl. Farsi, Dari)": "B16001_E044",
                    "Gujarati": "B16001_E047", "Hindi": "B16001_E050",
                    "Urdu": "B16001_E053", "Punjabi": "B16001_E056",
                    "Bengali": "B16001_E059",
                    "Nepali, Marathi, or other Indic languages": "B16001_E062",
                    "Other Indo-European languages": "B16001_E065"},
    "C16001_E032": {"Telugu": "B16001_E068", "Tamil": "B16001_E071",
                    "Malayalam, Kannada, or other Dravidian languages": "B16001_E074",
                    "Japanese": "B16001_E080", "Hmong": "B16001_E086",
                    "Thai, Lao, or other Tai-Kadai languages": "B16001_E095",
                    "Khmer": "B16001_E092",
                    "Ilocano, Samoan, Hawaiian, or other Austronesian languages": "B16001_E104",
                    "Other languages of Asia": "B16001_E098"},
    "C16001_E038": {"Hebrew": "B16001_E110",
                    "Amharic, Somali, or other Afro-Asiatic languages": "B16001_E113",
                    "Navajo": "B16001_E122",
                    "Other Native languages of North America": "B16001_E125",
                    "Yoruba, Twi, Igbo, or other languages of Western Africa": "B16001_E116",
                    "Swahili or other languages of Central, Eastern, and Southern Africa": "B16001_E119",
                    "Other and unspecified languages": "B16001_E128"},
}
COVERED_HERE = {"German", "Russian", "Italian", "Portuguese", "Hindi"}

HAZARDS = {
    "AVLN": "Avalanche", "CFLD": "Coastal flooding", "CWAV": "Cold wave",
    "DRGT": "Drought", "ERQK": "Earthquake", "HAIL": "Hail", "HWAV": "Heat wave",
    "HRCN": "Hurricane", "ISTM": "Ice storm", "LNDS": "Landslide",
    "LTNG": "Lightning", "IFLD": "Inland flooding", "SWND": "Strong wind",
    "TRND": "Tornado", "TSUN": "Tsunami", "VLCN": "Volcanic activity",
    "WFIR": "Wildfire", "WNTW": "Winter weather",
}


def read_sf(table, prefix):
    """Yield (geo_id, {column: value}) rows for one geography level."""
    text = requests.get(SF.format(table), timeout=600).text
    lines = text.split("\n")
    head = lines[0].split("|")
    for line in lines[1:]:
        if line.startswith(prefix):
            yield line.split("|")[0], dict(zip(head, line.split("|")))


def num(x):
    try:
        return max(0.0, float(x))
    except (TypeError, ValueError):
        return 0.0


def county_names():
    topo = json.load(open(os.path.join(DATA, "counties-albers-10m.json")))
    states = {g["id"]: g["properties"]["name"]
              for g in topo["objects"]["states"]["geometries"]}
    names = {}
    for g in topo["objects"]["counties"]["geometries"]:
        fips, st = g["id"], states.get(g["id"][:2], "")
        if st == "Louisiana":
            kind = " Parish"
        elif st in ("Alaska", "District of Columbia"):
            kind = ""
        elif st == "Virginia" and int(fips[2:]) >= 500:
            kind = " city"
        else:
            kind = " County"
        names[fips] = f'{g["properties"]["name"]}{kind}, {st}'
    # Connecticut switched from counties to planning regions in 2022; the census
    # uses the new region codes, which the county shapes file does not have.
    for fips in [f"09{n}" for n in range(110, 200, 10)]:
        names.setdefault(fips, f"Connecticut planning region {fips}")
    names.setdefault("02063", "Chugach Census Area, Alaska")
    names.setdefault("02066", "Copper River Census Area, Alaska")
    return names


def main():
    print("Census: state detail (B16001)...")
    state_mix = {}
    for geo, row in read_sf("b16001", "0400000US"):
        state_mix[geo[9:]] = {lang: num(row.get(col))
                              for g in GROUPS.values() for lang, col in g.items()}

    print("Census: county groups (C16001)...")
    est = {}
    for geo, row in read_sf("c16001", "0500000US"):
        fips = geo[9:]
        mix = state_mix.get(fips[:2])
        if not mix:
            continue
        langs = {}
        for gcol, members in GROUPS.items():
            county_lep = num(row.get(gcol))
            state_total = sum(mix[l] for l in members)
            if not county_lep or not state_total:
                continue
            for lang in members:
                if lang not in COVERED_HERE and mix[lang]:
                    langs[lang] = langs.get(lang, 0) + county_lep * mix[lang] / state_total
        est[fips] = langs

    print("FEMA National Risk Index...")
    z = zipfile.ZipFile(io.BytesIO(requests.get(NRI_ZIP, timeout=600).content))
    name = next(n for n in z.namelist() if n.startswith("NRI_Table") and n.endswith(".csv"))
    risk = {}
    for row in csv.DictReader(io.StringIO(z.read(name).decode("utf-8-sig"))):
        fips = row["STCOFIPS"].zfill(5)
        hz = sorted(((HAZARDS[k], round(num(row.get(k + "_RISKS")), 1)) for k in HAZARDS),
                    key=lambda kv: -kv[1])
        risk[fips] = (round(num(row["RISK_SCORE"]), 1), row["RISK_RATNG"],
                      [[h, s] for h, s in hz[:3] if s > 0])

    write_json(est, risk)


def write_json(est, risk):
    names = county_names()
    counties = []
    for fips, langs in est.items():
        score, rating, hz = risk.get(fips, (0, "", []))
        total = round(sum(langs.values()))
        top = sorted(langs.items(), key=lambda kv: -kv[1])[:3]
        counties.append({
            "fips": fips,
            "name": names.get(fips, "Puerto Rico" if fips.startswith("72") else fips),
            "uncovered_lep": total,
            "top_uncovered": [[l, round(v)] for l, v in top if round(v) > 0],
            "risk_score": score,
            "risk_rating": rating,
            "top_hazards": hz,
            "priority": round(total * score / 100),
        })
    counties.sort(key=lambda c: -c["priority"])
    out = {
        "source": {
            "census": "ACS 2019-2023 5-year summary files: C16001 (county), B16001 (state)",
            "risk": "FEMA National Risk Index v1.20 (December 2025), county table",
            "method": "County 'other' language groups split by each state's detailed mix; estimate",
        },
        "counties": counties,
    }
    with open(os.path.join(DATA, "counties.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    print(f"Wrote {len(counties)} counties. Top 10:")
    for c in counties[:10]:
        print(f"  {c['name']}: ~{c['uncovered_lep']:,} people, risk {c['risk_score']}")


if __name__ == "__main__":
    main()
