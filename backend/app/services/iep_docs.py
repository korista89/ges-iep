import json
from typing import Any

from fastapi import HTTPException

from app.core.time import now_kst

STUDENT_PROFILE_HEADERS = ["학년도", "학급", "학생코드", "특성JSON", "저장일시", "작성자HMAC"]

IEP_DOMAINS = ("의사소통", "자립생활", "신체활동", "여가활동", "생활적응")
IEP_PERIODS_BY_SEMESTER = {
    "1": ("3-4월", "5-7월"),
    "2": ("8-10월", "11-2월"),
}
IEP_HEADERS = [
    "학년도", "학기", "학급", "학생코드", "영역",
    "현행수준", "학기목표", "학기평가", "특이사항", "보호자의견",
    "저장일시", "작성자HMAC",
]
IEP_PERIOD_HEADERS = [
    "학년도", "학기", "학급", "학생코드", "영역", "기간",
    "기간목표", "내용", "방법", "평가계획", "기간평가",
    "저장일시", "작성자HMAC",
]
TRIAL_HEADERS = [
    "학년도", "학기", "학급", "학생코드", "영역", "기간",
    "목표준거", "시행JSON", "조정메모", "저장일시", "작성자HMAC",
]
MEETING_HEADERS = [
    "학년도", "학기", "학급", "학생코드", "협의구분", "협의일", "참석역할",
    "내용JSON", "저장일시", "작성자HMAC",
]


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


def read_iep_plans(
    iep_rows: list[list[str]],
    period_rows: list[list[str]],
    classroom: str,
    year: str,
) -> list[dict[str, Any]]:
    if iep_rows and iep_rows[0] != IEP_HEADERS:
        raise HTTPException(503, "IEP 시트 머리글을 확인하세요.")
    if period_rows and period_rows[0] != IEP_PERIOD_HEADERS:
        raise HTTPException(503, "IEP기간 시트 머리글을 확인하세요.")

    plans: dict[tuple[str, str, str, str, str], dict[str, Any]] = {}

    for row in iep_rows[1:]:
        if len(row) < 10:
            continue
        r_year, r_sem, r_class, r_code, r_domain = row[:5]
        if r_class != classroom or (year and r_year != year) or r_sem not in IEP_PERIODS_BY_SEMESTER:
            continue
        key = (r_year, r_sem, r_class, r_code, r_domain)
        periods = {
            p: {"goal": "", "content": "", "method": "", "criteria": "", "evaluation": ""}
            for p in IEP_PERIODS_BY_SEMESTER[r_sem]
        }
        plans[key] = {
            "year": r_year,
            "semester": r_sem,
            "classroom": r_class,
            "code": r_code,
            "domain": r_domain,
            "current_level": row[5],
            "semester_goal": row[6],
            "semester_eval": row[7],
            "notes": row[8],
            "guardian_note": row[9],
            "saved_at": row[10] if len(row) > 10 else "",
            "periods": periods,
        }

    for row in period_rows[1:]:
        if len(row) < 11:
            continue
        r_year, r_sem, r_class, r_code, r_domain, r_period = row[:6]
        if r_class != classroom or (year and r_year != year) or r_sem not in IEP_PERIODS_BY_SEMESTER:
            continue
        if r_period not in IEP_PERIODS_BY_SEMESTER[r_sem]:
            continue
        key = (r_year, r_sem, r_class, r_code, r_domain)
        if key not in plans:
            plans[key] = {
                "year": r_year,
                "semester": r_sem,
                "classroom": r_class,
                "code": r_code,
                "domain": r_domain,
                "current_level": "",
                "semester_goal": "",
                "semester_eval": "",
                "notes": "",
                "guardian_note": "",
                "saved_at": row[11] if len(row) > 11 else "",
                "periods": {
                    p: {"goal": "", "content": "", "method": "", "criteria": "", "evaluation": ""}
                    for p in IEP_PERIODS_BY_SEMESTER[r_sem]
                },
            }
        plans[key]["periods"][r_period] = {
            "goal": row[6],
            "content": row[7],
            "method": row[8],
            "criteria": row[9],
            "evaluation": row[10],
        }

    domain_order = {d: i for i, d in enumerate(IEP_DOMAINS)}
    return sorted(
        plans.values(),
        key=lambda item: (item["code"], item["semester"], domain_order.get(item["domain"], 99)),
    )


