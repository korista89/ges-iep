"""2026 11-2월/2학기 IEP 평가 도우미 전용 Google Sheets 저장소."""
import json
import uuid
from typing import Any, Dict, List, Optional

from app.core.time import now_kst

PROFILE_SHEET = "IEP2026프로필"
PROFILE_HEADERS = [
    "학년도",
    "학기",
    "학급",
    "학생코드",
    "학년라벨",
    "이해자료",
    "기존IEP문장",
    "2학기IEP계획",
    "11_2월IEP계획",
    "체크리스트JSON",
    "체크리스트메모JSON",
    "선택과목JSON",
    "선택역량JSON",
    "수정일시",
    "작성자",
]

OBS_SHEET = "IEP2026관찰"
OBS_HEADERS = [
    "관찰ID",
    "학년도",
    "학기",
    "학급",
    "학생코드",
    "과목",
    "역량",
    "시기",
    "관찰일",
    "관찰내용",
    "촉구수준",
    "삭제여부",
    "수정일시",
    "작성자",
]

RESULT_SHEET = "IEP2026평가결과"
RESULT_HEADERS = [
    "학년도",
    "학기",
    "학급",
    "학생코드",
    "과목",
    "역량",
    "구분",
    "근거건수",
    "평가문장",
    "수정일시",
    "작성자",
]


def _json_loads(raw: str, default: Any) -> Any:
    try:
        parsed = json.loads(raw or "")
        return parsed if isinstance(parsed, type(default)) else default
    except Exception:
        return default


def read_helper_profile(ws, year: str, semester: str, classroom: str, code: str) -> Optional[Dict[str, Any]]:
    rows = ws.get_all_values()
    if len(rows) <= 1:
        return None
    headers = rows[0]
    latest = None
    for row in rows[1:]:
        rec = {headers[i]: (row[i] if i < len(row) else "") for i in range(len(headers))}
        if (
            rec.get("학년도", "").strip() == year
            and rec.get("학기", "").strip() == semester
            and rec.get("학급", "").strip() == classroom
            and rec.get("학생코드", "").strip() == code
        ):
            latest = {
                "year": year,
                "semester": semester,
                "classroom": classroom,
                "code": code,
                "grade_label": rec.get("학년라벨", ""),
                "learning_text": rec.get("이해자료", ""),
                "iep_text": rec.get("기존IEP문장", ""),
                "plan_semester2": rec.get("2학기IEP계획", ""),
                "plan_period_11_2": rec.get("11_2월IEP계획", ""),
                "checklist": _json_loads(rec.get("체크리스트JSON", ""), {}),
                "checklist_notes": _json_loads(rec.get("체크리스트메모JSON", ""), {}),
                "selected_subjects": _json_loads(rec.get("선택과목JSON", ""), []),
                "selected_competencies": _json_loads(rec.get("선택역량JSON", ""), []),
                "updated_at": rec.get("수정일시", ""),
            }
    return latest


def save_helper_profile(ws, payload: Dict[str, Any], actor: str) -> Dict[str, Any]:
    timestamp = now_kst().isoformat()
    row = [
        payload["year"],
        payload["semester"],
        payload["classroom"],
        payload["code"],
        payload.get("grade_label", ""),
        payload.get("learning_text", "")[:4000],
        payload.get("iep_text", "")[:4000],
        payload.get("plan_semester2", "")[:4000],
        payload.get("plan_period_11_2", "")[:4000],
        json.dumps(payload.get("checklist") or {}, ensure_ascii=False),
        json.dumps(payload.get("checklist_notes") or {}, ensure_ascii=False),
        json.dumps(payload.get("selected_subjects") or [], ensure_ascii=False),
        json.dumps(payload.get("selected_competencies") or [], ensure_ascii=False),
        timestamp,
        actor,
    ]
    ws.append_row(row, value_input_option="RAW", insert_data_option="INSERT_ROWS")
    return {**payload, "updated_at": timestamp}


