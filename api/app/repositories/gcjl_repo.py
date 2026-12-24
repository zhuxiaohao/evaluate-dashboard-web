# -*- coding: utf-8 -*-
"""观察记录统计仓储：直读预聚合宽表 stats_gcjl_student_monthly / stats_gcjl_teacher_monthly。"""
from __future__ import annotations

from typing import Any

from .. import db


def select_student_monthly_stat_rows(record_id: Any) -> list[dict]:
    """查询指定观察记录下每个学生按月聚合的观察统计明细（读宽表）。"""
    sql = (
        "SELECT "
        "student_id AS studentId, "
        "month_num AS monthNum, "
        "teacher_id AS teacherId, "
        "teacher_name AS teacherName, "
        "record_count AS recordCount, "
        "ai_count AS aiCount, "
        "photo_count AS photoCount, "
        "video_count AS videoCount, "
        "audio_count AS audioCount, "
        "parent_visible_count AS parentVisibleCount "
        "FROM stats_gcjl_student_monthly "
        "WHERE record_id = %s "
        "ORDER BY student_id, month_num"
    )
    return db.query(sql, (record_id,))


def select_teacher_monthly_stat_rows(record_id: Any) -> list[dict]:
    """查询指定观察记录下每个教师按月聚合的发布与媒体统计明细（读宽表）。"""
    sql = (
        "SELECT "
        "teacher_id AS teacherId, "
        "teacher_name AS teacherName, "
        "month_num AS monthNum, "
        "publish_count AS publishCount, "
        "covered_student_count AS coveredStudentCount, "
        "student_person_count AS studentPersonCount, "
        "ai_count AS aiCount, "
        "text_ai_count AS textAiCount, "
        "observation_analysis_ai_count AS observationAnalysisAiCount, "
        "teacher_comment_ai_count AS teacherCommentAiCount, "
        "parent_visible_count AS parentVisibleCount, "
        "photo_count AS photoCount, "
        "video_count AS videoCount, "
        "audio_count AS audioCount "
        "FROM stats_gcjl_teacher_monthly "
        "WHERE record_id = %s "
        "ORDER BY teacher_id, month_num"
    )
    return db.query(sql, (record_id,))