def save_iep_plan(iep_ws, period_ws, record: dict[str, Any], actor: str) -> dict[str, Any]:
    timestamp = now_kst().isoformat()
    iep_ws.append_row(
        [
            record["year"],
            record["semester"],
            record["classroom"],
            record["code"],
            record["domain"],
            record["current_level"],
            record["semester_goal"],
            record["semester_eval"],
            record["notes"],
            record["guardian_note"],
            timestamp,
            actor,
        ],
        value_input_option="RAW",
    )
    period_names = IEP_PERIODS_BY_SEMESTER[record["semester"]]
    period_rows_to_append = []
    normalized_periods = {}
    for period in period_names:
        pdata = record["periods"].get(period, {})
        norm = {
            "goal": str(pdata.get("goal", "")),
            "content": str(pdata.get("content", "")),
            "method": str(pdata.get("method", "")),
            "criteria": str(pdata.get("criteria", "")),
            "evaluation": str(pdata.get("evaluation", "")),
        }
        normalized_periods[period] = norm
        period_rows_to_append.append(
            [
                record["year"],
                record["semester"],
                record["classroom"],
                record["code"],
                record["domain"],
                period,
                norm["goal"],
                norm["content"],
                norm["method"],
                norm["criteria"],
                norm["evaluation"],
                timestamp,
                actor,
            ]
        )
    period_ws.append_rows(period_rows_to_append, value_input_option="RAW", insert_data_option="INSERT_ROWS")
    return {**record, "periods": normalized_periods, "saved_at": timestamp}


def read_trial_records(rows: list[list[str]], classroom: str, year: str) -> list[dict[str, Any]]:
    if not rows:
        return []
    if rows[0] != TRIAL_HEADERS:
        raise HTTPException(503, "시행기록 시트 머리글을 확인하세요.")
    latest: dict[tuple[str, str, str, str, str, str], dict[str, Any]] = {}
    for row in rows[1:]:
        if len(row) < 9:
            continue
        r_year, r_sem, r_class, r_code, r_domain, r_period = row[:6]
        if r_class != classroom or (year and r_year != year):
            continue
        try:
            criterion = int(row[6]) if row[6] else 80
        except ValueError:
            criterion = 80
        try:
            trials = json.loads(row[7]) if row[7] else []
            if not isinstance(trials, list):
                trials = []
        except json.JSONDecodeError:
            trials = []
        latest[(r_year, r_sem, r_class, r_code, r_domain, r_period)] = {
            "year": r_year,
            "semester": r_sem,
            "classroom": r_class,
            "code": r_code,
            "domain": r_domain,
            "period": r_period,
            "criterion_pct": criterion,
            "rows": trials,
            "adjustment_note": row[8],
            "saved_at": row[9] if len(row) > 9 else "",
        }
    return sorted(latest.values(), key=lambda x: (x["code"], x["semester"], x["domain"], x["period"]))


