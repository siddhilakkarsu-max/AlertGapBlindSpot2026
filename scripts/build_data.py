"""
Build data/counties.json for the AlertGap map.

Data (all free, no API key needed):
  1. US Census ACS 2020-2024 5-year table-based summary file, table C16001
     (language spoken at home x ability to speak English, ages 5+), every county,
     with estimates (E) and margins of error (M).
  2. FEMA National Risk Index v1.20 (December 2025), county table (OpenFEMA).
  3. County names: us-atlas county shapes (data/counties-albers-10m.json).

Method (see About page)
  The FCC's 2028 template alerts cover English + 13 languages. C16001 has 12
  language groups. We count people who speak English less than "very well" and
  label each group:
    covered    - every language in the group gets an FCC template
    uncovered  - no language in the group gets an FCC template
    mixed      - the group contains both covered and uncovered languages
  "Documented gap" = the uncovered groups. "Possible gap" = the mixed groups,
  kept separate because the census does not say how they split. Margins of error
  for sums use the Census approximation sqrt(sum of squared MOEs).
  We do NOT assign state or regional language detail to counties.

Run:  pip install requests
      python scripts/build_data.py
"""

import csv
import io
import json
import math
import os
import sys
import zipfile

C16001_URL = ("https://www2.census.gov/programs-surveys/acs/summary_file/2024/"
              "table-based-SF/data/5YRData/acsdt5y2024-c16001.dat")
NRI_ZIP = ("https://www.fema.gov/about/reports-and-data/openfema/nri/v120/"
           "NRI_Table_Counties.zip")

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "..", "data")

# C16001 "speak English less than very well" columns, by group.
GROUPS = {
    "005": ("Spanish", "covered", ""),
    "008": ("French, Haitian, or Cajun", "covered", ""),
    "011": ("German or other West Germanic languages", "mixed",
            "German is covered; Yiddish, Pennsylvania Dutch and others are not"),
    "014": ("Russian, Polish, or other Slavic languages", "mixed",
            "Russian is covered; Polish, Ukrainian, Serbo-Croatian and others are not"),
    "017": ("Other Indo-European languages", "mixed",
            "Hindi, Italian and Portuguese are covered; Persian, Armenian, Punjabi, Urdu, "
            "Bengali, Gujarati, Greek and others are not"),
    "020": ("Korean", "covered", ""),
    "023": ("Chinese (incl. Mandarin, Cantonese)", "covered", ""),
    "026": ("Vietnamese", "covered", ""),
    "029": ("Tagalog (incl. Filipino)", "covered", ""),
    "032": ("Other Asian and Pacific Island languages", "uncovered",
            "Includes Japanese, Hmong, Khmer, Thai, Lao, Ilocano, Samoan, Hawaiian, "
            "Chamorro, Marshallese, Tamil, Telugu and others"),
    "035": ("Arabic", "covered", ""),
    "038": ("Other and unspecified languages", "uncovered",
            "Includes Navajo and other Native languages, Somali, Amharic, Hebrew, "
            "West African languages, Swahili and others"),
}

# FEMA hazard columns: the five shown on each county card, then all 18 for "top risks".
SHOWN = {"WFIR": "Wildfire", "HRCN": "Hurricane", "TRND": "Tornado",
         "CFLD": "Coastal flooding", "IFLD": "Inland (river) flooding"}
ALL_HAZARDS = {
    "AVLN": "Avalanche", "CFLD": "Coastal flooding", "CWAV": "Cold wave",
    "DRGT": "Drought", "ERQK": "Earthquake", "HAIL": "Hail", "HWAV": "Heat wave",
    "HRCN": "Hurricane", "ISTM": "Ice storm", "LNDS": "Landslide",
    "LTNG": "Lightning", "IFLD": "Inland (river) flooding", "SWND": "Strong wind",
    "TRND": "Tornado", "TSUN": "Tsunami", "VLCN": "Volcanic activity",
    "WFIR": "Wildfire", "WNTW": "Winter weather",
}


def num(x):
    """Census/FEMA value -> float, or None if missing/suppressed (negative codes)."""
    try:
        v = float(x)
    except (TypeError, ValueError):
        return None
    return v if v >= 0 else None


