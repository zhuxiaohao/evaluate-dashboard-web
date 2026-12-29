"""园长视角：登录范围、班级保教汇总、趋势看板、幼儿明细与多园横比。"""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from fastapi import HTTPException

from .. import db
from ..auth import apply_data_scope, role_id
from ..repositories import q
from .common import mask_person_name, normalize_query, parse_date_param, resolve_date_format

PRINCIPAL_ALLOWED_ROLES = {"SUPER_ADMIN", "ADMIN", "OPERATOR", "PRINCIPAL"}
_ROLE_ID_BY_CODE = {"SUPER_ADMIN": 1, "ADMIN": 1, "PRINCIPAL": 2, "OPERATOR": 10}


def _require_principal_role(user: dict | None) -> tuple[str, int]:
    """校验用户已登录且角色属于园长视角白名单，缺失认证返回 401，非授权角色返回 403。"""
    if not user:
        raise HTTPException(status_code=401, detail="请先登录后再访问园长视角数据看板")
    role = str(user.get("role") or "").strip()
    if not role:
        raise HTTPException(status_code=401, detail="登录状态缺少角色信息，请重新登录")
    if role not in PRINCIPAL_ALLOWED_ROLES:
        raise HTTPException(status_code=403, detail="仅园长、机构管理员或平台运营可访问园长视角数据看板")
    rid = role_id(user)
    return role, (rid if rid is not None else _ROLE_ID_BY_CODE.get(role, 2))


def principal_scope(user: dict | None) -> dict:
    _, rid = _require_principal_role(user)
    organ_info = (user or {}).get("organInfo") or {}
    scope: dict[str, Any] = {
        "organId": organ_info.get("organId"),
        "organName": organ_info.get("organName"),
    }
    gardens = (user or {}).get("gardenInfoList") or []
    options = [{"gardenId": g.get("gardenId"), "gardenName": g.get("gardenName")} for g in gardens]
    if not options and scope.get("organId") is not None:
        rows = db.query(
            "SELECT garden_id, garden_name, city_name FROM sys_garden WHERE organ_id = %s AND del_flag = 0",
            (scope["organId"],),
        )
        options = [{"gardenId": r["garden_id"], "gardenName": r["garden_name"], "cityName": r["city_name"]}
                   for r in rows]
    if options:
        scope["defaultGardenId"] = options[0]["gardenId"]
        scope["defaultGardenName"] = options[0]["gardenName"]
    scope["canSwitchGarden"] = rid in (1, 2, 10) or len(options) > 1
    scope["roleLabel"] = "机构管理者" if rid == 2 else ("平台预览" if rid in (1, 10) else "园长")
    scope["gardens"] = options
    return scope


def class_summary(query: dict, user: dict | None, masked: bool = False) -> list[dict]:
    scoped = apply_data_scope(query, user)
    classes = q("selectClassSummary", {"q": scoped})
    if not classes:
        return []
    teachers = q("selectClassTeachers", {"q": scoped})
    tmap: dict[Any, list[dict]] = {}
    for t in teachers:
        if t.get("classId") is not None:
            tmap.setdefault(t["classId"], []).append(t)
    for cls in classes:
        cls["teachers"] = tmap.get(cls.get("classId"), [])
    if masked:
        for cls in classes:
            for t in cls.get("teachers") or []:
                t["teacherName"] = mask_person_name(t.get("teacherName"))
    return classes


def principal_module_board(query: dict, user: dict | None) -> dict:
    _require_principal_role(user)
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    return {
        "tysgTrend": q("selectPrincipalTysgTrend", {"q": scoped, "dateFormat": date_format}),
        "gcjlTrend": q("selectPrincipalGcjlTrend", {"q": scoped, "dateFormat": date_format}),
        "jncTrend": q("selectPrincipalJncTrend", {"q": scoped, "dateFormat": date_format}),
    }


def class_students(query: dict, user: dict | None, masked: bool = False) -> list[dict]:
    scoped = apply_data_scope(query, user)
    if scoped.get("classId") is None:
        return []
    # 待 stats_student_semester_stat 补齐照片/视频/最后观察时间/编辑页/发布批次 5 列后切宽表，当前直查实时 SQL 保全字段准确
    rows = q("selectClassStudentStats", {"q": scoped})
    if masked:
        for r in rows:
            r["studentName"] = mask_person_name(r.get("studentName"))
    return rows