def summarize_trials_for_draft(trial_rows: list[dict[str, Any]], period: str, criterion_pct: int = 80) -> list[str]:
    """시행기록을 근거 문장 목록으로 바꾼다(없는 수치를 지어내지 않고 실제 기록된 시행만 사용)."""
    valid = [r for r in trial_rows if any(m in ("O", "X") for m in r.get("trials", []))]
    if not valid:
        return []
    total = 0
    ok = 0
    prompt_sum = 0
    modes: list[str] = []
    for r in valid:
        marks = [m for m in r.get("trials", []) if m in ("O", "X")]
        total += len(marks)
        ok += sum(1 for m in marks if m == "O")
        prompt_sum += int(r.get("promptLevel", 3) or 3)
        mode = str(r.get("commMode", "")).strip()
        if mode and mode not in modes:
            modes.append(mode)
    if total == 0:
        return []
    avg_prompt = round(prompt_sum / len(valid), 1)
    prompt_map = {1: "신체촉진(1단계)", 2: "모델링(2단계)", 3: "제스처 촉구(3단계)", 4: "간접언어·시각 촉구(4단계)", 5: "독립(5단계)"}
    prompt_label = prompt_map.get(round(avg_prompt), f"촉진 {avg_prompt}단계")
    rate = round(ok / total * 100)
    status = "목표 기준에 도달함" if rate >= criterion_pct else "지속 지도가 진행 중임" if rate >= 50 else "촉진 수준 조정이 필요함"
    mode_str = "·".join(modes) if modes else "관찰된 의사소통 방식"
    return [
        f"{period} 모니터링 시행기록({len(valid)}일)에서 {mode_str} 방식으로 {total}회 중 {ok}회 수행함(평균 {prompt_label}, {status})."
    ]


def save_trial_record(ws, record: dict[str, Any], actor: str) -> dict[str, Any]:
    timestamp = now_kst().isoformat()
    ws.append_row(
        [
            record["year"],
            record["semester"],
            record["classroom"],
            record["code"],
            record["domain"],
            record["period"],
            str(record["criterion_pct"]),
            json.dumps(record["rows"], ensure_ascii=False),
            record["adjustment_note"],
            timestamp,
            actor,
        ],
        value_input_option="RAW",
    )
    return {**record, "saved_at": timestamp}


def read_meetings(rows: list[list[str]], classroom: str, year: str) -> list[dict[str, Any]]:
    if not rows:
        return []
    if rows[0] != MEETING_HEADERS:
        raise HTTPException(503, "협의록 시트 머리글을 확인하세요.")
    latest: dict[tuple[str, str, str, str, str], dict[str, Any]] = {}
    for row in rows[1:]:
        if len(row) < 8:
            continue
        r_year, r_sem, r_class, r_code, r_type, r_date, r_roles, raw_json = row[:8]
        if r_class != classroom or (year and r_year != year):
            continue
        try:
            payload = json.loads(raw_json) if raw_json else {}
            if not isinstance(payload, dict):
                payload = {}
        except json.JSONDecodeError:
            payload = {}
        roles = [x.strip() for x in r_roles.split(",") if x.strip()]
        latest[(r_year, r_sem, r_class, r_code, r_type)] = {
            "year": r_year,
            "semester": r_sem,
            "classroom": r_class,
            "code": r_code,
            "meeting_type": r_type,
            "meeting_date": r_date,
            "participants": roles,
            "timeline": str(payload.get("timeline", "")),
            "agenda": str(payload.get("agenda", "")),
            "subject_opinion": str(payload.get("subject_opinion", "")),
            "guardian_opinion": str(payload.get("guardian_opinion", "")),
            "decision": str(payload.get("decision", "")),
            "head_review": str(payload.get("head_review", "")),
            "saved_at": row[8] if len(row) > 8 else "",
        }
    return sorted(latest.values(), key=lambda x: (x["code"], x["semester"], x["meeting_type"]))


def save_meeting(ws, record: dict[str, Any], actor: str) -> dict[str, Any]:
    timestamp = now_kst().isoformat()
    payload = {
        "timeline": record["timeline"],
        "agenda": record["agenda"],
        "subject_opinion": record["subject_opinion"],
        "guardian_opinion": record["guardian_opinion"],
        "decision": record["decision"],
        "head_review": record["head_review"],
    }
    ws.append_row(
        [
            record["year"],
            record["semester"],
            record["classroom"],
            record["code"],
            record["meeting_type"],
            record["meeting_date"],
            ", ".join(record["participants"]),
            json.dumps(payload, ensure_ascii=False),
            timestamp,
            actor,
        ],
        value_input_option="RAW",
    )
    return {**record, "saved_at": timestamp}
