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
    """从 stats_retention_cohort 读取单园留存数据；跨园/全局或存在文本筛选时返回 None 回退精确去重 SQL。"""
    if _has_text_scope(scoped) or not scoped or scoped.get("gardenId") is None:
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
