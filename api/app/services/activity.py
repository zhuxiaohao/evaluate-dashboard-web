"""用户活跃统计服务：DAU/WAU/MAU、留存、热度、小时、实时在线(Redis)、名单与轨迹。"""
from __future__ import annotations

import json
import re
import time
from datetime import date, datetime, timedelta, timezone
from typing import Any

from .. import db
from ..auth import apply_data_scope, get_redis, map_redis_key, role_id
from ..repositories import q, q1, scalar, stats_wide_repo
from .common import cached, mask_person_name, mask_phone, page_params, resolve_date_format, round1, run_parallel, scope_cache_dict, skip_scope_cache, today_str

_CN_TZ = timezone(timedelta(hours=8))

USERS_KEY_PREFIX = "stats:online:users:v2:"
MINUTE_KEY_PREFIX = "stats:online:minute:v2:"
ONLINE_WINDOW_SECONDS = 90
MAX_ONLINE_LIST_LIMIT = 200
DEFAULT_ACTIVE_LIST_LIMIT = 20
MAX_ACTIVE_LIST_LIMIT = 100
LOGIN_STATS_BATCH_SIZE = 100
STAFF_ROLES = {1, 2, 4, 10}


def _is_staff(user: dict | None) -> bool:
    return role_id(user) in STAFF_ROLES


def _normalize_role_filter(role_type: str | None) -> str | None:
    if not role_type or not str(role_type).strip():
        return None
    v = str(role_type).strip().upper()
    return v if v in ("TEACHER", "PARENT") else None


def _role_suffix(role_type: str | None) -> str | None:
    if not role_type:
        return None
    return ":P" if str(role_type).upper() == "PARENT" else ":T"


def _user_set_key(scope: str, role_type: str | None) -> str:
    return map_redis_key(USERS_KEY_PREFIX + scope + (_role_suffix(role_type) or ""))


def _minute_set_key(scope: str, bucket: str, role_type: str | None) -> str:
    return map_redis_key(MINUTE_KEY_PREFIX + scope + ":" + bucket + (_role_suffix(role_type) or ""))


def _count_online_in_set(key: str) -> int:
    try:
        cutoff = int(time.time()) - ONLINE_WINDOW_SECONDS
        return int(get_redis().zcount(key, f"({cutoff}", "+inf"))
    except Exception:
        return 0


def count_online_users(garden_id: Any = None) -> int:
    return _count_online_in_set(_user_set_key(str(garden_id) if garden_id is not None else "all", None))


def count_online_users_for_organ(organ_id: Any) -> int:
    """按机构汇总名下全部园所的实时在线人数。"""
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
    total = 0
    for r in rows:
        gid = r.get("garden_id")
        if gid is not None:
            total += count_online_users(gid)
    return total


def count_online_users_by_role(garden_id: Any = None, role_type: str = "TEACHER") -> int:
    if not _role_suffix(role_type):
        return 0
    return _count_online_in_set(_user_set_key(str(garden_id) if garden_id is not None else "all", role_type))


def _read_online_members(scope: str, role_type: str) -> set[str]:
    try:
        cutoff = int(time.time()) - ONLINE_WINDOW_SECONDS
        return set(get_redis().zrangebyscore(_user_set_key(scope, role_type), f"({cutoff}", "+inf"))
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
    full = not masked and _is_staff(user)
    for r in rows:
        parent_side = r.get("roleType") in ("PARENT", "UNKNOWN")
        if not full or parent_side:
            r["userName"] = mask_person_name(r.get("userName"))
            r["userPhone"] = mask_phone(r.get("userPhone"))


def _resolve_scoped_garden_id(scoped: dict, requested: Any, user: dict | None) -> Any:
    from .organ_core import _parse_date  # noqa: F401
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


