"""成长档案设计风格使用率与学期汇总。"""
from __future__ import annotations

import json
from collections import defaultdict
from datetime import date

from ...auth import apply_data_scope
from ...repositories import q, q1, scalar
from ..common import cached, ignore_date_range, percent, round1, run_parallel, today_str
from .semester_utils import (
    COVERAGE_WEEK_WINDOW, current_semester_key, max_week_of, prev_semester,
    resolve_max_week, semester_key, semester_label, week_value,
)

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


def _build_semester_usage(curr_key: str | None, scoped: dict, garden_base: int | None,
                          preloaded: tuple | None = None) -> list[dict]:
    if preloaded is not None:
        scopes, style_rows, page_rows, weekly_rows, garden_rows, cls_rows = preloaded
    else:
        scopes, style_rows, page_rows, weekly_rows, garden_rows, cls_rows = run_parallel([
            lambda: q("selectJncStyleUsageScopeBySemester", {"q": scoped}),
            lambda: q("selectJncStyleUsageBySemester", {"q": scoped}),
            lambda: q("selectJncPageStatBySemester", {"q": scoped}),
            lambda: q("selectJncWeeklyPagesBySemester", {"q": scoped}),
            lambda: q("selectJncGardenSemesters", {"q": scoped}),
            lambda: q("selectInSchoolClassCountByYear", {"q": scoped}),
        ])
    if not scopes:
        return []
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
        (
            result, styles, garden_base, page_total,
            scopes, style_rows, page_rows, weekly_rows, garden_rows, cls_rows,
        ) = run_parallel([
            lambda: q1("selectJncStyleUsageScope", {"q": scoped}) or {},
            lambda: q("selectJncStyleUsage", {"q": scoped}),
            lambda: int(scalar("selectScopedGardenCount", {"q": scoped}, default=0) or 0),
            lambda: q1("selectJncPageStatTotal", {"q": scoped}) or {},
            lambda: q("selectJncStyleUsageScopeBySemester", {"q": scoped}),
            lambda: q("selectJncStyleUsageBySemester", {"q": scoped}),
            lambda: q("selectJncPageStatBySemester", {"q": scoped}),
            lambda: q("selectJncWeeklyPagesBySemester", {"q": scoped}),
            lambda: q("selectJncGardenSemesters", {"q": scoped}),
            lambda: q("selectInSchoolClassCountByYear", {"q": scoped}),
        ])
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
        result["semesters"] = _build_semester_usage(
            curr_key, scoped, garden_base,
            preloaded=(scopes, style_rows, page_rows, weekly_rows, garden_rows, cls_rows),
        )
        return result
    return cached(key, load, ttl=86400)


