# -*- coding: utf-8 -*-
"""智慧教学极速宽表查询仓储：直查 sys_zhjx_usage_daily_stat / sys_zhjx_usage_hourly_stat + 内存轻量维表。

彻底消除对 225 万行 sys_user_behavior_log 的 8 表 LEFT JOIN 与 extra_json LIKE 全表扫描，
将冷查耗时从 8~51s 降至 50~400ms。
"""
from __future__ import annotations

import json
import logging
import threading
import time
from collections import defaultdict
from datetime import date
from typing import Any

from .. import db

logger = logging.getLogger("eval_dashboard.zhjx_wide")

_DIM_LOCK = threading.Lock()
_DIM_CACHE: dict[str, Any] = {}
_DIM_EXPIRES = 0.0
_DIM_TTL = 600.0
_DIM_REFRESHING = False


def _fetch_dims_from_db() -> dict[str, Any]:
    """查询全部智慧教学轻量维表并返回快照字典。"""
    edu_courses = {int(r["id"]): str(r["name"] or "") for r in db.query("SELECT id, name FROM edu_course WHERE del_flag = 0")}
    kc_textbooks = {int(r["textbook_id"]): str(r["name"] or "") for r in db.query("SELECT textbook_id, name FROM kc_textbook WHERE del_flag = 0")}
    edu_themes = {
        int(r["id"]): {
            "name": str(r["name"] or ""),
            "course_id": int(r["course_id"] or 0),
            "grade": int(r["grade"]) if r.get("grade") is not None else -1,
        }
        for r in db.query("SELECT id, name, course_id, grade FROM edu_theme WHERE del_flag = 0")
    }
    kc_themes = {
        int(r["theme_id"]): {
            "name": str(r["name"] or ""),
            "textbook_id": int(r["textbook_id"] or 0),
        }
        for r in db.query("SELECT theme_id, name, textbook_id FROM kc_textbook_theme WHERE del_flag = 0")
    }
    edu_modules = {
        int(r["id"]): int(r["theme_id"] or 0)
        for r in db.query("SELECT id, theme_id FROM edu_module WHERE del_flag = 0")
    }
    edu_acts = {}
    for r in db.query("SELECT id, name, course_id, module_id, grade_code FROM edu_activity WHERE del_flag = 0"):
        aid = int(r["id"])
        mid = int(r["module_id"] or 0)
        tid = edu_modules.get(mid, 0)
        cid = int(r["course_id"] or 0) or (edu_themes.get(tid, {}).get("course_id") or 0)
        edu_acts[aid] = {
            "name": str(r["name"] or ""),
            "course_id": cid,
            "theme_id": tid,
            "grade_code": int(r["grade_code"]) if r.get("grade_code") is not None else -1,
        }
    kc_acts = {
        int(r["activity_id"]): str(r["activity_name"] or "")
        for r in db.query("SELECT activity_id, activity_name FROM kc_activity WHERE del_flag = 0")
    }
    kc_act_link: dict[int, tuple[int, int]] = {}
    for r in db.query(
        "SELECT activity_id, MIN(theme_id) AS theme_id, MIN(textbook_id) AS textbook_id "
        "FROM kc_textbook_activity WHERE del_flag = 0 GROUP BY activity_id"
    ):
        kc_act_link[int(r["activity_id"])] = (int(r["textbook_id"] or 0), int(r["theme_id"] or 0))
    kc_grades: dict[int, tuple[int, int]] = {}
    for r in db.query(
        "SELECT textbook_id, MIN(grade_code) AS gc, MIN(semester) AS sem "
        "FROM kc_textbook_grade WHERE del_flag = 0 GROUP BY textbook_id"
    ):
        kc_grades[int(r["textbook_id"])] = (
            int(r["gc"]) if r.get("gc") is not None else -1,
            int(r["sem"]) if r.get("sem") is not None else 0,
        )
    return {
        "edu_courses": edu_courses,
        "kc_textbooks": kc_textbooks,
        "edu_themes": edu_themes,
        "kc_themes": kc_themes,
        "edu_acts": edu_acts,
        "kc_acts": kc_acts,
        "kc_act_link": kc_act_link,
        "kc_grades": kc_grades,
    }


def _refresh_dims_async() -> None:
    """后台异步刷新维表，失败时保留旧缓存并顺延 60 秒。"""
    global _DIM_CACHE, _DIM_EXPIRES, _DIM_REFRESHING
    try:
        fresh = _fetch_dims_from_db()
        with _DIM_LOCK:
            _DIM_CACHE = fresh
            _DIM_EXPIRES = time.monotonic() + _DIM_TTL
    except Exception as exc:
        logger.warning("zhjx dim cache refresh failed, keeping stale snapshot: %s", exc)
        with _DIM_LOCK:
            _DIM_EXPIRES = time.monotonic() + 60.0
    finally:
        with _DIM_LOCK:
            _DIM_REFRESHING = False


