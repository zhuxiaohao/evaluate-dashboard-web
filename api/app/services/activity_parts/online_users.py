"""实时在线人数、分钟趋势、在线用户分页与脱敏。"""
from __future__ import annotations

import re
import time
from datetime import datetime, timedelta
from typing import Any

from ... import db
from ...auth import apply_data_scope, get_redis, map_redis_key
from ...repositories import q
from ..common import mask_person_name, mask_phone, page_params, parse_int_param
from ._shared import (
    _CN_TZ,
    LOGIN_STATS_BATCH_SIZE,
    MAX_ONLINE_LIST_LIMIT,
    MINUTE_KEY_PREFIX,
    ONLINE_WINDOW_SECONDS,
    is_staff,
    normalize_role_filter,
    resolve_scoped_garden_id,
    role_suffix,
    user_set_key,
)


def _count_online_in_set(key: str) -> int:
    try:
        cutoff = int(time.time()) - ONLINE_WINDOW_SECONDS
        return int(get_redis().zcount(key, f"({cutoff}", "+inf"))
    except Exception:
        return 0


def count_online_users(garden_id: Any = None) -> int:
    return _count_online_in_set(user_set_key(str(garden_id) if garden_id is not None else "all", None))


def count_online_breakdown(garden_id: Any = None) -> tuple[int, int, int]:
    """单次 Redis pipeline 批量查询在线总数/教师/家长（3 次 RTT 合并为 1 次）。"""
    scope = str(garden_id) if garden_id is not None else "all"
    try:
        cutoff = int(time.time()) - ONLINE_WINDOW_SECONDS
        pipe = get_redis().pipeline(transaction=False)
        pipe.zcount(user_set_key(scope, None), f"({cutoff}", "+inf")
        pipe.zcount(user_set_key(scope, "TEACHER"), f"({cutoff}", "+inf")
        pipe.zcount(user_set_key(scope, "PARENT"), f"({cutoff}", "+inf")
        total, teachers, parents = pipe.execute()
        return int(total or 0), int(teachers or 0), int(parents or 0)
    except Exception:
        return 0, 0, 0


def count_online_users_for_organ(organ_id: Any) -> int:
    """按机构批量 pipeline 汇总名下全部园所的实时在线人数。"""
    try:
        oid = int(organ_id)
    except (TypeError, ValueError):
        return 0
    if oid <= 0:
        return 0
    rows = db.query(
        "SELECT garden_id FROM sys_garden WHERE organ_id = %s AND del_flag = 0 ORDER BY garden_id ASC",
        (oid,),
    )
    garden_ids = [r.get("garden_id") for r in rows if r.get("garden_id") is not None]
    if not garden_ids:
        return 0
    try:
        cutoff = int(time.time()) - ONLINE_WINDOW_SECONDS
        pipe = get_redis().pipeline(transaction=False)
        for gid in garden_ids:
            pipe.zcount(user_set_key(str(gid), None), f"({cutoff}", "+inf")
        return sum(int(c or 0) for c in pipe.execute())
    except Exception:
        return 0


def count_online_users_by_role(garden_id: Any = None, role_type: str = "TEACHER") -> int:
    if not role_suffix(role_type):
        return 0
    return _count_online_in_set(user_set_key(str(garden_id) if garden_id is not None else "all", role_type))


def _read_online_members(scope: str, role_type: str) -> set[str]:
    try:
        cutoff = int(time.time()) - ONLINE_WINDOW_SECONDS
        return set(get_redis().zrangebyscore(user_set_key(scope, role_type), f"({cutoff}", "+inf"))
    except Exception:
        return set()


def _hydrate_online_entries(entries: list[tuple[str, float]], role_filter: str | None, now: int,
                            scope: str) -> list[dict]:
    user_ids, last_active = [], {}
    for member, score in entries:
        try:
            uid = int(member)
        except (TypeError, ValueError):
            continue
        if uid in last_active:
            continue
        user_ids.append(uid)
        last_active[uid] = score
    if not user_ids:
        return []
    profiles = {}
    for i in range(0, len(user_ids), LOGIN_STATS_BATCH_SIZE):
        batch = user_ids[i : i + LOGIN_STATS_BATCH_SIZE]
        for r in q("selectOnlineUserProfiles", {"userIds": batch}):
            if r.get("userId") is not None:
                profiles[int(r["userId"])] = r
    teacher_members = _read_online_members(scope, "TEACHER") if role_filter is None else None
    parent_members = _read_online_members(scope, "PARENT") if role_filter is None else None
    out = []
    for uid in user_ids:
        vo = dict(profiles.get(uid) or {"userId": uid, "userName": f"用户{uid}"})
        if role_filter:
            vo["roleType"] = role_filter
        else:
            if teacher_members is not None and str(uid) in teacher_members:
                vo["roleType"] = "TEACHER"
            elif parent_members is not None and str(uid) in parent_members:
                vo["roleType"] = "PARENT"
            elif not vo.get("roleType"):
                vo["roleType"] = "UNKNOWN"
        score = last_active.get(uid)
        vo["lastActiveSeconds"] = max(0, now - int(score)) if score is not None else None
        out.append(vo)
    return out


