"""Build the optional town and ZIP lookup from two US Census Bureau relationship files.
Pass local copies of national_place_by_county2020.txt and tab20_zcta520_county20_natl.txt.
https://www2.census.gov/geo/docs/reference/codes2020/national_place_by_county2020.txt
https://www2.census.gov/geo/docs/maps-data/data/rel2020/zcta520/tab20_zcta520_county20_natl.txt
"""
import csv
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"


# A town name in a simple form for matching: lowercase, no accents, no "city"/"town" ending.
def place_key(name):
    # Strip Census legal/statistical designations while preserving names like Kansas City.
    name = re.sub(r" (?:city|town|village|borough|CDP|municipality|comunidad|zona urbana)$", "", name)
    return "".join(c for c in unicodedata.normalize("NFD", name.lower()) if not unicodedata.combining(c))


# Builds the town -> counties and ZIP -> counties lookup files from the Census relationship files.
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
        # Match only county codes that exist in today's map. Never infer a
        # replacement for a retired county code from its name or centroid.
        result = {key: sorted(ids & counties) for key, ids in index.items() if ids & counties}
        (DATA / filename).write_text(json.dumps(result, sort_keys=True, ensure_ascii=False,
                                                separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    build(*sys.argv[1:])
