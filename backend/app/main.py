import os
import sys

# Vercel runs from project root (/var/task/), while app module is under backend/
_backend_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if _backend_dir not in sys.path:
    sys.path.insert(0, _backend_dir)

from contextlib import asynccontextmanager
from datetime import datetime
from itertools import zip_longest
from gspread.utils import rowcol_to_a1
import hashlib
import hmac
import re
from typing import Literal

import gspread
from requests.exceptions import RequestException
from google.auth.exceptions import GoogleAuthError
from fastapi import Cookie, Depends, FastAPI, Header, HTTPException, Response
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field, model_validator

from app.adapters.sheets.client import get_cached, get_sheets_client, open_main_sheet, set_cached
from app.adapters.sheets.resilience import SheetUnavailable, begin_request, end_request, invalidate_worksheet_lookups
from app.api.scope import NO_SCOPE, account_profile, user_scope
from app.api.pilot import permissions, school_mode
from app.core import login_throttle
from app.core.config import settings, sheet_id
from app.core.security import create_access_token, decode_access_token, decode_sso_token, delete_session_cookie, set_session_cookie, verify_password_compat
from app.core.time import now_kst, today_kst
from app.services.evaluation_draft import (
    ai_mode,
    draft_choices,
    generate_evaluation_drafts,
    generate_observation_examples,
)
from app.services.iep_docs import (
    IEP_DOMAINS,
    IEP_HEADERS,
    IEP_PERIOD_HEADERS,
    IEP_PERIODS_BY_SEMESTER,
    MEETING_HEADERS,
    STUDENT_PROFILE_HEADERS,
    TRIAL_HEADERS,
    read_iep_plans,
    read_meetings,
    read_student_profiles,
    read_trial_records,
    save_iep_plan,
    save_meeting,
    save_student_profile,
    save_trial_record,
    summarize_trials_for_draft,
)
from app.services.roster import TITLE, read_roster, source_roster, sync_roster
from app.services.evaluation_store import read_history, save_batch
from app.services.eval_helper_2026 import (
    CHECKLIST_DOMAINS,
    COMPETENCIES_2026,
    SUBJECTS_2026,
    check_neis_eval_text,
    extract_student_clues,
    generate_iep_eval_draft,
    suggest_observation_examples,
    validate_observed_date,
)
from app.services.eval_helper_store import (
    OBS_HEADERS,
    OBS_SHEET,
    PROFILE_HEADERS,
    PROFILE_SHEET,
    RESULT_HEADERS,
    RESULT_SHEET,
    append_helper_observation,
    delete_helper_observation,
    read_helper_observations,
    read_helper_profile,
    read_helper_results,
    save_helper_profile,
    save_helper_result,
)


@asynccontextmanager
async def lifespan(app):
    settings.validate()
    yield


app = FastAPI(lifespan=lifespan)
PRIVATE_TEXT = re.compile(
    r"(?:학생\s*이름|성명|이름|연락처|생년월일|주소|진단명|복용약)\s*[:：=]|"
    r"(?<![가-힣])[김이박최정강조윤장임한오서신권황안송전홍유고문양손배백허남심노하"
    r"곽성차주우구민류나진지엄채원천방공현함변염여추도소석선설마길연표명기반왕금옥육인맹제모탁국어은편용봉]"
    r"[가-힣○O*]{2,3}\s*(?:학생|교사|보호자)(?=은|는|이|가|의|\s|$)|"
    r"[\w.+-]+@[\w.-]+\.[a-zA-Z]{2,}|\b01[016789][ -]?\d{3,4}[ -]?\d{4}\b|\b\d{6}[ -]?[1-8]\d{6}\b"
)


@app.middleware("http")
async def sheet_request(request, call_next):
    token = begin_request(allow_stale=False)
    try:
        if request.method not in {"GET", "HEAD", "OPTIONS"}:
            origin = request.headers.get("origin")
            host = request.headers.get("host")
            allowed = {f"https://{host}"}
            if settings.ENVIRONMENT == "development":
                allowed.update({f"http://{host}", "http://localhost:3001", "http://127.0.0.1:3001"})
            if origin and origin not in allowed:
                return Response(status_code=403)
        response = await call_next(request)
        response.headers["Cache-Control"] = "no-store"
        return response
    finally:
        end_request(token)


@app.exception_handler(SheetUnavailable)
@app.exception_handler(gspread.exceptions.APIError)
@app.exception_handler(gspread.WorksheetNotFound)
@app.exception_handler(RequestException)
@app.exception_handler(GoogleAuthError)
async def unavailable(request, exc):
    return Response('{"detail":"시트에 연결할 수 없습니다."}', status_code=503, media_type="application/json")


@app.exception_handler(RequestValidationError)
async def invalid_input(request, exc):
    return Response(
        '{"detail":"입력값과 개인정보 포함 여부를 확인하세요."}',
        status_code=422,
        media_type="application/json",
    )


def client(*, readonly=False):
    connection = get_sheets_client(readonly=True) if readonly else get_sheets_client()
    if connection is None:
        raise HTTPException(503, "시트 자격 증명이 필요합니다.")
    return connection


def user_rows():
    rows = client(readonly=True).open_by_key(sheet_id(settings.ACCOUNTS_SHEET_URL)).worksheet("Users").get_all_values()
    if not rows or not {"ID", "Password"} <= set(rows[0]):
        raise HTTPException(503, "계정 시트의 머리글을 확인하세요.")
    return rows


def account(user_id):
    rows = user_rows()
    id_index = rows[0].index("ID")
    matches = [row for row in rows[1:] if len(row) > id_index and row[id_index].strip() == user_id]
    row = dict(zip(rows[0], matches[0])) if len(matches) == 1 else None
    if not row or str(row.get("Active", "")).strip().lower() in {"false", "0", "inactive", "x", "no"}:
        raise HTTPException(401, "로그인 정보를 확인하세요.")
    return row