def _load_dims() -> dict[str, Any]:
    """加载教育/课程轻量维表（SWR 模式：冷启动同步加载，过期后后台异步单飞刷新）。"""
    global _DIM_CACHE, _DIM_EXPIRES, _DIM_REFRESHING
    now = time.monotonic()
    if _DIM_CACHE:
        if now >= _DIM_EXPIRES:
            with _DIM_LOCK:
                if not _DIM_REFRESHING and time.monotonic() >= _DIM_EXPIRES:
                    _DIM_REFRESHING = True
                    threading.Thread(target=_refresh_dims_async, name="zhjx-dim-refresh", daemon=True).start()
        return _DIM_CACHE
    with _DIM_LOCK:
        if _DIM_CACHE:
            return _DIM_CACHE
        _DIM_CACHE = _fetch_dims_from_db()
        _DIM_EXPIRES = time.monotonic() + _DIM_TTL
        return _DIM_CACHE


_GARDEN_SORT_MAP: dict[str, str] = {
    "clicksDesc": "clickCount DESC, durationSeconds DESC",
    "clicksAsc": "clickCount ASC, durationSeconds ASC",
    "durationDesc": "durationSeconds DESC, clickCount DESC",
    "durationAsc": "durationSeconds ASC, clickCount ASC",
    "lastUseDesc": "lastUseTime DESC, clickCount DESC",
    "lastUseAsc": "lastUseTime ASC, clickCount ASC",
    "teachersDesc": "activeTeachers DESC, clickCount DESC",
    "teachersAsc": "activeTeachers ASC, clickCount ASC",
    "coursesDesc": "courseCount DESC, clickCount DESC",
    "coursewareDesc": "coursewareCount DESC, clickCount DESC",
}

_TEACHER_SORT_MAP: dict[str, str] = {
    "clicksDesc": "clickCount DESC, durationSeconds DESC",
    "clicksAsc": "clickCount ASC, durationSeconds ASC",
    "durationDesc": "durationSeconds DESC, clickCount DESC",
    "durationAsc": "durationSeconds ASC, clickCount ASC",
    "lastUseDesc": "lastUseTime DESC, clickCount DESC",
    "lastUseAsc": "lastUseTime ASC, clickCount ASC",
    "activeDaysDesc": "activeDays DESC, clickCount DESC",
    "coursewareDesc": "coursewareCount DESC, clickCount DESC",
    "coursesDesc": "courseCount DESC, clickCount DESC",
}

_COURSE_ID_AGG_SQL = (
    "COALESCE("
    "MAX(CASE WHEN d.course_id > 0 THEN d.course_id END), "
    "MIN(CASE WHEN d.course_id < 0 THEN d.course_id END), "
    "0)"
)


def _is_multi_day(scoped: dict[str, Any] | None) -> bool:
    if not scoped:
        return True
    s = str(scoped.get("startDate") or "")[:10]
    e = str(scoped.get("endDate") or "")[:10]
    return not s or not e or s != e


def _parse_extra_json(extra: str | None) -> dict[str, Any]:
    if not extra:
        return {}
    try:
        obj = json.loads(extra)
        return obj if isinstance(obj, dict) else {}
    except (ValueError, TypeError):
        return {}


def _is_kc_extra(extra_obj: dict[str, Any]) -> bool:
    return str(extra_obj.get("source") or "").upper().startswith("KC")


def can_use_wide(scoped: dict[str, Any] | None) -> bool:
    """无复杂细粒度筛选（课程/主题/活动/关键字/年段/学期）时走极速宽表。"""
    if not scoped:
        return True
    blockers = (
        "courseId", "themeId", "activityId", "gradeCode", "semester",
        "sourceType", "keyword", "courseName", "activityName", "teacherName",
        "bizType", "depthLabel",
    )
    return not any(scoped.get(k) not in (None, "", 0) for k in blockers)


def _build_scope_sql(scoped: dict[str, Any] | None, alias: str = "d") -> tuple[str, list[str], list[Any]]:
    """按筛选条件拼接 JOIN（仅在需要文本过滤时关联 sys_organ / sys_garden）与 WHERE。"""
    need_org_join = bool(scoped and any(scoped.get(k) for k in ("salesperson", "cityName", "organName", "gardenName")))
    join_sql = ""
    clauses = [f"({alias}.organ_id = 0 OR {alias}.organ_id != 1)"]
    args: list[Any] = []
    if need_org_join:
        join_sql = (
            f" LEFT JOIN sys_organ so ON so.organ_id = {alias}.organ_id AND so.del_flag = 0"
            f" LEFT JOIN sys_garden sg ON sg.garden_id = {alias}.garden_id AND sg.del_flag = 0"
        )
    if scoped:
        if scoped.get("startDate"):
            clauses.append(f"{alias}.stat_date >= %s")
            args.append(str(scoped["startDate"])[:10])
        if scoped.get("endDate"):
            clauses.append(f"{alias}.stat_date <= %s")
            args.append(str(scoped["endDate"])[:10])
        if scoped.get("organId") is not None:
            clauses.append(f"{alias}.organ_id = %s")
            args.append(scoped["organId"])
        if scoped.get("gardenId") is not None:
            clauses.append(f"{alias}.garden_id = %s")
            args.append(scoped["gardenId"])
        if scoped.get("salesperson"):
            sp = str(scoped["salesperson"]).strip()
            if sp == "未分配":
                clauses.append("(so.salesperson IS NULL OR TRIM(so.salesperson) = '')")
            else:
                clauses.append("so.salesperson = %s")
                args.append(sp)
        if scoped.get("cityName"):
            clauses.append("COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = %s")
            args.append(scoped["cityName"])
        if scoped.get("organName"):
            clauses.append("so.organ_name LIKE %s")
            args.append(f"%{scoped['organName']}%")
        if scoped.get("gardenName"):
            clauses.append("sg.garden_name LIKE %s")
            args.append(f"%{scoped['gardenName']}%")
    return join_sql, clauses, args


