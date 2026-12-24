# -*- coding: utf-8 -*-
"""统一规范 stats_* 宽表只读仓储（无复杂文本过滤时直读宽表，毫秒级响应）。"""
from __future__ import annotations

from typing import Any

from .. import db


def _has_text_scope(scoped: dict[str, Any] | None) -> bool:
    if not scoped:
        return False
    return any(scoped.get(k) for k in ("salesperson", "cityName", "organName", "gardenName"))


def _scope_where(scoped: dict[str, Any] | None, alias: str = "") -> tuple[list[str], list[Any]]:
    prefix = f"{alias}." if alias else ""
    clauses: list[str] = []
    args: list[Any] = []
    if scoped:
        if scoped.get("organId") is not None:
            clauses.append(f"{prefix}organ_id = %s")
            args.append(scoped["organId"])
        if scoped.get("gardenId") is not None:
            clauses.append(f"{prefix}garden_id = %s")
            args.append(scoped["gardenId"])
    return clauses, args


def select_retention_from_wide(base_date: str, role_type: str | None, scoped: dict[str, Any] | None) -> dict | None:
    """从 stats_retention_cohort 读取指定基准日留存数据；存在文本筛选时返回 None 交由上层回退。"""
    if _has_text_scope(scoped):
        return None
    clauses = ["cohort_date = %s", "role_type = %s"]
    args: list[Any] = [base_date, role_type if role_type else "ALL"]
    sc, sa = _scope_where(scoped)
    clauses.extend(sc)
    args.extend(sa)
    sql = (
        "SELECT "
        "%s AS baseDate, "
        "COALESCE(SUM(base_users), 0) AS baseUsers, "
        "COALESCE(SUM(retained_1d), 0) AS retained1dUsers, "
        "COALESCE(SUM(retained_7d), 0) AS retained7dUsers, "
        "COALESCE(SUM(retained_30d), 0) AS retained30dUsers "
        "FROM stats_retention_cohort "
        f"WHERE {' AND '.join(clauses)}"
    )
    rows = db.query(sql, tuple([base_date] + args), pool="ro")
    if not rows:
        return None
    r = rows[0]
    base = int(r.get("baseUsers") or 0)
    if base <= 0:
        return None
    r1 = int(r.get("retained1dUsers") or 0)
    r7 = int(r.get("retained7dUsers") or 0)
    r30 = int(r.get("retained30dUsers") or 0)
    return {
        "baseDate": base_date,
        "baseUsers": base,
        "retained1dUsers": r1,
        "retained7dUsers": r7,
        "retained30dUsers": r30,
        "day1RetentionRate": round(r1 * 100.0 / base, 1),
        "day7RetentionRate": round(r7 * 100.0 / base, 1),
        "day30RetentionRate": round(r30 * 100.0 / base, 1),
    }


def select_module_hot_from_wide(scoped: dict[str, Any] | None) -> list[dict] | None:
    """从 stats_behavior_module_daily 读取模块行为热度；仅单日且无文本筛选时直读宽表，避免跨日 SUM(uv) 失真。"""
    if _has_text_scope(scoped):
        return None
    if not scoped or not scoped.get("startDate") or not scoped.get("endDate"):
        return None
    if str(scoped["startDate"])[:10] != str(scoped["endDate"])[:10]:
        return None
    clauses = ["stat_date = %s"]
    args: list[Any] = [str(scoped["startDate"])[:10]]
    sc, sa = _scope_where(scoped)
    clauses.extend(sc)
    args.extend(sa)
    sql = (
        "SELECT "
        "app_code AS appCode, "
        "biz_type AS bizType, "
        "NULL AS bizName, "
        "SUM(event_count) AS pv, "
        "SUM(uv) AS uv, "
        "SUM(duration_seconds) AS totalDurationSeconds "
        "FROM stats_behavior_module_daily "
        f"WHERE {' AND '.join(clauses)} "
        "GROUP BY app_code, biz_type "
        "ORDER BY pv DESC "
        "LIMIT 30"
    )
    rows = db.query(sql, tuple(args), pool="ro")
    return rows if rows else None