def _assemble_activity_summary(stat_date: str, act: dict, total_teachers: int, total_parents: int,
                               bh: dict, lg: dict) -> dict:
    """按 selectActivitySummary 原口径拼装汇总指标（保留 half-up 四舍五入与 100.0 上限）。"""
    dau = int(act.get("dau") or 0)
    active_teachers = int(act.get("activeTeachers") or 0)
    active_parents = int(act.get("activeParents") or 0)
    total_dur = float(act.get("totalDurationSeconds") or 0)
    teacher_dur = float(act.get("teacherDurationSeconds") or 0)
    parent_dur = float(act.get("parentDurationSeconds") or 0)
    return {
        "statDate": stat_date,
        "dau": dau,
        "wau": int(act.get("wau") or 0),
        "mau": int(act.get("mau") or 0),
        "wauTeachers": int(act.get("wauTeachers") or 0),
        "wauParents": int(act.get("wauParents") or 0),
        "mauTeachers": int(act.get("mauTeachers") or 0),
        "mauParents": int(act.get("mauParents") or 0),
        "activeTeachers": active_teachers,
        "totalTeachers": total_teachers,
        "teacherActiveRate": min(100.0, round1(active_teachers * 100.0 / total_teachers)) if total_teachers > 0 else 0.0,
        "activeParents": active_parents,
        "totalParents": total_parents,
        "parentActiveRate": min(100.0, round1(active_parents * 100.0 / total_parents)) if total_parents > 0 else 0.0,
        "totalDurationMinutes": round1(total_dur / 60.0),
        "teacherDurationMinutes": round1(teacher_dur / 60.0),
        "parentDurationMinutes": round1(parent_dur / 60.0),
        "avgDurationMinutes": round1(total_dur / 60.0 / dau) if dau > 0 else 0.0,
        "dailyBehaviorUsers": int(bh.get("dailyBehaviorUsers") or 0),
        "dailyParentLoginUsers": int(bh.get("dailyParentLoginUsers") or 0),
        "dailyLoginUsers": int(lg.get("dailyLoginUsers") or 0),
    }


def _load_activity_summary_parallel(stat_date: str, scoped: dict, ck_scope: dict) -> dict:
    """并发执行 5 条独立子查询并按作用域复用在册师生人数缓存，消除 MySQL 串行等待。"""
    scope_key = json.dumps(ck_scope, sort_keys=True, ensure_ascii=False, default=str)
    skip = skip_scope_cache(scoped)

    def _teacher_total() -> int:
        def _fetch() -> int:
            return int(scalar("selectActivitySummaryTeachers", {"q": scoped}, default=0) or 0)
        return _fetch() if skip else int(cached("activity:headcount:teachers:" + scope_key, _fetch, ttl=600) or 0)

    def _parent_total() -> int:
        def _fetch() -> int:
            return int(scalar("selectActivitySummaryParents", {"q": scoped}, default=0) or 0)
        return _fetch() if skip else int(cached("activity:headcount:parents:" + scope_key, _fetch, ttl=600) or 0)

    act, total_teachers, total_parents, bh, lg = run_parallel([
        lambda: q1("selectActivitySummaryAct", {"statDate": stat_date, "q": scoped}) or {},
        _teacher_total,
        _parent_total,
        lambda: q1("selectActivitySummaryBehavior", {"statDate": stat_date, "q": scoped}) or {},
        lambda: q1("selectActivitySummaryLogin", {"statDate": stat_date, "q": scoped}) or {},
    ])
    return _assemble_activity_summary(stat_date, act, total_teachers, total_parents, bh, lg)


def activity_summary(stat_date: str | None, query: dict, user: dict | None) -> dict | None:
    scoped = apply_data_scope(query, user)
    d = stat_date or today_str()
    ck_scope = scope_cache_dict(scoped, keep_dates=False)
    key = "activity:summary:v2:" + json.dumps([d, ck_scope], sort_keys=True, ensure_ascii=False, default=str)
    historical = d < today_str()
    def load():
        return _load_activity_summary_parallel(d, scoped, ck_scope)
    result = cached(key, load, ttl=7200 if historical else 600)
    if result is None:
        return None
    has_text_scope = any(scoped.get(k) for k in ("salesperson", "cityName", "organName", "gardenName")) or scoped.get("organId") is not None
    if d == today_str() and not has_text_scope:
        gid = scoped.get("gardenId")
        result["onlineUserCount"] = count_online_users(gid)
        result["onlineTeacherCount"] = count_online_users_by_role(gid, "TEACHER")
        result["onlineParentCount"] = count_online_users_by_role(gid, "PARENT")
    else:
        result["onlineUserCount"] = result["onlineTeacherCount"] = result["onlineParentCount"] = 0
    return result