def _resolve_course_theme_act(dims: dict[str, Any], cid: int, tid: int, aid: int) -> tuple[int, str, str, int, str, int, str, int, int]:
    """用内存维表解析 (courseId, courseName, sourceType, themeId, themeName, activityId, activityName, gradeCode, semester)。"""
    is_kc = cid < 0 or aid < 0
    if not cid and aid:
        if aid < 0:
            is_kc = True
            kb, kt = dims["kc_act_link"].get(-aid, (0, 0))
            if kb:
                cid = -kb
            if not tid and kt:
                tid = kt
        else:
            info = dims["edu_acts"].get(aid)
            if info:
                cid = info["course_id"]
                if not tid:
                    tid = info["theme_id"]
    if not cid and tid:
        tinfo = dims["edu_themes"].get(tid)
        if tinfo and tinfo["course_id"]:
            cid = tinfo["course_id"]
        else:
            ktinfo = dims["kc_themes"].get(tid)
            if ktinfo and ktinfo["textbook_id"]:
                cid = -ktinfo["textbook_id"]
                is_kc = True
    if cid < 0:
        is_kc = True
        kb_id = -cid
        cname = dims["kc_textbooks"].get(kb_id) or "未归属课程"
        tname = dims["kc_themes"].get(tid, {}).get("name") or "未归属主题"
        aname = dims["kc_acts"].get(abs(aid), "") if aid else ""
        gc, sem = dims["kc_grades"].get(kb_id, (-1, 0))
        return cid, cname, "KC", tid, tname, aid, aname, gc, sem
    cname = dims["edu_courses"].get(cid) or "未归属课程"
    tinfo = dims["edu_themes"].get(tid)
    tname = (tinfo or {}).get("name") or "未归属主题"
    ainfo = dims["edu_acts"].get(aid) if aid > 0 else None
    aname = (ainfo or {}).get("name") or ""
    gc = (ainfo or {}).get("grade_code", -1)
    if gc == -1 and tinfo:
        gc = tinfo.get("grade", -1)
    return cid, cname, "STANDARD", tid, tname, aid, aname, gc, 0


def select_hourly_stats(scoped: dict[str, Any]) -> list[dict] | None:
    """单日查询直查 sys_zhjx_usage_hourly_stat；多日回退实时 SQL 避免 activeTeachers 跨日重复累加。"""
    if not can_use_wide(scoped) or _is_multi_day(scoped):
        return None
    join_sql, clauses, args = _build_scope_sql(scoped, "d")
    sql = (
        "SELECT LPAD(d.hour_of_day, 2, '0') AS hour, "
        "COALESCE(SUM(d.click_count), 0) AS clickCount, "
        "COALESCE(SUM(d.courseware_count), 0) AS coursewareCount, "
        "COALESCE(SUM(d.active_teacher_count), 0) AS activeTeachers, "
        "COALESCE(SUM(d.duration_seconds), 0) AS durationSeconds "
        f"FROM sys_zhjx_usage_hourly_stat d{join_sql} "
        f"WHERE {' AND '.join(clauses)} "
        "GROUP BY d.hour_of_day ORDER BY d.hour_of_day ASC"
    )
    return db.query(sql, tuple(args), pool="ro")


def select_hourly_heatmap(scoped: dict[str, Any]) -> list[dict] | None:
    """单日查询直查 sys_zhjx_usage_hourly_stat；多日回退实时 SQL 避免 activeTeachers 跨日重复累加。"""
    if not can_use_wide(scoped) or _is_multi_day(scoped):
        return None
    join_sql, clauses, args = _build_scope_sql(scoped, "d")
    sql = (
        "SELECT d.weekday AS weekday, d.hour_of_day AS hour, "
        "COALESCE(SUM(d.click_count), 0) AS clickCount, "
        "COALESCE(SUM(d.active_teacher_count), 0) AS activeTeachers, "
        "COALESCE(SUM(d.duration_seconds), 0) AS durationSeconds "
        f"FROM sys_zhjx_usage_hourly_stat d{join_sql} "
        f"WHERE {' AND '.join(clauses)} "
        "GROUP BY d.weekday, d.hour_of_day"
    )
    return db.query(sql, tuple(args), pool="ro")