def profile(row):
    return {
        **account_profile(row),
        "class_id": str(row.get("ClassID", "")).strip(),
        "class_name": str(row.get("ClassName", "")).strip(),
        "name": str(row.get("Name", "") or row["ID"]).strip(),
        "id": row["ID"].strip(),
    }


def current_user(ges_iep_session: str | None = Cookie(default=None)):
    if not ges_iep_session:
        raise HTTPException(401, "로그인해 주세요.")
    subject = decode_access_token(ges_iep_session).get("sub")
    if not subject:
        raise HTTPException(401, "다시 로그인해 주세요.")
    row = account(subject)
    check_expiration(row)
    return profile(row)


def worksheet(title, headers, legacy_headers=None):
    settings.validate()
    book = open_main_sheet(client())
    try:
        ws = book.worksheet(title)
    except gspread.WorksheetNotFound:
        try:
            ws = book.add_worksheet(title=title, rows=100, cols=len(headers))
        except gspread.exceptions.APIError:
            invalidate_worksheet_lookups()
            ws = book.worksheet(title)
    first = ws.row_values(1)
    if legacy_headers is not None and first == legacy_headers:
        if ws.col_count < len(headers):
            ws.add_cols(len(headers) - ws.col_count)
        first = []
    if not first:
        ws.update(range_name="A1", values=[headers], value_input_option="RAW")
    elif first != headers:
        raise HTTPException(503, "시트 머리글을 확인하세요.")
    return ws


def account_tag(identifier):
    return hmac.new(settings.AUTH_SECRET.encode(), identifier.encode(), hashlib.sha256).hexdigest()


def audit(action, identifier):
    tag = account_tag(identifier)
    worksheet("접속기록", ["일시", "동작", "계정HMAC"]).append_row(
        [now_kst().isoformat(), action, tag], value_input_option="RAW"
    )


class Login(BaseModel):
    user_id: str = Field(min_length=1, max_length=80)
    password: str = Field(min_length=1, max_length=256)


class SsoLogin(BaseModel):
    token: str = Field(min_length=1, max_length=4096)


def check_expiration(row):
    expires = row.get("PwExpires", "").strip()
    if expires:
        try:
            expired = datetime.fromisoformat(expires).date() < today_kst()
        except ValueError:
            expired = True
        if expired:
            raise HTTPException(403, "PBSTeam에서 임시 비밀번호를 변경해 주세요.")


def session_info(user):
    access = permissions(user)
    scope = user_scope(user)
    return {
        "id": user["id"],
        "name": user.get("name") or user["id"],
        "role": user["role"],
        "group": user["group"],
        "class_id": user.get("class_id", ""),
        "class_name": user.get("class_name", ""),
        "scope": None if scope == NO_SCOPE else scope,
        "account_admin": user["account_admin"],
        "privacy_mode": "2027_FULL_ZERO_PII",
        "classes": access["read"],
        "access": access,
        "ai_mode": ai_mode(),
        "school_roster": school_mode(),
        "can_sync_roster": school_mode() and user["account_admin"],
    }


@app.get("/api/v1/auth/accounts")
def login_accounts():
    cache_key = "login-choices:" + sheet_id(settings.ACCOUNTS_SHEET_URL)
    cached = get_cached(cache_key, ttl=30)
    if cached is not None:
        return cached
    sheet = client(readonly=True).open_by_key(sheet_id(settings.ACCOUNTS_SHEET_URL)).worksheet("Users")
    headers = sheet.row_values(1)
    if headers.count("ID") != 1:
        raise HTTPException(503, "계정 시트의 머리글을 확인하세요.")
    fields = [name for name in ("ID", "Role", "Roles", "Active") if name in headers]
    columns = [rowcol_to_a1(1, headers.index(name) + 1)[:-1] for name in fields]
    values_by_column = sheet.batch_get([f"{col}2:{col}" for col in columns])
    result = []
    for cells in zip_longest(*values_by_column, fillvalue=[]):
        row = dict(zip(fields, (cell[0] if cell else "" for cell in cells)))
        identifier = row.get("ID", "").strip()
        if not identifier or row.get("Active", "").strip().lower() in {"false", "0", "inactive", "x", "no"}:
            continue
        prof = account_profile(row)
        if prof["group"] == "DEPT_HEAD" or "afterschool" in prof["roles"]:
            tab = "staff"
        elif prof["group"] in {"ADMIN", "PBST_STAFF"}:
            tab = "admin"
        else:
            tab = "teacher"
        result.append({"id": identifier, "tab": tab})
    set_cached(cache_key, result)
    return result


@app.post("/api/v1/auth/login")
def login(body: Login, response: Response):
    user_id = body.user_id.strip()
    if login_throttle.retry_after(user_id):
        raise HTTPException(429, "잠시 뒤 다시 시도하세요.")
    try:
        row = account(user_id)
        if settings.ENVIRONMENT == "production":
            events = worksheet("접속기록", ["일시", "동작", "계정HMAC"]).get_all_values()
            remaining = login_throttle.shared_retry_after(events, account_tag(user_id), now_kst().timestamp())
            if remaining:
                raise HTTPException(429, "잠시 뒤 다시 시도하세요.", headers={"Retry-After": str(remaining)})
        if not verify_password_compat(body.password, row.get("Password", "")).verified:
            if settings.ENVIRONMENT == "production":
                audit("로그인 인증 실패", user_id)
            raise HTTPException(401, "로그인 정보를 확인하세요.")
    except HTTPException as exc:
        if exc.status_code == 401:
            login_throttle.record_failure(user_id)
        raise
    check_expiration(row)
    session = session_info(profile(row))
    login_throttle.record_success(user_id)
    audit("로그인", user_id)
    set_session_cookie(response, create_access_token({"sub": user_id}))
    return session


