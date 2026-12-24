# -*- coding: utf-8 -*-
"""观察记录统计（原 evaluate-gcjl）：班级幼儿月度观察统计、教师月度发布统计。"""
from __future__ import annotations

from collections import defaultdict
from typing import Any

from .. import db
from ..auth import apply_data_scope, role_id
from ..repositories import gcjl_repo


def _semester_months(semester: int) -> list[int]:
    return ([8, 9, 10, 11, 12, 1] if int(semester) == 1 else [2, 3, 4, 5, 6, 7])


def _int(v: Any) -> int:
    try:
        return int(v or 0)
    except (TypeError, ValueError):
        return 0


def _check_not_parent(user: dict | None, msg: str) -> None:
    from fastapi import HTTPException

    if user is None:
        raise HTTPException(status_code=401, detail="登录状态已失效，请重新登录")
    if role_id(user) == 9:
        raise HTTPException(status_code=403, detail=msg)


def _check_record_scope(record: dict, user: dict | None) -> None:
    from fastapi import HTTPException

    scoped = apply_data_scope({}, user)
    if scoped.get("organId") is not None:
        oid = int(scoped["organId"])
        if oid <= 0:
            raise HTTPException(status_code=403, detail="无权查看其他机构的观察记录统计")
        gid = record.get("garden_id")
        if gid is not None:
            rows = db.query("SELECT organ_id FROM sys_garden WHERE garden_id = %s AND del_flag = 0", (gid,))
            rec_oid = int(rows[0]["organ_id"]) if rows and rows[0].get("organ_id") is not None else -1
            if rec_oid != oid:
                raise HTTPException(status_code=403, detail="无权查看其他机构的观察记录统计")
    if scoped.get("gardenId") is not None:
        if int(scoped["gardenId"]) <= 0 or int(record.get("garden_id") or 0) != int(scoped["gardenId"]):
            raise HTTPException(status_code=403, detail="无权查看其他园所的观察记录统计")


def _get_record(record_id: Any) -> dict:
    rows = db.query("SELECT * FROM gcjl_record WHERE record_id = %s AND del_flag = 0", (record_id,))
    return rows[0] if rows else {}


def student_list(query: dict, user: dict | None) -> list[dict]:
    _check_not_parent(user, "家长无权查看班级统计数据")
    record_id = query.get("recordId")
    if record_id is None:
        return []
    record = _get_record(record_id)
    if not record.get("class_id") or not record.get("school_year_id") or not record.get("semester_type"):
        return []
    _check_record_scope(record, user)
    students = db.query(
        "SELECT DISTINCT ss.student_id, ss.student_name, ss.icon, ss.sex, ss.birthday "
        "FROM sys_student_class_time stct "
        "LEFT JOIN sys_student ss ON ss.student_id = stct.student_id "
        "WHERE ss.del_flag = 0 AND stct.class_id = %s AND stct.school_year_id = %s "
        "ORDER BY ss.student_id",
        (record["class_id"], record["school_year_id"]),
    )
    if not students:
        return []
    months = _semester_months(record["semester_type"])
    rows = gcjl_repo.select_student_monthly_stat_rows(record_id)
    by_student: dict[Any, list[dict]] = defaultdict(list)
    for r in rows:
        if r.get("studentId") is not None:
            by_student[r["studentId"]].append(r)
    result = []
    for s in students:
        s_rows = by_student.get(s["student_id"], [])
        by_month: dict[int, list[dict]] = defaultdict(list)
        for r in s_rows:
            if r.get("monthNum") is not None:
                by_month[int(r["monthNum"])].append(r)
        monthly = []
        for m in months:
            m_rows = by_month.get(m, [])
            teachers: dict[str, int] = {}
            for r in m_rows:
                tname = r.get("teacherName") or "未知教师"
                teachers[tname] = teachers.get(tname, 0) + _int(r.get("recordCount"))
            monthly.append({
                "monthNum": m, "monthName": f"{m}月",
                "recordCount": sum(_int(r.get("recordCount")) for r in m_rows),
                "photoCount": sum(_int(r.get("photoCount")) for r in m_rows),
                "videoCount": sum(_int(r.get("videoCount")) for r in m_rows),
                "audioCount": sum(_int(r.get("audioCount")) for r in m_rows),
                "teacherContributions": [{"teacherName": k, "count": v} for k, v in teachers.items()],
            })
        result.append({
            "studentId": s["student_id"], "studentName": s["student_name"],
            "studentIcon": s.get("icon"), "studentSex": s.get("sex"), "studentBirthday": s.get("birthday"),
            "totalRecordCount": sum(_int(r.get("recordCount")) for r in s_rows),
            "photoCount": sum(_int(r.get("photoCount")) for r in s_rows),
            "videoCount": sum(_int(r.get("videoCount")) for r in s_rows),
            "audioCount": sum(_int(r.get("audioCount")) for r in s_rows),
            "monthlyItems": monthly,
        })
    result.sort(key=lambda x: x["studentId"] if x["studentId"] is not None else 10**18)
    return result