def select_overview_metrics(scoped: dict[str, Any]) -> dict | None:
    """直查 sys_zhjx_usage_daily_stat 返回智慧教学总览漏斗与核心指标。"""
    if not can_use_wide(scoped):
        return None
    join_sql, clauses, args = _build_scope_sql(scoped, "d")
    sql = (
        "SELECT "
        "COUNT(DISTINCT CASE WHEN d.garden_id > 0 THEN d.garden_id END) AS coveredGardens, "
        "COUNT(DISTINCT d.user_id) AS activeTeachers, "
        "COALESCE(SUM(CASE WHEN d.biz_type != 'ZHJX_DURATION' THEN d.click_count ELSE 0 END), 0) AS totalClicks, "
        "COALESCE(SUM(CASE WHEN d.biz_type = 'COURSE_VIEW' THEN d.click_count ELSE 0 END), 0) AS courseViews, "
        "COALESCE(SUM(CASE WHEN d.biz_type = 'THEME_VIEW' THEN d.click_count ELSE 0 END), 0) AS themeViews, "
        "COALESCE(SUM(CASE WHEN d.biz_type = 'ACTIVITY_VIEW' THEN d.click_count ELSE 0 END), 0) AS activityViews, "
        "COALESCE(SUM(CASE WHEN d.biz_type = 'COURSEWARE_VIEW' THEN d.click_count ELSE 0 END), 0) AS coursewareViews, "
        "COALESCE(SUM(CASE WHEN d.duration_seconds > 0 THEN GREATEST(d.click_count, 1) ELSE 0 END), 0) AS validDurationCount, "
        "COUNT(DISTINCT CASE WHEN d.duration_seconds > 0 THEN d.user_id END) AS validDurationUsers, "
        "COALESCE(SUM(d.duration_seconds), 0) AS totalDurationSeconds "
        f"FROM sys_zhjx_usage_daily_stat d{join_sql} "
        f"WHERE {' AND '.join(clauses)}"
    )
    return db.query_one(sql, tuple(args), pool="ro") or {}


def select_tab_counts(scoped: dict[str, Any]) -> dict | None:
    """一次查询 sys_zhjx_usage_daily_stat 返回园所数/教师数/记录数（原 3 次扫 225 万行 9.5s）。"""
    if not can_use_wide(scoped):
        return None
    join_sql, clauses, args = _build_scope_sql(scoped, "d")
    sql = (
        "SELECT "
        "COUNT(DISTINCT CASE WHEN d.garden_id > 0 THEN d.garden_id END) AS gardenTotal, "
        "COUNT(DISTINCT d.user_id) AS teacherTotal, "
        "COALESCE(SUM(d.click_count), 0) AS recordTotal "
        f"FROM sys_zhjx_usage_daily_stat d{join_sql} "
        f"WHERE {' AND '.join(clauses)}"
    )
    r = db.query_one(sql, tuple(args), pool="ro") or {}
    return {
        "gardenTotal": int(r.get("gardenTotal") or 0),
        "teacherTotal": int(r.get("teacherTotal") or 0),
        "recordTotal": int(r.get("recordTotal") or 0),
    }


def select_course_top_stats(scoped: dict[str, Any]) -> list[dict] | None:
    """直查 sys_zhjx_usage_daily_stat + 内存维表聚合热门课程（原 27.5s -> ~600ms）。"""
    if not can_use_wide(scoped):
        return None
    dims = _load_dims()
    join_sql, clauses, args = _build_scope_sql(scoped, "d")
    sql_fast = (
        "SELECT d.course_id, "
        "SUM(CASE WHEN d.biz_type != 'ZHJX_DURATION' THEN d.click_count ELSE 0 END) AS clickCount, "
        "SUM(CASE WHEN d.biz_type IN ('COURSE_VIEW','THEME_VIEW') THEN d.click_count ELSE 0 END) AS courseViewCount, "
        "SUM(CASE WHEN d.biz_type IN ('ACTIVITY_VIEW','COURSEWARE_VIEW') THEN d.click_count ELSE 0 END) AS activityClickCount, "
        "COUNT(DISTINCT d.user_id) AS activeUsers, "
        "COUNT(DISTINCT CASE WHEN d.garden_id > 0 THEN d.garden_id END) AS gardenCount, "
        "COALESCE(SUM(d.duration_seconds), 0) AS durationSeconds, "
        "MAX(d.last_use_time) AS lastUseTime "
        f"FROM sys_zhjx_usage_daily_stat d{join_sql} "
        f"WHERE {' AND '.join(clauses)} AND d.course_id != 0 "
        "GROUP BY d.course_id "
        "ORDER BY clickCount DESC LIMIT 50"
    )
    rows = db.query(sql_fast, tuple(args), pool="ro")
    # 补充 ZHJX_DURATION（course_id=0, activity_id!=0）的时长到对应课程
    dur_sql = (
        "SELECT d.activity_id, COALESCE(SUM(d.duration_seconds), 0) AS dur "
        f"FROM sys_zhjx_usage_daily_stat d{join_sql} "
        f"WHERE {' AND '.join(clauses)} AND d.course_id = 0 AND d.activity_id != 0 AND d.duration_seconds > 0 "
        "GROUP BY d.activity_id"
    )
    dur_by_course: dict[int, int] = defaultdict(int)
    for dr in db.query(dur_sql, tuple(args), pool="ro"):
        aid = int(dr.get("activity_id") or 0)
        rcid, *_ = _resolve_course_theme_act(dims, 0, 0, aid)
        if rcid:
            dur_by_course[rcid] += int(dr.get("dur") or 0)
    out = []
    for r in rows:
        cid = int(r.get("course_id") or 0)
        if not cid:
            continue
        _, cname, *_ = _resolve_course_theme_act(dims, cid, 0, 0)
        out.append({
            "courseId": cid,
            "courseName": cname,
            "clickCount": int(r.get("clickCount") or 0),
            "activeUsers": int(r.get("activeUsers") or 0),
            "gardenCount": int(r.get("gardenCount") or 0),
            "durationSeconds": int(r.get("durationSeconds") or 0) + dur_by_course.get(cid, 0),
            "lastUseTime": r.get("lastUseTime"),
            "courseViewCount": int(r.get("courseViewCount") or 0),
            "activityClickCount": int(r.get("activityClickCount") or 0),
        })
    return out