@app.post("/api/v1/auth/sso")
def sso_login(body: SsoLogin, response: Response):
    payload = decode_sso_token(body.token.strip(), expected_audience="ges-iep")
    user_id = str(payload.get("sub") or "").strip()
    row = account(user_id)
    check_expiration(row)
    session = session_info(profile(row))
    audit("SSO 로그인", user_id)
    set_session_cookie(response, create_access_token({"sub": user_id}))
    return session


@app.get("/api/v1/auth/me")
def me(user=Depends(current_user)):
    return session_info(user)


@app.post("/api/v1/auth/logout")
def logout(response: Response):
    delete_session_cookie(response)
    return {"ok": True}


class Evaluation(BaseModel):
    classroom: str
    code: str = Field(pattern=r"^[0-9]{4}$")
    subject: str = Field(min_length=1, max_length=60)
    competency: str = ""
    current: str = ""
    semester_goal: str = ""
    goal: str = ""
    content: str = ""
    method: str = ""
    criteria: str = ""
    previous: str = ""
    period_eval: str = ""
    semester_eval: str = ""
    observation: str = ""
    revision: str = Field(default="", pattern=r"^(?:[0-9a-f-]{36}|legacy-[0-9]+)?$")

    @model_validator(mode="after")
    def check_text(self):
        for key, value in self.model_dump().items():
            clean = value.strip()
            if len(clean) > 4000 or PRIVATE_TEXT.search(clean):
                raise ValueError("개인정보 또는 입력 길이를 확인하세요.")
            setattr(self, key, clean)
        if not self.subject or not self.classroom:
            raise ValueError("학급과 과목을 입력하세요.")
        return self


FIELDS = [key for key in Evaluation.model_fields if key != "revision"]
LEGACY_HEADERS = ["학년도", "학기", "학급", "학생코드", "영역/과목", "핵심역량", "현행수준", "학기목표",
           "기간목표", "내용", "방법", "평가계획", "8-10월 평가", "11-2월 평가", "2학기 평가"]
HEADERS = [*LEGACY_HEADERS, "11-2월 관찰 근거", "저장ID", "이전저장ID", "묶음행수", "저장일시", "작성자HMAC", "요청해시"]


def require_class(classroom, user, action="read"):
    if classroom not in permissions(user)[action]:
        raise HTTPException(403, "담당 학급을 선택하세요.")


@app.get("/api/v1/evaluations")
def evaluations(classroom: str, user=Depends(current_user)):
    require_class(classroom, user)
    try:
        rows = open_main_sheet(client()).worksheet("2026평가").get_all_values()
    except gspread.WorksheetNotFound:
        return []
    records, _ = read_history(rows, HEADERS, LEGACY_HEADERS, FIELDS)
    return [item for key, item in records.items() if key[0] == classroom]


def school_roster():
    return read_roster(open_main_sheet(client()).worksheet(TITLE))


def require_enrolled(classroom, codes):
    if school_mode():
        roster = school_roster()
        if any(roster.get(code) != classroom for code in codes):
            raise HTTPException(422, "선택한 학급의 재학생 코드를 확인하세요.")


@app.get("/api/v1/class-workspace")
def class_workspace(classroom: str, user=Depends(current_user)):
    records = evaluations(classroom, user)
    students = sorted(code for code, cls in school_roster().items() if cls == classroom) if school_mode() else []
    return {"students": students, "evaluations": records}


@app.post("/api/v1/classes/students/sync-pbst")
def sync_students(apply: bool = False, confirmation: str = "", user=Depends(current_user)):
    if not school_mode() or not user["account_admin"]:
        raise HTTPException(403, "학교 관리자만 재학생 명단을 동기화할 수 있습니다.")
    settings.validate()
    source = client(readonly=True).open_by_key(sheet_id(settings.ACCOUNTS_SHEET_URL))
    roster = source_roster(source)
    report = sync_roster(open_main_sheet(client()), roster, apply=apply, confirmation=confirmation)
    if apply:
        audit("재학생 코드 동기화", user["id"])
    return report


@app.post("/api/v1/evaluations")
def save(
    items: list[Evaluation],
    request_id: str = Header(pattern=r"^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$"),
    user=Depends(current_user),
):
    if not 1 <= len(items) <= 100:
        raise HTTPException(400, "한 번에 1~100행을 저장하세요.")
    for item in items:
        require_class(item.classroom, user, "write")
    classroom = items[0].classroom
    if any(item.classroom != classroom for item in items):
        raise HTTPException(400, "한 학급씩 저장하세요.")
    require_enrolled(classroom, [item.code for item in items])
    records = [item.model_dump() for item in items]
    ws = worksheet("2026평가", HEADERS, LEGACY_HEADERS)
    return save_batch(ws, records, request_id, account_tag(user["id"]), HEADERS, LEGACY_HEADERS, FIELDS)


@app.post("/api/v1/evaluations/draft")
def draft(item: Evaluation, reviewed: bool = False, user=Depends(current_user)):
    require_class(item.classroom, user, "write")
    require_enrolled(item.classroom, [item.code])
    return draft_choices(item, reviewed)


class ObservationExampleRequest(BaseModel):
    classroom: str
    code: str = Field(pattern=r"^[0-9]{4}$")
    subject: str = Field(min_length=1, max_length=60)
    competency: str = Field(min_length=1, max_length=200)
    current: str = Field(min_length=1, max_length=4000)
    semester_goal: str = Field(min_length=1, max_length=4000)
    goal: str = Field(min_length=1, max_length=4000)
    previous: str = ""
    content: str = ""
    method: str = ""
    criteria: str = ""
    profile_learning: str = ""
    profile_life: str = ""
    profile_health: str = ""
    checklist: list[str] = Field(default_factory=list, max_length=60)

    @model_validator(mode="after")
    def check_text(self):
        for key in (
            "classroom",
            "subject",
            "competency",
            "current",
            "semester_goal",
            "goal",
            "previous",
            "content",
            "method",
            "criteria",
            "profile_learning",
            "profile_life",
            "profile_health",
        ):
            setattr(self, key, validate_clean_text(getattr(self, key)))
        self.checklist = [validate_clean_text(c, 120) for c in self.checklist if c.strip()]
        return self


