# Builds the town and ZIP code lookup from two Census relationship files given on the command line
import csv
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"


# A simple form of a town name for matching
def place_key(name):
    # Removes Census words like city or town from the end of names but keeps names like Kansas
    # City
    name = re.sub(r" (?:city|town|village|borough|CDP|municipality|comunidad|zona urbana)$", "", name)
    return "".join(c for c in unicodedata.normalize("NFD", name.lower()) if not unicodedata.combining(c))


# Builds the town to county and ZIP code to county lookup files
def build(place_file, zip_file):
    counties = {c["fips"] for c in json.loads((DATA / "counties.json").read_text("utf-8"))["counties"]}
    places, zips = defaultdict(set), defaultdict(set)
    with open(place_file, encoding="utf-8-sig", newline="") as src:
        for row in csv.DictReader(src, delimiter="|"):
            places[place_key(row["PLACENAME"])].add(row["STATEFP"] + row["COUNTYFP"])
    with open(zip_file, encoding="utf-8-sig", newline="") as src:
        for row in csv.DictReader(src, delimiter="|"):
            if row["GEOID_ZCTA5_20"] and int(row["AREALAND_PART"] or 0) > 0:
                zips[row["GEOID_ZCTA5_20"]].add(row["GEOID_COUNTY_20"])
    for filename, index in [("town-counties.json", places), ("zip-counties.json", zips)]:
        # Only uses county codes that exist on our map and never guesses a replacement for an old
        # code
        result = {key: sorted(ids & counties) for key, ids in index.items() if ids & counties}
        (DATA / filename).write_text(json.dumps(result, sort_keys=True, ensure_ascii=False,
                                                separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    build(*sys.argv[1:])
