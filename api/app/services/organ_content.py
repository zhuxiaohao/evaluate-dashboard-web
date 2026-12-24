# -*- coding: utf-8 -*-
"""内容与驾驶舱统计：智慧教学、成长档案风格、学期覆盖、覆盖园所、家长参与度、驾驶舱洞察。"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from typing import Any

from ..auth import apply_data_scope
from ..cache import cache
from ..repositories import q, q1, scalar, zhjx_wide_repo
from .common import (
    avg1, cached, compare_cache_ttl, delta_pct, ignore_date_range,
    normalize_query, normalize_zhjx_query, page_params, percent, resolve_date_format,
    round1, run_parallel, scope_cache_dict, skip_scope_cache, to_long, today_str,
)

SCHOOL_YEARS = {
    1: "2023-2024", 2: "2024-2025", 3: "2025-2026", 4: "2026-2027",
    5: "2027-2028", 6: "2028-2029", 7: "2029-2030", 8: "2030-2031",
    9: "2031-2032", 10: "2032-2033",
}
GRADE_NAMES = {0: "托班", 1: "小班", 2: "中班", 3: "大班", 4: "混龄班"}
COVERAGE_WEEK_WINDOW = 8
COVERAGE_MAX_WEEK_INDEX = 30


def current_semester_key() -> str | None:
    now = date.today()
    academic = now.year if now.month >= 8 else now.year - 1
    info = f"{academic}-{academic + 1}"
    code = next((k for k, v in SCHOOL_YEARS.items() if v == info), None)
    if code is None or code < 0:
        return None
    semester = 1 if (now.month >= 8 or now.month == 1) else 2
    return f"{code}-{semester}"


def semester_key(year: Any, semester: Any) -> str:
    return f"{year}-{semester}"


def semester_label(year: Any, semester: Any) -> str:
    y = SCHOOL_YEARS.get(int(year), "") if year is not None else ""
    half = "" if semester is None else ("下学期" if int(semester) == 2 else "上学期")
    return (y + " " + half).strip() or "未归属学期"


def prev_semester(year: Any, semester: Any) -> tuple[int, int] | None:
    if year is None or semester is None:
        return None
    return (int(year), 1) if int(semester) == 2 else (int(year) - 1, 2)


def semester_start_date(year: Any, semester: Any) -> date | None:
    info = SCHOOL_YEARS.get(int(year)) if year is not None else None
    if not info or len(info) < 4:
        return None
    start_year = int(info[:4])
    return date(start_year + 1, 2, 1) if int(semester) == 2 else date(start_year, 9, 1)


def max_week_of(week_map: dict[int, int] | None) -> int:
    if not week_map:
        return -1
    return min(max(int(k) for k in week_map.keys()), COVERAGE_MAX_WEEK_INDEX)


def resolve_max_week(year: Any, semester: Any, curr_key: str | None,
                     week_map: dict[int, int] | None, today: date) -> int:
    if year is None or semester is None:
        return -1
    if semester_key(year, semester) == curr_key:
        start = semester_start_date(year, semester)
        if start is None or today < start:
            return -1
        return int(min(max((today - start).days // 7, 0), COVERAGE_MAX_WEEK_INDEX))
    return max_week_of(week_map)


def week_value(week_map: dict[int, int] | None, week: int) -> int:
    return int((week_map or {}).get(week) or 0)


def coverage_per_class_avg(records: Any, classes: Any) -> float:
    import math
    c = int(classes or 0)
    return math.floor(int(records or 0) * 10.0 / c + 0.5) / 10.0 if c else 0.0


def coverage_per_student(records: Any, students: Any) -> float | None:
    import math
    s = int(students or 0)
    return math.floor(int(records or 0) * 10.0 / s + 0.5) / 10.0 if s else None


# ---------------- 智慧教学 ----------------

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
    page_size = int((query or {}).get("pageSize") or 50)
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
    key = "zhjxCourse:" + json.dumps(scoped, sort_keys=True, ensure_ascii=False, default=str)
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
    key = "zhjxHourly:" + json.dumps(scoped, sort_keys=True, ensure_ascii=False, default=str)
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
        with ThreadPoolExecutor(max_workers=3) as pool:
            f_curr = pool.submit(_ov, scoped)
            f_gardens = pool.submit(lambda: int(scalar("selectScopedGardenCount", {"q": scoped}, default=0) or 0))
            f_prev = pool.submit(_ov, prev_q) if prev_q else None
            curr = f_curr.result()
            total_gardens = f_gardens.result()
            prev = f_prev.result() if f_prev else {}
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


def _grade_semester_label(grade_code: int, semester: int) -> str:
    name = GRADE_NAMES.get(grade_code, "")
    if not name:
        return "未分年段"
    if semester == 1:
        return name + "上"
    if semester == 2:
        return name + "下"
    return name


def _create_content_node(row_key: str, node_id: int, name: str, source_type: str, level: str) -> dict:
    return {
        "rowKey": row_key, "id": node_id, "name": name, "sourceType": source_type, "level": level,
        "gardenCount": 0, "teacherCount": 0, "viewCount": 0, "coursewareCount": 0,
        "validDurationCount": 0, "durationSeconds": 0, "children": [],
    }


def _accum_content_node(node: dict, gc: int, tc: int, vc: int, cc: int, vdc: int, ds: int) -> None:
    node["gardenCount"] = max(int(node["gardenCount"]), gc)
    node["teacherCount"] = max(int(node["teacherCount"]), tc)
    node["viewCount"] += vc
    node["coursewareCount"] += cc
    node["validDurationCount"] += vdc
    node["durationSeconds"] += ds


def _finalize_content_node(node: dict) -> None:
    views, cw, vd, ds = (to_long(node[k]) for k in ("viewCount", "coursewareCount", "validDurationCount", "durationSeconds"))
    node["conversionRate"] = round1(cw * 100.0 / views) if views else 0.0
    node["avgDurationSeconds"] = round(ds / vd) if vd else 0
    children = node.get("children")
    if not children:
        node.pop("children", None)
    else:
        for c in children:
            _finalize_content_node(c)
        children.sort(key=lambda x: to_long(x.get("viewCount")), reverse=True)


def _build_content_tree(rows: list[dict]) -> list[dict]:
    course_map, grade_map, theme_map = {}, {}, {}
    for r in rows:
        course_id = to_long(r.get("courseId"))
        course_name = str(r.get("courseName") or "未归属课程")
        source_type = str(r.get("sourceType") or "STANDARD")
        theme_id = to_long(r.get("themeId"))
        theme_name = str(r.get("themeName") or "未归属主题")
        activity_id = to_long(r.get("activityId"))
        activity_name = str(r.get("activityName") or "")
        vals = [to_long(r.get(k)) for k in ("gardenCount", "teacherCount", "viewCount",
                                            "coursewareCount", "validDurationCount", "durationSeconds")]
        grade_code = int(r["gradeCode"]) if isinstance(r.get("gradeCode"), (int, float)) else -1
        semester = int(r["semester"]) if isinstance(r.get("semester"), (int, float)) else 0
        grade_label = _grade_semester_label(grade_code, semester)
        course_key = f"{source_type}|{course_id}"
        course_node = course_map.setdefault(
            course_key, _create_content_node("course-" + course_key, course_id, course_name, source_type, "COURSE"))
        _accum_content_node(course_node, *vals)
        grade_key = f"{course_key}|g{grade_code}|s{semester}"
        if grade_key not in grade_map:
            gnode = _create_content_node("grade-" + grade_key, grade_code * 100 + semester,
                                         grade_label, source_type, "GRADE_SEMESTER")
            gnode.update({"gradeCode": grade_code, "semester": semester, "gradeSemesterLabel": grade_label})
            course_node["children"].append(gnode)
            grade_map[grade_key] = gnode
        grade_node = grade_map[grade_key]
        _accum_content_node(grade_node, *vals)
        if theme_id or activity_id:
            theme_key = f"{grade_key}|{theme_id}"
            if theme_key not in theme_map:
                tnode = _create_content_node("theme-" + theme_key, theme_id, theme_name, source_type, "THEME")
                tnode.update({"gradeCode": grade_code, "semester": semester})
                grade_node["children"].append(tnode)
                theme_map[theme_key] = tnode
            theme_node = theme_map[theme_key]
            _accum_content_node(theme_node, *vals)
            if activity_id and activity_name.strip():
                anode = _create_content_node(f"act-{theme_key}|{activity_id}", activity_id,
                                             activity_name, source_type, "ACTIVITY")
                _accum_content_node(anode, *vals)
                anode.pop("children", None)
                anode.update({"gradeCode": grade_code, "semester": semester})
                theme_node["children"].append(anode)
    result = list(course_map.values())
    for n in result:
        _finalize_content_node(n)
    result.sort(key=lambda x: to_long(x.get("viewCount")), reverse=True)
    return result[:30]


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


def _build_hourly_heatmap(rows: list[dict]) -> dict:
    clicks = [[0] * 24 for _ in range(8)]
    teachers = [[0] * 24 for _ in range(8)]
    durations = [[0] * 24 for _ in range(8)]
    for r in rows:
        w, h = int(to_long(r.get("weekday"))), int(to_long(r.get("hour")))
        if 1 <= w <= 7 and 0 <= h <= 23:
            clicks[w][h] = to_long(r.get("clickCount"))
            teachers[w][h] = to_long(r.get("activeTeachers"))
            durations[w][h] = to_long(r.get("durationSeconds"))
    workday, weekend, heatmap = [], [], []
    for h in range(24):
        workday.append({"hour": h,
                        "clickCount": sum(clicks[w][h] for w in range(1, 6)),
                        "activeTeachers": sum(teachers[w][h] for w in range(1, 6)),
                        "durationSeconds": sum(durations[w][h] for w in range(1, 6))})
        weekend.append({"hour": h,
                        "clickCount": clicks[6][h] + clicks[7][h],
                        "activeTeachers": teachers[6][h] + teachers[7][h],
                        "durationSeconds": durations[6][h] + durations[7][h]})
    for w in range(1, 8):
        for h in range(24):
            heatmap.append({"weekday": w, "hour": h, "clickCount": clicks[w][h],
                            "activeTeachers": teachers[w][h], "durationSeconds": durations[w][h]})
    return {"workdayHourly": workday, "weekendHourly": weekend, "heatmap": heatmap}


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


# ---------------- 班级模块统计 / 动态媒体合并 ----------------

_PHOTO_RE = re.compile(r"https?://[^\s\"'<>]+\.(?:jpg|jpeg|png|gif|webp|bmp)(?:\?[^\s\"'<>]*)?", re.I)
_VIDEO_RE = re.compile(r"https?://[^\s\"'<>]+\.(?:mp4|mov|avi|wmv|flv|mkv|webm|m4v|3gp)(?:\?[^\s\"'<>]*)?", re.I)


def _count_media_from_edit_data(edit_data: str | None) -> tuple[int, int]:
    if not edit_data:
        return 0, 0
    return len(_PHOTO_RE.findall(edit_data)), len(_VIDEO_RE.findall(edit_data))


def _merge_dynamic_media_counts(stats_rows: list[dict], edit_rows: list[dict]) -> None:
    """对齐 Java mergeDynamicMediaCounts：按 classId|statPeriod 汇总 edit_data 媒体数并覆盖。"""
    if not stats_rows or not edit_rows:
        return
    counter: dict[str, list[int]] = {}
    for r in edit_rows:
        if r.get("classId") is None or r.get("statPeriod") is None:
            continue
        key = f"{r['classId']}|{r['statPeriod']}"
        p, v = _count_media_from_edit_data(r.get("editData"))
        acc = counter.setdefault(key, [0, 0])
        acc[0] += p
        acc[1] += v
    for row in stats_rows:
        if row.get("classId") is None or row.get("statPeriod") is None:
            continue
        acc = counter.get(f"{row['classId']}|{row['statPeriod']}")
        if acc is not None:
            row["photoCount"] = acc[0]
            row["videoCount"] = acc[1]


def tysg_stats(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    key = "tysgStats:" + json.dumps([date_format, scoped], sort_keys=True, ensure_ascii=False, default=str)
    return cached(key, lambda: q("selectTysgClassStats", {"q": scoped, "dateFormat": date_format}), ttl=1800)


def jnc_stats(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    key = "jncStats:" + json.dumps([date_format, scoped], sort_keys=True, ensure_ascii=False, default=str)
    def _load():
        rows = q("selectJncClassStats", {"q": scoped, "dateFormat": date_format})
        _merge_dynamic_media_counts(rows, q("selectJncEditDataRows", {"q": scoped, "dateFormat": date_format}))
        return rows
    return cached(key, _load, ttl=1800)


def gcjl_stats(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    key = "gcjlStats:" + json.dumps([date_format, scoped], sort_keys=True, ensure_ascii=False, default=str)
    def _load():
        rows = q("selectGcjlClassStats", {"q": scoped, "dateFormat": date_format})
        _merge_dynamic_media_counts(rows, q("selectGcjlEditDataRows", {"q": scoped, "dateFormat": date_format}))
        return rows
    return cached(key, _load, ttl=1800)


# ---------------- 成长档案风格使用率 ----------------

def _fill_style_ratio(row: dict, total_records: int) -> None:
    row["ratio"] = round(int(row.get("recordCount") or 0) * 1000.0 / total_records) / 10.0 if total_records else 0.0


def _apply_page_stat(target: dict, page_stat: dict | None) -> None:
    if not page_stat:
        return
    pages = int(page_stat.get("totalPages") or 0)
    classes = int(target.get("classCount") or 0)
    for k in ("totalPages", "editedPages", "aiUsedPages", "lastPageDate"):
        if k in page_stat:
            target[k] = page_stat[k]
    target["pagesPerClass"] = round1(pages / classes) if classes else None
    target["pageCompletionRate"] = percent(page_stat.get("editedPages"), pages) if pages else None
    target["aiPageRate"] = percent(page_stat.get("aiUsedPages"), pages) if pages else None


def _enrich_style_semester(item: dict, page_map: dict, weekly_map: dict, garden_map: dict,
                           class_by_year: dict, garden_base: int | None,
                           curr_key: str | None, today: date) -> None:
    year, semester = item.get("schoolYearId"), item.get("semesterType")
    key = semester_key(year, semester)
    classes, gardens = int(item.get("classCount") or 0), int(item.get("gardenCount") or 0)
    page_stat = page_map.get(key)
    if page_stat:
        pages = int(page_stat.get("totalPages") or 0)
        for k in ("totalPages", "editedPages", "aiUsedPages", "lastPageDate"):
            if k in page_stat:
                item[k] = page_stat[k]
        item["pagesPerClass"] = round1(pages / classes) if classes else None
        item["pageCompletionRate"] = percent(page_stat.get("editedPages"), pages) if pages else None
        item["aiPageRate"] = percent(page_stat.get("aiUsedPages"), pages) if pages else None
    in_school = class_by_year.get(int(year)) if year is not None else None
    item["inSchoolClassCount"] = in_school
    if in_school and in_school > 0:
        item["classCoverageRate"] = percent(classes, in_school)
        item["zeroClassCount"] = max(0, in_school - classes)
    if garden_base and garden_base > 0:
        item["penetrationRate"] = percent(gardens, garden_base)
    prev = prev_semester(year, semester)
    prev_gardens = garden_map.get(semester_key(*prev)) if prev else None
    curr_gardens = garden_map.get(key)
    if prev_gardens:
        item["silentGardenCount"] = sum(1 for g in prev_gardens if not curr_gardens or g not in curr_gardens)
    max_week = resolve_max_week(year, semester, curr_key, weekly_map.get(key), today)
    if max_week >= 0:
        frm = max(0, max_week - COVERAGE_WEEK_WINDOW + 1)
        curr_weeks = weekly_map.get(key)
        weekly = [week_value(curr_weeks, w) for w in range(frm, max_week + 1)]
        sum_curr = sum(weekly)
        item["weeklyPageCounts"] = weekly
        prev_weeks = weekly_map.get(semester_key(*prev)) if prev else None
        if prev_weeks and max_week_of(prev_weeks) >= max_week:
            prev_weekly = [week_value(prev_weeks, w) for w in range(frm, max_week + 1)]
            sum_prev = sum(prev_weekly)
            item["prevWeeklyPageCounts"] = prev_weekly
            item["prevPeriodPageCount"] = sum_prev
            item["pageDelta"] = round1((sum_curr - sum_prev) * 100.0 / sum_prev) if sum_prev else None


_JNC_SEMESTER_FIELDS = (
    "totalPages", "editedPages", "aiUsedPages", "pagesPerClass", "pageCompletionRate",
    "aiPageRate", "lastPageDate", "penetrationRate", "classCoverageRate", "inSchoolClassCount",
    "zeroClassCount", "silentGardenCount", "weeklyPageCounts", "prevWeeklyPageCounts",
    "prevPeriodPageCount", "pageDelta",
)

_COVERAGE_SEMESTER_FIELDS = (
    "lastRecordDate", "recordDelta", "prevPeriodRecordCount", "prevPerClassAvg",
    "penetrationRate", "classCoverageRate", "inSchoolClassCount", "zeroClassCount",
    "silentGardenCount", "weeklyRecordCounts", "prevWeeklyRecordCounts",
    "inGardenCount", "homeCount", "teacherCount", "mediaCount", "photoCount", "videoCount",
    "mediaPerRecord", "inGardenRate", "parentVisibleCount", "parentVisibleRate",
    "aiAdoptionCount", "aiAdoptionRate", "studentCount", "perStudent",
    "strategyFullCount", "strategyRate",
)


def _build_semester_usage(curr_key: str | None, scoped: dict, garden_base: int | None) -> list[dict]:
    with ThreadPoolExecutor(max_workers=6) as pool:
        f_scopes = pool.submit(q, "selectJncStyleUsageScopeBySemester", {"q": scoped})
        f_styles = pool.submit(q, "selectJncStyleUsageBySemester", {"q": scoped})
        f_pages = pool.submit(q, "selectJncPageStatBySemester", {"q": scoped})
        f_weekly = pool.submit(q, "selectJncWeeklyPagesBySemester", {"q": scoped})
        f_gardens = pool.submit(q, "selectJncGardenSemesters", {"q": scoped})
        f_cls = pool.submit(q, "selectInSchoolClassCountByYear", {"q": scoped})
        scopes = f_scopes.result()
        if not scopes:
            return []
        style_rows = f_styles.result()
        page_rows = f_pages.result()
        weekly_rows = f_weekly.result()
        garden_rows = f_gardens.result()
        cls_rows = f_cls.result()
    styles_by_sem: dict[str, list[dict]] = defaultdict(list)
    for r in style_rows:
        styles_by_sem[semester_key(r.get("schoolYearId"), r.get("semesterType"))].append(r)
    page_map = {semester_key(r.get("schoolYearId"), r.get("semesterType")): r for r in page_rows}
    weekly_map: dict[str, dict[int, int]] = defaultdict(dict)
    for r in weekly_rows:
        if r.get("weekIndex") is not None and r.get("recordCount") is not None:
            k = semester_key(r.get("schoolYearId"), r.get("semesterType"))
            weekly_map[k][int(r["weekIndex"])] = weekly_map[k].get(int(r["weekIndex"]), 0) + int(r["recordCount"])
    garden_map: dict[str, set] = defaultdict(set)
    for r in garden_rows:
        if r.get("gardenId") is not None:
            garden_map[semester_key(r.get("schoolYearId"), r.get("semesterType"))].add(int(r["gardenId"]))
    class_by_year = {int(r["schoolYearId"]): int(r["classCount"])
                     for r in cls_rows
                     if r.get("schoolYearId") is not None and r.get("classCount") is not None}
    semesters = []
    for scope in scopes:
        key = semester_key(scope.get("schoolYearId"), scope.get("semesterType"))
        total_records = int(scope.get("totalRecords") or 0)
        styled_records = int(scope.get("styledRecords") or 0)
        styles = styles_by_sem.get(key, [])
        for s in styles:
            _fill_style_ratio(s, total_records)
        item = {
            "schoolYearId": scope.get("schoolYearId"),
            "semesterType": scope.get("semesterType"),
            "semesterLabel": semester_label(scope.get("schoolYearId"), scope.get("semesterType")),
            "totalRecords": total_records,
            "styledRecords": styled_records,
            "styledRate": round(styled_records * 1000.0 / total_records) / 10.0 if total_records else 0.0,
            "gardenCount": scope.get("gardenCount"),
            "classCount": scope.get("classCount"),
            "styledClassCount": scope.get("styledClassCount"),
            "studentCount": scope.get("studentCount"),
            "current": key == curr_key,
            "styles": styles,
            "styleCount": sum(1 for s in styles if s.get("styleId") is not None),
        }
        semesters.append(item)
    today = date.today()
    for item in semesters:
        _enrich_style_semester(item, page_map, weekly_map, garden_map, class_by_year, garden_base, curr_key, today)
        for k in _JNC_SEMESTER_FIELDS:
            item.setdefault(k, None)
    return semesters


def jnc_style_usage(query: dict, user: dict | None) -> dict:
    scoped = ignore_date_range(apply_data_scope(query, user))
    curr_key = current_semester_key()
    key = "jnc:styleUsage:" + today_str() + ":" + json.dumps(scoped, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        with ThreadPoolExecutor(max_workers=4) as pool:
            f_res = pool.submit(lambda: q1("selectJncStyleUsageScope", {"q": scoped}) or {})
            f_styles = pool.submit(q, "selectJncStyleUsage", {"q": scoped})
            f_base = pool.submit(lambda: int(scalar("selectScopedGardenCount", {"q": scoped}, default=0) or 0))
            f_pt = pool.submit(lambda: q1("selectJncPageStatTotal", {"q": scoped}) or {})
            result = f_res.result()
            styles = f_styles.result()
            garden_base = f_base.result()
            page_total = f_pt.result()
        total_records = int(result.get("totalRecords") or 0)
        styled_records = int(result.get("styledRecords") or 0)
        for s in styles:
            _fill_style_ratio(s, total_records)
        result["styles"] = styles
        result["styleCount"] = sum(1 for s in styles if s.get("styleId") is not None)
        result["styledRate"] = round(styled_records * 1000.0 / total_records) / 10.0 if total_records else 0.0
        result["currentSemesterKey"] = curr_key
        _apply_page_stat(result, page_total)
        result["totalGardenCount"] = garden_base
        result["scopeNote"] = ("学期口径不受顶部日期范围影响；档案页指 page_type=0 的正文页，"
                               "班级覆盖率分母为本学年在册班级（sys_class_time 无学期维度）")
        result["semesters"] = _build_semester_usage(curr_key, scoped, garden_base)
        return result
    return cached(key, load, ttl=86400)


# ---------------- 模块学期覆盖 ----------------

def _fill_coverage_item(item: dict, curr_key: str | None) -> None:
    key = semester_key(item.get("schoolYearId"), item.get("semesterType"))
    item["semesterLabel"] = semester_label(item.get("schoolYearId"), item.get("semesterType"))
    item["perClassAvg"] = coverage_per_class_avg(item.get("recordCount"), item.get("classCount"))
    item["current"] = key == curr_key


def _enrich_coverage_item(item: dict, item_map: dict, tysg: bool, weekly_map: dict,
                          garden_map: dict, class_by_year: dict, class_by_semester: dict,
                          garden_base: int | None, detail_map: dict, student_map: dict,
                          curr_key: str | None, today: date) -> None:
    year, semester = item.get("schoolYearId"), item.get("semesterType")
    key = semester_key(year, semester)
    records, classes, gardens = (int(item.get(k) or 0) for k in ("recordCount", "classCount", "gardenCount"))
    in_school = (class_by_year.get(int(year)) if year is not None else None) if tysg else class_by_semester.get(key)
    item["inSchoolClassCount"] = in_school
    if in_school and in_school > 0:
        item["classCoverageRate"] = percent(classes, in_school)
        item["zeroClassCount"] = max(0, in_school - classes)
    if garden_base and garden_base > 0:
        item["penetrationRate"] = percent(gardens, garden_base)
    prev = prev_semester(year, semester)
    prev_item = item_map.get(semester_key(*prev)) if prev else None
    if prev_item:
        item["prevPerClassAvg"] = prev_item.get("perClassAvg")
    prev_gardens = garden_map.get(semester_key(*prev)) if prev else None
    curr_gardens = garden_map.get(key)
    if prev_gardens:
        item["silentGardenCount"] = sum(1 for g in prev_gardens if not curr_gardens or g not in curr_gardens)
    max_week = resolve_max_week(year, semester, curr_key, weekly_map.get(key), today)
    if max_week >= 0:
        frm = max(0, max_week - COVERAGE_WEEK_WINDOW + 1)
        curr_weeks = weekly_map.get(key)
        weekly = [week_value(curr_weeks, w) for w in range(frm, max_week + 1)]
        sum_curr = sum(weekly)
        item["weeklyRecordCounts"] = weekly
        prev_weeks = weekly_map.get(semester_key(*prev)) if prev else None
        if prev_weeks and max_week_of(prev_weeks) >= max_week:
            prev_weekly = [week_value(prev_weeks, w) for w in range(frm, max_week + 1)]
            sum_prev = sum(prev_weekly)
            item["prevWeeklyRecordCounts"] = prev_weekly
            item["prevPeriodRecordCount"] = sum_prev
            item["recordDelta"] = round1((sum_curr - sum_prev) * 100.0 / sum_prev) if sum_prev else None
    if tysg:
        in_garden, home = int(item.get("inGardenCount") or 0), int(item.get("homeCount") or 0)
        media, video = int(item.get("mediaCount") or 0), int(item.get("videoCount") or 0)
        item["photoCount"] = max(0, media - video)
        item["mediaPerRecord"] = round1(media / records) if records else None
        share_base = in_garden + home
        item["inGardenRate"] = percent(in_garden, share_base) if share_base else None
    else:
        item["parentVisibleRate"] = percent(item.get("parentVisibleCount"), records) if records else None
        detail = detail_map.get(key)
        if detail:
            ai, strategy = int(detail.get("aiAdoptionCount") or 0), int(detail.get("strategyFullCount") or 0)
            item["aiAdoptionCount"] = ai
            item["strategyFullCount"] = strategy
            item["aiAdoptionRate"] = percent(ai, records) if records else None
            item["strategyRate"] = percent(strategy, records) if records else None
    student = student_map.get(key)
    if student:
        students = int(student.get("studentCount") or 0)
        item["studentCount"] = students
        item["perStudent"] = coverage_per_student(records, students)


def module_semester_coverage(query: dict, user: dict | None, module: str | None) -> dict:
    normalized = (module or "").strip().upper()
    if normalized not in ("TYSG", "GCJL"):
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="不支持的模块，仅支持 TYSG（童影拾光）/ GCJL（观察记录）")
    scoped = ignore_date_range(apply_data_scope(query, user))
    key = "module:coverage:" + normalized + ":" + today_str() + ":" + json.dumps(scoped, sort_keys=True, ensure_ascii=False, default=str)
    tysg = normalized == "TYSG"
    def load():
        with ThreadPoolExecutor(max_workers=6) as pool:
            f_total = pool.submit(lambda: q1("selectTysgCoverageTotal" if tysg else "selectGcjlCoverageTotal", {"q": scoped}) or {})
            f_sem = pool.submit(lambda: q("selectTysgCoverageBySemester" if tysg else "selectGcjlCoverageBySemester", {"q": scoped}))
            f_weekly = pool.submit(lambda: q("selectTysgWeeklyBySemester" if tysg else "selectGcjlWeeklyBySemester", {"q": scoped}))
            f_gardens = pool.submit(lambda: q("selectTysgGardenSemesters" if tysg else "selectGcjlGardenSemesters", {"q": scoped}))
            f_cls = pool.submit(lambda: q("selectInSchoolClassCountByYear" if tysg else "selectGcjlInSchoolClassCountBySemester", {"q": scoped}))
            f_base = pool.submit(lambda: int(scalar("selectScopedGardenCount", {"q": scoped}, default=0) or 0))
            f_detail = pool.submit(lambda: [] if tysg else q("selectGcjlDetailBySemester", {"q": scoped}))
            f_st = pool.submit(lambda: q("selectTysgStudentBySemester" if tysg else "selectGcjlStudentBySemester", {"q": scoped}))
            f_st_tot = pool.submit(lambda: q1("selectTysgStudentTotal" if tysg else "selectGcjlStudentTotal", {"q": scoped}) or {})
            total = f_total.result()
            semester_rows = f_sem.result()
            weekly_rows = f_weekly.result()
            garden_rows = f_gardens.result()
            cls_rows = f_cls.result()
            garden_base = f_base.result()
            detail_rows = f_detail.result()
            st_rows = f_st.result()
            student_total = f_st_tot.result()
        curr_key = current_semester_key()
        weekly_map: dict[str, dict[int, int]] = defaultdict(dict)
        for r in weekly_rows:
            if r.get("weekIndex") is not None and r.get("recordCount") is not None:
                k = semester_key(r.get("schoolYearId"), r.get("semesterType"))
                weekly_map[k][int(r["weekIndex"])] = weekly_map[k].get(int(r["weekIndex"]), 0) + int(r["recordCount"])
        garden_map: dict[str, set] = defaultdict(set)
        for r in garden_rows:
            if r.get("gardenId") is not None:
                garden_map[semester_key(r.get("schoolYearId"), r.get("semesterType"))].add(int(r["gardenId"]))
        class_by_year, class_by_semester = {}, {}
        if tysg:
            for r in cls_rows:
                if r.get("schoolYearId") is not None and r.get("classCount") is not None:
                    class_by_year[int(r["schoolYearId"])] = int(r["classCount"])
        else:
            for r in cls_rows:
                if r.get("schoolYearId") is not None and r.get("semesterType") is not None and r.get("classCount") is not None:
                    class_by_semester[semester_key(r["schoolYearId"], r["semesterType"])] = int(r["classCount"])
        detail_map = {semester_key(r.get("schoolYearId"), r.get("semesterType")): r for r in detail_rows}
        student_map = {semester_key(r.get("schoolYearId"), r.get("semesterType")): r for r in st_rows}
        today = date.today()
        semesters = []
        item_map = {}
        for item in semester_rows:
            _fill_coverage_item(item, curr_key)
            semesters.append(item)
            item_map[semester_key(item.get("schoolYearId"), item.get("semesterType"))] = item
        for item in semesters:
            _enrich_coverage_item(item, item_map, tysg, weekly_map, garden_map, class_by_year,
                                  class_by_semester, garden_base, detail_map, student_map, curr_key, today)
            for k in _COVERAGE_SEMESTER_FIELDS:
                item.setdefault(k, None)
        total["module"] = normalized
        total["moduleName"] = "童影拾光" if tysg else "观察记录"
        total["perClassAvg"] = coverage_per_class_avg(total.get("recordCount"), total.get("classCount"))
        total["studentCount"] = student_total.get("studentCount")
        total["perStudent"] = coverage_per_student(total.get("recordCount"), total.get("studentCount"))
        total["currentSemesterKey"] = curr_key
        total["totalGardenCount"] = garden_base
        total["scopeNote"] = (
            "学期口径不受顶部日期范围影响；班级覆盖率分母为本学年在册班级（sys_class_time 无学期维度）" if tysg else
            "学期口径不受顶部日期范围影响；仅统计该学期存在观察明细的园所，班级覆盖率分母为这些园所的本学年在册班级；渗透率分母为全平台在册园所"
        )
        total["semesters"] = semesters
        return total
    return cached(key, load, ttl=86400)


# ---------------- 覆盖园所明细 ----------------

def _resolve_sort_by(col: str | None) -> str | None:
    if col in ("recordCount", "pageCount", "classCount", "studentCount", "lastRecordDate"):
        return col
    return None


def covered_gardens(query: dict, user: dict | None, module: str | None,
                    school_year_id: Any, semester_type: Any, keyword: str | None,
                    page_query: dict | None) -> dict:
    normalized = (module or "").strip().upper()
    if normalized not in ("TYSG", "GCJL", "JNC"):
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="不支持的模块，仅支持 TYSG / GCJL / JNC")
    scoped = ignore_date_range(apply_data_scope(query, user))
    search = keyword.strip() if keyword and keyword.strip() else None
    num, size = page_params(page_query)
    size = min(size, 100)
    offset = (num - 1) * size
    sort_by = _resolve_sort_by((page_query or {}).get("orderByColumn"))
    asc = str((page_query or {}).get("isAsc") or "").strip().lower()
    sort_dir = "ASC" if asc in ("asc", "ascend", "ascending") else "DESC"
    params = {"q": scoped, "schoolYearId": school_year_id, "semesterType": semester_type,
              "keyword": search, "offset": offset, "limit": size,
              "sortBy": sort_by, "sortDir": sort_dir}
    key = None
    if search is None:
        key = f"module:coveredGardens:{normalized}:{today_str()}:" + json.dumps(
            [school_year_id, semester_type, num, size, sort_by, sort_dir, scoped],
            sort_keys=True, ensure_ascii=False, default=str)
        hit = cache.get(key)
        if hit is not None:
            return hit
    silent_mode = str((query or {}).get("coverageStatus") or "").lower() == "silent"
    if silent_mode:
        total = int(scalar("countSilentGardens", params, default=0) or 0)
        rows = q("selectSilentGardenPage", params) if total else []
    elif normalized == "TYSG":
        total = int(scalar("countTysgCoveredGardens", params, default=0) or 0)
        rows = q("selectTysgCoveredGardenPage", params) if total else []
    elif normalized == "GCJL":
        total = int(scalar("countGcjlCoveredGardens", params, default=0) or 0)
        rows = q("selectGcjlCoveredGardenPage", params) if total else []
    else:
        total = int(scalar("countJncCoveredGardens", params, default=0) or 0)
        rows = q("selectJncCoveredGardenPage", params) if total else []
    if rows and not silent_mode and normalized != "JNC" and sort_by != "studentCount":
        garden_ids = [r.get("gardenId") for r in rows if r.get("gardenId") is not None]
        if garden_ids:
            counts = q("selectTysgGardenStudentCounts" if normalized == "TYSG" else "selectGcjlGardenStudentCounts",
                       {"gardenIds": garden_ids, "schoolYearId": school_year_id, "semesterType": semester_type})
            cmap = {int(r["gardenId"]): int(r.get("studentCount") or 0) for r in counts if r.get("gardenId") is not None}
            for row in rows:
                row["studentCount"] = cmap.get(int(row["gardenId"]), 0)
    res = {"total": total, "rows": rows}
    if key:
        cache.set(key, res, ttl=86400)
    return res


def covered_garden_classes(query: dict, user: dict | None, module: str | None,
                           garden_id: Any, school_year_id: Any, semester_type: Any) -> list[dict]:
    normalized = (module or "").strip().upper()
    if normalized not in ("TYSG", "GCJL", "JNC"):
        from fastapi import HTTPException
        raise HTTPException(status_code=400, detail="不支持的模块，仅支持 TYSG / GCJL / JNC")
    if garden_id is None:
        return []
    scoped = ignore_date_range(apply_data_scope(query, user))
    key = f"module:coveredGardenClasses:{normalized}:{today_str()}:" + json.dumps(
        [garden_id, school_year_id, semester_type, scoped], sort_keys=True, ensure_ascii=False, default=str)
    def load():
        stmt = {"TYSG": "selectTysgCoveredGardenClasses",
                "GCJL": "selectGcjlCoveredGardenClasses",
                "JNC": "selectJncCoveredGardenClasses"}[normalized]
        return q(stmt, {"q": scoped, "gardenId": garden_id,
                        "schoolYearId": school_year_id, "semesterType": semester_type})
    return cached(key, load, ttl=86400)


# ---------------- 家长参与度 ----------------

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
    views, view_users = _map_long(behavior, "contentViewCount"), _map_long(behavior, "viewUsers")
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


# ---------------- 驾驶舱洞察 ----------------

def _to_matrix_row(p: dict) -> dict:
    """与 OrganMatrixRowVO 字段集合严格一致（含 null 字段，避免响应契约差异）。"""
    return {
        "organId": p.get("organId"), "organName": p.get("organName"),
        "gardenId": p.get("gardenId"), "gardenName": p.get("gardenName"),
        "gardenNames": p.get("gardenName"), "provinceName": p.get("provinceName"),
        "cityName": p.get("cityName"), "areaName": p.get("areaName"),
        "createByName": None, "salesperson": p.get("salesperson"),
        "branchGardenQuantity": None, "teacherCount": int(p.get("teacherCount") or 0),
        "studentCount": None, "boundStudentCount": None,
        "healthScore": round(float(p.get("healthScore") or 0)),
        "healthTier": p.get("healthTier"),
        "activeTeachers": None, "aiUseCount": int(p.get("aiUseCount") or 0),
        "loginCount": int(p.get("loginCount") or 0),
        "zhjxCount": int(p.get("zhjxCount") or 0),
        "tysgRecordCount": int(p.get("tysgRecordCount") or 0),
        "tysgPhotoCount": int(p.get("tysgPhotoCount") or 0),
        "tysgVideoCount": int(p.get("tysgVideoCount") or 0),
        "jncPageCount": int(p.get("jncPageCount") or 0),
        "jncAiCount": None, "gcjlCount": int(p.get("gcjlCount") or 0),
        "latestFollowUpStatus": None, "latestFollowUpTime": None, "latestFollowUpOperator": None,
    }


def _java_string_hash(s: str) -> int:
    h = 0
    for ch in s:
        for unit in (ord(ch),):
            h = (31 * h + unit) & 0xFFFFFFFF
    return h if h < 0x80000000 else h - 0x100000000


def _java_hashmap_order(keys: list, hash_fn=None) -> list:
    """复刻 Java HashMap iteration order（默认容量 16、负载因子 0.75），保证稳定排序同分顺序一致。"""
    hfn = hash_fn or (lambda k: _java_string_hash(str(k)))
    cap = 16
    buckets: list[list] = [[] for _ in range(cap)]
    for idx, key in enumerate(keys):
        if idx + 1 > int(cap * 0.75):
            cap *= 2
            old = buckets
            buckets = [[] for _ in range(cap)]
            for b in old:
                for k in b:
                    h = hfn(k) & 0xFFFFFFFF
                    buckets[(h ^ (h >> 16)) & (cap - 1)].append(k)
        h = hfn(key) & 0xFFFFFFFF
        buckets[(h ^ (h >> 16)) & (cap - 1)].append(key)
    return [k for b in buckets for k in b]


def _aggregate_cockpit(points: list[dict]) -> dict:
    sample_count = len(points)
    active_organs = 0
    global_health_sum = active_health_sum = 0.0
    active_health_cnt = total_photo = total_video = 0
    healthy_cnt = risk_cnt = 0
    h = defaultdict(int)
    r = defaultdict(int)
    city_acc: dict[tuple[str, str], dict] = {}
    risk_list, bench_list = [], []
    for p in points:
        login, zhjx, tysg, jnc, gcjl, ai = (int(p.get(k) or 0) for k in
            ("loginCount", "zhjxCount", "tysgRecordCount", "jncPageCount", "gcjlCount", "aiUseCount"))
        prod = zhjx + tysg + jnc + gcjl
        photo, video = int(p.get("tysgPhotoCount") or 0), int(p.get("tysgVideoCount") or 0)
        score = float(p.get("healthScore") or 0.0)
        tier = p.get("healthTier")
        teachers = int(p.get("teacherCount") or 0)
        if prod > 0:
            active_organs += 1
        global_health_sum += score
        if prod > 0 or login > 0:
            active_health_sum += score
            active_health_cnt += 1
        total_photo += photo
        total_video += video
        is_healthy, is_risk = tier in ("A", "B"), tier in ("C", "D")
        if is_healthy:
            healthy_cnt += 1
            for k, v in (("login", login), ("zhjx", zhjx), ("tysg", tysg), ("jnc", jnc), ("gcjl", gcjl), ("ai", ai)):
                h[k] += v
        elif is_risk:
            risk_cnt += 1
            for k, v in (("login", login), ("zhjx", zhjx), ("tysg", tysg), ("jnc", jnc), ("gcjl", gcjl), ("ai", ai)):
                r[k] += v
        prov = (p.get("provinceName") or "").strip() or "其他"
        city = (p.get("cityName") or "").strip() or "未标注城市"
        acc = city_acc.setdefault((prov, city), {"province": prov, "city": city, "total": 0,
                                                 "healthyCount": 0, "riskCount": 0, "activeCount": 0,
                                                 "totalDeliverables": 0, "healthSum": 0.0})
        acc["total"] += 1
        acc["healthyCount"] += int(is_healthy)
        acc["riskCount"] += int(is_risk)
        acc["activeCount"] += int(prod > 0)
        acc["totalDeliverables"] += prod
        acc["healthSum"] += score
        if is_risk and teachers > 0:
            mod_types = sum(1 for v in (zhjx, tysg, jnc, gcjl) if v > 0)
            if login > 0 and prod == 0:
                priority = 120 + min(teachers, 50) + min(login, 30)
            elif teachers >= 10 and score < 30.0:
                priority = 90 + min(teachers, 40)
            elif login == 0 and prod == 0:
                priority = 60 + min(25, teachers)
            elif prod > 0 and mod_types <= 1:
                priority = 50 + min(teachers, 20)
            else:
                priority = 40 + min(teachers, 20)
            risk_list.append((priority, score, teachers, int(p.get("organId") or 0), p))
        if prod > 0:
            bench_list.append((score, prod, int(p.get("organId") or 0), p))
    cities = []
    java_key_map = {f"{p}|{c}": (p, c) for p, c in city_acc.keys()}
    for jkey in _java_hashmap_order(list(java_key_map.keys())):
        acc = city_acc[java_key_map[jkey]]
        cities.append({**{k: acc[k] for k in ("province", "city", "total", "healthyCount", "riskCount", "activeCount", "totalDeliverables")},
                       "avgHealth": round1(acc["healthSum"] / acc["total"]) if acc["total"] else 0.0})
    cities.sort(key=lambda c: (int(c["total"]), int(c["activeCount"])), reverse=True)
    risk_list.sort(key=lambda x: (x[0], x[1], x[2], x[3]), reverse=True)
    bench_list.sort(key=lambda x: (x[0], x[1], x[2]), reverse=True)
    return {
        "sampleCount": sample_count, "activeOrgans": active_organs,
        "globalHealthAvg": round1(global_health_sum / sample_count) if sample_count else 0.0,
        "activeHealthAvg": round1(active_health_sum / active_health_cnt) if active_health_cnt else 0.0,
        "totalTysgPhoto": total_photo, "totalTysgVideo": total_video,
        "healthySampleSize": healthy_cnt, "riskSampleSize": risk_cnt,
        "healthyLoginAvg": avg1(h["login"], healthy_cnt), "riskLoginAvg": avg1(r["login"], risk_cnt),
        "healthyZhjxAvg": avg1(h["zhjx"], healthy_cnt), "riskZhjxAvg": avg1(r["zhjx"], risk_cnt),
        "healthyTysgAvg": avg1(h["tysg"], healthy_cnt), "riskTysgAvg": avg1(r["tysg"], risk_cnt),
        "healthyJncAvg": avg1(h["jnc"], healthy_cnt), "riskJncAvg": avg1(r["jnc"], risk_cnt),
        "healthyGcjlAvg": avg1(h["gcjl"], healthy_cnt), "riskGcjlAvg": avg1(r["gcjl"], risk_cnt),
        "healthyAiAvg": avg1(h["ai"], healthy_cnt), "riskAiAvg": avg1(r["ai"], risk_cnt),
        "cities": cities,
        "riskOrgans": [_to_matrix_row(x[4]) for x in risk_list[:20]],
        "benchmarkOrgans": [_to_matrix_row(x[3]) for x in bench_list[:20]],
        "scatterPoints": points,
    }


def cockpit_insights(query: dict | None, user: dict | None, include_scatter: bool | None = None) -> dict:
    scoped = apply_data_scope(query or {}, user)
    cache_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("includeScatter", "timeUnit"))
    key = "cockpit:insights:" + json.dumps(cache_q, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        points = q("selectCockpitScatterPoints", {"q": scoped})
        return _aggregate_cockpit(points or [])
    result = cached(key, load, ttl=compare_cache_ttl(scoped, 600) if not skip_scope_cache(scoped) else 0)
    flag = include_scatter if include_scatter is not None else scoped.get("includeScatter")
    if flag is False:
        slim = {k: v for k, v in result.items() if k not in ("riskOrgans", "benchmarkOrgans", "scatterPoints")}
        slim["riskOrgans"], slim["benchmarkOrgans"], slim["scatterPoints"] = [], [], []
        return slim
    return result


def slim_cockpit_insights(src: dict | None, keep_top_lists: bool = False) -> dict | None:
    if src is None:
        return None
    scalar_keys = (
        "sampleCount", "activeOrgans", "globalHealthAvg", "activeHealthAvg",
        "totalTysgPhoto", "totalTysgVideo", "healthySampleSize", "riskSampleSize",
        "healthyLoginAvg", "riskLoginAvg", "healthyZhjxAvg", "riskZhjxAvg",
        "healthyTysgAvg", "riskTysgAvg", "healthyJncAvg", "riskJncAvg",
        "healthyGcjlAvg", "riskGcjlAvg", "healthyAiAvg", "riskAiAvg", "cities",
    )
    out = {k: src.get(k) for k in scalar_keys}
    out["riskOrgans"] = src.get("riskOrgans", []) if keep_top_lists else []
    out["benchmarkOrgans"] = src.get("benchmarkOrgans", []) if keep_top_lists else []
    out["scatterPoints"] = []
    return out
