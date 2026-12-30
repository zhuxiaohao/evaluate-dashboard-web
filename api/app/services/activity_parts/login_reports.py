"""园所登录汇总/明细、活跃用户与小时活跃用户分页及登录次数填充。"""
from __future__ import annotations

import json
import re
from typing import Any

from ...auth import apply_data_scope
from ...repositories import q, scalar
from ..common import (
    cached,
    mask_person_name,
    mask_phone,
    page_params,
    parse_date_param,
    parse_int_param,
    scope_cache_dict,
    skip_scope_cache,
    today_str,
)
from ._shared import (
    LOGIN_STATS_BATCH_SIZE,
    MAX_ACTIVE_LIST_LIMIT,
    default_date_range,
    is_staff,
    mask_rows,
    normalize_role_filter,
    resolve_scoped_garden_id,
)


def garden_login_summary_response_key(query: dict, user: dict | None) -> tuple[str | None, int]:
    """生成 gardenLoginSummary 预序列化响应缓存键与 TTL；模糊文本筛选时返回 (None, 0)。"""
    scoped = apply_data_scope(query, user)
    if skip_scope_cache(scoped):
        return None, 0
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "resp:gardenLoginSummary:v2:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    ttl = 7200 if (scoped.get("endDate") and str(scoped["endDate"]) < today_str()) else 600
    return key, ttl


def garden_login_summary(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "activity:gardenLoginSummary:v2:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    return cached(key, lambda: q("selectGardenLoginSummary", {"q": scoped}),
                  ttl=7200 if (scoped.get("endDate") and str(scoped["endDate"]) < today_str()) else 600) \
        if not skip_scope_cache(scoped) else q("selectGardenLoginSummary", {"q": scoped})


def garden_login_users(garden_id: Any, start_date: str | None, end_date: str | None,
                       role_type: str | None, limit: Any, query: dict, user: dict | None,
                       masked: bool = False) -> list[dict]:
    start, end = default_date_range(start_date, end_date)
    req_gid = parse_int_param(garden_id, "gardenId")
    parsed_limit = parse_int_param(limit, "limit", default=200)
    safe_limit = min(max(200 if parsed_limit is None else parsed_limit, 1), 500)
    scoped = apply_data_scope({"gardenId": req_gid}, user)
    eff = resolve_scoped_garden_id(scoped, req_gid, user)
    if eff is None or int(eff) < 0:
        return []
    rows = q("selectGardenLoginUsers", {"gardenId": eff, "startDate": start, "endDate": end,
                                        "roleType": normalize_role_filter(role_type), "limit": safe_limit})
    staff = is_staff(user)
    for r in rows:
        parent_side = r.get("roleType") in ("PARENT", "UNKNOWN")
        if masked or not staff or parent_side:
            r["userName"] = mask_person_name(r.get("userName"))
            r["userPhone"] = mask_phone(r.get("userPhone"))
    return rows


def garden_login_users_page(garden_id: Any, start_date: str | None, end_date: str | None,
                            role_type: str | None, query: dict, user: dict | None,
                            masked: bool = False) -> dict:
    start, end = default_date_range(start_date, end_date)
    req_gid = parse_int_param(garden_id, "gardenId")
    scoped = apply_data_scope({"gardenId": req_gid}, user)
    eff = resolve_scoped_garden_id(scoped, req_gid, user)
    if eff is None or int(eff) < 0:
        return {"total": 0, "rows": []}
    num, size = page_params(query.get("pageQuery") or query)
    size = min(size, 100)
    params = {"gardenId": eff, "startDate": start, "endDate": end,
              "roleType": normalize_role_filter(role_type), "offset": (num - 1) * size, "limit": size, "pageSize": size}
    total = int(scalar("countGardenLoginUsers", params, default=0) or 0)
    rows = q("selectGardenLoginUsersPage", params) if total else []
    mask_rows(rows, user, masked, staff_override=is_staff(user))
    return {"total": total, "rows": rows}


def _query_login_stats(user_ids: set, teacher_side: bool, start: str, end: str) -> dict:
    out = {}
    ids = sorted(user_ids)
    stmt = "selectTeacherLoginStats" if teacher_side else "selectParentLoginStats"
    for i in range(0, len(ids), LOGIN_STATS_BATCH_SIZE):
        batch = ids[i : i + LOGIN_STATS_BATCH_SIZE]
        for s in q(stmt, {"userIds": batch, "startDate": start, "endDate": end}):
            if s.get("userId") is not None:
                out[int(s["userId"])] = s
    return out