def _compute_health_score(
    teacher_count: int,
    active_teachers: int,
    prod_count: int,
    active_modules: int,
    ai_count: int,
    jnc_count: int,
) -> int:
    """按 healthScoreExpr 口径计算园所健康分（0~100）。"""
    if teacher_count <= 0:
        return 0
    s_act = min(25, int(active_teachers * 25.0 / teacher_count + 0.5))
    s_prod = min(35, int(prod_count * 35.0 / (teacher_count * 12) + 0.5))
    s_mod = min(20, int(active_modules * 20.0 / 4.0 + 0.5))
    s_ai = 10 if ai_count > 0 else 0
    s_jnc = 10 if jnc_count > 0 else 0
    return min(100, s_act + s_prod + s_mod + s_ai + s_jnc)


def principal_garden_compare(query: dict, user: dict | None) -> list[dict]:
    scope = principal_scope(user)
    options = scope.get("gardens") or []
    garden_ids = [int(g["gardenId"]) for g in options if g.get("gardenId") is not None]
    if not garden_ids:
        return []
    base = normalize_query(query)
    today = date.today()
    curr_end = parse_date_param(base.get("endDate"), "endDate", default=today - timedelta(days=1))
    curr_start = parse_date_param(base.get("startDate"), "startDate", default=curr_end - timedelta(days=29))
    if curr_start > curr_end:
        curr_start, curr_end = curr_end, curr_start
    days = max(1, (curr_end - curr_start).days + 1)
    prev_end = curr_start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=days - 1)
    hint = f"近{days}天 vs 前{days}天"

    unique_ids = list(dict.fromkeys(garden_ids))
    ph = ",".join(["%s"] * len(unique_ids))
    static_rows = db.query(
        f"SELECT sg.garden_id AS gardenId, "
        f"COALESCE(tc.c, 0) AS teacherCount, "
        f"COALESCE(sc.c, 0) AS studentCount, "
        f"COALESCE(bc.c, 0) AS boundStudentCount, "
        f"COALESCE(cc.c, 0) AS classCount "
        f"FROM sys_garden sg "
        f"LEFT JOIN ("
        f"  SELECT sgt.garden_id, COUNT(DISTINCT sgt.teacher_id) AS c "
        f"  FROM sys_garden_teacher sgt "
        f"  INNER JOIN sys_teacher st ON st.teacher_id = sgt.teacher_id AND st.del_flag = 0 "
        f"  WHERE sgt.teacher_status = 0 AND sgt.garden_id IN ({ph}) GROUP BY sgt.garden_id"
        f") tc ON tc.garden_id = sg.garden_id "
        f"LEFT JOIN ("
        f"  SELECT garden_id, COUNT(DISTINCT student_id) AS c "
        f"  FROM sys_student WHERE del_flag = 0 AND garden_id IN ({ph}) GROUP BY garden_id"
        f") sc ON sc.garden_id = sg.garden_id "
        f"LEFT JOIN ("
        f"  SELECT ss.garden_id, COUNT(DISTINCT ssu.student_id) AS c "
        f"  FROM sys_student ss INNER JOIN sys_student_user ssu ON ssu.student_id = ss.student_id "
        f"  WHERE ss.del_flag = 0 AND ss.garden_id IN ({ph}) GROUP BY ss.garden_id"
        f") bc ON bc.garden_id = sg.garden_id "
        f"LEFT JOIN ("
        f"  SELECT garden_id, COUNT(*) AS c "
        f"  FROM sys_class WHERE del_flag = 0 AND garden_id IN ({ph}) GROUP BY garden_id"
        f") cc ON cc.garden_id = sg.garden_id "
        f"WHERE sg.del_flag = 0 AND sg.garden_id IN ({ph})",
        tuple(unique_ids * 5),
        pool="ro",
    )
    static_map = {int(r["gardenId"]): r for r in static_rows if r.get("gardenId") is not None}

    wide = db.rewrite_wide_tables("sys_organ_module_daily_stat")
    cs, ce = curr_start.isoformat(), curr_end.isoformat()
    ps, pe = prev_start.isoformat(), prev_end.isoformat()
    daily_rows = db.query(
        f"SELECT garden_id AS gardenId, "
        f"MAX(CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code = 0 THEN active_teachers ELSE 0 END) AS currActiveTeachers, "
        f"SUM(CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code = 10012 THEN record_count ELSE 0 END) AS currTysg, "
        f"SUM(CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code = 10010 THEN record_count ELSE 0 END) AS currGcjl, "
        f"SUM(CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code = 10003 THEN record_count ELSE 0 END) AS currJnc, "
        f"SUM(CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code = 10005 THEN record_count ELSE 0 END) AS currZhjx, "
        f"SUM(CASE WHEN stat_date >= %s AND stat_date <= %s THEN ai_use_count ELSE 0 END) AS currAi, "
        f"COUNT(DISTINCT CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code IN (10005, 10012, 10003, 10010) AND record_count > 0 THEN app_code END) AS currModules, "
        f"MAX(CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code = 0 THEN active_teachers ELSE 0 END) AS prevActiveTeachers, "
        f"SUM(CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code = 10012 THEN record_count ELSE 0 END) AS prevTysg, "
        f"SUM(CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code = 10010 THEN record_count ELSE 0 END) AS prevGcjl, "
        f"SUM(CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code = 10003 THEN record_count ELSE 0 END) AS prevJnc, "
        f"SUM(CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code = 10005 THEN record_count ELSE 0 END) AS prevZhjx, "
        f"SUM(CASE WHEN stat_date >= %s AND stat_date <= %s THEN ai_use_count ELSE 0 END) AS prevAi, "
        f"COUNT(DISTINCT CASE WHEN stat_date >= %s AND stat_date <= %s AND app_code IN (10005, 10012, 10003, 10010) AND record_count > 0 THEN app_code END) AS prevModules "
        f"FROM {wide} "
        f"WHERE stat_date >= %s AND stat_date <= %s AND garden_id IN ({ph}) "
        f"GROUP BY garden_id",
        tuple([cs, ce] * 7 + [ps, pe] * 7 + [ps, ce] + unique_ids),
        pool="ro",
    )
    daily_map = {int(r["gardenId"]): r for r in daily_rows if r.get("gardenId") is not None}

    result = []
    for g in options:
        if g.get("gardenId") is None:
            continue
        gid = int(g["gardenId"])
        st = static_map.get(gid) or {}
        dl = daily_map.get(gid) or {}
        teacher_cnt = int(st.get("teacherCount") or 0)
        student_cnt = int(st.get("studentCount") or 0)
        bound_cnt = int(st.get("boundStudentCount") or 0)
        tysg = int(dl.get("currTysg") or 0)
        gcjl = int(dl.get("currGcjl") or 0)
        jnc = int(dl.get("currJnc") or 0)
        zhjx = int(dl.get("currZhjx") or 0)
        curr_act = int(dl.get("currActiveTeachers") or 0)
        curr_prod = zhjx + tysg + jnc + gcjl
        total_output = tysg + gcjl + jnc
        health_score = _compute_health_score(
            teacher_cnt, curr_act, curr_prod, int(dl.get("currModules") or 0), int(dl.get("currAi") or 0), jnc
        )
        prev_tysg = int(dl.get("prevTysg") or 0)
        prev_gcjl = int(dl.get("prevGcjl") or 0)
        prev_jnc = int(dl.get("prevJnc") or 0)
        prev_zhjx = int(dl.get("prevZhjx") or 0)
        prev_output = prev_tysg + prev_gcjl + prev_jnc
        prev_prod = prev_zhjx + prev_output
        prev_health = _compute_health_score(
            teacher_cnt, int(dl.get("prevActiveTeachers") or 0), prev_prod,
            int(dl.get("prevModules") or 0), int(dl.get("prevAi") or 0), prev_jnc,
        )
        item: dict[str, Any] = {
            "compareHint": hint,
            "gardenId": gid,
            "gardenName": g.get("gardenName"),
            "cityName": g.get("cityName"),
            "classCount": int(st.get("classCount") or 0),
            "teacherCount": teacher_cnt,
            "activeTeacherCount": curr_act,
            "studentCount": student_cnt,
            "bindRate": round(bound_cnt * 1000.0 / student_cnt) / 10.0 if student_cnt else 0.0,
            "healthScore": health_score,
            "tysgRecordCount": tysg,
            "gcjlCount": gcjl,
            "jncPageCount": jnc,
            "totalOutput": total_output,
            "healthDelta": health_score - prev_health,
        }
        if prev_output > 0:
            item["outputDeltaPct"] = round((total_output - prev_output) * 1000.0 / prev_output) / 10.0
        elif total_output > 0:
            item["outputDeltaPct"] = 100.0
        result.append(item)
    result.sort(key=lambda v: int(v.get("healthScore") or 0), reverse=True)
    return result