def retention(base_date: str | None, query: dict, role_type: str | None, user: dict | None) -> dict | None:
    scoped = apply_data_scope(query, user)
    role = _normalize_role_filter(role_type)
    d = base_date or (date.today() - timedelta(days=30)).isoformat()
    ck_scope = scope_cache_dict(scoped, keep_dates=False)
    key = "activity:retention:v3:" + json.dumps([d, role, ck_scope], sort_keys=True, ensure_ascii=False, default=str)
    def load():
        wide = stats_wide_repo.select_retention_from_wide(d, role, scoped)
        if wide is not None:
            return wide
        built = q1("selectRetention", {"baseDate": d, "q": scoped, "roleType": role})
        if not built or not int(built.get("baseUsers") or 0):
            yesterday = (date.today() - timedelta(days=1)).isoformat()
            if d <= yesterday:
                earliest = scalar("selectEarliestActiveDate", {"startDate": d, "endDate": yesterday,
                                                                "q": scoped, "roleType": role}, default=None)
                if earliest and earliest != d:
                    built = q1("selectRetention", {"baseDate": earliest, "q": scoped, "roleType": role})
        return built
    return cached(key, load, ttl=7200 if d < today_str() else 600)


def _fill_hot_fields(rows: list[dict], fields: tuple[str, ...]) -> list[dict]:
    for r in rows:
        for f in fields:
            r.setdefault(f, None)
    return rows