def select_content_tree_rows(scoped: dict[str, Any]) -> list[dict] | None:
    """直查 sys_zhjx_usage_daily_stat + 内存维表返回内容树聚合行（原 51s -> < 1s）。"""
    if not can_use_wide(scoped):
        return None
    dims = _load_dims()
    join_sql, clauses, args = _build_scope_sql(scoped, "d")
    sql = (
        f"SELECT {_COURSE_ID_AGG_SQL} AS course_id, "
        "MAX(CASE WHEN d.theme_id != 0 THEN d.theme_id ELSE 0 END) AS theme_id, "
        "d.activity_id, "
        "COUNT(DISTINCT CASE WHEN d.garden_id > 0 THEN d.garden_id END) AS gardenCount, "
        "COUNT(DISTINCT d.user_id) AS teacherCount, "
        "SUM(CASE WHEN d.biz_type != 'ZHJX_DURATION' THEN d.click_count ELSE 0 END) AS viewCount, "
        "SUM(CASE WHEN d.biz_type = 'COURSEWARE_VIEW' THEN d.click_count ELSE 0 END) AS coursewareCount, "
        "SUM(CASE WHEN d.duration_seconds > 0 THEN GREATEST(d.click_count, 1) ELSE 0 END) AS validDurationCount, "
        "COALESCE(SUM(d.duration_seconds), 0) AS durationSeconds "
        f"FROM sys_zhjx_usage_daily_stat d{join_sql} "
        f"WHERE {' AND '.join(clauses)} AND (d.course_id != 0 OR d.activity_id != 0) "
        "GROUP BY d.activity_id, "
        "CASE WHEN d.activity_id = 0 THEN d.theme_id ELSE 0 END, "
        "CASE WHEN d.activity_id = 0 AND d.theme_id = 0 THEN d.course_id ELSE 0 END "
        "ORDER BY viewCount DESC, durationSeconds DESC LIMIT 1200"
    )
    raw = db.query(sql, tuple(args), pool="ro")
    merged: dict[tuple[int, int, int], dict] = {}
    for r in raw:
        cid, cname, stype, tid, tname, aid, aname, gc, sem = _resolve_course_theme_act(
            dims, int(r.get("course_id") or 0), int(r.get("theme_id") or 0), int(r.get("activity_id") or 0)
        )
        if not cid:
            continue
        key = (cid, tid, aid)
        cur = merged.get(key)
        if cur is None:
            merged[key] = {
                "courseId": cid, "courseName": cname, "sourceType": stype,
                "gradeCode": gc, "semester": sem,
                "themeId": tid, "themeName": tname,
                "activityId": aid, "activityName": aname,
                "gardenCount": int(r.get("gardenCount") or 0),
                "teacherCount": int(r.get("teacherCount") or 0),
                "viewCount": int(r.get("viewCount") or 0),
                "coursewareCount": int(r.get("coursewareCount") or 0),
                "validDurationCount": int(r.get("validDurationCount") or 0),
                "durationSeconds": int(r.get("durationSeconds") or 0),
            }
        else:
            cur["gardenCount"] = max(cur["gardenCount"], int(r.get("gardenCount") or 0))
            cur["teacherCount"] = max(cur["teacherCount"], int(r.get("teacherCount") or 0))
            cur["viewCount"] += int(r.get("viewCount") or 0)
            cur["coursewareCount"] += int(r.get("coursewareCount") or 0)
            cur["validDurationCount"] += int(r.get("validDurationCount") or 0)
            cur["durationSeconds"] += int(r.get("durationSeconds") or 0)
    out = list(merged.values())
    out.sort(key=lambda x: (x["viewCount"], x["durationSeconds"]), reverse=True)
    return out[:800]


def select_activity_top_stats(scoped: dict[str, Any], limit: int = 200) -> list[dict] | None:
    """直查 sys_zhjx_usage_daily_stat 返回热门活动排行（原 11s -> ~350ms）。"""
    if not can_use_wide(scoped):
        return None
    dims = _load_dims()
    join_sql, clauses, args = _build_scope_sql(scoped, "d")
    safe_limit = max(1, min(int(limit or 50), 200))
    sql = (
        f"SELECT d.activity_id, {_COURSE_ID_AGG_SQL} AS course_id, MAX(d.theme_id) AS theme_id, "
        "SUM(CASE WHEN d.biz_type != 'ZHJX_DURATION' THEN d.click_count ELSE 0 END) AS clickCount, "
        "SUM(CASE WHEN d.biz_type = 'COURSEWARE_VIEW' THEN d.click_count ELSE 0 END) AS coursewareCount, "
        "COUNT(DISTINCT d.user_id) AS activeUsers, "
        "COUNT(DISTINCT CASE WHEN d.garden_id > 0 THEN d.garden_id END) AS gardenCount, "
        "COALESCE(SUM(d.duration_seconds), 0) AS durationSeconds, "
        "MAX(d.last_use_time) AS lastUseTime "
        f"FROM sys_zhjx_usage_daily_stat d{join_sql} "
        f"WHERE {' AND '.join(clauses)} AND d.activity_id != 0 "
        "GROUP BY d.activity_id "
        f"ORDER BY clickCount DESC LIMIT {safe_limit}"
    )
    rows = db.query(sql, tuple(args), pool="ro")
    out = []
    for r in rows:
        cid, cname, stype, tid, tname, aid, aname, gc, sem = _resolve_course_theme_act(
            dims, int(r.get("course_id") or 0), int(r.get("theme_id") or 0), int(r.get("activity_id") or 0)
        )
        out.append({
            "activityId": aid,
            "activityName": aname or f"活动#{abs(aid)}",
            "courseId": cid,
            "courseName": cname,
            "themeId": tid,
            "themeName": tname,
            "sourceType": stype,
            "gradeCode": gc,
            "semester": sem,
            "clickCount": int(r.get("clickCount") or 0),
            "coursewareCount": int(r.get("coursewareCount") or 0),
            "activeUsers": int(r.get("activeUsers") or 0),
            "gardenCount": int(r.get("gardenCount") or 0),
            "durationSeconds": int(r.get("durationSeconds") or 0),
            "lastUseTime": r.get("lastUseTime"),
        })
    return out