def select_page_hot_from_wide(scoped: dict[str, Any] | None) -> list[dict] | None:
    """从 stats_behavior_page_daily 读取页面行为热度；仅单日且无文本筛选时直读宽表，避免跨日 SUM(uv) 失真。"""
    if _has_text_scope(scoped):
        return None
    if not scoped or not scoped.get("startDate") or not scoped.get("endDate"):
        return None
    if str(scoped["startDate"])[:10] != str(scoped["endDate"])[:10]:
        return None
    clauses = ["stat_date = %s"]
    args: list[Any] = [str(scoped["startDate"])[:10]]
    sc, sa = _scope_where(scoped)
    clauses.extend(sc)
    args.extend(sa)
    sql = (
        "SELECT "
        "app_code AS appCode, "
        "page_path AS bizName, "
        "page_path AS bizType, "
        "SUM(view_count) AS pv, "
        "SUM(uv) AS uv, "
        "SUM(duration_seconds) AS totalDurationSeconds "
        "FROM stats_behavior_page_daily "
        f"WHERE {' AND '.join(clauses)} "
        "GROUP BY app_code, page_path "
        "ORDER BY pv DESC "
        "LIMIT 30"
    )
    rows = db.query(sql, tuple(args), pool="ro")
    return rows if rows else None


def select_hourly_behavior_from_wide(stat_date: str, scoped: dict[str, Any] | None) -> list[dict] | None:
    """从 stats_user_hourly_active 读取指定日期各小时行为汇总；存在文本筛选时返回 None。"""
    if _has_text_scope(scoped):
        return None
    clauses = ["stat_date = %s"]
    args: list[Any] = [stat_date]
    sc, sa = _scope_where(scoped)
    clauses.extend(sc)
    args.extend(sa)
    sql = (
        "SELECT "
        "LPAD(stat_hour, 2, '0') AS hour, "
        "COALESCE(SUM(behavior_users), 0) AS activeUsers, "
        "COALESCE(SUM(behavior_count), 0) AS pv, "
        "0 AS activeTeachers, "
        "0 AS activeParents, "
        "0 AS parentLoginUsers, "
        "0 AS parentLoginCount "
        "FROM stats_user_hourly_active "
        f"WHERE {' AND '.join(clauses)} "
        "GROUP BY stat_hour "
        "ORDER BY stat_hour"
    )
    rows = db.query(sql, tuple(args), pool="ro")
    return rows if rows else None


def select_month_active_from_wide(stat_month: str, role_type: str | None = None,
                                  scoped: dict[str, Any] | None = None) -> int:
    """从 stats_user_month_active 读取月活汇总。"""
    clauses = ["stat_month = %s", "role_type = %s"]
    args: list[Any] = [stat_month, role_type if role_type else "ALL"]
    sc, sa = _scope_where(scoped)
    clauses.extend(sc)
    args.extend(sa)
    sql = f"SELECT COALESCE(SUM(active_users), 0) AS c FROM stats_user_month_active WHERE {' AND '.join(clauses)}"
    rows = db.query(sql, tuple(args), pool="ro")
    return int(rows[0]["c"] or 0) if rows else 0


def select_organ_period_snapshot_from_wide(snapshot_date: str, period_key: str,
                                             scoped: dict[str, Any] | None = None) -> list[dict]:
    """从 stats_organ_period_snapshot 读取园所周期快照。"""
    clauses = ["snapshot_date = %s", "period_key = %s"]
    args: list[Any] = [snapshot_date, period_key]
    sc, sa = _scope_where(scoped)
    clauses.extend(sc)
    args.extend(sa)
    sql = (
        "SELECT snapshot_date AS snapshotDate, period_key AS periodKey, organ_id AS organId, "
        "garden_id AS gardenId, health_score AS healthScore, health_tier AS healthTier, "
        "login_count AS loginCount, prod_total AS prodTotal "
        "FROM stats_organ_period_snapshot "
        f"WHERE {' AND '.join(clauses)}"
    )
    return db.query(sql, tuple(args), pool="ro")


