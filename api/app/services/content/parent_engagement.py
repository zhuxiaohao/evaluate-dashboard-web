"""家长参与度汇总与供给趋势统计。"""
from __future__ import annotations

import json
from datetime import date, timedelta

from ...auth import apply_data_scope
from ...repositories import q, q1, scalar
from ..common import (
    cached, compare_cache_ttl, resolve_date_format,
    run_parallel, scope_cache_dict, skip_scope_cache,
)

def _map_long(m: dict | None, key: str) -> int:
    return int((m or {}).get(key) or 0)


def _student_bind_snapshot(qdict: dict) -> dict:
    scope_sig = "|".join(str(qdict.get(k) or "") for k in
                         ("salesperson", "cityName", "organId", "gardenId", "organName", "gardenName"))
    key = "parent:bindSnapshot:" + scope_sig
    return cached(key, lambda: q1("selectStudentBindSnapshot", {"q": qdict}) or {}, ttl=1800)


def _build_parent_from_daily(qdict: dict) -> dict | None:
    try:
        rows = int(scalar("countParentEngagementDailyRows", {"q": qdict}, default=0) or 0)
    except Exception:
        return None
    if rows <= 0:
        return None
    if qdict.get("startDate") and qdict.get("endDate"):
        try:
            start, end = date.fromisoformat(str(qdict["startDate"])[:10]), date.fromisoformat(str(qdict["endDate"])[:10])
            eff_end = min(end, date.today() - timedelta(days=1))
            if start <= eff_end:
                expected = (eff_end - start).days + 1
                if expected > 0 and rows < expected:
                    return None
        except ValueError:
            pass
    bind, daily, behavior = run_parallel([
        lambda: _student_bind_snapshot(qdict),
        lambda: q1("selectParentEngagementFromDailyStat", {"q": qdict}) or {},
        lambda: q1("selectParentBehaviorMetrics", {"q": qdict}) or {},
    ])
    students, bound_students, bound_parents = (_map_long(bind, k) for k in
                                               ("studentCount", "boundStudentCount", "boundParentCount"))
    parent_mau = _map_long(behavior, "parentMau")
    _views, view_users = _map_long(behavior, "contentViewCount"), _map_long(behavior, "viewUsers")
    content_views = _map_long(daily, "contentViewCount")
    return {
        "studentCount": students,
        "boundStudentCount": bound_students,
        "boundParentCount": bound_parents,
        "bindRate": round(bound_students * 1000.0 / students) / 10.0 if students else 0.0,
        "parentVisibleRecordCount": _map_long(daily, "parentVisibleRecordCount"),
        "publishedPageCount": _map_long(daily, "publishedPageCount"),
        "homeShareCount": _map_long(daily, "homeShareCount"),
        "parentMau": parent_mau,
        "contentViewCount": content_views,
        "interactionCount": _map_long(daily, "homeShareCount"),
        "viewRate": min(100.0, round(view_users * 1000.0 / bound_parents) / 10.0) if bound_parents else 0.0,
        "dataStatus": "READY" if (parent_mau > 0 or content_views > 0) else "PENDING_TRACKING",
    }


def parent_engagement(query: dict, user: dict | None) -> dict:
    scoped = apply_data_scope(query, user)
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "parent:engagement:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        result = _build_parent_from_daily(scoped)
        if result is None:
            result = q1("selectParentEngagement", {"q": scoped}) or {}
        if int(result.get("parentMau") or 0) > 0 or int(result.get("contentViewCount") or 0) > 0:
            result["behaviorSource"] = "BEHAVIOR_LOG"
        else:
            active = int(scalar("countParentActiveInRange", {"q": scoped}, default=0) or 0)
            if active > 0:
                result["parentMau"] = active
                result["behaviorSource"] = "DAILY_ACTIVE"
                result["dataStatus"] = "READY"
            else:
                result["behaviorSource"] = "NONE"
        return result
    return cached(key, load, ttl=compare_cache_ttl(scoped, 600) if not skip_scope_cache(scoped) else 0)


def _parent_trend_from_wide(scoped: dict, date_format: str) -> list[dict] | None:
    """stats_parent_engagement_daily 完整覆盖所查区间时，并行直查宽表与家长日活表（原 614ms -> ~85ms）。"""
    try:
        rows_cnt = int(scalar("countParentEngagementDailyRows", {"q": scoped}, default=0) or 0)
    except Exception:
        return None
    if rows_cnt <= 0:
        return None
    if scoped.get("startDate") and scoped.get("endDate"):
        try:
            start, end = date.fromisoformat(str(scoped["startDate"])[:10]), date.fromisoformat(str(scoped["endDate"])[:10])
            eff_end = min(end, date.today() - timedelta(days=1))
            if start <= eff_end and rows_cnt < (eff_end - start).days + 1:
                return None
        except ValueError:
            pass
    wide_rows, act_rows = run_parallel([
        lambda: q("selectParentEngagementTrendFromWide", {"q": scoped, "dateFormat": date_format}),
        lambda: q("selectParentActiveTrend", {"q": scoped, "dateFormat": date_format}),
    ])
    merged: dict[str, dict] = {}
    for r in wide_rows:
        sp = str(r.get("statPeriod") or "")
        if not sp:
            continue
        merged[sp] = {
            "statPeriod": sp,
            "parentVisibleRecordCount": int(r.get("parentVisibleRecordCount") or 0),
            "publishedPageCount": int(r.get("publishedPageCount") or 0),
            "homeShareCount": int(r.get("homeShareCount") or 0),
            "parentActiveCount": 0,
            "contentViewCount": int(r.get("contentViewCount") or 0),
        }
    for r in act_rows:
        sp = str(r.get("statPeriod") or "")
        if not sp:
            continue
        item = merged.setdefault(sp, {
            "statPeriod": sp, "parentVisibleRecordCount": 0, "publishedPageCount": 0,
            "homeShareCount": 0, "parentActiveCount": 0, "contentViewCount": 0,
        })
        item["parentActiveCount"] = int(r.get("parentActiveCount") or 0)
    return [merged[k] for k in sorted(merged.keys())]


def parent_engagement_trend(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "parent:trend:" + json.dumps([date_format, ck_q], sort_keys=True, ensure_ascii=False, default=str)
    def load():
        wide = _parent_trend_from_wide(scoped, date_format)
        return wide if wide is not None else q("selectParentEngagementTrend", {"q": scoped, "dateFormat": date_format})
    return cached(key, load, ttl=600)