def _mask_online(rows: list[dict], user: dict | None, masked: bool) -> None:
    full = not masked and is_staff(user)
    for r in rows:
        parent_side = r.get("roleType") in ("PARENT", "UNKNOWN")
        if not full or parent_side:
            r["userName"] = mask_person_name(r.get("userName"))
            r["userPhone"] = mask_phone(r.get("userPhone"))


def minute_online(garden_id: Any, minutes: int, query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope({"gardenId": garden_id}, user)
    eff = resolve_scoped_garden_id(scoped, garden_id, user)
    if eff is not None and int(eff) < 0:
        return []
    safe_minutes = max(10, min(int(minutes or 60), 120))
    scope = str(eff) if eff is not None else "all"
    now = datetime.now(_CN_TZ)
    try:
        r = get_redis()
        pipe = r.pipeline(transaction=False)
        keys = []
        labels = []
        for i in range(safe_minutes - 1, -1, -1):
            pt = now - timedelta(minutes=i)
            bucket = pt.strftime("%Y%m%d%H%M")
            prefix = MINUTE_KEY_PREFIX + scope + ":" + bucket
            keys.append(prefix)
            labels.append(pt.strftime("%H:%M"))
            pipe.scard(map_redis_key(prefix))
            pipe.scard(map_redis_key(prefix + ":T"))
            pipe.scard(map_redis_key(prefix + ":P"))
        vals = pipe.execute()
        return [{"minute": labels[i], "onlineUsers": int(vals[3 * i] or 0),
                 "teacherOnline": int(vals[3 * i + 1] or 0), "parentOnline": int(vals[3 * i + 2] or 0)}
                for i in range(safe_minutes)]
    except Exception:
        return [{"minute": (now - timedelta(minutes=i)).strftime("%H:%M"),
                 "onlineUsers": 0, "teacherOnline": 0, "parentOnline": 0}
                for i in range(safe_minutes - 1, -1, -1)]


def online_users(garden_id: Any, role_type: str | None, limit: Any, query: dict,
                 user: dict | None, masked: bool = False) -> list[dict]:
    req_gid = parse_int_param(garden_id, "gardenId")
    parsed_limit = parse_int_param(limit, "limit", default=50)
    safe_limit = min(max(50 if parsed_limit is None else parsed_limit, 1), MAX_ONLINE_LIST_LIMIT)
    scoped = apply_data_scope({"gardenId": req_gid}, user)
    eff = resolve_scoped_garden_id(scoped, req_gid, user)
    if eff is not None and int(eff) < 0:
        return []
    scope = str(eff) if eff is not None else "all"
    role = normalize_role_filter(role_type)
    key = user_set_key(scope, role)
    try:
        now = int(time.time())
        cutoff = now - ONLINE_WINDOW_SECONDS
        entries = get_redis().zrevrangebyscore(key, "+inf", f"({cutoff}", start=0, num=safe_limit, withscores=True)
        out = _hydrate_online_entries([(str(m), float(s)) for m, s in entries], role, now, scope)
        _mask_online(out, user, masked)
        return out
    except Exception:
        return []


def online_users_page(garden_id: Any, role_type: str | None, keyword: str | None,
                      query: dict, user: dict | None, masked: bool = False) -> dict:
    if masked and keyword and re.search(r"\d{4,}", str(keyword)):
        return {"total": 0, "rows": []}
    scoped = apply_data_scope({"gardenId": garden_id}, user)
    eff = resolve_scoped_garden_id(scoped, garden_id, user)
    if eff is not None and int(eff) < 0:
        return {"total": 0, "rows": []}
    num, size = page_params(query.get("pageQuery") or query)
    size = min(size, 200)
    offset = (num - 1) * size
    scope = str(eff) if eff is not None else "all"
    role = normalize_role_filter(role_type)
    key = user_set_key(scope, role)
    search = keyword.strip().lower() if keyword and keyword.strip() else None
    try:
        now = int(time.time())
        cutoff = now - ONLINE_WINDOW_SECONDS
        if search is None:
            total = int(get_redis().zcount(key, f"({cutoff}", "+inf"))
            if total <= 0 or offset >= total:
                return {"total": total, "rows": []}
            entries = get_redis().zrevrangebyscore(key, "+inf", f"({cutoff}", start=offset, num=size, withscores=True)
            out = _hydrate_online_entries([(str(m), float(s)) for m, s in entries], role, now, scope)
            _mask_online(out, user, masked)
            return {"total": total, "rows": out}
        entries = get_redis().zrevrangebyscore(key, "+inf", f"({cutoff}", withscores=True)
        all_rows = _hydrate_online_entries([(str(m), float(s)) for m, s in entries], role, now, scope)
        _mask_online(all_rows, user, masked)
        matched = [r for r in all_rows
                   if (r.get("userName") and search in str(r["userName"]).lower())
                   or (r.get("userPhone") and search in str(r["userPhone"]).lower())]
        return {"total": len(matched), "rows": matched[offset : offset + size]}
    except Exception:
        return {"total": 0, "rows": []}
