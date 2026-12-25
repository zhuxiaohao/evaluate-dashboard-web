"""学年学期换算与覆盖周次计算纯函数。"""
from __future__ import annotations

import math
from datetime import date
from typing import Any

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
    c = int(classes or 0)
    return math.floor(int(records or 0) * 10.0 / c + 0.5) / 10.0 if c else 0.0


def coverage_per_student(records: Any, students: Any) -> float | None:
    s = int(students or 0)
    return math.floor(int(records or 0) * 10.0 / s + 0.5) / 10.0 if s else None

