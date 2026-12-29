"""活跃度统计公共常量与基础工具（供 activity_parts 各子域复用）。"""
from __future__ import annotations

from datetime import date, datetime, timedelta, timezone
from typing import Any

from ... import db
from ...auth import map_redis_key, role_id
from ..common import mask_person_name, mask_phone, parse_date_param

_CN_TZ = timezone(timedelta(hours=8))

USERS_KEY_PREFIX = "stats:online:users:v2:"
MINUTE_KEY_PREFIX = "stats:online:minute:v2:"
ONLINE_WINDOW_SECONDS = 90
MAX_ONLINE_LIST_LIMIT = 200
DEFAULT_ACTIVE_LIST_LIMIT = 20
MAX_ACTIVE_LIST_LIMIT = 100
LOGIN_STATS_BATCH_SIZE = 100
STAFF_ROLES = {1, 2, 4, 10}


def is_staff(user: dict | None) -> bool:
    return role_id(user) in STAFF_ROLES


def normalize_role_filter(role_type: str | None) -> str | None:
    if not role_type or not str(role_type).strip():
        return None
    v = str(role_type).strip().upper()
    return v if v in ("TEACHER", "PARENT") else None


def role_suffix(role_type: str | None) -> str | None:
    if not role_type:
        return None
    return ":P" if str(role_type).upper() == "PARENT" else ":T"


def user_set_key(scope: str, role_type: str | None) -> str:
    return map_redis_key(USERS_KEY_PREFIX + scope + (role_suffix(role_type) or ""))


def minute_set_key(scope: str, bucket: str, role_type: str | None) -> str:
    return map_redis_key(MINUTE_KEY_PREFIX + scope + ":" + bucket + (role_suffix(role_type) or ""))


def resolve_scoped_garden_id(scoped: dict, requested: Any, user: dict | None) -> Any:
    if scoped.get("gardenId") is not None:
        return scoped["gardenId"]
    if scoped.get("organId") is not None:
        try:
            oid = int(scoped["organId"])
        except (TypeError, ValueError):
            return -1
        if oid <= 0:
            return -1
        rows = db.query(
            "SELECT garden_id FROM sys_garden WHERE organ_id = %s AND del_flag = 0 ORDER BY garden_id ASC",
            (oid,),
        )
        allowed = [int(r["garden_id"]) for r in rows if r.get("garden_id") is not None]
        if not allowed:
            return -1
        if requested not in (None, ""):
            try:
                req_id = int(requested)
            except (TypeError, ValueError):
                return -1
            return req_id if req_id in allowed else -1
        return allowed[0]
    return requested


def default_date_range(start_date: str | None, end_date: str | None) -> tuple[str, str]:
    end_dt = parse_date_param(end_date, "endDate", default=date.today()) or date.today()
    start_dt = parse_date_param(start_date, "startDate", default=end_dt - timedelta(days=29)) or (end_dt - timedelta(days=29))
    if start_dt > end_dt:
        start_dt, end_dt = end_dt, start_dt
    return start_dt.isoformat(), end_dt.isoformat()


def fill_hot_fields(rows: list[dict], fields: tuple[str, ...]) -> list[dict]:
    for r in rows:
        for f in fields:
            r.setdefault(f, None)
    return rows


def mask_rows(rows: list[dict], user: dict | None, masked: bool, *, staff_override: bool | None = None) -> None:
    """按角色脱敏：非教职工或家长侧记录一律脱敏。"""
    full = (is_staff(user) if staff_override is None else staff_override) and not masked
    for r in rows:
        parent_side = r.get("roleType") in ("PARENT", "UNKNOWN")
        if not full or parent_side:
            r["userName"] = mask_person_name(r.get("userName"))
            r["userPhone"] = mask_phone(r.get("userPhone"))


def parse_ts(v: Any) -> datetime | None:
    if v is None:
        return None
    s = str(v).strip().replace("T", " ")
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M:%S.%f", "%Y-%m-%d %H:%M", "%Y-%m-%d"):
        try:
            return datetime.strptime(s[: len(datetime.now().strftime(fmt))], fmt)
        except ValueError:
            continue
    return None