# Margin of error for a sum of estimates (Census approximation): square root of the sum of squares.
def moe_sum(moes):
    return round(math.sqrt(sum((m or 0) ** 2 for m in moes)))


# Downloading the source data

# Downloads Census table C16001 (one row per geography; we keep counties, whose GEO_ID starts with
# 0500000US) and FEMA's county table. Returns two dictionaries keyed by 5-digit county code.
def download():
    import requests
    print("Census: C16001 (2020-2024) for all geographies...")
    census_response = requests.get(C16001_URL, timeout=600)
    census_response.raise_for_status()
    lines = census_response.text.splitlines()
    head = lines[0].split("|")
    census = {}
    for line in lines:
        if line.startswith("0500000US"):
            row = dict(zip(head, line.split("|")))
            census[row["GEO_ID"][9:]] = row

    print("FEMA: National Risk Index v1.20 county table...")
    risk_response = requests.get(NRI_ZIP, timeout=600)
    risk_response.raise_for_status()
    z = zipfile.ZipFile(io.BytesIO(risk_response.content))
    name = next(n for n in z.namelist() if n.startswith("NRI_Table") and n.endswith(".csv"))
    nri = {r["STCOFIPS"].zfill(5): r
           for r in csv.DictReader(io.StringIO(z.read(name).decode("utf-8-sig")))}
    return census, nri


# Turning the source data into county records

def county_record(fips, get_c, get_r, names):
    """get_c(col) -> C16001 value (e.g. 'E032'); get_r(col) -> NRI value."""
    groups = []
    for code, (label, cls, note) in GROUPS.items():
        e, m = num(get_c("E" + code)), num(get_c("M" + code))
        groups.append({"code": code, "class": cls,
                       "e": round(e) if e is not None else None,
                       "m": round(m) if m is not None else None})

    # Adds up the groups of one class, with a combined margin of error.
    def total(cls):
        g = [x for x in groups if x["class"] == cls and x["e"] is not None]
        return {"e": sum(x["e"] for x in g), "m": moe_sum(x["m"] for x in g),
                # [group code, estimate, margin of error]; names live in "groups" at the top
                "groups": [[x["code"], x["e"], x["m"]] for x in groups if x["class"] == cls]}

    # Documented gap = uncovered groups; possible gap = mixed groups; covered kept for context.
    documented, possible, covered = total("uncovered"), total("mixed"), total("covered")
    rating = (get_r("RISK_RATNG") or "").strip()
    score = num(get_r("RISK_SCORE"))
    # FEMA rates some areas (all of Puerto Rico in v1.20) "Insufficient Data".
    # Missing is not zero: keep it as null so it is never shown or ranked as low risk.
    has_risk = score is not None and rating not in ("", "Insufficient Data")
    if has_risk:
        scores = {label: num(get_r(code + "_RISKS")) for code, label in ALL_HAZARDS.items()}
        hazards = {label: round(scores[label], 1) if scores[label] is not None else None
                   for label in SHOWN.values()}
        top = sorted(((label, round(value, 1)) for label, value in scores.items() if value is not None),
                     key=lambda kv: -kv[1])[:3]
    else:
        hazards, top = None, []
    pop = num(get_c("E001"))
    return {
        "fips": fips,
        "name": names.get(fips, fips),
        "pop5": round(pop) if pop is not None else None,
        "documented": documented,
        "possible": possible,
        "covered_e": covered["e"],
        "risk_score": round(score, 1) if has_risk else None,
        "risk_rating": rating if has_risk else "Insufficient Data",
        "hazards": hazards,
        "top_hazards": [[h, s] for h, s in top if s > 0],
        # Outreach priority: documented gap weighted by relative FEMA risk.
        # Null when FEMA has no rating: such counties are listed separately, not ranked.
        "priority": round(documented["e"] * score / 100) if has_risk else None,
    }


