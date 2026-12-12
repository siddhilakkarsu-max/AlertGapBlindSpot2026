"""
Build data/counties.json for the AlertGap map.

Combines two free public datasets:
  1. US Census ACS 5-year table B16001 (language spoken at home by
     ability to speak English), county level.
  2. FEMA National Risk Index (NRI), county level.

Run:  python scripts/build_data.py
Needs: Python 3.9+ and the 'requests' package (pip install requests).

If the FEMA download fails, download the NRI county table CSV yourself from
https://hazards.fema.gov/nri/data-resources and save it as data/NRI_Table_Counties.csv
"""

import csv
import io
import json
import os
import sys
import zipfile

import requests

ACS_YEAR = "2023"
ACS_BASE = f"https://api.census.gov/data/{ACS_YEAR}/acs/acs5"
NRI_ZIP_URL = ("https://hazards.fema.gov/nri/Content/StaticDocuments/"
               "DataDownload//NRI_Table_Counties/NRI_Table_Counties.zip")

HERE = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(HERE, "..", "data")
NRI_CSV = os.path.join(DATA_DIR, "NRI_Table_Counties.csv")
OUT_JSON = os.path.join(DATA_DIR, "counties.json")

# Languages the FCC will cover in Wireless Emergency Alerts by June 2028:
# English plus these 13 (source: fcc.gov multilingual WEA page).
# A census language group counts as "covered" if its name starts with one of these.
FCC_COVERED = [
    "Spanish", "Chinese", "Tagalog", "Vietnamese", "Arabic", "French",
    "Korean", "Russian", "Haitian", "German", "Hindi", "Portuguese", "Italian",
]

# FEMA NRI hazard columns we show (risk score columns end in _RISKS).
HAZARDS = {
    "WFIR": "Wildfire",
    "HRCN": "Hurricane",
    "RFLD": "River flooding",
    "CFLD": "Coastal flooding",
    "TRND": "Tornado",
    "ERQK": "Earthquake",
    "HWAV": "Heat wave",
    "WNTW": "Winter weather",
}


def is_covered(group_name):
    return any(group_name.startswith(c) for c in FCC_COVERED)


def get_language_variables():
    """Read the B16001 variable list and keep the 'less than very well' ones.

    Returns {variable_code: language_group_name}.
    """
    url = f"{ACS_BASE}/groups/B16001.json"
    meta = requests.get(url, timeout=60).json()["variables"]
    out = {}
    for code, info in meta.items():
        if not code.endswith("E"):          # skip margins of error etc.
            continue
        label = info["label"]               # e.g. Estimate!!Total:!!Hmong:!!Speak English less than "very well"
        parts = [p.strip().rstrip(":") for p in label.split("!!")]
        if len(parts) >= 4 and parts[-1].startswith("Speak English less than"):
            out[code] = parts[-2]
    if not out:
        sys.exit("Could not find B16001 variables - check ACS_YEAR.")
    return out


def get_county_language_data(var_map):
    """Download 'less than very well' counts for every county."""
    codes = list(var_map)
    rows_by_fips = {}
    # The Census API allows ~50 variables per call, so ask in chunks.
    for i in range(0, len(codes), 45):
        chunk = codes[i:i + 45]
        params = {"get": "NAME," + ",".join(chunk),
                  "for": "county:*", "in": "state:*"}
        key = os.environ.get("CENSUS_API_KEY")
        if key:
            params["key"] = key
        res = requests.get(ACS_BASE, params=params, timeout=120)
        res.raise_for_status()
        table = res.json()
        header, body = table[0], table[1:]
        for row in body:
            rec = dict(zip(header, row))
            fips = rec["state"] + rec["county"]
            entry = rows_by_fips.setdefault(fips, {"name": rec["NAME"], "langs": {}})
            for code in chunk:
                val = rec.get(code)
                n = int(val) if val not in (None, "", "null") and int(val) > 0 else 0
                entry["langs"][var_map[code]] = n
        print(f"  census: got variables {i + 1}-{i + len(chunk)}")
    return rows_by_fips


def load_nri():
    """Return {county_fips: {...risk fields...}} from the FEMA NRI table."""
    if not os.path.exists(NRI_CSV):
        print("Downloading FEMA National Risk Index (county table)...")
        try:
            res = requests.get(NRI_ZIP_URL, timeout=300)
            res.raise_for_status()
            zf = zipfile.ZipFile(io.BytesIO(res.content))
            name = next(n for n in zf.namelist() if n.lower().endswith(".csv"))
            with open(NRI_CSV, "wb") as f:
                f.write(zf.read(name))
        except Exception as err:
            sys.exit(f"FEMA download failed ({err}). Download the county CSV from "
                     "https://hazards.fema.gov/nri/data-resources and save it as "
                     f"{NRI_CSV}")

    out = {}
    with open(NRI_CSV, newline="", encoding="utf-8-sig") as f:
        for row in csv.DictReader(f):
            fips = (row.get("STCOFIPS") or "").zfill(5)
            if not fips.strip("0"):
                continue

            def num(col):
                try:
                    return float(row.get(col) or 0)
                except ValueError:
                    return 0.0

            hazards = {label: round(num(f"{code}_RISKS"), 1)
                       for code, label in HAZARDS.items()}
            out[fips] = {
                "risk_score": round(num("RISK_SCORE"), 1),   # 0-100 percentile
                "risk_rating": row.get("RISK_RATNG", ""),
                "hazards": hazards,
            }
    return out


def main():
    os.makedirs(DATA_DIR, exist_ok=True)

    print("Reading census language table definitions...")
    var_map = get_language_variables()
    groups = sorted(set(var_map.values()))
    uncovered = [g for g in groups if not is_covered(g)]
    print(f"  {len(groups)} language groups, {len(uncovered)} not covered by FCC alerts")

    print("Downloading county language data...")
    lang = get_county_language_data(var_map)

    nri = load_nri()

    counties = []
    for fips, rec in lang.items():
        langs = rec["langs"]
        unc = {g: n for g, n in langs.items() if not is_covered(g) and n > 0}
        uncovered_total = sum(unc.values())
        risk = nri.get(fips, {"risk_score": 0, "risk_rating": "", "hazards": {}})
        top_hazards = sorted(risk["hazards"].items(), key=lambda kv: -kv[1])[:3]

        counties.append({
            "fips": fips,
            "name": rec["name"],
            "uncovered_lep": uncovered_total,       # people who speak an uncovered
                                                    # language AND English < "very well"
            "top_uncovered": sorted(unc.items(), key=lambda kv: -kv[1])[:5],
            "risk_score": risk["risk_score"],
            "risk_rating": risk["risk_rating"],
            "top_hazards": [[h, s] for h, s in top_hazards if s > 0],
            # Simple, explainable priority: people at risk of not understanding
            # an alert, weighted by how disaster-prone the county is.
            "priority": round(uncovered_total * risk["risk_score"] / 100),
        })

    counties.sort(key=lambda c: -c["priority"])
    output = {
        "source": {
            "census": f"ACS {ACS_YEAR} 5-year, table B16001",
            "risk": "FEMA National Risk Index, county table",
            "fcc_covered": FCC_COVERED,
        },
        "uncovered_groups": uncovered,
        "counties": counties,
    }
    with open(OUT_JSON, "w", encoding="utf-8") as f:
        json.dump(output, f)
    print(f"Wrote {len(counties)} counties to {OUT_JSON}")
    print("Top 10 counties by priority:")
    for c in counties[:10]:
        print(f"  {c['name']}: {c['uncovered_lep']:,} people, risk {c['risk_score']}")


if __name__ == "__main__":
    main()
