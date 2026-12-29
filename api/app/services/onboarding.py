"""新园 30 天冷启动激活分析服务（基于 sys_organ/sys_garden/sys_class/sys_student 与日宽表真实聚合）。"""
from __future__ import annotations

import json
from datetime import date, datetime, timedelta
from typing import Any

from .. import db
from ..auth import apply_data_scope
from .common import cached, round1, scope_cache_dict, skip_scope_cache

_MILESTONE_DEFS = (
    ("class_setup", "D1 建班导入", "classSetupDone"),
    ("teacher_login", "教师首次登录", "teacherLoginDone"),
    ("parent_bind_60", "D7 家长绑定 ≥60%", "parentBindDone"),
    ("first_content", "D14 首条童影/观察", "firstContentDone"),
    ("first_zhjx", "D30 首次智慧教学", "firstZhjxDone"),
)
_RETENTION_OFFSETS = (1, 3, 7, 14, 21, 30)
_MAX_NEW_GARDENS = 500
_BATCH_SIZE = 500


def _to_date(val: Any) -> date | None:
    if val is None:
        return None
    if isinstance(val, datetime):
        return val.date()
    if isinstance(val, date):
        return val
    try:
        return date.fromisoformat(str(val).strip()[:10])
    except ValueError:
        return None


def classify_stage(
    opened_days: int,
    class_setup_done: bool,
    parent_bind_done: bool,
    first_content_done: bool,
    first_zhjx_done: bool,
) -> str:
    """依据冷启动里程碑与开通天数判定园所阶段状态。"""
    if class_setup_done and parent_bind_done and first_content_done and first_zhjx_done:
        return "ACTIVATED"
    if (opened_days >= 14 and not first_content_done) or (opened_days >= 7 and not class_setup_done):
        return "STALLED"
    if (opened_days >= 7 and not parent_bind_done) or (opened_days >= 21 and not first_zhjx_done):
        return "LAGGING"
    return "IN_PROGRESS"


def _empty_payload() -> dict[str, Any]:
    return {
        "totalNewOrgans": 0,
        "day7ActivatedRate": 0.0,
        "day30FullModuleRate": 0.0,
        "stalledOrganCount": 0,
        "milestones": [
            {"stepKey": k, "stepLabel": label, "reachedCount": 0, "totalCount": 0, "rate": 0.0}
            for k, label, _ in _MILESTONE_DEFS
        ],
        "retentionCompare": [
            {"dayOffset": d, "newOrganRetention": 0.0, "matureOrganRetention": 0.0}
            for d in _RETENTION_OFFSETS
        ],
        "gardens": [],
    }


def _build_scope_filters(scoped: dict[str, Any]) -> tuple[list[str], list[Any]]:
    clauses: list[str] = [
        "so.del_flag = 0",
        "so.organ_id != 1",
        "so.organ_name NOT LIKE '%%测试%%'",
        "so.organ_name NOT LIKE '%%演示%%'",
        "(sg.garden_name IS NULL OR (sg.garden_name NOT LIKE '%%测试%%' AND sg.garden_name NOT LIKE '%%演示%%'))",
    ]
    args: list[Any] = []
    if scoped.get("organId") is not None:
        clauses.append("so.organ_id = %s")
        args.append(scoped["organId"])
    if scoped.get("gardenId") is not None:
        clauses.append("sg.garden_id = %s")
        args.append(scoped["gardenId"])
    sp = (scoped.get("salesperson") or "").strip()
    if sp:
        if sp == "未分配":
            clauses.append("(so.salesperson IS NULL OR TRIM(so.salesperson) = '')")
        else:
            clauses.append("so.salesperson = %s")
            args.append(sp)
    province = (scoped.get("provinceName") or scoped.get("province") or "").strip()
    if province:
        clauses.append("COALESCE(NULLIF(TRIM(sg.province_name), ''), so.province_name) = %s")
        args.append(province)
    city = (scoped.get("cityName") or scoped.get("city") or "").strip()
    if city:
        clauses.append("COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = %s")
        args.append(city)
    organ_name = (scoped.get("organName") or "").strip()
    if organ_name:
        like = f"%{organ_name}%"
        clauses.append("(so.organ_name LIKE %s OR sg.garden_name LIKE %s)")
        args.extend([like, like])
    garden_name = (scoped.get("gardenName") or "").strip()
    if garden_name:
        clauses.append("sg.garden_name LIKE %s")
        args.append(f"%{garden_name}%")
    return clauses, args