def _fill_login_stats(rows: list[dict], start: str, end: str) -> None:
    teacher_ids, parent_ids = set(), set()
    for r in rows:
        uid = r.get("userId")
        if uid is None:
            continue
        role = r.get("roleType")
        if role != "TEACHER":
            parent_ids.add(uid)
        if role != "PARENT":
            teacher_ids.add(uid)
    tmap = _query_login_stats(teacher_ids, True, start, end)
    pmap = _query_login_stats(parent_ids, False, start, end)
    for r in rows:
        uid = r.get("userId")
        if uid is None:
            continue
        role = r.get("roleType")
        stat = pmap.get(uid) if role == "PARENT" else (tmap.get(uid) if role == "TEACHER" else (tmap.get(uid) or pmap.get(uid)))
        r["loginCount"] = int((stat or {}).get("loginCount") or 0)
        r["loginDays"] = int((stat or {}).get("loginDays") or 0)


def active_users(stat_date: str | None, range_type: str | None, role_type: str | None,
                 keyword: str | None, query: dict, user: dict | None, masked: bool = False) -> dict:
    if masked and keyword and re.search(r"\d{4,}", str(keyword)):
        return {"total": 0, "rows": []}
    from datetime import date, timedelta
    scoped = apply_data_scope(query, user)
    end_dt = parse_date_param(stat_date, "statDate", default=date.today()) or date.today()
    end = end_dt.isoformat()
    days = 6 if str(range_type or "").upper() == "WEEK" else (29 if str(range_type or "").upper() == "MONTH" else 0)
    start = (end_dt - timedelta(days=days)).isoformat()
    role = normalize_role_filter(role_type)
    search = keyword.strip() if keyword and keyword.strip() else None
    num, size = page_params(query.get("pageQuery") or query)
    size = min(size, MAX_ACTIVE_LIST_LIMIT)
    params = {"q": scoped, "startDate": start, "endDate": end, "roleType": role,
              "keyword": search, "offset": (num - 1) * size, "limit": size,
              "sortBy": None, "sortDir": "DESC"}
    def _load() -> dict:
        total = int(scalar("countActiveUsers", params, default=0) or 0)
        if total <= 0:
            return {"total": 0, "rows": []}
        rows = q("selectActiveUserPage", params)
        _fill_login_stats(rows, start, end)
        mask_rows(rows, user, masked, staff_override=is_staff(user))
        return {"total": total, "rows": rows}
    if search or skip_scope_cache(scoped):
        return _load()
    ck = "act:activeUsers:" + json.dumps([start, end, role, num, size, masked, scoped], sort_keys=True, ensure_ascii=False, default=str)
    return cached(ck, _load, ttl=300)


def hourly_users(stat_date: str | None, hour: str | None, role_type: str | None,
                 keyword: str | None, query: dict, user: dict | None, masked: bool = False) -> dict:
    if masked and keyword and re.search(r"\d{4,}", str(keyword)):
        return {"total": 0, "rows": []}
    from datetime import date
    d = (parse_date_param(stat_date, "statDate", default=date.today()) or date.today()).isoformat()
    scoped = apply_data_scope(query, user)
    hour_start = hour_end = None
    if hour and re.fullmatch(r"\d{1,2}", str(hour).strip()) and 0 <= int(hour) <= 23:
        padded = f"{int(hour):02d}"
        hour_start, hour_end = f"{d} {padded}:00:00", f"{d} {padded}:59:59"
    search = keyword.strip() if keyword and keyword.strip() else None
    num, size = page_params(query.get("pageQuery") or query)
    size = min(size, MAX_ACTIVE_LIST_LIMIT)
    params = {"statDate": d, "hourStart": hour_start, "hourEnd": hour_end, "q": scoped,
              "roleType": normalize_role_filter(role_type), "keyword": search,
              "offset": (num - 1) * size, "limit": size}
    total = int(scalar("countHourlyActiveUsers", params, default=0) or 0)
    rows = q("selectHourlyActiveUserPage", params) if total else []
    mask_rows(rows, user, masked, staff_override=is_staff(user))
    return {"total": total, "rows": rows}
