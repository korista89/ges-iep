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
    """PBSTeam·GES-CU와 동일한 표준 권한(school)이 기본값이다.
    명시적으로 IEP_ACCESS_MODE=pilot을 지정한 경우에만 제한 시범 모드로 동작한다."""
    return os.getenv("IEP_ACCESS_MODE", "school").strip().lower() != "pilot"


def permissions(user):
    classes = classes_in_scope(user_scope(user))
    if school_mode():
        # PBSTeam·GES-CU와 동일한 RBAC:
        # - admin / superadmin / 배정 학급 없는 pbst_staff -> 전교 32학급 읽기·쓰기·출력
        # - division_head -> 담당 과정 전체 학급 + AssignedClasses 읽기·쓰기·출력
        # - teacher / 배정 학급 있는 pbst_staff -> 담당 학급 읽기·쓰기·출력
        # - afterschool -> AssignedClasses가 있으면 해당 학급, 없으면 []
        return {"read": classes, "write": classes, "export": classes}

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