def select_course_gardens_page(scoped: dict[str, Any], offset: int, limit: int) -> dict | None:
    """直查 sys_zhjx_usage_daily_stat 单遍聚合园所使用明细（原 14.3s -> ~350ms）。"""
    if not can_use_wide(scoped):
        return None
    join_sql, clauses, args = _build_scope_sql(scoped, "d")
    where_sql = f"WHERE {' AND '.join(clauses)} AND d.garden_id > 0"
    total = int(db.scalar(
        f"SELECT COUNT(DISTINCT d.garden_id) FROM sys_zhjx_usage_daily_stat d{join_sql} {where_sql}",
        tuple(args), pool="ro", default=0
    ) or 0)
    if total <= 0:
        return {"total": 0, "rows": []}
    order_sql = _GARDEN_SORT_MAP.get(str((scoped or {}).get("sortBy") or ""), "clickCount DESC, durationSeconds DESC")
    sql = (
        "SELECT MAX(d.organ_id) AS organId, d.garden_id AS gardenId, "
        "COUNT(DISTINCT d.user_id) AS activeTeachers, "
        "COUNT(DISTINCT CASE WHEN d.course_id != 0 THEN d.course_id END) AS courseCount, "
        "SUM(CASE WHEN d.biz_type != 'ZHJX_DURATION' THEN d.click_count ELSE 0 END) AS clickCount, "
        "SUM(CASE WHEN d.biz_type = 'COURSEWARE_VIEW' THEN d.click_count ELSE 0 END) AS coursewareCount, "
        "COALESCE(SUM(d.duration_seconds), 0) AS durationSeconds, "
        "MAX(d.last_use_time) AS lastUseTime "
        f"FROM sys_zhjx_usage_daily_stat d{join_sql} {where_sql} "
        "GROUP BY d.garden_id "
        f"ORDER BY {order_sql} LIMIT {int(limit)} OFFSET {int(offset)}"
    )
    rows = db.query(sql, tuple(args), pool="ro")
    if rows:
        gids = [int(r["gardenId"]) for r in rows if r.get("gardenId")]
        placeholders = ",".join(["%s"] * len(gids))
        meta = {
            int(m["garden_id"]): m
            for m in db.query(
                f"SELECT sg.garden_id, sg.garden_name, sg.city_name AS g_city, "
                f"so.organ_name, so.city_name AS o_city, so.salesperson "
                f"FROM sys_garden sg LEFT JOIN sys_organ so ON so.organ_id = sg.organ_id "
                f"WHERE sg.garden_id IN ({placeholders})",
                tuple(gids), pool="ro"
            )
        }
        for r in rows:
            m = meta.get(int(r["gardenId"])) or {}
            clicks = int(r.get("clickCount") or 0)
            cw = int(r.get("coursewareCount") or 0)
            dur = int(r.get("durationSeconds") or 0)
            r["organName"] = (m.get("organ_name") or "").strip() or f"机构#{r['organId']}"
            r["gardenName"] = (m.get("garden_name") or "").strip() or f"园所#{r['gardenId']}"
            r["cityName"] = (m.get("g_city") or "").strip() or (m.get("o_city") or "").strip() or "未标注城市"
            r["salesperson"] = (m.get("salesperson") or "").strip() or "未分配"
            r["conversionRate"] = round(cw * 100.0 / clicks, 1) if clicks > 0 else 0.0
            if cw >= 5 and (dur > 0 or cw >= 15):
                r["depthLabel"] = "深度高频"
            elif clicks >= 5 and (cw == 0 or cw * 100.0 / clicks < 15):
                r["depthLabel"] = "浅层浏览"
            else:
                r["depthLabel"] = "偶发尝试"
    return {"total": total, "rows": rows}