@app.post("/api/v1/evaluations/observation-examples")
def observation_examples(body: ObservationExampleRequest, reviewed: bool = False, user=Depends(current_user)):
    require_class(body.classroom, user, "write")
    require_enrolled(body.classroom, [body.code])
    return generate_observation_examples(body, reviewed)


class AiEvaluationDraftRequest(BaseModel):
    classroom: str
    code: str = Field(pattern=r"^[0-9]{4}$")
    subject: str = Field(min_length=1, max_length=60)
    competency: str = Field(min_length=1, max_length=200)
    current: str = ""
    semester_goal: str = Field(min_length=1, max_length=4000)
    goal: str = Field(min_length=1, max_length=4000)
    criteria: str = ""
    previous: str = ""
    obs_8_10: str = ""
    obs_11_2: str = Field(min_length=1, max_length=4000)

    @model_validator(mode="after")
    def check_text(self):
        for key in (
            "classroom",
            "subject",
            "competency",
            "current",
            "semester_goal",
            "goal",
            "criteria",
            "previous",
            "obs_8_10",
            "obs_11_2",
        ):
            setattr(self, key, validate_clean_text(getattr(self, key)))
        return self


@app.post("/api/v1/evaluations/ai-draft")
def ai_evaluation_draft(body: AiEvaluationDraftRequest, reviewed: bool = False, user=Depends(current_user)):
    require_class(body.classroom, user, "write")
    require_enrolled(body.classroom, [body.code])
    return generate_evaluation_drafts(body, reviewed)


class DocumentAccess(BaseModel):
    classroom: str
    code: str = Field(pattern=r"^[0-9]{4}$")
    subject: str = Field(min_length=1, max_length=60)


@app.post("/api/v1/evaluations/print-audit")
def print_audit(body: DocumentAccess, format: Literal["print", "hwpx", "copy"] = "print", user=Depends(current_user)):
    require_class(body.classroom, user, "export")
    require_enrolled(body.classroom, [body.code])
    action = {"print": "2026 평가 인쇄", "hwpx": "2026 평가 HWPX 저장", "copy": "2026 평가 나이스 복사 요청"}[format]
    audit(action, user["id"])
    return {"ok": True}


def validate_clean_text(value: str, max_length: int = 4000) -> str:
    clean = value.strip()
    if len(clean) > max_length or PRIVATE_TEXT.search(clean):
        raise ValueError("개인정보 또는 입력 길이를 확인하세요.")
    return clean


class StudentProfile(BaseModel):
    year: str = Field(default="2027", pattern=r"^[0-9]{4}$")
    classroom: str
    code: str = Field(pattern=r"^[0-9]{4}$")
    learning: str = ""
    comm: str = ""
    life: str = ""
    health: str = ""
    guide: str = ""
    notes: str = ""
    guardian: str = ""
    updated_date: str = ""

    @model_validator(mode="after")
    def check_text(self):
        for key in ("classroom", "learning", "comm", "life", "health", "guide", "notes", "guardian", "updated_date"):
            setattr(self, key, validate_clean_text(getattr(self, key)))
        if not self.classroom:
            raise ValueError("학급을 선택하세요.")
        if self.updated_date and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", self.updated_date):
            raise ValueError("작성일 형식을 확인하세요.")
        return self


@app.get("/api/v1/student-profiles")
def list_student_profiles(classroom: str, year: str = "2027", user=Depends(current_user)):
    require_class(classroom, user)
    try:
        rows = open_main_sheet(client()).worksheet("학생").get_all_values()
    except gspread.WorksheetNotFound:
        return []
    return read_student_profiles(rows, classroom, year)


@app.post("/api/v1/student-profiles")
def upsert_student_profile(item: StudentProfile, user=Depends(current_user)):
    require_class(item.classroom, user, "write")
    require_enrolled(item.classroom, [item.code])
    ws = worksheet("학생", STUDENT_PROFILE_HEADERS)
    return save_student_profile(ws, item.model_dump(), account_tag(user["id"]))


class GenericDocumentAudit(BaseModel):
    doc: Literal["profile", "iep", "monitoring", "meeting"]
    classroom: str
    code: str = Field(pattern=r"^[0-9]{4}$")
    format: Literal["print", "hwpx", "copy"] = "print"


@app.post("/api/v1/documents/print-audit")
def generic_print_audit(body: GenericDocumentAudit, user=Depends(current_user)):
    require_class(body.classroom, user, "export")
    require_enrolled(body.classroom, [body.code])
    doc_label = {
        "profile": "학생 특성 요약",
        "iep": "IEP 문서",
        "monitoring": "모니터링 시행기록",
        "meeting": "개별화교육지원팀 협의록",
    }[body.doc]
    fmt_label = {"print": "인쇄", "hwpx": "HWPX 저장", "copy": "나이스 복사 요청"}[body.format]
    audit(f"{doc_label} {fmt_label}", user["id"])
    return {"ok": True}


class IepPeriodInput(BaseModel):
    goal: str = ""
    content: str = ""
    method: str = ""
    criteria: str = ""
    evaluation: str = ""

    @model_validator(mode="after")
    def check_text(self):
        for key in ("goal", "content", "method", "criteria", "evaluation"):
            setattr(self, key, validate_clean_text(getattr(self, key)))
        return self