def assemble_onboarding_payload(
    garden_rows: list[dict[str, Any]],
    class_gids: set[int],
    student_counts: dict[int, tuple[int, int]],
    module_flags: dict[tuple[int, int], dict[str, Any]],
    new_active_dates: dict[tuple[int, int], set[date]],
    mature_total: int,
    mature_offset_active: dict[int, int],
    today: date,
) -> dict[str, Any]:
    """将批量查询结果组装为 OrganOnboardingVO 契约对象（纯函数便于单测）。"""
    if not garden_rows:
        payload = _empty_payload()
        if mature_total > 0:
            payload["retentionCompare"] = [
                {
                    "dayOffset": d,
                    "newOrganRetention": 0.0,
                    "matureOrganRetention": round1(mature_offset_active.get(d, 0) * 100.0 / mature_total),
                }
                for d in _RETENTION_OFFSETS
            ]
        return payload

    gardens: list[dict[str, Any]] = []
    reached_counts = {key: 0 for key, _, _ in _MILESTONE_DEFS}
    day7_eligible = 0
    day7_activated = 0
    day30_full = 0
    stalled = 0

    for row in garden_rows:
        oid = int(row["organId"])
        gid = int(row.get("gardenId") or 0)
        opened = _to_date(row.get("openedAt")) or today
        opened_days = max(0, (today - opened).days)
        class_done = gid in class_gids if gid > 0 else False
        sc, bc = student_counts.get(gid, (0, 0)) if gid > 0 else (0, 0)
        parent_done = sc > 0 and (bc * 100.0 / sc) >= 60.0
        mflag = module_flags.get((oid, gid)) or module_flags.get((oid, 0)) or {}
        login_done = bool(mflag.get("loginDone"))
        content_done = bool(mflag.get("contentDone"))
        zhjx_done = bool(mflag.get("zhjxDone"))
        stage = classify_stage(opened_days, class_done, parent_done, content_done, zhjx_done)

        if class_done:
            reached_counts["class_setup"] += 1
        if login_done:
            reached_counts["teacher_login"] += 1
        if parent_done:
            reached_counts["parent_bind_60"] += 1
        if content_done:
            reached_counts["first_content"] += 1
        if zhjx_done:
            reached_counts["first_zhjx"] += 1
        if opened_days >= 7:
            day7_eligible += 1
            if class_done and (login_done or content_done):
                day7_activated += 1
        if class_done and parent_done and content_done and zhjx_done:
            day30_full += 1
        if stage == "STALLED":
            stalled += 1

        gardens.append({
            "organId": oid,
            "organName": row.get("gardenName") or row.get("organName") or f"机构#{oid}",
            "province": row.get("province") or "未标注省份",
            "city": row.get("city") or "未标注城市",
            "salesperson": row.get("salesperson") or "未分配",
            "openedAt": opened.isoformat(),
            "openedDays": opened_days,
            "classSetupDone": class_done,
            "parentBindDone": parent_done,
            "firstContentDone": content_done,
            "firstZhjxDone": zhjx_done,
            "stageStatus": stage,
        })

    total = len(gardens)
    retention_compare = []
    for offset in _RETENTION_OFFSETS:
        eligible = 0
        retained = 0
        for row in garden_rows:
            opened = _to_date(row.get("openedAt")) or today
            if (today - opened).days < offset:
                continue
            eligible += 1
            key = (int(row["organId"]), int(row.get("gardenId") or 0))
            target_day = opened + timedelta(days=offset)
            if target_day in new_active_dates.get(key, set()):
                retained += 1
        new_rate = round1(retained * 100.0 / eligible) if eligible > 0 else 0.0
        mature_rate = round1(mature_offset_active.get(offset, 0) * 100.0 / mature_total) if mature_total > 0 else 0.0
        retention_compare.append({
            "dayOffset": offset,
            "newOrganRetention": new_rate,
            "matureOrganRetention": mature_rate,
        })

    return {
        "totalNewOrgans": total,
        "day7ActivatedRate": round1(day7_activated * 100.0 / day7_eligible) if day7_eligible > 0 else 0.0,
        "day30FullModuleRate": round1(day30_full * 100.0 / total) if total > 0 else 0.0,
        "stalledOrganCount": stalled,
        "milestones": [
            {
                "stepKey": key,
                "stepLabel": label,
                "reachedCount": reached_counts[key],
                "totalCount": total,
                "rate": round1(reached_counts[key] * 100.0 / total) if total > 0 else 0.0,
            }
            for key, label, _ in _MILESTONE_DEFS
        ],
        "retentionCompare": retention_compare,
        "gardens": gardens,
    }