def select_course_teachers_page(scoped: dict[str, Any], offset: int, limit: int) -> dict | None:
    """直查 sys_zhjx_usage_daily_stat 单遍聚合教师使用明细（原 8.9s -> ~400ms）。"""
    if not can_use_wide(scoped):
        return None
    dims = _load_dims()
    join_sql, clauses, args = _build_scope_sql(scoped, "d")
    where_sql = f"WHERE {' AND '.join(clauses)}"
    total = int(db.scalar(
        f"SELECT COUNT(DISTINCT d.user_id) FROM sys_zhjx_usage_daily_stat d{join_sql} {where_sql}",
        tuple(args), pool="ro", default=0
    ) or 0)
    if total <= 0:
        return {"total": 0, "rows": []}
    order_sql = _TEACHER_SORT_MAP.get(str((scoped or {}).get("sortBy") or ""), "clickCount DESC, durationSeconds DESC")
    sql = (
        "SELECT d.user_id AS userId, "
        "COALESCE(MAX(d.organ_id), 0) AS organId, "
        "COALESCE(MAX(d.garden_id), 0) AS gardenId, "
        "COUNT(DISTINCT CASE WHEN d.course_id != 0 THEN d.course_id END) AS courseCount, "
        "SUM(CASE WHEN d.biz_type != 'ZHJX_DURATION' THEN d.click_count ELSE 0 END) AS clickCount, "
        "SUM(CASE WHEN d.biz_type = 'COURSEWARE_VIEW' THEN d.click_count ELSE 0 END) AS coursewareCount, "
        "COUNT(DISTINCT d.stat_date) AS activeDays, "
        "SUM(CASE WHEN d.duration_seconds > 0 THEN GREATEST(d.click_count, 1) ELSE 0 END) AS validDurationCount, "
        "COALESCE(SUM(d.duration_seconds), 0) AS durationSeconds, "
        "MIN(d.first_use_time) AS firstUseTime, "
        "MAX(d.last_use_time) AS lastUseTime, "
        f"{_COURSE_ID_AGG_SQL} AS topCourseId, "
        "MAX(CASE WHEN d.activity_id != 0 THEN d.activity_id END) AS topActId "
        f"FROM sys_zhjx_usage_daily_stat d{join_sql} {where_sql} "
        "GROUP BY d.user_id "
        f"ORDER BY {order_sql} LIMIT {int(limit)} OFFSET {int(offset)}"
    )
    rows = db.query(sql, tuple(args), pool="ro")
    if rows:
        uids = [int(r["userId"]) for r in rows]
        gids = list({int(r["gardenId"]) for r in rows if r.get("gardenId")})
        ph_u = ",".join(["%s"] * len(uids))
        umeta = {
            int(u["user_id"]): u
            for u in db.query(
                f"SELECT su.user_id, su.nick_name, su.user_name, MAX(stu.teacher_id) AS teacher_id "
                f"FROM sys_user su LEFT JOIN sys_teacher_user stu ON stu.user_id = su.user_id "
                f"WHERE su.user_id IN ({ph_u}) GROUP BY su.user_id, su.nick_name, su.user_name",
                tuple(uids), pool="ro"
            )
        }
        gmeta = {}
        if gids:
            ph_g = ",".join(["%s"] * len(gids))
            gmeta = {
                int(g["garden_id"]): g
                for g in db.query(
                    f"SELECT sg.garden_id, sg.garden_name, so.organ_name "
                    f"FROM sys_garden sg LEFT JOIN sys_organ so ON so.organ_id = sg.organ_id "
                    f"WHERE sg.garden_id IN ({ph_g})",
                    tuple(gids), pool="ro"
                )
            }
        for r in rows:
            u = umeta.get(int(r["userId"])) or {}
            g = gmeta.get(int(r["gardenId"])) or {}
            vdc = int(r.pop("validDurationCount", 0) or 0)
            dur = int(r.get("durationSeconds") or 0)
            tcid = int(r.pop("topCourseId", 0) or 0)
            taid = int(r.pop("topActId", 0) or 0)
            _, cname, _, _, _, _, aname, _, _ = _resolve_course_theme_act(dims, tcid, 0, taid)
            r["teacherId"] = u.get("teacher_id")
            r["teacherName"] = (u.get("nick_name") or "").strip() or (u.get("user_name") or "").strip() or f"教师#{r['userId']}"
            r["organName"] = (g.get("organ_name") or "").strip() or f"机构#{r['organId']}"
            r["gardenName"] = (g.get("garden_name") or "").strip() or f"园所#{r['gardenId']}"
            r["avgDurationSeconds"] = round(dur / vdc) if vdc > 0 else 0
            r["topCourseName"] = cname if tcid else ""
            r["topActivityName"] = aname or (cname if tcid else "")
    return {"total": total, "rows": rows}