class IepPlanInput(BaseModel):
    year: str = Field(default="2027", pattern=r"^[0-9]{4}$")
    semester: Literal["1", "2"]
    classroom: str
    code: str = Field(pattern=r"^[0-9]{4}$")
    domain: Literal["의사소통", "자립생활", "신체활동", "여가활동", "생활적응"]
    current_level: str = ""
    semester_goal: str = ""
    semester_eval: str = ""
    notes: str = ""
    guardian_note: str = ""
    periods: dict[str, IepPeriodInput] = Field(default_factory=dict)

    @model_validator(mode="after")
    def check_text(self):
        for key in ("classroom", "current_level", "semester_goal", "semester_eval", "notes", "guardian_note"):
            setattr(self, key, validate_clean_text(getattr(self, key)))
        if not self.classroom:
            raise ValueError("학급을 선택하세요.")
        allowed_periods = set(IEP_PERIODS_BY_SEMESTER[self.semester])
        if not set(self.periods.keys()) <= allowed_periods:
            raise ValueError("학기에 맞는 기간을 확인하세요.")
        return self


@app.get("/api/v1/iep/plans")
def list_iep_plans(classroom: str, year: str = "2027", user=Depends(current_user)):
    require_class(classroom, user)
    book = open_main_sheet(client())
    try:
        iep_rows = book.worksheet("IEP").get_all_values()
    except gspread.WorksheetNotFound:
        iep_rows = []
    try:
        period_rows = book.worksheet("IEP기간").get_all_values()
    except gspread.WorksheetNotFound:
        period_rows = []
    return read_iep_plans(iep_rows, period_rows, classroom, year)


@app.post("/api/v1/iep/plans")
def upsert_iep_plan(item: IepPlanInput, user=Depends(current_user)):
    require_class(item.classroom, user, "write")
    require_enrolled(item.classroom, [item.code])
    iep_ws = worksheet("IEP", IEP_HEADERS)
    period_ws = worksheet("IEP기간", IEP_PERIOD_HEADERS)
    return save_iep_plan(iep_ws, period_ws, item.model_dump(), account_tag(user["id"]))


@app.post("/api/v1/iep/draft")
def iep_evaluation_draft(item: IepPlanInput, user=Depends(current_user)):
    require_class(item.classroom, user, "write")
    require_enrolled(item.classroom, [item.code])
    mode = ai_mode()
    if mode == "off":
        raise HTTPException(503, "AI가 꺼져 있습니다. 평가 칸에 직접 작성할 수 있습니다.")

    book = open_main_sheet(client())
    try:
        trial_rows = book.worksheet("시행기록").get_all_values()
    except gspread.WorksheetNotFound:
        trial_rows = []
    all_trials = read_trial_records(trial_rows, item.classroom, item.year)
    trial_by_period = {
        t["period"]: t
        for t in all_trials
        if t["code"] == item.code and t["semester"] == item.semester and t["domain"] == item.domain
    }

    p1, p2 = IEP_PERIODS_BY_SEMESTER[item.semester]
    choices: dict[str, list[str]] = {p1: [], p2: [], "semester_eval": []}
    messages: dict[str, str] = {p1: "", p2: "", "semester_eval": ""}

    for p in (p1, p2):
        trec = trial_by_period.get(p)
        if trec:
            summary = summarize_trials_for_draft(trec["rows"], p, trec.get("criterion_pct", 80))
            choices[p] = summary
        if not choices[p]:
            messages[p] = f"{p} 모니터링 시행기록이 없습니다. 시행기록을 먼저 입력하거나 관찰 사실을 직접 적어 주세요."

    # 학기 평가는 두 기간 평가 또는 시행기록 근거가 모두 있을 때만 초안을 만든다.
    ev1 = (item.periods.get(p1).evaluation if p1 in item.periods else "") or ("\n".join(choices[p1]))
    ev2 = (item.periods.get(p2).evaluation if p2 in item.periods else "") or ("\n".join(choices[p2]))
    if ev1.strip() and ev2.strip():
        choices["semester_eval"] = [
            f"{p1}: {ev1.strip()}",
            f"{p2}: {ev2.strip()}",
        ]
    else:
        messages["semester_eval"] = f"학기 평가 초안을 만들려면 {p1}과 {p2}의 기간 평가(또는 시행기록)가 모두 필요합니다."

    return {"mode": mode, "choices": choices, "messages": messages}


class TrialRowInput(BaseModel):
    date: str = ""
    trials: list[Literal["", "O", "X"]] = Field(min_length=5, max_length=5)
    promptLevel: int = Field(ge=1, le=5)
    commMode: Literal["구어", "포인팅", "몸짓", "AAC"]
    note: str = ""

    @model_validator(mode="after")
    def check_row(self):
        self.date = validate_clean_text(self.date, 20)
        if self.date and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", self.date):
            raise ValueError("시행 날짜 형식을 확인하세요.")
        self.note = validate_clean_text(self.note, 300)
        return self


class TrialRecordInput(BaseModel):
    year: str = Field(default="2027", pattern=r"^[0-9]{4}$")
    semester: Literal["1", "2"]
    classroom: str
    code: str = Field(pattern=r"^[0-9]{4}$")
    domain: Literal["의사소통", "자립생활", "신체활동", "여가활동", "생활적응"]
    period: Literal["3-4월", "5-7월", "8-10월", "11-2월"]
    criterion_pct: int = Field(default=80, ge=10, le=100)
    rows: list[TrialRowInput] = Field(max_length=60)
    adjustment_note: str = ""

    @model_validator(mode="after")
    def check_text(self):
        self.classroom = validate_clean_text(self.classroom, 60)
        self.adjustment_note = validate_clean_text(self.adjustment_note)
        if not self.classroom:
            raise ValueError("학급을 선택하세요.")
        if self.period not in IEP_PERIODS_BY_SEMESTER[self.semester]:
            raise ValueError("학기에 맞는 기간을 선택하세요.")
        return self


@app.get("/api/v1/monitoring/trials")
def list_monitoring_trials(classroom: str, year: str = "2027", user=Depends(current_user)):
    require_class(classroom, user)
    try:
        rows = open_main_sheet(client()).worksheet("시행기록").get_all_values()
    except gspread.WorksheetNotFound:
        return []
    return read_trial_records(rows, classroom, year)


