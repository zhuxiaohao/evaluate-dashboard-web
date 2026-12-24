# -*- coding: utf-8 -*-
"""统一 stats_* 宽表注释为「运营统计-XXX」（纯元数据 ALTER TABLE ... COMMENT，不改动任何数据）。

用法：
  python scripts/update_stats_comments.py           # 仅预览
  python scripts/update_stats_comments.py --apply   # 真实执行
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

TABLE_COMMENTS: list[tuple[str, str]] = [
    ("stats_behavior_module_daily", "运营统计-模块行为日宽表"),
    ("stats_behavior_page_daily", "运营统计-页面行为日宽表"),
    ("stats_class_daily", "运营统计-班级保教日宽表"),
    ("stats_content_daily", "运营统计-通用内容日宽表"),
    ("stats_dq_log", "运营统计-数据质量对账日志"),
    ("stats_gcjl_student_monthly", "运营统计-观察记录幼儿月度宽表"),
    ("stats_gcjl_teacher_monthly", "运营统计-观察记录教师月度宽表"),
    ("stats_job_state", "运营统计-定时任务状态"),
    ("stats_module_semester_snapshot", "运营统计-模块学期覆盖与风格快照"),
    ("stats_organ_period_snapshot", "运营统计-园所周期健康快照"),
    ("stats_parent_engagement_daily", "运营统计-家长参与度日宽表"),
    ("stats_retention_cohort", "运营统计-日留存队列宽表"),
    ("stats_student_semester_stat", "运营统计-幼儿学期保教宽表"),
    ("stats_teacher_module_daily", "运营统计-教师模块日宽表"),
    ("stats_user_hourly_active", "运营统计-小时活跃与登录宽表"),
    ("stats_user_month_active", "运营统计-月度活跃用户宽表"),
]


def main() -> None:
    p = argparse.ArgumentParser(description="统一 stats_* 表注释为 运营统计-XXX")
    p.add_argument("--apply", action="store_true", help="显式执行 ALTER TABLE COMMENT")
    args = p.parse_args()

    from app import db

    for table, comment in TABLE_COMMENTS:
        sql = f"ALTER TABLE `{table}` COMMENT = %s"
        if args.apply:
            db.execute(sql, (comment,), pool="rw")
            print(f"[OK] {table} -> {comment}")
        else:
            print(f"[DRY-RUN] {table} -> {comment}")

    if args.apply:
        rows = db.query(
            "SELECT table_name, table_comment FROM information_schema.tables "
            "WHERE table_schema = DATABASE() AND table_name LIKE 'stats\\_%' "
            "ORDER BY table_name",
            pool="ro",
        )
        print("\n=== 当前数据库实际表注释 ===")
        for r in rows:
            t = r.get("table_name") or r.get("TABLE_NAME")
            c = r.get("table_comment") or r.get("TABLE_COMMENT")
            print(f"  {t:35s} : {c}")


if __name__ == "__main__":
    main()