def _load_onboarding(scoped: dict[str, Any], window_days: int) -> dict[str, Any]:
    today = date.today()
    cutoff = today - timedelta(days=window_days)
    clauses, args = _build_scope_filters(scoped)
    clauses.append("DATE(COALESCE(sg.create_time, so.create_time)) >= %s")
    args.append(cutoff.isoformat())

    garden_rows = db.query(
        "SELECT "
        "  so.organ_id AS organId, "
        "  COALESCE(sg.garden_id, 0) AS gardenId, "
        "  so.organ_name AS organName, "
        "  COALESCE(NULLIF(TRIM(sg.garden_name), ''), '') AS gardenName, "
        "  COALESCE(NULLIF(TRIM(sg.province_name), ''), so.province_name, '') AS province, "
        "  COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name, '') AS city, "
        "  COALESCE(NULLIF(TRIM(so.salesperson), ''), '未分配') AS salesperson, "
        "  DATE(COALESCE(sg.create_time, so.create_time)) AS openedAt "
        "FROM sys_organ so "
        "LEFT JOIN sys_garden sg ON sg.organ_id = so.organ_id AND sg.del_flag = 0 "
        f"WHERE {' AND '.join(clauses)} "
        "ORDER BY openedAt DESC, so.organ_id DESC "
        f"LIMIT {_MAX_NEW_GARDENS}",
        tuple(args),
        pool="ro",
    )

    gids = sorted({int(r["gardenId"]) for r in garden_rows if int(r.get("gardenId") or 0) > 0})
    oids = sorted({int(r["organId"]) for r in garden_rows if r.get("organId") is not None})

    class_gids: set[int] = set()
    student_counts: dict[int, tuple[int, int]] = {}
    for i in range(0, len(gids), _BATCH_SIZE):
        batch = gids[i : i + _BATCH_SIZE]
        ph = ",".join(["%s"] * len(batch))
        for r in db.query(
            f"SELECT DISTINCT garden_id FROM sys_class WHERE del_flag = 0 AND garden_id IN ({ph})",
            tuple(batch),
            pool="ro",
        ):
            class_gids.add(int(r["garden_id"]))
        sc_map: dict[int, int] = {}
        bc_map: dict[int, int] = {}
        for r in db.query(
            f"SELECT garden_id, COUNT(DISTINCT student_id) AS c FROM sys_student "
            f"WHERE del_flag = 0 AND garden_id IN ({ph}) GROUP BY garden_id",
            tuple(batch),
            pool="ro",
        ):
            sc_map[int(r["garden_id"])] = int(r["c"] or 0)
        for r in db.query(
            f"SELECT ss.garden_id, COUNT(DISTINCT ssu.student_id) AS c "
            f"FROM sys_student ss INNER JOIN sys_student_user ssu ON ssu.student_id = ss.student_id "
            f"WHERE ss.del_flag = 0 AND ss.garden_id IN ({ph}) GROUP BY ss.garden_id",
            tuple(batch),
            pool="ro",
        ):
            bc_map[int(r["garden_id"])] = int(r["c"] or 0)
        for gid in batch:
            student_counts[gid] = (sc_map.get(gid, 0), bc_map.get(gid, 0))

    module_flags: dict[tuple[int, int], dict[str, Any]] = {}
    new_active_dates: dict[tuple[int, int], set[date]] = {}
    for i in range(0, len(oids), _BATCH_SIZE):
        batch = oids[i : i + _BATCH_SIZE]
        ph = ",".join(["%s"] * len(batch))
        for r in db.query(
            f"SELECT organ_id, garden_id, "
            "MAX(CASE WHEN login_count > 0 THEN 1 ELSE 0 END) AS loginDone, "
            "MAX(CASE WHEN app_code IN (10012, 10010) AND record_count > 0 THEN 1 ELSE 0 END) AS contentDone, "
            "MAX(CASE WHEN app_code = 10005 AND record_count > 0 THEN 1 ELSE 0 END) AS zhjxDone "
            f"FROM sys_organ_module_daily_stat WHERE organ_id IN ({ph}) AND stat_date >= %s "
            "GROUP BY organ_id, garden_id",
            tuple(batch + [cutoff.isoformat()]),
            pool="ro",
        ):
            key = (int(r["organ_id"]), int(r.get("garden_id") or 0))
            module_flags[key] = {
                "loginDone": bool(r.get("loginDone")),
                "contentDone": bool(r.get("contentDone")),
                "zhjxDone": bool(r.get("zhjxDone")),
            }
        for r in db.query(
            f"SELECT organ_id, garden_id, stat_date FROM sys_organ_module_daily_stat "
            f"WHERE organ_id IN ({ph}) AND stat_date >= %s AND (login_count > 0 OR record_count > 0) "
            "GROUP BY organ_id, garden_id, stat_date",
            tuple(batch + [cutoff.isoformat()]),
            pool="ro",
        ):
            dval = _to_date(r.get("stat_date"))
            if dval is None:
                continue
            key = (int(r["organ_id"]), int(r.get("garden_id") or 0))
            new_active_dates.setdefault(key, set()).add(dval)

    mature_clauses, mature_args = _build_scope_filters(scoped)
    mature_clauses.append("DATE(COALESCE(sg.create_time, so.create_time)) < %s")
    mature_args.append(cutoff.isoformat())
    mature_rows = db.query(
        "SELECT COUNT(DISTINCT so.organ_id, COALESCE(sg.garden_id, 0)) AS c "
        "FROM sys_organ so "
        "LEFT JOIN sys_garden sg ON sg.organ_id = so.organ_id AND sg.del_flag = 0 "
        f"WHERE {' AND '.join(mature_clauses)}",
        tuple(mature_args),
        pool="ro",
    )
    mature_total = int((mature_rows[0]["c"] if mature_rows else 0) or 0)
    mature_offset_active: dict[int, int] = {}
    if mature_total > 0:
        ref_start = today - timedelta(days=30)
        offset_dates = {(ref_start + timedelta(days=d)).isoformat(): d for d in _RETENTION_OFFSETS}
        ph = ",".join(["%s"] * len(offset_dates))
        for r in db.query(
            "SELECT d.stat_date, COUNT(DISTINCT d.organ_id, d.garden_id) AS c "
            "FROM sys_organ_module_daily_stat d "
            "INNER JOIN sys_organ so ON so.organ_id = d.organ_id AND so.del_flag = 0 "
            "LEFT JOIN sys_garden sg ON sg.garden_id = d.garden_id AND sg.del_flag = 0 "
            f"WHERE d.stat_date IN ({ph}) AND (d.login_count > 0 OR d.record_count > 0) "
            f"AND {' AND '.join(mature_clauses)} "
            "GROUP BY d.stat_date",
            tuple(list(offset_dates.keys()) + mature_args),
            pool="ro",
        ):
            ds = _to_date(r.get("stat_date"))
            if ds and ds.isoformat() in offset_dates:
                mature_offset_active[offset_dates[ds.isoformat()]] = int(r.get("c") or 0)

    return assemble_onboarding_payload(
        garden_rows=garden_rows,
        class_gids=class_gids,
        student_counts=student_counts,
        module_flags=module_flags,
        new_active_dates=new_active_dates,
        mature_total=mature_total,
        mature_offset_active=mature_offset_active,
        today=today,
    )


def organ_onboarding(query: dict, user: dict | None) -> dict[str, Any]:
    """查询新园冷启动激活看板（支持 windowDays=7~180，默认 30）。"""
    scoped = apply_data_scope(query, user)
    if query.get("province") and not scoped.get("provinceName"):
        scoped["provinceName"] = str(query["province"]).strip()
    if query.get("city") and not scoped.get("cityName"):
        scoped["cityName"] = str(query["city"]).strip()
    try:
        window_days = max(7, min(180, int(query.get("windowDays") or 30)))
    except (TypeError, ValueError):
        window_days = 30
    if skip_scope_cache(scoped):
        return _load_onboarding(scoped, window_days)
    ck_q = scope_cache_dict(scoped, keep_dates=False)
    cache_key = "stats:organ:onboarding:" + json.dumps([window_days, ck_q], sort_keys=True, ensure_ascii=False, default=str)
    return cached(cache_key, lambda: _load_onboarding(scoped, window_days), ttl=600)
