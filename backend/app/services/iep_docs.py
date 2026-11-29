import json
from typing import Any

from fastapi import HTTPException

from app.core.time import now_kst

STUDENT_PROFILE_HEADERS = ["학년도", "학급", "학생코드", "특성JSON", "저장일시", "작성자HMAC"]


def read_student_profiles(rows: list[list[str]], classroom: str, year: str) -> list[dict[str, Any]]:
    if not rows:
        return []
    if rows[0] != STUDENT_PROFILE_HEADERS:
        raise HTTPException(503, "학생 시트 머리글을 확인하세요.")
    latest: dict[tuple[str, str, str], dict[str, Any]] = {}
    for row in rows[1:]:
        if len(row) < 4:
            continue
        r_year, r_class, r_code, raw_json = row[0], row[1], row[2], row[3]
        if r_class != classroom or (year and r_year != year):
            continue
        try:
            payload = json.loads(raw_json) if raw_json else {}
            if not isinstance(payload, dict):
                payload = {}
        except json.JSONDecodeError:
            payload = {}
        latest[(r_year, r_class, r_code)] = {
            "year": r_year,
            "classroom": r_class,
            "code": r_code,
            "learning": str(payload.get("learning", "")),
            "comm": str(payload.get("comm", "")),
            "life": str(payload.get("life", "")),
            "health": str(payload.get("health", "")),
            "guide": str(payload.get("guide", "")),
            "notes": str(payload.get("notes", "")),
            "guardian": str(payload.get("guardian", "")),
            "updated_date": str(payload.get("updated_date", "")),
            "saved_at": row[4] if len(row) > 4 else "",
        }
    return sorted(latest.values(), key=lambda item: item["code"])


def save_student_profile(ws, record: dict[str, Any], actor: str) -> dict[str, Any]:
    timestamp = now_kst().isoformat()
    payload = {
        "learning": record["learning"],
        "comm": record["comm"],
        "life": record["life"],
        "health": record["health"],
        "guide": record["guide"],
        "notes": record["notes"],
        "guardian": record["guardian"],
        "updated_date": record["updated_date"],
    }
    ws.append_row(
        [
            record["year"],
            record["classroom"],
            record["code"],
            json.dumps(payload, ensure_ascii=False),
            timestamp,
            actor,
        ],
        value_input_option="RAW",
    )
    return {**record, "saved_at": timestamp}
