"""童影拾光/观察记录学期覆盖率与覆盖园所明细。"""
from __future__ import annotations

import json
from collections import defaultdict
from datetime import date
from typing import Any

from ...auth import apply_data_scope
from ...repositories import q, q1, scalar
from ..common import (
    cached, ignore_date_range, page_params, percent,
    round1, run_parallel, today_str,
)
from .jnc_style_usage import _COVERAGE_SEMESTER_FIELDS
from .semester_utils import (
    COVERAGE_WEEK_WINDOW, coverage_per_class_avg, coverage_per_student,
    current_semester_key, max_week_of, prev_semester, resolve_max_week,
    semester_key, semester_label, week_value,
)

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
        total, semester_rows, weekly_rows, garden_rows, cls_rows, garden_base, detail_rows, st_rows, student_total = run_parallel([
            lambda: q1("selectTysgCoverageTotal" if tysg else "selectGcjlCoverageTotal", {"q": scoped}) or {},
            lambda: q("selectTysgCoverageBySemester" if tysg else "selectGcjlCoverageBySemester", {"q": scoped}),
            lambda: q("selectTysgWeeklyBySemester" if tysg else "selectGcjlWeeklyBySemester", {"q": scoped}),
            lambda: q("selectTysgGardenSemesters" if tysg else "selectGcjlGardenSemesters", {"q": scoped}),
            lambda: q("selectInSchoolClassCountByYear" if tysg else "selectGcjlInSchoolClassCountBySemester", {"q": scoped}),
            lambda: int(scalar("selectScopedGardenCount", {"q": scoped}, default=0) or 0),
            lambda: [] if tysg else q("selectGcjlDetailBySemester", {"q": scoped}),
            lambda: q("selectTysgStudentBySemester" if tysg else "selectGcjlStudentBySemester", {"q": scoped}),
            lambda: q1("selectTysgStudentTotal" if tysg else "selectGcjlStudentTotal", {"q": scoped}) or {},
        ])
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
    silent_mode = str((query or {}).get("coverageStatus") or "").lower() == "silent"
    def _load_page() -> dict:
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
        return {"total": total, "rows": rows}
    if search is None:
        key = f"module:coveredGardens:{normalized}:{today_str()}:" + json.dumps(
            [school_year_id, semester_type, num, size, sort_by, sort_dir, scoped],
            sort_keys=True, ensure_ascii=False, default=str)
        return cached(key, _load_page, ttl=86400)
    return _load_page()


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