@app.post("/api/v1/monitoring/trials")
def upsert_monitoring_trials(item: TrialRecordInput, user=Depends(current_user)):
    require_class(item.classroom, user, "write")
    require_enrolled(item.classroom, [item.code])
    ws = worksheet("시행기록", TRIAL_HEADERS)
    return save_trial_record(ws, item.model_dump(), account_tag(user["id"]))


class MeetingInput(BaseModel):
    year: str = Field(default="2027", pattern=r"^[0-9]{4}$")
    semester: Literal["1", "2"]
    classroom: str
    code: str = Field(pattern=r"^[0-9]{4}$")
    meeting_type: Literal["학기 초 수립 협의", "학기 말 평가 협의", "수시 협의"]
    meeting_date: str = ""
    participants: list[str] = Field(default_factory=list, max_length=12)
    timeline: str = ""
    agenda: str = ""
    subject_opinion: str = ""
    guardian_opinion: str = ""
    decision: str = ""
    head_review: str = ""

    @model_validator(mode="after")
    def check_text(self):
        for key in ("classroom", "meeting_date", "timeline", "agenda", "subject_opinion", "guardian_opinion", "decision", "head_review"):
            setattr(self, key, validate_clean_text(getattr(self, key)))
        if not self.classroom:
            raise ValueError("학급을 선택하세요.")
        if self.meeting_date and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", self.meeting_date):
            raise ValueError("협의일 형식을 확인하세요.")
        self.participants = [validate_clean_text(role, 40) for role in self.participants if role.strip()]
        return self


@app.get("/api/v1/meetings")
def list_meetings(classroom: str, year: str = "2027", user=Depends(current_user)):
    require_class(classroom, user)
    try:
        rows = open_main_sheet(client()).worksheet("협의록").get_all_values()
    except gspread.WorksheetNotFound:
        return []
    return read_meetings(rows, classroom, year)


@app.post("/api/v1/meetings")
def upsert_meeting(item: MeetingInput, user=Depends(current_user)):
    require_class(item.classroom, user, "write")
    require_enrolled(item.classroom, [item.code])
    ws = worksheet("협의록", MEETING_HEADERS)
    return save_meeting(ws, item.model_dump(), account_tag(user["id"]))


@app.get("/api/v1/overview")
def overview(year: str = "2027", user=Depends(current_user)):
    """운영 홈 KPI 및 학급별 작성 현황 집계(담당 학급 범위 내)."""
    allowed = permissions(user)["read"]
    allowed_set = set(allowed)
    book = open_main_sheet(client())

    def safe_rows(tab_title: str) -> list[list[str]]:
        try:
            return book.worksheet(tab_title).get_all_values()
        except gspread.WorksheetNotFound:
            return []

    roster_map = {}
    if school_mode():
        try:
            roster_map = read_roster(book.worksheet(TITLE))
        except gspread.WorksheetNotFound:
            roster_map = {}

    eval_rows = safe_rows("2026평가")
    eval_records, _ = read_history(eval_rows, HEADERS, LEGACY_HEADERS, FIELDS) if eval_rows else ({}, {})
    eval_list = [r for k, r in eval_records.items() if k[0] in allowed_set]

    prof_rows = safe_rows("학생")
    iep_rows = safe_rows("IEP")
    period_rows = safe_rows("IEP기간")
    trial_rows = safe_rows("시행기록")
    meet_rows = safe_rows("협의록")

    profiles = [p for cls in allowed for p in read_student_profiles(prof_rows, cls, year)] if prof_rows else []
    ieps = [p for cls in allowed for p in read_iep_plans(iep_rows, period_rows, cls, year)] if (iep_rows or period_rows) else []
    trials = [t for cls in allowed for t in read_trial_records(trial_rows, cls, year)] if trial_rows else []
    meetings = [m for cls in allowed for m in read_meetings(meet_rows, cls, year)] if meet_rows else []

    by_class = []
    for cls in allowed:
        cls_students = sorted(code for code, c in roster_map.items() if c == cls)
        cls_evals = [e for e in eval_list if e["classroom"] == cls]
        cls_profiles = [p for p in profiles if p["classroom"] == cls]
        cls_ieps = [p for p in ieps if p["classroom"] == cls]
        cls_trials = [t for t in trials if t["classroom"] == cls]
        cls_meetings = [m for m in meetings if m["classroom"] == cls]
        by_class.append(
            {
                "classroom": cls,
                "student_count": len(cls_students),
                "eval2026_count": len(cls_evals),
                "eval2026_students": len({e["code"] for e in cls_evals if e.get("period_eval") or e.get("semester_eval")}),
                "profile_count": len(cls_profiles),
                "iep_count": len(cls_ieps),
                "iep_students": len({p["code"] for p in cls_ieps}),
                "trial_count": len(cls_trials),
                "meeting_count": len(cls_meetings),
            }
        )

    return {
        "year": year,
        "class_count": len(allowed),
        "student_count": sum(item["student_count"] for item in by_class),
        "eval2026_count": len(eval_list),
        "eval2026_students": len({(e["classroom"], e["code"]) for e in eval_list if e.get("period_eval") or e.get("semester_eval")}),
        "profile_count": len(profiles),
        "iep_count": len(ieps),
        "iep_students": len({(p["classroom"], p["code"]) for p in ieps}),
        "trial_count": len(trials),
        "meeting_count": len(meetings),
        "by_class": by_class,
    }


# ── 2026 11-2월/2학기 IEP 평가 도우미 (2페이지형) ────────────────────────────


def _check_helper_scope(classroom: str, user: dict, mode: str = "read"):
    allowed = permissions(user).get(mode, [])
    if classroom not in allowed:
        raise HTTPException(403, f"학급({classroom})에 대한 접근 권한이 없습니다.")


def _check_helper_code(code: str) -> str:
    clean = str(code or "").strip()
    if not re.fullmatch(r"\d{4}", clean):
        raise HTTPException(422, "학생코드는 4자리 숫자로 입력하세요.")
    return clean