def module_hot(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "activity:modhot:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    historical = scoped.get("endDate") and str(scoped["endDate"]) < today_str()
    def load():
        wide = stats_wide_repo.select_module_hot_from_wide(scoped)
        return wide if wide is not None else q("selectModuleBehaviorHot", {"q": scoped})
    return _fill_hot_fields(cached(key, load,
                                   ttl=1800 if historical else 600), ("bizType", "bizName"))


def activity_trend(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "activity:trend:" + json.dumps([date_format, ck_q], sort_keys=True, ensure_ascii=False, default=str)
    historical = scoped.get("endDate") and str(scoped["endDate"]) < today_str()
    return cached(key, lambda: q("selectActivityTrend", {"q": scoped, "dateFormat": date_format}),
                  ttl=7200 if historical else 600) if not skip_scope_cache(scoped) \
        else q("selectActivityTrend", {"q": scoped, "dateFormat": date_format})


def page_hot(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "activity:pagehot:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    historical = scoped.get("endDate") and str(scoped["endDate"]) < today_str()
    def load():
        wide = stats_wide_repo.select_page_hot_from_wide(scoped)
        return wide if wide is not None else q("selectPageBehaviorHot", {"q": scoped})
    return _fill_hot_fields(cached(key, load,
                                   ttl=1800 if historical else 600), ("bizType", "bizName"))


def hourly_activity(stat_date: str | None, query: dict, user: dict | None) -> list[dict]:
    d = stat_date or today_str()
    scoped = apply_data_scope(query, user)
    ck_scope = scope_cache_dict(scoped, keep_dates=False)
    key = "activity:hourly:" + json.dumps([d, ck_scope], sort_keys=True, ensure_ascii=False, default=str)
    def load():
        behavior = {str(r.get("hour")): r for r in q("selectHourlyBehavior", {"statDate": d, "q": scoped})}
        login = {str(r.get("hour")): r for r in q("selectHourlyLogin", {"statDate": d, "q": scoped})}
        out = []
        for h in range(24):
            hour = f"{h:02d}"
            b, lg = behavior.get(hour) or {}, login.get(hour) or {}
            t_lu, t_lc = int(lg.get("teacherLoginUsers") or 0), int(lg.get("teacherLoginCount") or 0)
            p_lu, p_lc = int(b.get("parentLoginUsers") or 0), int(b.get("parentLoginCount") or 0)
            out.append({
                "hour": hour,
                "activeUsers": int(b.get("activeUsers") or 0),
                "pv": int(b.get("pv") or 0),
                "activeTeachers": int(b.get("activeTeachers") or 0),
                "activeParents": int(b.get("activeParents") or 0),
                "teacherLoginUsers": t_lu, "teacherLoginCount": t_lc,
                "parentLoginUsers": p_lu, "parentLoginCount": p_lc,
                "loginUsers": t_lu + p_lu, "loginCount": t_lc + p_lc,
            })
        return out
    return cached(key, load, ttl=7200 if d < today_str() else 300)


def minute_online(garden_id: Any, minutes: int, query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope({"gardenId": garden_id}, user)
    eff = _resolve_scoped_garden_id(scoped, garden_id, user)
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
    scoped = apply_data_scope({"gardenId": garden_id}, user)
    eff = _resolve_scoped_garden_id(scoped, garden_id, user)
    if eff is not None and int(eff) < 0:
        return []
    safe_limit = min(max(int(limit or 50), 1), MAX_ONLINE_LIST_LIMIT)
    scope = str(eff) if eff is not None else "all"
    role = _normalize_role_filter(role_type)
    key = _user_set_key(scope, role)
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
    eff = _resolve_scoped_garden_id(scoped, garden_id, user)
    if eff is not None and int(eff) < 0:
        return {"total": 0, "rows": []}
    num, size = page_params(query.get("pageQuery") or query)
    size = min(size, 200)
    offset = (num - 1) * size
    scope = str(eff) if eff is not None else "all"
    role = _normalize_role_filter(role_type)
    key = _user_set_key(scope, role)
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


def sdk_health(stat_date: str | None) -> list[dict]:
    d = stat_date or today_str()
    key = "activity:sdkHealth:" + d
    def load():
        merged: dict[int, dict] = {}
        for r in q("selectSdkHealthDaily", {"statDate": d}):
            if r.get("appCode") is not None:
                merged[int(r["appCode"])] = dict(r)
        for p in q("selectSdkHealthPage", {"statDate": d}):
            if p.get("appCode") is None:
                continue
            code = int(p["appCode"])
            target = merged.setdefault(code, {"appCode": code, "activeUsers": 0, "durationMinutes": 0})
            target["pageViewCount"] = p.get("pageViewCount")
            target["pageViewUsers"] = p.get("pageViewUsers")
        for v in merged.values():
            for k in ("activeUsers", "durationMinutes", "pageViewCount", "pageViewUsers"):
                v[k] = int(v.get(k) or 0)
            v.setdefault("lastActiveTime", None)
        from .organ_content import _java_hashmap_order
        ordered = [merged[k] for k in _java_hashmap_order(list(merged.keys()), hash_fn=lambda k: int(k))]
        return sorted(ordered,
                      key=lambda v: int(v["activeUsers"]) + int(v["pageViewUsers"]), reverse=True)
    return cached(key, load, ttl=7200 if d < today_str() else 300)


def _default_date_range(start_date: str | None, end_date: str | None) -> tuple[str, str]:
    end = end_date or today_str()
    start = start_date or (date.fromisoformat(end[:10]) - timedelta(days=29)).isoformat()
    return start, end


def garden_login_summary_response_key(query: dict, user: dict | None) -> tuple[str | None, int]:
    """生成 gardenLoginSummary 预序列化响应缓存键与 TTL；模糊文本筛选时返回 (None, 0)。"""
    scoped = apply_data_scope(query, user)
    if skip_scope_cache(scoped):
        return None, 0
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "resp:gardenLoginSummary:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    ttl = 7200 if (scoped.get("endDate") and str(scoped["endDate"]) < today_str()) else 600
    return key, ttl


def garden_login_summary(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "activity:gardenLoginSummary:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    return cached(key, lambda: q("selectGardenLoginSummary", {"q": scoped}),
                  ttl=7200 if (scoped.get("endDate") and str(scoped["endDate"]) < today_str()) else 600) \
        if not skip_scope_cache(scoped) else q("selectGardenLoginSummary", {"q": scoped})


def garden_login_users(garden_id: Any, start_date: str | None, end_date: str | None,
                       role_type: str | None, limit: Any, query: dict, user: dict | None,
                       masked: bool = False) -> list[dict]:
    start, end = _default_date_range(start_date, end_date)
    scoped = apply_data_scope({"gardenId": garden_id}, user)
    eff = _resolve_scoped_garden_id(scoped, garden_id, user)
    if eff is None or int(eff) < 0:
        return []
    safe_limit = min(max(int(limit or 200), 1), 500)
    rows = q("selectGardenLoginUsers", {"gardenId": eff, "startDate": start, "endDate": end,
                                        "roleType": _normalize_role_filter(role_type), "limit": safe_limit})
    staff = _is_staff(user)
    for r in rows:
        parent_side = r.get("roleType") in ("PARENT", "UNKNOWN")
        if masked or not staff or parent_side:
            r["userName"] = mask_person_name(r.get("userName"))
            r["userPhone"] = mask_phone(r.get("userPhone"))
    return rows


def garden_login_users_page(garden_id: Any, start_date: str | None, end_date: str | None,
                            role_type: str | None, query: dict, user: dict | None,
                            masked: bool = False) -> dict:
    start, end = _default_date_range(start_date, end_date)
    scoped = apply_data_scope({"gardenId": garden_id}, user)
    eff = _resolve_scoped_garden_id(scoped, garden_id, user)
    if eff is None or int(eff) < 0:
        return {"total": 0, "rows": []}
    num, size = page_params(query.get("pageQuery") or query)
    size = min(size, 100)
    params = {"gardenId": eff, "startDate": start, "endDate": end,
              "roleType": _normalize_role_filter(role_type), "offset": (num - 1) * size, "limit": size, "pageSize": size}
    total = int(scalar("countGardenLoginUsers", params, default=0) or 0)
    rows = q("selectGardenLoginUsersPage", params) if total else []
    staff = _is_staff(user)
    for r in rows:
        if masked or not staff or r.get("roleType") in ("PARENT", "UNKNOWN"):
            r["userName"] = mask_person_name(r.get("userName"))
            r["userPhone"] = mask_phone(r.get("userPhone"))
    return {"total": total, "rows": rows}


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


def active_users(stat_date: str | None, range_type: str | None, role_type: str | None,
                 keyword: str | None, query: dict, user: dict | None, masked: bool = False) -> dict:
    if masked and keyword and re.search(r"\d{4,}", str(keyword)):
        return {"total": 0, "rows": []}
    scoped = apply_data_scope(query, user)
    end = stat_date or today_str()
    days = 6 if str(range_type or "").upper() == "WEEK" else (29 if str(range_type or "").upper() == "MONTH" else 0)
    start = (date.fromisoformat(end[:10]) - timedelta(days=days)).isoformat()
    role = _normalize_role_filter(role_type)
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
        staff = _is_staff(user)
        for r in rows:
            if masked or not staff or r.get("roleType") in ("PARENT", "UNKNOWN"):
                r["userName"] = mask_person_name(r.get("userName"))
                r["userPhone"] = mask_phone(r.get("userPhone"))
        return {"total": total, "rows": rows}
    if search or skip_scope_cache(scoped):
        return _load()
    ck = "act:activeUsers:" + json.dumps([start, end, role, num, size, masked, scoped], sort_keys=True, ensure_ascii=False, default=str)
    return cached(ck, _load, ttl=300)


def hourly_users(stat_date: str | None, hour: str | None, role_type: str | None,
                 keyword: str | None, query: dict, user: dict | None, masked: bool = False) -> dict:
    if masked and keyword and re.search(r"\d{4,}", str(keyword)):
        return {"total": 0, "rows": []}
    d = (stat_date or today_str()).strip()
    scoped = apply_data_scope(query, user)
    hour_start = hour_end = None
    if hour and re.fullmatch(r"\d{1,2}", str(hour).strip()) and 0 <= int(hour) <= 23:
        padded = f"{int(hour):02d}"
        hour_start, hour_end = f"{d} {padded}:00:00", f"{d} {padded}:59:59"
    search = keyword.strip() if keyword and keyword.strip() else None
    num, size = page_params(query.get("pageQuery") or query)
    size = min(size, MAX_ACTIVE_LIST_LIMIT)
    params = {"statDate": d, "hourStart": hour_start, "hourEnd": hour_end, "q": scoped,
              "roleType": _normalize_role_filter(role_type), "keyword": search,
              "offset": (num - 1) * size, "limit": size}
    total = int(scalar("countHourlyActiveUsers", params, default=0) or 0)
    rows = q("selectHourlyActiveUserPage", params) if total else []
    staff = _is_staff(user)
    for r in rows:
        if masked or not staff or r.get("roleType") in ("PARENT", "UNKNOWN"):
            r["userName"] = mask_person_name(r.get("userName"))
            r["userPhone"] = mask_phone(r.get("userPhone"))
    return {"total": total, "rows": rows}


# ---------------- 用户访问会话轨迹 ----------------

def _parse_ts(v: Any) -> datetime | None:
    if v is None:
        return None
    s = str(v).strip().replace("T", " ")
    for fmt in ("%Y-%m-%d %H:%M:%S", "%Y-%m-%d %H:%M:%S.%f", "%Y-%m-%d %H:%M", "%Y-%m-%d"):
        try:
            return datetime.strptime(s[: len(datetime.now().strftime(fmt))], fmt)
        except ValueError:
            continue
    return None


_APP_MODULE_NAMES = {
    10003: "成长档案",
    10005: "智慧教学",
    10010: "观察记录",
    10012: "童影拾光",
    20001: "家长端",
}


def _module_name_of(app_code: Any, biz_type: str | None) -> str:
    bt = str(biz_type or "").upper()
    if bt == "LOGIN":
        return "登录系统"
    try:
        code = int(app_code) if app_code is not None else 0
    except (TypeError, ValueError):
        code = 0
    if code in _APP_MODULE_NAMES:
        return _APP_MODULE_NAMES[code]
    if "ZHJX" in bt or "COURSE" in bt or "ACTIVITY" in bt:
        return "智慧教学"
    if "GCJL" in bt:
        return "观察记录"
    if "TYSG" in bt:
        return "童影拾光"
    if "JNC" in bt:
        return "成长档案"
    if "PARENT" in bt:
        return "家长端"
    return "系统访问"


def _build_visit_sessions(login_rows: list[dict], behavior_rows: list[dict], biz_rows: list[dict]) -> list[dict]:
    """按 30 分钟无操作切分会话；返回字段严格对齐前端 UserVisitSessionVO。"""
    events = []
    for r in login_rows:
        ts = _parse_ts(r.get("eventTime"))
        if ts:
            events.append((ts, "LOGIN", r))
    for r in behavior_rows:
        ts = _parse_ts(r.get("eventTime") or r.get("createTime"))
        if ts:
            events.append((ts, "BEHAVIOR", r))
    for r in biz_rows:
        ts = _parse_ts(r.get("eventTime") or r.get("createTime"))
        if ts:
            events.append((ts, "BIZ", r))
    events.sort(key=lambda x: x[0])
    sessions: list[dict] = []
    gap = timedelta(minutes=30)
    current = None
    for ts, kind, row in events:
        if current is None or ts - current["_last"] > gap:
            idx = len(sessions) + 1
            current = {
                "sessionId": f"s_{ts.strftime('%Y%m%d%H%M%S')}_{idx}",
                "entryType": "EXPLICIT_LOGIN" if kind == "LOGIN" else "TOKEN_RESUME",
                "startTime": ts.strftime("%Y-%m-%d %H:%M:%S"),
                "endTime": ts.strftime("%Y-%m-%d %H:%M:%S"),
                "durationSeconds": 0,
                "durationEstimated": False,
                "appCode": int(row.get("appCode") or 0),
                "pageCount": 0,
                "eventCount": 0,
                "summaryTags": [],
                "events": [],
                "_last": ts, "_start": ts, "_tag_set": set(), "_tags": [],
            }
            sessions.append(current)
        current["endTime"] = ts.strftime("%Y-%m-%d %H:%M:%S")
        current["_last"] = ts
        current["eventCount"] += 1
        if kind == "LOGIN" and current["entryType"] != "EXPLICIT_LOGIN":
            current["entryType"] = "EXPLICIT_LOGIN"
        if kind == "BEHAVIOR":
            current["pageCount"] += 1
        biz_type = str(row.get("bizType") or ("LOGIN" if kind == "LOGIN" else "EVENT"))
        app_code = row.get("appCode") or 0
        if not current["appCode"] and app_code:
            try:
                current["appCode"] = int(app_code)
            except (TypeError, ValueError):
                pass
        mod_name = _module_name_of(app_code, biz_type)
        if mod_name not in current["_tag_set"] and mod_name != "系统访问":
            current["_tag_set"].add(mod_name)
            current["_tags"].append(mod_name)
        title = str(row.get("bizName") or ("登录系统" if kind == "LOGIN" else biz_type))
        event = {
            "eventTime": ts.strftime("%Y-%m-%d %H:%M:%S"),
            "bizType": biz_type,
            "moduleName": mod_name,
            "title": title,
            "detail": str(row.get("detail") or row.get("pagePath") or ""),
            "durationSeconds": int(row.get("durationSeconds") or 0),
        }
        current["events"].append(event)
    for s in sessions:
        dur = int((s["_last"] - s["_start"]).total_seconds())
        raw_dur = sum(int(e["durationSeconds"]) for e in s["events"])
        s["durationSeconds"] = max(dur, raw_dur)
        s["durationEstimated"] = raw_dur <= 0 and dur > 0
        s["summaryTags"] = s["_tags"][:4]
        s.pop("_last")
        s.pop("_start")
        s.pop("_tag_set")
        s.pop("_tags")
    sessions.reverse()
    return sessions


def _build_trajectory_summaries(sessions: list[dict], login_rows: list[dict]) -> tuple[list[dict], list[dict]]:
    """汇总按天访问摘要 dailyStats 与页面停留时长排行 pageDurationStats。"""
    daily_map: dict[str, dict] = {}
    for s in sessions:
        d = s["startTime"][:10]
        item = daily_map.setdefault(d, {
            "statDate": d, "loginCount": 0, "sessionCount": 0,
            "durationSeconds": 0, "actionCount": 0, "_tags": [], "_tag_set": set(),
        })
        item["sessionCount"] += 1
        item["durationSeconds"] += int(s.get("durationSeconds") or 0)
        item["actionCount"] += int(s.get("eventCount") or 0)
        for t in s.get("summaryTags") or []:
            if t not in item["_tag_set"]:
                item["_tag_set"].add(t)
                item["_tags"].append(t)
    for r in login_rows:
        et = r.get("eventTime")
        if et:
            d = str(et)[:10]
            item = daily_map.setdefault(d, {
                "statDate": d, "loginCount": 0, "sessionCount": 0,
                "durationSeconds": 0, "actionCount": 0, "_tags": [], "_tag_set": set(),
            })
            item["loginCount"] += 1
    daily_stats = []
    for d in sorted(daily_map.keys(), reverse=True):
        item = daily_map[d]
        daily_stats.append({
            "statDate": item["statDate"],
            "loginCount": item["loginCount"],
            "sessionCount": item["sessionCount"],
            "durationSeconds": item["durationSeconds"],
            "actionCount": item["actionCount"],
            "topTags": item["_tags"][:3],
        })
    page_map: dict[tuple[str, str], dict] = {}
    for s in sessions:
        for e in s.get("events") or []:
            dur = int(e.get("durationSeconds") or 0)
            if e.get("bizType") == "LOGIN":
                continue
            key = (e.get("moduleName") or "系统访问", e.get("title") or e.get("bizType") or "")
            p = page_map.setdefault(key, {
                "moduleName": key[0], "pageKey": key[1], "pageTitle": key[1],
                "durationSeconds": 0, "visitCount": 0,
            })
            p["durationSeconds"] += dur
            p["visitCount"] += 1
    total_dur = sum(p["durationSeconds"] for p in page_map.values())
    page_stats = sorted(page_map.values(), key=lambda x: (x["durationSeconds"], x["visitCount"]), reverse=True)[:12]
    for p in page_stats:
        p["durationPct"] = round(p["durationSeconds"] * 100.0 / total_dur, 1) if total_dur > 0 else 0.0
        p["avgDurationSeconds"] = round(p["durationSeconds"] / p["visitCount"]) if p["visitCount"] > 0 else 0
    return daily_stats, page_stats


def user_trajectory(user_id: Any, start_date: str | None, end_date: str | None,
                    query: dict, user: dict | None, masked: bool = False) -> dict:
    from fastapi import HTTPException

    if user_id is None or int(user_id) <= 0:
        raise HTTPException(status_code=400, detail="用户ID不能为空")
    start, end = _default_date_range(start_date, end_date)
    if masked:
        scope = {}
    else:
        if not _is_staff(user):
            raise HTTPException(status_code=403, detail="仅已登录的平台或教职工账号可查看用户行为轨迹")
        scope = apply_data_scope({}, user)
    profile = q1("selectUserTrajectoryProfile", {"userId": user_id})
    if not profile:
        raise HTTPException(status_code=400, detail="未找到该用户信息")
    role_type = str(profile.get("roleType") or "UNKNOWN")
    parent_role = role_type.upper() in ("PARENT", "UNKNOWN")
    if scope.get("organId") is not None:
        oid = int(scope["organId"])
        if oid <= 0 or oid != int(profile.get("organId") or 0):
            raise HTTPException(status_code=403, detail="无权查看其他机构用户的行为轨迹")
    if scope.get("gardenId") is not None:
        gid = int(scope["gardenId"])
        if gid <= 0 or gid != int(profile.get("gardenId") or 0):
            raise HTTPException(status_code=403, detail="无权查看其他园所用户的行为轨迹")
    s_dt, e_dt = f"{start} 00:00:00", f"{end} 23:59:59"
    login_rows = q("selectUserLoginEvents", {"userId": user_id, "startTime": s_dt, "endTime": e_dt})
    parent_stat = (q("selectParentLoginStats", {"userIds": [user_id], "startDate": start, "endDate": end}) or [{}])[0] if parent_role else {}
    behavior_rows = q("selectUserBehaviorEvents", {"userId": user_id, "startTime": s_dt, "endTime": e_dt})
    biz_rows = q("selectUserBizActionEvents", {"userId": user_id, "startTime": s_dt, "endTime": e_dt})
    daily_sum = int(scalar("selectUserDailyActiveDurationSum", {"userId": user_id, "startDate": start, "endDate": end}, default=0) or 0)
    sessions = _build_visit_sessions(login_rows, behavior_rows, biz_rows)
    daily_stats, page_stats = _build_trajectory_summaries(sessions, login_rows)
    session_dur = sum(int(s["durationSeconds"]) for s in sessions)
    total_dur = max(session_dur, daily_sum)
    login_dates = {str(r.get("eventTime"))[:10] for r in login_rows if r.get("eventTime")}
    p_count, p_days = int(parent_stat.get("loginCount") or 0), int(parent_stat.get("loginDays") or 0)
    login_count = len(login_rows)
    login_days = len(login_dates)
    if parent_role:
        login_count = p_count if role_type.upper() == "PARENT" else login_count + p_count
        login_days = p_days if role_type.upper() == "PARENT" else max(login_days, p_days)
    result = {
        "userId": int(user_id),
        "userName": profile.get("userName") or f"用户{user_id}",
        "roleType": role_type,
        "gardenName": profile.get("gardenName") or "",
        "startDate": start, "endDate": end,
        "loginCount": login_count, "loginDays": login_days,
        "activeDays": len(daily_stats),
        "dailyStats": daily_stats,
        "pageDurationStats": page_stats,
        "sessionCount": len(sessions),
        "totalDurationSeconds": total_dur,
        "avgSessionDurationSeconds": round(total_dur / len(sessions)) if sessions else 0,
        "sessions": sessions,
    }
    if masked or not _is_staff(user):
        result["userName"] = mask_person_name(result["userName"])
    return result