def teacher_list(query: dict, user: dict | None) -> list[dict]:
    _check_not_parent(user, "家长无权查看教师发布统计数据")
    record_id = query.get("recordId")
    if record_id is None:
        return []
    record = _get_record(record_id)
    if not record.get("semester_type"):
        return []
    _check_record_scope(record, user)
    months = _semester_months(record["semester_type"])
    rows = gcjl_repo.select_teacher_monthly_stat_rows(record_id)
    if not rows:
        return []
    by_teacher: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        if r.get("teacherId") and str(r["teacherId"]).strip():
            by_teacher[str(r["teacherId"]).strip()].append(r)
    avatar_map = {}
    uids = [int(tid) for tid in by_teacher if str(tid).isdigit()]
    if uids:
        batch = ",".join(["%s"] * len(uids))
        av = db.query(
            f"SELECT stu.user_id, st.icon FROM sys_teacher st "
            f"INNER JOIN sys_teacher_user stu ON stu.teacher_id = st.teacher_id "
            f"WHERE st.del_flag = 0 AND stu.user_id IN ({batch})",
            tuple(uids),
        )
        for r in av:
            if r.get("icon"):
                avatar_map[str(r["user_id"])] = r["icon"]
    result = []
    for tid, t_rows in by_teacher.items():
        by_month: dict[int, list[dict]] = defaultdict(list)
        for r in t_rows:
            if r.get("monthNum") is not None:
                by_month[int(r["monthNum"])].append(r)
        monthly = [{
            "monthNum": m, "monthName": f"{m}月",
            "publishCount": sum(_int(r.get("publishCount")) for r in by_month.get(m, [])),
            "studentPersonCount": sum(_int(r.get("studentPersonCount")) for r in by_month.get(m, [])),
            "photoCount": sum(_int(r.get("photoCount")) for r in by_month.get(m, [])),
            "videoCount": sum(_int(r.get("videoCount")) for r in by_month.get(m, [])),
            "audioCount": sum(_int(r.get("audioCount")) for r in by_month.get(m, [])),
        } for m in months]
        result.append({
            "teacherId": tid,
            "teacherName": next((r.get("teacherName") for r in t_rows if r.get("teacherName")), f"教师_{tid}"),
            "teacherAvatar": avatar_map.get(tid),
            "totalPublishCount": sum(_int(r.get("publishCount")) for r in t_rows),
            "photoCount": sum(_int(r.get("photoCount")) for r in t_rows),
            "videoCount": sum(_int(r.get("videoCount")) for r in t_rows),
            "audioCount": sum(_int(r.get("audioCount")) for r in t_rows),
            "monthlyItems": monthly,
        })
    result.sort(key=lambda x: x["totalPublishCount"], reverse=True)
    return result
