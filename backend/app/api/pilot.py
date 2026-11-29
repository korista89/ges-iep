import json
import os

from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, TypeAdapter, ValidationError

from app.api.scope import classes_in_scope, user_scope
from app.core.config import settings


class PilotGrant(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)

    read: list[str]
    write: list[str]
    export: list[str]


GRANTS = TypeAdapter(dict[str, PilotGrant])


def school_mode():
    return os.getenv("IEP_ACCESS_MODE", "pilot").strip() == "school"


def permissions(user):
    classes = classes_in_scope(user_scope(user))
    if school_mode():
        # PBST 업무 담당 지정만으로 전교 IEP 자료를 열지 않는다.
        if user.get("group") == "PBST_STAFF" and not user.get("account_admin"):
            classes = [c for c in classes if c in user.get("assigned", [])]
        if user.get("role") not in {"admin", "superadmin", "division_head", "teacher", "afterschool"}:
            classes = []
        writable = classes
        if user.get("account_admin") or user.get("role") == "division_head":
            writable = [c for c in classes if c in user.get("assigned", [])]
        return {"read": classes, "write": writable, "export": writable}
    raw = os.getenv("IEP_PILOT_GRANTS_JSON", "").strip()
    if not raw:
        if settings.ENVIRONMENT == "development":
            return {action: classes for action in ("read", "write", "export")}
        return {action: [] for action in ("read", "write", "export")}
    try:
        grant = GRANTS.validate_json(raw).get(user["id"])
    except (ValidationError, json.JSONDecodeError):
        raise HTTPException(503, "IEP 시범 권한 설정을 확인하세요.") from None
    readable = [classroom for classroom in classes if grant and classroom in grant.read]
    return {
        "read": readable,
        "write": [classroom for classroom in readable if classroom in grant.write],
        "export": [classroom for classroom in readable if classroom in grant.export],
    }
