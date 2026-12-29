"""智慧教学统计查询、总览环期对比与活动排行。"""
from __future__ import annotations

import json
from datetime import date, timedelta

from ...auth import apply_data_scope
from ...repositories import q, q1, scalar, zhjx_wide_repo
from ..common import (
    cached, delta_pct, normalize_zhjx_query, parse_int_param, resolve_date_format,
    round1, run_parallel, scope_cache_dict, to_long, today_str,
)
from .zhjx_tree import (
    _build_content_tree, _build_hourly_heatmap,
)

def _zhjx_cache(key: str, loader, ttl: int = 1800):
    return cached(key, loader, ttl=ttl)


def zhjx_stats(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit", "pageNum", "pageSize"))
    key = "zhjxStats:" + json.dumps([date_format, ck_q], sort_keys=True, ensure_ascii=False, default=str)
    return _zhjx_cache(key, lambda: q("selectZhjxStats", {"q": scoped, "dateFormat": date_format}), ttl=1800)


def zhjx_activity_stats(query: dict, user: dict | None) -> list[dict]:
    scoped = normalize_zhjx_query(apply_data_scope(query, user), False)
    date_format = resolve_date_format((query or {}).get("timeUnit"))
    parsed_size = parse_int_param((query or {}).get("pageSize"), "pageSize", default=50)
    page_size = min(max(50 if parsed_size is None else parsed_size, 1), 200)
    key = "zhjxAct:" + json.dumps([date_format, page_size, scoped], sort_keys=True, ensure_ascii=False, default=str)
    def load():
        wide_rows = zhjx_wide_repo.select_activity_top_stats(scoped, limit=page_size)
        if wide_rows is not None:
            return wide_rows
        rows = q("selectZhjxActivityTopStats", {"q": scoped, "dateFormat": date_format})
        for row in rows:
            raw = row.pop("extraJson", None)
            if isinstance(raw, str) and raw.strip():
                try:
                    obj = json.loads(raw)
                    if isinstance(obj, dict):
                        for k in ("courseId", "courseName", "themeId", "themeName"):
                            if obj.get(k) is not None:
                                row[k] = obj[k]
                except ValueError:
                    pass
            for k in ("courseName", "themeName"):
                if row.get(k) is None:
                    row.pop(k, None)
        return rows
    return _zhjx_cache(key, load)


def zhjx_course_stats(query: dict, user: dict | None) -> list[dict]:
    scoped = normalize_zhjx_query(apply_data_scope(query, user), False)
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit", "pageNum", "pageSize"))
    key = "zhjxCourse:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        wide_rows = zhjx_wide_repo.select_course_top_stats(scoped)
        if wide_rows is not None:
            return wide_rows
        return q("selectZhjxCourseTopStats", {"q": scoped})
    return _zhjx_cache(key, load)


def _zhjx_paged(stmt: str, count_stmt: str, query: dict, user: dict | None,
                masked: bool = False) -> dict:
    scoped = normalize_zhjx_query(apply_data_scope(query, user), True)
    offset = (scoped["pageNum"] - 1) * scoped["pageSize"]
    key = f"{stmt}:" + json.dumps(scoped, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        if stmt == "selectZhjxCourseGardens":
            wide = zhjx_wide_repo.select_course_gardens_page(scoped, offset, scoped["pageSize"])
            if wide is not None:
                return wide
        elif stmt == "selectZhjxCourseTeachers":
            wide = zhjx_wide_repo.select_course_teachers_page(scoped, offset, scoped["pageSize"])
            if wide is not None:
                return wide
        elif stmt == "selectZhjxUsageRecords":
            end_s = str(scoped.get("endDate") or "")[:10]
            hist = bool(end_s and end_s < today_str())
            tab_counts = zhjx_tab_counts(query, user) if (hist and zhjx_wide_repo.can_use_wide(scoped)) else None
            wide = zhjx_wide_repo.select_usage_records_fast(
                scoped, offset, scoped["pageSize"],
                total_override=(tab_counts or {}).get("recordTotal") if tab_counts else None,
            )
            if wide is not None:
                return wide
        total = int(scalar(count_stmt, {"q": scoped}, default=0) or 0)
        rows = q(stmt, {"q": scoped, "offset": offset, "limit": scoped["pageSize"]}) if total else []
        return {"total": total, "rows": rows}
    res = _zhjx_cache(key, load)
    if masked:
        for row in res["rows"]:
            name = row.get("teacherName")
            if isinstance(name, str) and name.strip():
                s = name.strip()
                row["teacherName"] = "*" if len(s) <= 1 else s[0] + "*" * (len(s) - 1)
    return res


def zhjx_course_gardens(query: dict, user: dict | None) -> dict:
    return _zhjx_paged("selectZhjxCourseGardens", "countZhjxCourseGardens", query, user)


def zhjx_course_teachers(query: dict, user: dict | None, masked: bool = False) -> dict:
    return _zhjx_paged("selectZhjxCourseTeachers", "countZhjxCourseTeachers", query, user, masked)


def zhjx_usage_records(query: dict, user: dict | None, masked: bool = False) -> dict:
    return _zhjx_paged("selectZhjxUsageRecords", "countZhjxUsageRecords", query, user, masked)


def zhjx_hourly(query: dict, user: dict | None) -> list[dict]:
    scoped = normalize_zhjx_query(apply_data_scope(query, user), False)
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit", "pageNum", "pageSize"))
    key = "zhjxHourly:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        wide = zhjx_wide_repo.select_hourly_stats(scoped)
        if wide is not None:
            return wide
        return q("selectZhjxHourlyStats", {"q": scoped})
    return _zhjx_cache(key, load)


def zhjx_tab_counts(query: dict, user: dict | None) -> dict:
    scoped = normalize_zhjx_query(apply_data_scope(query, user), False)
    scoped.pop("pageNum", None)
    scoped.pop("pageSize", None)
    key = "zhjxTabCounts:" + json.dumps(scoped, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        wide = zhjx_wide_repo.select_tab_counts(scoped)
        if wide is not None:
            return wide
        return {
            "gardenTotal": int(scalar("countZhjxCourseGardens", {"q": scoped}, default=0) or 0),
            "teacherTotal": int(scalar("countZhjxCourseTeachers", {"q": scoped}, default=0) or 0),
            "recordTotal": int(scalar("countZhjxUsageRecords", {"q": scoped}, default=0) or 0),
        }
    return _zhjx_cache(key, load)


def _prev_period_query(qdict: dict) -> dict | None:
    start, end = qdict.get("startDate"), qdict.get("endDate")
    if not start or not end:
        return None
    try:
        s, e = date.fromisoformat(str(start)[:10]), date.fromisoformat(str(end)[:10])
    except ValueError:
        return None
    if s > e:
        s, e = e, s
    days = (e - s).days + 1
    return dict(qdict, startDate=(s - timedelta(days=days)).isoformat(),
                endDate=(s - timedelta(days=1)).isoformat())


def zhjx_overview(query: dict, user: dict | None) -> dict:
    scoped = normalize_zhjx_query(apply_data_scope(query, user), False)
    scoped.pop("pageNum", None)
    scoped.pop("pageSize", None)
    key = "zhjxOverview:" + json.dumps(scoped, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        prev_q = _prev_period_query(scoped)
        def _ov(qd):
            w = zhjx_wide_repo.select_overview_metrics(qd)
            return w if w is not None else (q1("selectZhjxOverview", {"q": qd}) or {})
        tasks = [
            lambda: _ov(scoped),
            lambda: int(scalar("selectScopedGardenCount", {"q": scoped}, default=0) or 0),
        ]
        if prev_q:
            tasks.append(lambda: _ov(prev_q))
        res = run_parallel(tasks)
        curr, total_gardens = res[0], res[1]
        prev = res[2] if prev_q else {}
        covered = to_long(curr.get("coveredGardens"))
        teachers = to_long(curr.get("activeTeachers"))
        clicks = to_long(curr.get("totalClicks"))
        courseware = to_long(curr.get("coursewareViews"))
        valid_count = to_long(curr.get("validDurationCount"))
        duration = to_long(curr.get("totalDurationSeconds"))
        prev_clicks = to_long(prev.get("totalClicks"))
        prev_teachers = to_long(prev.get("activeTeachers"))
        prev_duration = to_long(prev.get("totalDurationSeconds"))
        return {
            "coveredGardens": covered,
            "totalGardens": total_gardens,
            "gardenPenetrationRate": round1(covered * 100.0 / total_gardens) if total_gardens else 0.0,
            "activeTeachers": teachers,
            "avgTeachersPerGarden": round1(teachers / covered) if covered else 0.0,
            "totalClicks": clicks,
            "coursewareClicks": courseware,
            "coursewareRate": round1(courseware * 100.0 / clicks) if clicks else 0.0,
            "totalDurationSeconds": duration,
            "validDurationCount": valid_count,
            "avgDurationSeconds": round(duration / valid_count) if valid_count else 0,
            "prevClicks": prev_clicks,
            "clickDeltaPct": delta_pct(clicks, prev_clicks),
            "prevTeachers": prev_teachers,
            "teacherDeltaPct": delta_pct(teachers, prev_teachers),
            "prevDurationSeconds": prev_duration,
            "durationDeltaPct": delta_pct(duration, prev_duration),
            "funnel": {
                "courseViews": to_long(curr.get("courseViews")),
                "themeViews": to_long(curr.get("themeViews")),
                "activityViews": to_long(curr.get("activityViews")),
                "coursewareViews": to_long(curr.get("coursewareViews")),
                "validDurationUsers": to_long(curr.get("validDurationUsers")),
            },
        }
    return _zhjx_cache(key, load)



def zhjx_content_tree(query: dict, user: dict | None) -> list[dict]:
    scoped = normalize_zhjx_query(apply_data_scope(query, user), False)
    scoped.pop("pageNum", None)
    scoped.pop("pageSize", None)
    key = "zhjxContentTree:" + json.dumps(scoped, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        wide = zhjx_wide_repo.select_content_tree_rows(scoped)
        rows = wide if wide is not None else q("selectZhjxContentTreeRows", {"q": scoped})
        return _build_content_tree(rows)
    return _zhjx_cache(key, load)



def zhjx_hourly_heatmap(query: dict, user: dict | None) -> dict:
    scoped = normalize_zhjx_query(apply_data_scope(query, user), False)
    scoped.pop("pageNum", None)
    scoped.pop("pageSize", None)
    key = "zhjxHeatmap:" + json.dumps(scoped, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        wide = zhjx_wide_repo.select_hourly_heatmap(scoped)
        rows = wide if wide is not None else q("selectZhjxHourlyHeatmap", {"q": scoped})
        return _build_hourly_heatmap(rows)
    return _zhjx_cache(key, load)