class HelperProfileSaveReq(BaseModel):
    year: str = "2026"
    semester: str = "2학기"
    classroom: str
    code: str
    grade_label: str = ""
    learning_text: str = ""
    iep_text: str = ""
    plan_semester2: str = ""
    plan_period_11_2: str = ""
    checklist: dict[str, list[str]] = Field(default_factory=dict)
    checklist_notes: dict[str, str] = Field(default_factory=dict)
    selected_subjects: list[str] = Field(default_factory=list)
    selected_competencies: list[str] = Field(default_factory=list)


class HelperExtractReq(BaseModel):
    learning_text: str = ""
    iep_text: str = ""
    plan_semester2: str = ""
    plan_period_11_2: str = ""
    checklist: dict[str, list[str]] = Field(default_factory=dict)


class HelperObservationSaveReq(BaseModel):
    year: str = "2026"
    semester: str = "2학기"
    classroom: str
    code: str
    subject: str = Field(min_length=1, max_length=40)
    competency: str = Field(min_length=1, max_length=40)
    period: Literal["8-10월", "11-2월"] = "11-2월"
    observed_date: str
    observation: str = Field(min_length=2, max_length=1000)
    prompt_level: str = ""


class HelperObservationDeleteReq(BaseModel):
    year: str = "2026"
    semester: str = "2학기"
    classroom: str
    code: str
    obs_id: str


class HelperSuggestObsReq(BaseModel):
    subject: str
    competency: str
    period: Literal["8-10월", "11-2월"] = "11-2월"
    plan_semester2: str = ""
    plan_period_11_2: str = ""
    checklist: dict[str, list[str]] = Field(default_factory=dict)
    checklist_notes: dict[str, str] = Field(default_factory=dict)
    learning_text: str = ""
    iep_text: str = ""


class HelperGenerateEvalReq(BaseModel):
    classroom: str = ""
    code: str = ""
    subject: str
    competency: str
    eval_type: Literal["11-2월", "2학기"]
    observations: list[dict] = Field(default_factory=list)
    plan_semester2: str = ""
    plan_period_11_2: str = ""
    checklist: dict[str, list[str]] = Field(default_factory=dict)
    checklist_notes: dict[str, str] = Field(default_factory=dict)
    learning_text: str = ""
    iep_text: str = ""


class HelperResultSaveReq(BaseModel):
    year: str = "2026"
    semester: str = "2학기"
    classroom: str
    code: str
    subject: str
    competency: str
    eval_type: Literal["11-2월", "2학기"]
    used_count: int = 0
    text: str = Field(max_length=2000)


class HelperNeisCheckReq(BaseModel):
    text: str
    school_level: str = "고등"


@app.get("/api/v1/eval-helper-2026/config")
def eval_helper_2026_config(user=Depends(current_user)):
    return {
        "checklist_domains": CHECKLIST_DOMAINS,
        "competencies": COMPETENCIES_2026,
        "subjects": SUBJECTS_2026,
        "today_kst": today_kst().isoformat(),
        "default_year": "2026",
        "default_semester": "2학기",
        "ai_mode": ai_mode(),
    }


@app.get("/api/v1/eval-helper-2026/profile")
def eval_helper_2026_get_profile(
    classroom: str,
    code: str,
    year: str = "2026",
    semester: str = "2학기",
    user=Depends(current_user),
):
    _check_helper_scope(classroom, user, "read")
    clean_code = _check_helper_code(code)
    ws = worksheet(PROFILE_SHEET, PROFILE_HEADERS)
    item = read_helper_profile(ws, year, semester, classroom, clean_code)
    return {"profile": item}


@app.post("/api/v1/eval-helper-2026/profile")
def eval_helper_2026_save_profile(req: HelperProfileSaveReq, user=Depends(current_user)):
    _check_helper_scope(req.classroom, user, "write")
    clean_code = _check_helper_code(req.code)
    ws = worksheet(PROFILE_SHEET, PROFILE_HEADERS)
    saved = save_helper_profile(ws, {**req.model_dump(), "code": clean_code}, user["id"])
    return {"ok": True, "profile": saved}


@app.get("/api/v1/eval-helper-2026/import-curriculum-checklist")
def eval_helper_2026_import_curriculum_checklist(
    classroom: str,
    code: str,
    year: str = "2026",
    user=Depends(current_user),
):
    _check_helper_scope(classroom, user, "read")
    clean_code = _check_helper_code(code)
    if not settings.CURRICULUM_SHEET_URL:
        return {
            "found": False,
            "configured": False,
            "source": "교과 평가 도우미",
            "message": "교과 평가 도우미 시트(CURRICULUM_SHEET_URL)가 연결되지 않았습니다.",
        }
    try:
        book = client().open_by_url(settings.CURRICULUM_SHEET_URL)
        ws = book.worksheet("학생기초정보")
        rows = ws.get_all_values()
    except gspread.WorksheetNotFound:
        return {
            "found": False,
            "configured": True,
            "source": "교과 평가 도우미",
            "message": "교과 평가 도우미에 저장된 학생기초정보가 없습니다.",
        }
    except Exception as exc:
        raise HTTPException(503, f"교과 평가 도우미 시트를 읽지 못했습니다: {exc}")

    if len(rows) <= 1:
        return {
            "found": False,
            "configured": True,
            "source": "교과 평가 도우미",
            "message": "교과 평가 도우미에 작성된 기능 특성 체크리스트가 없습니다.",
        }

    headers = rows[0]
    latest = None
    for row in rows[1:]:
        rec = {headers[i]: (row[i] if i < len(row) else "") for i in range(len(headers))}
        if (
            rec.get("학년도", "").strip() == year
            and rec.get("학급명", "").strip() == classroom
            and rec.get("학생코드", "").strip() == clean_code
        ):
            latest = rec

    if not latest:
        return {
            "found": False,
            "configured": True,
            "source": "교과 평가 도우미",
            "message": "교과 평가 도우미에 해당 학생의 기능 특성 체크리스트가 없습니다.",
        }

    try:
        doc = json.loads(latest.get("기초문서JSON", "") or "{}")
    except Exception:
        doc = {}
    checklist = doc.get("checklist") if isinstance(doc.get("checklist"), dict) else {}
    checklist_notes = doc.get("checklist_notes") if isinstance(doc.get("checklist_notes"), dict) else {}
    has_data = any(bool(v) for v in checklist.values()) or any(bool(str(v).strip()) for v in checklist_notes.values())
    if not has_data:
        return {
            "found": False,
            "configured": True,
            "source": "교과 평가 도우미",
            "message": "교과 평가 도우미에 작성된 기능 특성 체크리스트 항목이 없습니다.",
        }

    return {
        "found": True,
        "configured": True,
        "source": "교과 평가 도우미",
        "checklist": checklist,
        "checklist_notes": checklist_notes,
        "updated_at": latest.get("수정일시", ""),
    }


