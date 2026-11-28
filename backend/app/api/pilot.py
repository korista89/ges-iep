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


def permissions(user):
    classes = classes_in_scope(user_scope(user))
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
