"""Print only counts and length distributions from private IEP material."""
import argparse
from collections import Counter
import json
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree

parser = argparse.ArgumentParser()
parser.add_argument("root", type=Path)
root = parser.parse_args().root
if not root.is_dir():
    parser.error("자료 경로에 접근할 수 없습니다.")

counts = Counter()
lengths = Counter()
failures = Counter()


def measure(value):
    if isinstance(value, str) and value.strip():
        lengths[(len(value.strip()) // 20) * 20] += 1


for file in root.rglob("*"):
    if file.is_symlink() or not file.is_file():
        continue
    suffix = file.suffix.lower()
    if suffix not in {".hwp", ".hwpx", ".xlsx", ".pdf"}:
        continue
    counts[suffix] += 1
    try:
        if suffix == ".xlsx":
            import openpyxl

            book = openpyxl.load_workbook(file, read_only=True, data_only=True)
            try:
                for sheet in book:
                    for row in sheet.iter_rows(values_only=True):
                        for value in row:
                            measure(value)
            finally:
                book.close()
        elif suffix == ".hwpx":
            with ZipFile(file) as content:
                for member in content.namelist():
                    if member.startswith("Contents/section") and member.endswith(".xml"):
                        for node in ElementTree.fromstring(content.read(member)).iter():
                            if node.tag.rsplit("}", 1)[-1] == "t":
                                measure(node.text)
        elif suffix == ".pdf":
            from pypdf import PdfReader

            for page in PdfReader(file).pages:
                for line in (page.extract_text() or "").splitlines():
                    measure(line)
        else:
            failures[suffix] += 1
    except Exception:
        failures[suffix] += 1

print(json.dumps({"files_by_format": counts, "cells_by_length_lower_bound": lengths, "unreadable_by_format": failures}, indent=2))
