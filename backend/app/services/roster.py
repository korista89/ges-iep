"""2026학년도 학급학생 탭. PBST 원장에서는 재학 표식·학급·코드만 읽는다."""
import re
from itertools import zip_longest

import gspread
from fastapi import HTTPException
from gspread.utils import rowcol_to_a1

from app.api.scope import CLASS_MAP, normalize_class_identifier

TITLE = "학급학생"
HEADERS = ["학급", "학생코드"]


def source_roster(book):
    ws = book.worksheet("TierStatus")
    headers = [value.strip() for value in ws.row_values(1)]
    ranges = []
    for name in [*HEADERS, "재학여부"]:
        if headers.count(name) != 1:
            raise HTTPException(503, "PBST 재학생 원장의 필수 열을 확인하세요.")
        col = rowcol_to_a1(1, headers.index(name) + 1)[:-1]
        ranges.append(f"{col}2:{col}")
    columns = ws.batch_get(ranges)
    if len(columns) != 3:
        raise HTTPException(503, "재학생 원장의 응답을 확인하세요.")
    roster = {}
    for cells in zip_longest(*columns, fillvalue=[]):
        label, code, status = [str(cell[0]).strip() if cell else "" for cell in cells]
        if status.upper() != "O":
            continue
        if not re.fullmatch(r"[0-9]{4}", code):
            raise HTTPException(409, "재학생의 네 자리 코드를 확인하세요.")
        classroom = normalize_class_identifier(label)
        inferred = CLASS_MAP.get(code[:3])
        if classroom not in CLASS_MAP.values():
            classroom = inferred
        if not classroom or (inferred and classroom != inferred) or roster.get(code, classroom) != classroom:
            raise HTTPException(409, "PBST 학급과 학생코드 배정을 확인하세요.")
        roster[code] = classroom
    if not roster:
        raise HTTPException(409, "재학생 원장이 비어 있어 동기화를 중단했습니다.")
    return roster


def read_roster(ws):
    return parse_roster(ws.get_all_values())


def parse_roster(rows):
    if not rows or rows[0] != HEADERS:
        raise HTTPException(503, "학급학생 탭의 머리글을 확인하세요.")
    roster = {}
    for row in rows[1:]:
        if not any(row):
            continue
        if (len(row) != 2 or row[0] not in CLASS_MAP.values()
                or not re.fullmatch(r"[0-9]{4}", row[1]) or row[1] in roster):
            raise HTTPException(409, "학급학생 탭의 학급·코드 또는 중복 행을 확인하세요.")
        roster[row[1]] = row[0]
    return roster


def store_roster(book, roster):
    try:
        ws = book.worksheet(TITLE)
    except gspread.WorksheetNotFound:
        try:
            ws = book.add_worksheet(title=TITLE, rows=max(1000, len(roster) + 1), cols=2)
        except gspread.exceptions.APIError:
            ws = book.worksheet(TITLE)
    current = ws.get_all_values()
    if current and parse_roster(current) == roster:
        return
    if len(roster) + 1 > ws.row_count:
        ws.add_rows(len(roster) + 1 - ws.row_count)
    rows = [HEADERS, *([roster[code], code] for code in sorted(roster))]
    # 학급학생 탭 A:B 전체를 한 번에 교체한다. 축소된 명단의 끝 행도 함께 비운다.
    book.batch_update({"requests": [{"updateCells": {
        "range": {"sheetId": ws.id, "startColumnIndex": 0, "endColumnIndex": 2},
        "fields": "userEnteredValue",
        "rows": [{"values": [{"userEnteredValue": {"stringValue": v}} for v in row]} for row in rows],
    }}]})