@app.post("/api/v1/eval-helper-2026/extract-clues")
def eval_helper_2026_extract_clues(req: HelperExtractReq, user=Depends(current_user)):
    return extract_student_clues(
        learning_text=req.learning_text,
        iep_text=req.iep_text,
        plan_semester2=req.plan_semester2,
        plan_period_11_2=req.plan_period_11_2,
        checklist=req.checklist,
    )


@app.get("/api/v1/eval-helper-2026/observations")
def eval_helper_2026_list_observations(
    classroom: str,
    code: str,
    subject: str = "",
    competency: str = "",
    year: str = "2026",
    semester: str = "2학기",
    user=Depends(current_user),
):
    _check_helper_scope(classroom, user, "read")
    clean_code = _check_helper_code(code)
    ws = worksheet(OBS_SHEET, OBS_HEADERS)
    items = read_helper_observations(ws, year, semester, classroom, clean_code, subject, competency)
    return {"observations": items}


@app.post("/api/v1/eval-helper-2026/observations")
def eval_helper_2026_add_observation(req: HelperObservationSaveReq, user=Depends(current_user)):
    _check_helper_scope(req.classroom, user, "write")
    clean_code = _check_helper_code(req.code)
    ok, err_msg = validate_observed_date(req.observed_date)
    if not ok:
        raise HTTPException(422, err_msg)
    if PRIVATE_TEXT.search(req.observation):
        raise HTTPException(422, "관찰 내용에 개인정보(실명·연락처·진단명 등)를 넣지 마세요.")
    ws = worksheet(OBS_SHEET, OBS_HEADERS)
    saved = append_helper_observation(ws, {**req.model_dump(), "code": clean_code}, user["id"])
    return {"ok": True, "observation": saved}


@app.post("/api/v1/eval-helper-2026/observations/delete")
def eval_helper_2026_delete_observation(req: HelperObservationDeleteReq, user=Depends(current_user)):
    _check_helper_scope(req.classroom, user, "write")
    clean_code = _check_helper_code(req.code)
    ws = worksheet(OBS_SHEET, OBS_HEADERS)
    delete_helper_observation(ws, req.obs_id, req.year, req.semester, req.classroom, clean_code, user["id"])
    return {"ok": True}


@app.post("/api/v1/eval-helper-2026/suggest-observations")
def eval_helper_2026_suggest_observations(req: HelperSuggestObsReq, user=Depends(current_user)):
    examples = suggest_observation_examples(
        subject=req.subject,
        competency=req.competency,
        period=req.period,
        plan_semester2=req.plan_semester2,
        plan_period_11_2=req.plan_period_11_2,
        checklist=req.checklist,
        checklist_notes=req.checklist_notes,
        learning_text=req.learning_text,
        iep_text=req.iep_text,
    )
    return {"examples": examples}


@app.post("/api/v1/eval-helper-2026/generate-eval")
def eval_helper_2026_generate_eval(req: HelperGenerateEvalReq, user=Depends(current_user)):
    if req.classroom:
        _check_helper_scope(req.classroom, user, "read")
    if req.code:
        _check_helper_code(req.code)
    return generate_iep_eval_draft(
        subject=req.subject,
        competency=req.competency,
        eval_type=req.eval_type,
        observations=req.observations,
        plan_semester2=req.plan_semester2,
        plan_period_11_2=req.plan_period_11_2,
        checklist=req.checklist,
        checklist_notes=req.checklist_notes,
        learning_text=req.learning_text,
        iep_text=req.iep_text,
    )


@app.get("/api/v1/eval-helper-2026/results")
def eval_helper_2026_list_results(
    classroom: str,
    code: str,
    year: str = "2026",
    semester: str = "2학기",
    user=Depends(current_user),
):
    _check_helper_scope(classroom, user, "read")
    clean_code = _check_helper_code(code)
    ws = worksheet(RESULT_SHEET, RESULT_HEADERS)
    items = read_helper_results(ws, year, semester, classroom, clean_code)
    return {"results": items}


@app.post("/api/v1/eval-helper-2026/results")
def eval_helper_2026_save_result(req: HelperResultSaveReq, user=Depends(current_user)):
    _check_helper_scope(req.classroom, user, "write")
    clean_code = _check_helper_code(req.code)
    if PRIVATE_TEXT.search(req.text):
        raise HTTPException(422, "평가 문장에 개인정보(실명·연락처·진단명 등)를 넣지 마세요.")
    ws = worksheet(RESULT_SHEET, RESULT_HEADERS)
    saved = save_helper_result(ws, {**req.model_dump(), "code": clean_code}, user["id"])
    return {"ok": True, "result": saved}


@app.post("/api/v1/eval-helper-2026/check-neis")
def eval_helper_2026_check_neis(req: HelperNeisCheckReq, user=Depends(current_user)):
    return check_neis_eval_text(text=req.text, school_level=req.school_level)