def read_helper_observations(
    ws,
    year: str,
    semester: str,
    classroom: str,
    code: str,
    subject: str = "",
    competency: str = "",
) -> List[Dict[str, Any]]:
    rows = ws.get_all_values()
    if len(rows) <= 1:
        return []
    headers = rows[0]
    by_id: Dict[str, Dict[str, Any]] = {}
    for row in rows[1:]:
        rec = {headers[i]: (row[i] if i < len(row) else "") for i in range(len(headers))}
        if (
            rec.get("학년도", "").strip() != year
            or rec.get("학기", "").strip() != semester
            or rec.get("학급", "").strip() != classroom
            or rec.get("학생코드", "").strip() != code
        ):
            continue
        obs_id = rec.get("관찰ID", "").strip()
        if not obs_id:
            continue
        if rec.get("삭제여부", "").strip().upper() == "Y":
            by_id.pop(obs_id, None)
            continue
        by_id[obs_id] = {
            "obs_id": obs_id,
            "year": year,
            "semester": semester,
            "classroom": classroom,
            "code": code,
            "subject": rec.get("과목", "").strip(),
            "competency": rec.get("역량", "").strip(),
            "period": rec.get("시기", "11-2월").strip() or "11-2월",
            "observed_date": rec.get("관찰일", "").strip(),
            "observation": rec.get("관찰내용", "").strip(),
            "prompt_level": rec.get("촉구수준", "").strip(),
            "updated_at": rec.get("수정일시", ""),
        }
    items = list(by_id.values())
    if subject:
        items = [x for x in items if x["subject"] == subject]
    if competency:
        items = [x for x in items if x["competency"] == competency]
    items.sort(key=lambda x: (x["observed_date"], x["updated_at"]), reverse=True)
    return items


def append_helper_observation(ws, payload: Dict[str, Any], actor: str) -> Dict[str, Any]:
    obs_id = f"OBS-{uuid.uuid4().hex[:10]}"
    timestamp = now_kst().isoformat()
    row = [
        obs_id,
        payload["year"],
        payload["semester"],
        payload["classroom"],
        payload["code"],
        payload["subject"],
        payload["competency"],
        payload.get("period", "11-2월"),
        payload["observed_date"],
        payload["observation"][:1000],
        payload.get("prompt_level", ""),
        "N",
        timestamp,
        actor,
    ]
    ws.append_row(row, value_input_option="RAW", insert_data_option="INSERT_ROWS")
    return {**payload, "obs_id": obs_id, "updated_at": timestamp}


def delete_helper_observation(
    ws,
    obs_id: str,
    year: str,
    semester: str,
    classroom: str,
    code: str,
    actor: str,
) -> bool:
    timestamp = now_kst().isoformat()
    row = [
        obs_id,
        year,
        semester,
        classroom,
        code,
        "",
        "",
        "",
        "",
        "",
        "",
        "Y",
        timestamp,
        actor,
    ]
    ws.append_row(row, value_input_option="RAW", insert_data_option="INSERT_ROWS")
    return True


def read_helper_results(
    ws,
    year: str,
    semester: str,
    classroom: str,
    code: str,
) -> List[Dict[str, Any]]:
    rows = ws.get_all_values()
    if len(rows) <= 1:
        return []
    headers = rows[0]
    latest: Dict[tuple, Dict[str, Any]] = {}
    for row in rows[1:]:
        rec = {headers[i]: (row[i] if i < len(row) else "") for i in range(len(headers))}
        if (
            rec.get("학년도", "").strip() != year
            or rec.get("학기", "").strip() != semester
            or rec.get("학급", "").strip() != classroom
            or rec.get("학생코드", "").strip() != code
        ):
            continue
        key = (
            rec.get("과목", "").strip(),
            rec.get("역량", "").strip(),
            rec.get("구분", "").strip(),
        )
        latest[key] = {
            "year": year,
            "semester": semester,
            "classroom": classroom,
            "code": code,
            "subject": key[0],
            "competency": key[1],
            "eval_type": key[2],
            "used_count": int(rec.get("근거건수") or 0),
            "text": rec.get("평가문장", ""),
            "updated_at": rec.get("수정일시", ""),
        }
    return list(latest.values())


def save_helper_result(ws, payload: Dict[str, Any], actor: str) -> Dict[str, Any]:
    timestamp = now_kst().isoformat()
    row = [
        payload["year"],
        payload["semester"],
        payload["classroom"],
        payload["code"],
        payload["subject"],
        payload["competency"],
        payload["eval_type"],
        str(payload.get("used_count", 0)),
        payload.get("text", "")[:2000],
        timestamp,
        actor,
    ]
    ws.append_row(row, value_input_option="RAW", insert_data_option="INSERT_ROWS")
    return {**payload, "updated_at": timestamp}