# Readable county names ("Maui County, Hawaii") from the map file, with fixes for places the
# map file names differently or leaves out.
def county_names():
    topo = json.load(open(os.path.join(DATA, "counties-albers-10m.json"), encoding="utf-8"))
    states = {g["id"]: g["properties"]["name"] for g in topo["objects"]["states"]["geometries"]}
    names = {}
    for g in topo["objects"]["counties"]["geometries"]:
        fips, st = g["id"], states.get(g["id"][:2], "")
        if st == "Louisiana":
            kind = " Parish"
        elif st in ("Alaska", "District of Columbia"):
            kind = ""
        elif st == "Connecticut":
            kind = " Planning Region"   # Connecticut's 2022 planning regions replaced its counties
        elif (st == "Virginia" and int(fips[2:]) >= 500) or fips in ("24510", "29510"):
            kind = " city"           # independent cities: VA, Baltimore, St. Louis
        elif fips == "32510":
            kind = ""                # Carson City, Nevada
        else:
            kind = " County"
        names[fips] = f'{g["properties"]["name"]}{kind}, {st}'
    # Puerto Rico is not on the Albers USA map; its municipios come from the inset file.
    pr = json.load(open(os.path.join(DATA, "pr-albers.json"), encoding="utf-8"))
    for g in pr["objects"]["counties"]["geometries"]:
        names[g["id"]] = f'{g["properties"]["name"]} Municipio, Puerto Rico'
    return names


# Sorts counties by outreach priority (counties without FEMA data last) and saves data/counties.json.
def write(counties):
    counties.sort(key=lambda c: (c["priority"] is None, -(c["priority"] or 0), -c["documented"]["e"]))
    out = {
        "source": {
            "census": "US Census Bureau, ACS 2020-2024 5-year, table C16001 (summary file)",
            "risk": "FEMA National Risk Index v1.20 (December 2025), county table",
            "fcc": "FCC multilingual WEA templates: English + 13 languages, required by June 12, 2028",
        },
        "groups": {code: {"name": n, "class": c, "note": note} for code, (n, c, note) in GROUPS.items()},
        "counties": counties,
    }
    with open(os.path.join(DATA, "counties.json"), "w", encoding="utf-8") as f:
        json.dump(out, f, separators=(",", ":"))
    with open(os.path.join(DATA, "county-names.json"), "w", encoding="utf-8") as f:
        json.dump({c["fips"]: c["name"] for c in counties}, f, sort_keys=True, separators=(",", ":"))
    # The tools directory can show the national estimates without downloading the whole map.
    counts = {
        "documented": sum(c["documented"]["e"] for c in counties),
        "highRisk": sum(c["documented"]["e"] for c in counties if c["risk_rating"] in ("Relatively High", "Very High")),
    }
    with open(os.path.join(DATA, "national-counts.json"), "w", encoding="utf-8") as f:
        json.dump(counts, f, separators=(",", ":"))
    print(f"Wrote {len(counties)} counties. Top 10 by outreach priority:")
    for c in counties[:10]:
        d = c["documented"]
        print(f"  {c['name']}: {d['e']:,} ±{d['m']:,} documented, risk {c['risk_score']}")


def from_combined_csv(path):
    """Build from a combined CSV (fips, C16001 E/M columns, FEMA fields)."""
    names = county_names()
    keys = ["CFLD", "HRCN", "IFLD", "TRND", "WFIR"]
    counties = []
    for row in csv.DictReader(open(path, encoding="utf-8")):
        all18 = (row.get("all18") or "").split(";")
        risk = {"RISK_SCORE": row["risk_score"], "RISK_RATNG": row["risk_rating"]}
        for k in keys:
            risk[k + "_RISKS"] = row[k.lower()]
        nri_cols = ["AVLN", "CFLD", "CWAV", "DRGT", "ERQK", "HAIL", "HWAV", "HRCN", "ISTM",
                    "LNDS", "LTNG", "IFLD", "SWND", "TRND", "TSUN", "VLCN", "WFIR", "WNTW"]
        for k, v in zip(nri_cols, all18):
            risk[k + "_RISKS"] = v
        counties.append(county_record(row["fips"], lambda c: row.get(c), lambda c: risk.get(c), names))
    write(counties)


# Entry point: rebuild from a saved CSV if one is given, otherwise download fresh data.
def main():
    if len(sys.argv) > 1:
        from_combined_csv(sys.argv[1])
        return
    census, nri = download()
    names = county_names()
    counties = [county_record(f, lambda c, r=r: r.get("C16001_" + c),
                              lambda c, f=f: nri.get(f, {}).get(c), names)
                for f, r in census.items()]
    write(counties)


if __name__ == "__main__":
    main()