def select_usage_records_fast(scoped: dict[str, Any], offset: int, limit: int,
                              total_override: int | None = None) -> dict | None:
    """主键倒序直查智慧教学访问流水 + 内存维表补全课程名（原 6.3s -> ~30ms）。"""
    if not can_use_wide(scoped):
        return None
    if scoped and any(scoped.get(k) for k in ("salesperson", "cityName", "organName", "gardenName", "teacherId", "onlyValidDuration", "weekdayType")):
        return None
    dims = _load_dims()
    clauses = [
        "l.app_code = 10005",
        "l.biz_type IN ('COURSE_VIEW', 'THEME_VIEW', 'ACTIVITY_VIEW', 'COURSEWARE_VIEW', 'ZHJX_DURATION')",
        "(l.organ_id IS NULL OR l.organ_id != 1)",
    ]
    args: list[Any] = []
    if scoped:
        if scoped.get("startDate"):
            clauses.append("l.behavior_date >= %s")
            args.append(str(scoped["startDate"])[:10])
        if scoped.get("endDate"):
            clauses.append("l.behavior_date <= %s")
            args.append(str(scoped["endDate"])[:10])
        if scoped.get("organId") is not None:
            clauses.append("l.organ_id = %s")
            args.append(scoped["organId"])
        if scoped.get("gardenId") is not None:
            clauses.append("l.garden_id = %s")
            args.append(scoped["gardenId"])
    end_str = str((scoped or {}).get("endDate") or "")[:10]
    is_pure_historical = bool(end_str and end_str < date.today().isoformat())
    if is_pure_historical and total_override is not None:
        total = int(total_override)
    elif is_pure_historical:
        tc = select_tab_counts(scoped)
        total = int((tc or {}).get("recordTotal") or 0)
    else:
        total = int(db.scalar(f"SELECT COUNT(*) FROM sys_user_behavior_log l WHERE {' AND '.join(clauses)}", tuple(args), pool="ro", default=0) or 0)
    if total <= 0:
        return {"total": 0, "rows": []}
    sql = (
        "SELECT l.id, l.create_time AS behaviorTime, COALESCE(l.organ_id, 0) AS organId, "
        "COALESCE(l.garden_id, 0) AS gardenId, l.user_id AS userId, "
        "l.biz_id AS bizId, l.biz_type AS bizType, l.biz_name AS bizName, "
        "l.extra_json AS extraJson, COALESCE(l.duration_seconds, 0) AS durationSeconds "
        "FROM sys_user_behavior_log l "
        f"WHERE {' AND '.join(clauses)} "
        f"ORDER BY l.id DESC LIMIT {int(limit)} OFFSET {int(offset)}"
    )
    rows = db.query(sql, tuple(args), pool="ro")
    if not rows:
        return {"total": total, "rows": []}
    uids = list({int(r["userId"]) for r in rows if r.get("userId") is not None})
    gids = list({int(r["gardenId"]) for r in rows if r.get("gardenId")})
    oids = list({int(r["organId"]) for r in rows if r.get("organId")})
    umeta, gmeta, ometa = {}, {}, {}
    if uids:
        ph = ",".join(["%s"] * len(uids))
        umeta = {
            int(u["user_id"]): u
            for u in db.query(
                f"SELECT su.user_id, su.nick_name, su.user_name, MAX(stu.teacher_id) AS teacher_id "
                f"FROM sys_user su LEFT JOIN sys_teacher_user stu ON stu.user_id = su.user_id "
                f"WHERE su.user_id IN ({ph}) GROUP BY su.user_id, su.nick_name, su.user_name",
                tuple(uids), pool="ro",
            )
        }
    if gids:
        ph = ",".join(["%s"] * len(gids))
        gmeta = {
            int(g["garden_id"]): str(g.get("garden_name") or "").strip()
            for g in db.query(f"SELECT garden_id, garden_name FROM sys_garden WHERE garden_id IN ({ph})", tuple(gids), pool="ro")
        }
    if oids:
        ph = ",".join(["%s"] * len(oids))
        ometa = {
            int(o["organ_id"]): str(o.get("organ_name") or "").strip()
            for o in db.query(f"SELECT organ_id, organ_name FROM sys_organ WHERE organ_id IN ({ph})", tuple(oids), pool="ro")
        }
    out = []
    for r in rows:
        uid = int(r["userId"]) if r.get("userId") is not None else 0
        oid, gid = int(r.get("organId") or 0), int(r.get("gardenId") or 0)
        u = umeta.get(uid) or {}
        biz_type = str(r.get("bizType") or "")
        biz_id = int(r.get("bizId") or 0)
        extra_raw = str(r.get("extraJson") or "")
        extra_obj = _parse_extra_json(extra_raw)
        is_kc = _is_kc_extra(extra_obj)
        cid = tid = aid = 0
        if biz_type == "COURSE_VIEW" or (biz_type == "ZHJX_DURATION" and "COURSE_VIEW" in extra_raw):
            cid = -biz_id if is_kc else biz_id
        elif biz_type == "THEME_VIEW" or (biz_type == "ZHJX_DURATION" and "THEME_VIEW" in extra_raw):
            if is_kc and extra_obj.get("themeId") is None:
                cid = -biz_id
            else:
                tid = biz_id
        else:
            aid = -biz_id if is_kc else biz_id
        rcid, cname, _, rtid, tname, _, aname, gc, sem = _resolve_course_theme_act(dims, cid, tid, aid)
        raw_biz = (r.get("bizName") or "").strip()
        out.append({
            "id": r["id"],
            "behaviorTime": r.get("behaviorTime"),
            "organId": oid,
            "organName": ometa.get(oid) or f"机构#{oid}",
            "gardenId": gid,
            "gardenName": gmeta.get(gid) or f"园所#{gid}",
            "userId": uid,
            "teacherId": u.get("teacher_id"),
            "teacherName": (u.get("nick_name") or "").strip() or (u.get("user_name") or "").strip() or f"教师#{uid}",
            "courseId": rcid if rcid else None,
            "courseName": cname if rcid else "",
            "themeId": rtid if rtid else None,
            "themeName": tname if rtid else "",
            "gradeCode": gc,
            "semester": sem,
            "bizId": r.get("bizId"),
            "bizType": biz_type,
            "bizName": raw_biz or aname or (cname if rcid else "") or (tname if rtid else ""),
            "durationSeconds": int(r.get("durationSeconds") or 0),
        })
    return {"total": total, "rows": out}
