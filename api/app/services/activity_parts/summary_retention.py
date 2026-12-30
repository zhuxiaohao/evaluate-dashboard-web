"""activity_summary 并行加载、DAU/WAU/MAU 拼装与 retention 留存计算。"""
from __future__ import annotations

import json
from datetime import date, timedelta

from ...auth import apply_data_scope
from ...repositories import q1, scalar, stats_wide_repo
from ..common import cached, parse_date_param, round1, run_parallel, scope_cache_dict, skip_scope_cache, today_str
from ._shared import normalize_role_filter
from .online_users import count_online_breakdown


def _assemble_activity_summary(stat_date: str, act: dict, total_teachers: int, total_parents: int,
                               bh: dict, lg: dict) -> dict:
    """按 selectActivitySummary 原口径拼装汇总指标（保留 half-up 四舍五入与 100.0 上限）。"""
    dau = int(act.get("dau") or 0)
    active_teachers = int(act.get("activeTeachers") or 0)
    active_parents = int(act.get("activeParents") or 0)
    pc_dau = int(act.get("pcDau") or 0)
    mp_dau = int(act.get("mpDau") or 0)
    dual_dau = int(act.get("dualDau") or 0)
    unknown_dau = int(act.get("unknownDau") or 0)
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
        "pcDau": pc_dau,
        "mpDau": mp_dau,
        "dualDau": dual_dau,
        "pcOnlyDau": max(0, pc_dau - dual_dau),
        "mpOnlyDau": max(0, mp_dau - dual_dau),
        "unknownDau": unknown_dau,
        "pcWau": int(act.get("pcWau") or 0),
        "mpWau": int(act.get("mpWau") or 0),
        "pcMau": int(act.get("pcMau") or 0),
        "mpMau": int(act.get("mpMau") or 0),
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
    d = (parse_date_param(stat_date, "statDate", default=date.today()) or date.today()).isoformat()
    ck_scope = scope_cache_dict(scoped, keep_dates=False)
    key = "activity:summary:v3:" + json.dumps([d, ck_scope], sort_keys=True, ensure_ascii=False, default=str)
    historical = d < today_str()
    def load():
        return _load_activity_summary_parallel(d, scoped, ck_scope)
    result = cached(key, load, ttl=7200 if historical else 600)
    if result is None:
        return None
    has_text_scope = any(scoped.get(k) for k in ("salesperson", "cityName", "organName", "gardenName")) or scoped.get("organId") is not None
    if d == today_str() and not has_text_scope:
        gid = scoped.get("gardenId")
        total_on, teacher_on, parent_on = count_online_breakdown(gid)
        result["onlineUserCount"] = total_on
        result["onlineTeacherCount"] = teacher_on
        result["onlineParentCount"] = parent_on
    else:
        result["onlineUserCount"] = result["onlineTeacherCount"] = result["onlineParentCount"] = 0
    return result


def retention(base_date: str | None, query: dict, role_type: str | None, user: dict | None) -> dict | None:
    scoped = apply_data_scope(query, user)
    role = normalize_role_filter(role_type)
    default_base = date.today() - timedelta(days=30)
    d = (parse_date_param(base_date, "baseDate", default=default_base) or default_base).isoformat()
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
