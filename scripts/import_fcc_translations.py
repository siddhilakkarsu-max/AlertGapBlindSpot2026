"""Rebuild the review catalog from the FCC's published DA 25-12 Word document.

Download https://docs.fcc.gov/public/attachments/DA-25-12A1.docx and run
python scripts/import_fcc_translations.py path/to/DA-25-12A1.docx
"""

import json
import re
import sys
from collections import Counter
from pathlib import Path
from xml.etree import ElementTree
from zipfile import ZipFile


DATA = Path(__file__).resolve().parents[1] / "data"
W = "{http://schemas.openxmlformats.org/wordprocessingml/2006/main}"


# The text of one table cell in the FCC's Word file.
def row_text(cell):
    paragraphs = ["".join(node.text or "" for node in p.iter(W + "t"))
                  for p in cell.findall(W + "p")]
    return " ".join(" ".join(paragraphs).split())


# Counts the bracketed parts in an alert text.
def slots(value):
    return Counter(re.findall(r"\[[^\]]+\]", value))


# Reads the FCC's Word file and returns the official translation of each alert, skipping rows that don't match.
def extract(path):
    templates = json.loads((DATA / "fcc_templates.json").read_text(encoding="utf-8"))
    english = {t["type"]: t["english"] for t in templates["templates"]}
    with ZipFile(path) as archive:
        document = ElementTree.fromstring(archive.read("word/document.xml"))
    heading = ""
    translations = {}
    for node in document.find(W + "body"):
        if node.tag == W + "p":
            title = "".join(s.text or "" for s in node.iter(W + "t")).strip()
            if title:
                heading = title
        if node.tag != W + "tbl" or not heading.endswith(" Templates"):
            continue
        language = heading.removesuffix(" Templates")
        rows = [[row_text(c) for c in r.findall(W + "tc")] for r in node.findall(W + "tr")]
        if language == "English":
            if dict(rows[1:]) != english:
                raise ValueError("English source wording has changed. Review the local templates.")
            continue
        if {r[0] for r in rows} != set(english) or len(rows) != len(english):
            raise ValueError(f"Unexpected template list for {language}")
        translations[language] = {}
        for kind, text in rows:
            if slots(text) != slots(english[kind]):
                continue
            # These two Spanish warning rows describe an emergency in the published order.
            if language == "Spanish" and kind in ("Tornado Warning", "Flash Flood Warning"):
                continue
            translations[language][kind] = text
    if len(translations) != 14:
        raise ValueError("Expected 14 language/script tables in Appendix D")
    return translations


if __name__ == "__main__":
    rows = extract(sys.argv[1])
    output = {"source": "https://docs.fcc.gov/public/attachments/DA-25-12A1.docx",
              "version": "FCC DA 25-12, January 8, 2025", "translations": rows}
    (DATA / "fcc_translation_wording.json").write_text(
        json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Imported {sum(len(row) for row in rows.values())} template translations.")
