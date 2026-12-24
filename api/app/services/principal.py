# -*- coding: utf-8 -*-
"""园长视角：登录范围、班级保教汇总、趋势看板、幼儿明细与多园横比。"""
from __future__ import annotations

from datetime import date, timedelta
from typing import Any

from fastapi import HTTPException

from .. import db
from ..auth import apply_data_scope, role_id
from ..repositories import q
from .common import mask_person_name, normalize_query, resolve_date_format

PRINCIPAL_ALLOWED_ROLES = {1, 2, 3, 10}


def principal_scope(user: dict | None) -> dict:
    rid = role_id(user)
    if rid is None:
        raise HTTPException(status_code=400, detail="请先登录后再访问园长视角数据看板")
    if rid not in PRINCIPAL_ALLOWED_ROLES:
        raise HTTPException(status_code=403, detail="仅园长、机构管理员或平台运营可访问园长视角数据看板")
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
    rows: list[dict] = []
    # 无自定义日期范围筛选时优先读取 stats_student_semester_stat 宽表（毫秒级），空时回退实时 SQL
    if not scoped.get("startDate") and not scoped.get("endDate"):
        try:
            from ..repositories import stats_wide_repo

            rows = stats_wide_repo.select_student_semester_stats(
                int(scoped["classId"]),
                school_year_id=int(scoped["schoolYearId"]) if scoped.get("schoolYearId") is not None else None,
                semester_type=int(scoped["semesterType"]) if scoped.get("semesterType") is not None else None,
                scoped=scoped,
            )
        except Exception:
            rows = []
    if not rows:
        rows = q("selectClassStudentStats", {"q": scoped})
    if masked:
        for r in rows:
            r["studentName"] = mask_person_name(r.get("studentName"))
    return rows


def principal_garden_compare(query: dict, user: dict | None) -> list[dict]:
    scope = principal_scope(user)
    options = scope.get("gardens") or []
    if not options:
        return []
    base = normalize_query(query)
    today = date.today()
    curr_end = _parse_date(base.get("endDate"), today - timedelta(days=1))
    curr_start = _parse_date(base.get("startDate"), curr_end - timedelta(days=29))
    if curr_start > curr_end:
        curr_start, curr_end = curr_end, curr_start
    days = max(1, (curr_end - curr_start).days + 1)
    prev_end = curr_start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=days - 1)
    hint = f"近{days}天 vs 前{days}天"
    result = []
    for g in options:
        if g.get("gardenId") is None:
            continue
        curr_q = dict(base, organId=scope.get("organId"), gardenId=g["gardenId"],
                      startDate=curr_start.isoformat(), endDate=curr_end.isoformat())
        prev_q = dict(base, organId=scope.get("organId"), gardenId=g["gardenId"],
                      startDate=prev_start.isoformat(), endDate=prev_end.isoformat())
        row = q("selectOrganMatrixRow", {"q": curr_q})
        prev_row = q("selectOrganMatrixRow", {"q": prev_q})
        classes = q("selectClassSummary", {"q": curr_q})
        item = {
            "compareHint": hint, "gardenId": g["gardenId"], "gardenName": g.get("gardenName"),
            "cityName": g.get("cityName"), "classCount": len(classes),
        }
        if row:
            tysg, gcjl, jnc = (int(row.get(k) or 0) for k in ("tysgRecordCount", "gcjlCount", "jncPageCount"))
            total_output = tysg + gcjl + jnc
            students, bound = int(row.get("studentCount") or 0), int(row.get("boundStudentCount") or 0)
            item.update({
                "teacherCount": row.get("teacherCount"),
                "activeTeacherCount": row.get("activeTeachers"),
                "studentCount": row.get("studentCount"),
                "bindRate": round(bound * 1000.0 / students) / 10.0 if students else 0.0,
                "healthScore": row.get("healthScore"),
                "tysgRecordCount": tysg, "gcjlCount": gcjl, "jncPageCount": jnc,
                "totalOutput": total_output,
            })
            if prev_row:
                prev_output = sum(int(prev_row.get(k) or 0) for k in ("tysgRecordCount", "gcjlCount", "jncPageCount"))
                if prev_output > 0:
                    item["outputDeltaPct"] = round((total_output - prev_output) * 1000.0 / prev_output) / 10.0
                elif total_output > 0:
                    item["outputDeltaPct"] = 100.0
                if row.get("healthScore") is not None and prev_row.get("healthScore") is not None:
                    item["healthDelta"] = int(row["healthScore"]) - int(prev_row["healthScore"])
        result.append(item)
    result.sort(key=lambda v: int(v.get("healthScore") or 0), reverse=True)
    return result


def _parse_date(raw: str | None, fallback: date) -> date:
    if not raw:
        return fallback
    try:
        return date.fromisoformat(str(raw).strip()[:10])
    except ValueError:
        return fallback