def select_module_semester_snapshot(module: str, school_year_id: int | None = None,
                                    semester_type: int | None = None,
                                    scoped: dict[str, Any] | None = None) -> list[dict]:
    """从 stats_module_semester_snapshot 读取模块学期覆盖与风格汇总快照。"""
    clauses = ["module = %s", "class_id = 0"]
    args: list[Any] = [module.upper()]
    if school_year_id is not None:
        clauses.append("school_year_id = %s")
        args.append(school_year_id)
    if semester_type is not None:
        clauses.append("semester_type = %s")
        args.append(semester_type)
    sc, sa = _scope_where(scoped)
    clauses.extend(sc)
    args.extend(sa)
    sql = (
        "SELECT school_year_id AS schoolYearId, semester_type AS semesterType, "
        "module, organ_id AS organId, garden_id AS gardenId, style_id AS styleId, "
        "record_count AS recordCount, student_count AS studentCount, active_garden AS activeGarden "
        "FROM stats_module_semester_snapshot "
        f"WHERE {' AND '.join(clauses)}"
    )
    return db.query(sql, tuple(args), pool="ro")


def select_student_semester_stats(class_id: int, school_year_id: int | None = None,
                                  semester_type: int | None = None,
                                  scoped: dict[str, Any] | None = None) -> list[dict]:
    """从 stats_student_semester_stat 读取班级幼儿学期保教统计，按 ID 回填最新姓名与班级名。"""
    clauses = ["s.class_id = %s"]
    args: list[Any] = [class_id]
    if school_year_id is not None:
        clauses.append("s.school_year_id = %s")
        args.append(school_year_id)
    if semester_type is not None:
        clauses.append("s.semester_type = %s")
        args.append(semester_type)
    sc, sa = _scope_where(scoped, alias="s")
    clauses.extend(sc)
    args.extend(sa)
    sql = (
        "SELECT "
        "agg.student_id AS studentId, "
        "COALESCE(NULLIF(TRIM(ss.student_name), ''), CONCAT('幼儿#', agg.student_id)) AS studentName, "
        "agg.class_id AS classId, "
        "COALESCE(NULLIF(TRIM(sct.class_name), ''), CONCAT('班级#', agg.class_id)) AS className, "
        "CASE WHEN EXISTS (SELECT 1 FROM sys_student_user ssu WHERE ssu.student_id = agg.student_id) THEN 1 ELSE 0 END AS parentBound, "
        "agg.tysgRecordCount, "
        "0 AS tysgPhotoCount, "
        "0 AS tysgVideoCount, "
        "agg.gcjlCount, "
        "NULL AS lastObserveTime, "
        "agg.jncPageCount, "
        "0 AS jncEditedPages, "
        "0 AS jncPublishBatches, "
        "(agg.tysgRecordCount + agg.gcjlCount + agg.jncPageCount) AS totalOutput "
        "FROM ("
        "  SELECT s.student_id, s.class_id, "
        "  SUM(s.tysg_count) AS tysgRecordCount, "
        "  SUM(s.gcjl_count) AS gcjlCount, "
        "  SUM(s.jnc_pages) AS jncPageCount "
        "  FROM stats_student_semester_stat s "
        f"  WHERE {' AND '.join(clauses)} "
        "  GROUP BY s.student_id, s.class_id"
        ") agg "
        "LEFT JOIN sys_student ss ON ss.student_id = agg.student_id AND ss.del_flag = 0 "
        "LEFT JOIN ("
        "  SELECT class_id, MAX(class_name) AS class_name "
        "  FROM sys_class_time "
        "  WHERE class_name IS NOT NULL AND TRIM(class_name) != '' "
        "  GROUP BY class_id"
        ") sct ON sct.class_id = agg.class_id "
        "ORDER BY totalOutput DESC, agg.student_id ASC"
    )
    return db.query(sql, tuple(args), pool="ro")
