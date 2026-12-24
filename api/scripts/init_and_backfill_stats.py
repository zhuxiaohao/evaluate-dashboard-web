# -*- coding: utf-8 -*-
"""evaluate-dashboard 统计宽表一键建表与历史数据安全回填脚本。

安全保障：
  1. 默认 --dry-run，只打印 SQL 与执行计划，不写数据库；必须显式传 --apply 才会执行。
  2. 仅执行 CREATE TABLE IF NOT EXISTS，绝不 DROP / TRUNCATE / RENAME 任何旧表或业务表。
  3. 历史回填按天/按批小事务 + --sleep-ms 限速，避免主库 binlog 与从库延迟飙升。
  4. 全部写入采用 INSERT ... ON DUPLICATE KEY UPDATE，幂等可中断重跑。

示例：
  # 1) 预览（不写库）
  python scripts/init_and_backfill_stats.py --start-date 2025-01-01 --end-date 2026-12-23

  # 2) 仅建表
  python scripts/init_and_backfill_stats.py --apply --only-ddl

  # 3) 建表 + 指定任务历史回填（低峰期限速）
  python scripts/init_and_backfill_stats.py --apply --start-date 2025-09-01 --end-date 2026-12-23 --sleep-ms 200 \
      --tasks month_active,retention,organ_period,hourly_active,behavior_daily,gcjl_monthly
"""
from __future__ import annotations

import argparse
import os
import sys
import time
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Iterable

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

# ---------------------------------------------------------------------------
# 规范宽表 DDL（统一 stats_* 前缀，utf8mb4，主键非空，注释风格统一）
# ---------------------------------------------------------------------------
TABLE_DDLS: list[tuple[str, str]] = [
    ("stats_job_state", """
CREATE TABLE IF NOT EXISTS stats_job_state (
  job_name          VARCHAR(64)   NOT NULL COMMENT '任务标识',
  status            VARCHAR(16)   NOT NULL DEFAULT 'SUCCESS' COMMENT '最近状态(SUCCESS/FAIL/RUNNING)',
  duration_ms       BIGINT        NOT NULL DEFAULT 0 COMMENT '最近耗时(毫秒)',
  last_success_time DATETIME      DEFAULT NULL COMMENT '最近成功时间',
  message           VARCHAR(1000) DEFAULT NULL COMMENT '摘要或错误信息',
  updated_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (job_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-定时任务状态';
"""),
    ("stats_dq_log", """
CREATE TABLE IF NOT EXISTS stats_dq_log (
  id          BIGINT       NOT NULL AUTO_INCREMENT COMMENT '主键',
  check_date  DATE         NOT NULL COMMENT '对账日期',
  check_name  VARCHAR(100) NOT NULL COMMENT '对账指标名',
  wide_value  BIGINT       NOT NULL DEFAULT 0 COMMENT '宽表值',
  live_value  BIGINT       NOT NULL DEFAULT 0 COMMENT '源表实时值',
  diff_value  BIGINT       NOT NULL DEFAULT 0 COMMENT '差值(宽表-源表)',
  ok          TINYINT(1)   NOT NULL DEFAULT 1 COMMENT '是否通过(1是0否)',
  checked_at  DATETIME     DEFAULT NULL COMMENT '检查时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_stats_dq_date_name (check_date, check_name),
  KEY idx_stats_dq_ok (ok, check_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-数据质量对账日志';
"""),
    ("stats_parent_engagement_daily", """
CREATE TABLE IF NOT EXISTS stats_parent_engagement_daily (
  id                          BIGINT    NOT NULL AUTO_INCREMENT COMMENT '主键',
  stat_date                   DATE      NOT NULL COMMENT '统计日期',
  organ_id                    BIGINT    NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id                   BIGINT    NOT NULL DEFAULT 0 COMMENT '园所ID',
  parent_visible_record_count INT       NOT NULL DEFAULT 0 COMMENT '家长可见记录数',
  published_page_count        INT       NOT NULL DEFAULT 0 COMMENT '已发布档案页数',
  home_share_count            INT       NOT NULL DEFAULT 0 COMMENT '家园分享次数',
  content_view_count          INT       NOT NULL DEFAULT 0 COMMENT '家长内容浏览次数',
  update_time                 TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (id),
  UNIQUE KEY uk_stats_ped_day (stat_date, organ_id, garden_id),
  KEY idx_stats_ped_date (stat_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-家长参与度日宽表';
"""),
    ("stats_user_month_active", """
CREATE TABLE IF NOT EXISTS stats_user_month_active (
  stat_month   CHAR(7)     NOT NULL COMMENT '统计月份(YYYY-MM)',
  organ_id     BIGINT      NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id    BIGINT      NOT NULL DEFAULT 0 COMMENT '园所ID',
  role_type    VARCHAR(20) NOT NULL DEFAULT 'ALL' COMMENT '角色(TEACHER/PARENT/ALL)',
  active_users BIGINT      NOT NULL DEFAULT 0 COMMENT '月活去重用户数',
  update_time  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (stat_month, organ_id, garden_id, role_type),
  KEY idx_stats_uma_month (stat_month, role_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-月度活跃用户宽表';
"""),
    ("stats_retention_cohort", """
CREATE TABLE IF NOT EXISTS stats_retention_cohort (
  cohort_date  DATE        NOT NULL COMMENT '基准日',
  organ_id     BIGINT      NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id    BIGINT      NOT NULL DEFAULT 0 COMMENT '园所ID',
  role_type    VARCHAR(20) NOT NULL DEFAULT 'ALL' COMMENT '角色(TEACHER/PARENT/ALL)',
  base_users   BIGINT      NOT NULL DEFAULT 0 COMMENT '基准日活跃用户数',
  retained_1d  BIGINT      NOT NULL DEFAULT 0 COMMENT '次日留存用户数',
  retained_7d  BIGINT      NOT NULL DEFAULT 0 COMMENT '7日留存用户数',
  retained_30d BIGINT      NOT NULL DEFAULT 0 COMMENT '30日留存用户数',
  update_time  TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (cohort_date, organ_id, garden_id, role_type),
  KEY idx_stats_rc_date (cohort_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-日留存队列宽表';
"""),
    ("stats_user_hourly_active", """
CREATE TABLE IF NOT EXISTS stats_user_hourly_active (
  stat_date       DATE        NOT NULL COMMENT '统计日期',
  stat_hour       TINYINT     NOT NULL COMMENT '小时(0-23)',
  organ_id        BIGINT      NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id       BIGINT      NOT NULL DEFAULT 0 COMMENT '园所ID',
  role_type       VARCHAR(20) NOT NULL DEFAULT 'ALL' COMMENT '角色(TEACHER/PARENT/ALL)',
  login_users     BIGINT      NOT NULL DEFAULT 0 COMMENT '登录去重人数',
  login_count     BIGINT      NOT NULL DEFAULT 0 COMMENT '登录次数',
  behavior_users  BIGINT      NOT NULL DEFAULT 0 COMMENT '行为去重人数',
  behavior_count  BIGINT      NOT NULL DEFAULT 0 COMMENT '行为次数',
  update_time     TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (stat_date, stat_hour, organ_id, garden_id, role_type),
  KEY idx_stats_uha_date (stat_date, stat_hour)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-小时活跃与登录宽表';
"""),
    ("stats_behavior_module_daily", """
CREATE TABLE IF NOT EXISTS stats_behavior_module_daily (
  stat_date        DATE         NOT NULL COMMENT '统计日期',
  organ_id         BIGINT       NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id        BIGINT       NOT NULL DEFAULT 0 COMMENT '园所ID',
  app_code         INT          NOT NULL DEFAULT 0 COMMENT '应用编码',
  biz_type         VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '业务类型',
  event_count      BIGINT       NOT NULL DEFAULT 0 COMMENT '事件次数',
  uv               BIGINT       NOT NULL DEFAULT 0 COMMENT '去重用户数',
  duration_seconds BIGINT       NOT NULL DEFAULT 0 COMMENT '停留总时长(秒)',
  update_time      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (stat_date, organ_id, garden_id, app_code, biz_type),
  KEY idx_stats_bmd_app (app_code, stat_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-模块行为日宽表';
"""),
    ("stats_behavior_page_daily", """
CREATE TABLE IF NOT EXISTS stats_behavior_page_daily (
  stat_date        DATE         NOT NULL COMMENT '统计日期',
  organ_id         BIGINT       NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id        BIGINT       NOT NULL DEFAULT 0 COMMENT '园所ID',
  app_code         INT          NOT NULL DEFAULT 0 COMMENT '应用编码',
  page_path        VARCHAR(128) NOT NULL DEFAULT '' COMMENT '页面路径或标识',
  view_count       BIGINT       NOT NULL DEFAULT 0 COMMENT '浏览次数',
  uv               BIGINT       NOT NULL DEFAULT 0 COMMENT '去重用户数',
  duration_seconds BIGINT       NOT NULL DEFAULT 0 COMMENT '停留总时长(秒)',
  update_time      TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (stat_date, organ_id, garden_id, app_code, page_path),
  KEY idx_stats_bpd_date (stat_date, app_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-页面行为日宽表';
"""),
    ("stats_content_daily", """
CREATE TABLE IF NOT EXISTS stats_content_daily (
  stat_date          DATE        NOT NULL COMMENT '统计日期',
  organ_id           BIGINT      NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id          BIGINT      NOT NULL DEFAULT 0 COMMENT '园所ID',
  app_code           INT         NOT NULL DEFAULT 0 COMMENT '应用编码',
  biz_type           VARCHAR(32) NOT NULL DEFAULT '' COMMENT 'COURSE/THEME/ACTIVITY/COURSEWARE',
  biz_id             BIGINT      NOT NULL DEFAULT 0 COMMENT '业务对象ID',
  view_count         BIGINT      NOT NULL DEFAULT 0 COMMENT '浏览次数',
  uv                 BIGINT      NOT NULL DEFAULT 0 COMMENT '去重用户数',
  courseware_count   BIGINT      NOT NULL DEFAULT 0 COMMENT '课件数',
  valid_duration_cnt BIGINT      NOT NULL DEFAULT 0 COMMENT '有效时长样本数',
  duration_seconds   BIGINT      NOT NULL DEFAULT 0 COMMENT '总时长(秒)',
  update_time        TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (stat_date, organ_id, garden_id, app_code, biz_type, biz_id),
  KEY idx_stats_cd_query (app_code, stat_date, biz_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-通用内容日宽表';
"""),
    ("stats_teacher_module_daily", """
CREATE TABLE IF NOT EXISTS stats_teacher_module_daily (
  stat_date        DATE      NOT NULL COMMENT '统计日期',
  organ_id         BIGINT    NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id        BIGINT    NOT NULL DEFAULT 0 COMMENT '园所ID',
  teacher_id       BIGINT    NOT NULL COMMENT '教师ID',
  app_code         INT       NOT NULL DEFAULT 0 COMMENT '应用编码',
  view_count       BIGINT    NOT NULL DEFAULT 0 COMMENT '浏览次数',
  action_count     BIGINT    NOT NULL DEFAULT 0 COMMENT '操作次数',
  duration_seconds BIGINT    NOT NULL DEFAULT 0 COMMENT '停留总时长(秒)',
  update_time      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (stat_date, organ_id, garden_id, teacher_id, app_code),
  KEY idx_stats_tmd_teacher (teacher_id, stat_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-教师模块日宽表';
"""),
    ("stats_module_semester_snapshot", """
CREATE TABLE IF NOT EXISTS stats_module_semester_snapshot (
  school_year_id INT         NOT NULL COMMENT '学年ID',
  semester_type  TINYINT     NOT NULL DEFAULT 1 COMMENT '学期(1上/2下)',
  module         VARCHAR(16) NOT NULL COMMENT '模块(TYSG/GCJL/JNC)',
  organ_id       BIGINT      NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id      BIGINT      NOT NULL DEFAULT 0 COMMENT '园所ID',
  class_id       BIGINT      NOT NULL DEFAULT 0 COMMENT '班级ID(0表示园所汇总)',
  style_id       BIGINT      NOT NULL DEFAULT 0 COMMENT '风格ID(0表示不区分风格)',
  record_count   BIGINT      NOT NULL DEFAULT 0 COMMENT '记录数',
  student_count  BIGINT      NOT NULL DEFAULT 0 COMMENT '涉及幼儿数',
  active_garden  TINYINT(1)  NOT NULL DEFAULT 0 COMMENT '是否活跃园所',
  update_time    TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (school_year_id, semester_type, module, organ_id, garden_id, class_id, style_id),
  KEY idx_stats_mss_scope (module, school_year_id, semester_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-模块学期覆盖与风格快照';
"""),
    ("stats_organ_period_snapshot", """
CREATE TABLE IF NOT EXISTS stats_organ_period_snapshot (
  snapshot_date DATE        NOT NULL COMMENT '快照日期',
  period_key    VARCHAR(16) NOT NULL COMMENT '周期(7D/30D/90D)',
  organ_id      BIGINT      NOT NULL COMMENT '机构ID',
  garden_id     BIGINT      NOT NULL DEFAULT 0 COMMENT '园所ID',
  health_score  INT         NOT NULL DEFAULT 0 COMMENT '健康分',
  health_tier   CHAR(1)     NOT NULL DEFAULT 'D' COMMENT '健康分档(A/B/C/D)',
  login_count   BIGINT      NOT NULL DEFAULT 0 COMMENT '周期登录次数',
  prod_total    BIGINT      NOT NULL DEFAULT 0 COMMENT '周期内容产出总数',
  update_time   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (snapshot_date, period_key, organ_id, garden_id),
  KEY idx_stats_ops_period (period_key, snapshot_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-园所周期健康快照';
"""),
    ("stats_class_daily", """
CREATE TABLE IF NOT EXISTS stats_class_daily (
  stat_date    DATE      NOT NULL COMMENT '统计日期',
  organ_id     BIGINT    NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id    BIGINT    NOT NULL DEFAULT 0 COMMENT '园所ID',
  class_id     BIGINT    NOT NULL COMMENT '班级ID',
  app_code     INT       NOT NULL DEFAULT 0 COMMENT '应用编码',
  record_count BIGINT    NOT NULL DEFAULT 0 COMMENT '记录数',
  student_cnt  BIGINT    NOT NULL DEFAULT 0 COMMENT '涉及幼儿数',
  update_time  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (stat_date, organ_id, garden_id, class_id, app_code),
  KEY idx_stats_cld_date (stat_date, app_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-班级保教日宽表';
"""),
    ("stats_student_semester_stat", """
CREATE TABLE IF NOT EXISTS stats_student_semester_stat (
  school_year_id INT       NOT NULL COMMENT '学年ID',
  semester_type  TINYINT   NOT NULL DEFAULT 1 COMMENT '学期(1上/2下)',
  organ_id       BIGINT    NOT NULL DEFAULT 0 COMMENT '机构ID',
  garden_id      BIGINT    NOT NULL DEFAULT 0 COMMENT '园所ID',
  class_id       BIGINT    NOT NULL DEFAULT 0 COMMENT '班级ID',
  student_id     BIGINT    NOT NULL COMMENT '幼儿ID',
  tysg_count     BIGINT    NOT NULL DEFAULT 0 COMMENT '童影拾光条数',
  gcjl_count     BIGINT    NOT NULL DEFAULT 0 COMMENT '观察记录条数',
  jnc_pages      BIGINT    NOT NULL DEFAULT 0 COMMENT '成长档案页数',
  update_time    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (school_year_id, semester_type, organ_id, garden_id, class_id, student_id),
  KEY idx_stats_sss_student (student_id, school_year_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-幼儿学期保教宽表';
"""),
    ("stats_gcjl_student_monthly", """
CREATE TABLE IF NOT EXISTS stats_gcjl_student_monthly (
  record_id            BIGINT       NOT NULL COMMENT '观察记录主表ID',
  student_id           BIGINT       NOT NULL COMMENT '幼儿ID',
  month_num            TINYINT      NOT NULL COMMENT '月份(1-12)',
  teacher_id           VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '教师ID(create_by)',
  teacher_name         VARCHAR(64)  NOT NULL DEFAULT '' COMMENT '教师姓名',
  record_count         INT          NOT NULL DEFAULT 0 COMMENT '观察记录数',
  ai_count             INT          NOT NULL DEFAULT 0 COMMENT 'AI辅助记录数',
  photo_count          INT          NOT NULL DEFAULT 0 COMMENT '照片数',
  video_count          INT          NOT NULL DEFAULT 0 COMMENT '视频数',
  audio_count          INT          NOT NULL DEFAULT 0 COMMENT '音频数',
  parent_visible_count INT          NOT NULL DEFAULT 0 COMMENT '家长可见记录数',
  update_time          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (record_id, student_id, month_num, teacher_id),
  KEY idx_stats_gsm_student (student_id, month_num)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-观察记录幼儿月度宽表';
"""),
    ("stats_gcjl_teacher_monthly", """
CREATE TABLE IF NOT EXISTS stats_gcjl_teacher_monthly (
  record_id                     BIGINT      NOT NULL COMMENT '观察记录主表ID',
  teacher_id                    VARCHAR(64) NOT NULL DEFAULT '' COMMENT '教师ID(create_by)',
  teacher_name                  VARCHAR(64) NOT NULL DEFAULT '' COMMENT '教师姓名',
  month_num                     TINYINT     NOT NULL COMMENT '月份(1-12)',
  publish_count                 INT         NOT NULL DEFAULT 0 COMMENT '发布记录数',
  covered_student_count         INT         NOT NULL DEFAULT 0 COMMENT '覆盖幼儿数',
  student_person_count          INT         NOT NULL DEFAULT 0 COMMENT '涉及幼儿人次',
  ai_count                      INT         NOT NULL DEFAULT 0 COMMENT 'AI辅助记录数',
  text_ai_count                 INT         NOT NULL DEFAULT 0 COMMENT '文本AI记录数',
  observation_analysis_ai_count INT         NOT NULL DEFAULT 0 COMMENT '观察分析AI记录数',
  teacher_comment_ai_count      INT         NOT NULL DEFAULT 0 COMMENT '教师点评AI记录数',
  parent_visible_count          INT         NOT NULL DEFAULT 0 COMMENT '家长可见记录数',
  photo_count                   INT         NOT NULL DEFAULT 0 COMMENT '照片数',
  video_count                   INT         NOT NULL DEFAULT 0 COMMENT '视频数',
  audio_count                   INT         NOT NULL DEFAULT 0 COMMENT '音频数',
  update_time                   TIMESTAMP   NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (record_id, teacher_id, month_num),
  KEY idx_stats_gtm_teacher (teacher_id, month_num)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-观察记录教师月度宽表';
"""),
]

_MEDIA_PHOTO_EXPR = (
    "COALESCE((LENGTH(REPLACE(grd.edit_data, ' ', '')) "
    "- LENGTH(REPLACE(REPLACE(grd.edit_data, ' ', ''), '\"mediaType\":1', ''))) "
    "/ LENGTH('\"mediaType\":1'), 0)"
)
_MEDIA_VIDEO_EXPR = (
    "COALESCE((LENGTH(REPLACE(grd.edit_data, ' ', '')) "
    "- LENGTH(REPLACE(REPLACE(grd.edit_data, ' ', ''), '\"mediaType\":2', ''))) "
    "/ LENGTH('\"mediaType\":2'), 0)"
)
_MEDIA_AUDIO_EXPR = (
    "COALESCE((LENGTH(REPLACE(grd.edit_data, ' ', '')) "
    "- LENGTH(REPLACE(REPLACE(grd.edit_data, ' ', ''), '\"mediaType\":3', ''))) "
    "/ LENGTH('\"mediaType\":3'), 0) "
    "+ CASE WHEN REPLACE(REPLACE(COALESCE(grd.edit_data, ''), ' ', ''), '\"audioPath\":\"\"', '') "
    "LIKE '%%\"audioPath\":\"_%%' THEN 1 ELSE 0 END"
)


def _iter_dates(start: date, end: date) -> Iterable[date]:
    cur = start
    while cur <= end:
        yield cur
        cur += timedelta(days=1)


def _sleep(sleep_ms: int) -> None:
    if sleep_ms > 0:
        time.sleep(sleep_ms / 1000.0)


def _table_exists(db, name: str) -> bool:
    rows = db.query(
        "SELECT 1 FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name = %s LIMIT 1",
        (name,),
        pool="rw",
    )
    return bool(rows)


def _pick_table(db, preferred: str, legacy: str) -> str:
    return preferred if _table_exists(db, preferred) else legacy


def apply_ddl(db, apply: bool) -> None:
    print(f"[DDL] 共 {len(TABLE_DDLS)} 张规范宽表")
    for name, ddl in TABLE_DDLS:
        if apply:
            db.execute(ddl, pool="rw")
            print(f"  [OK] {name}")
        else:
            print(f"  [DRY-RUN] CREATE TABLE IF NOT EXISTS {name}")


def _month_bounds(d: date) -> tuple[date, date]:
    first = date(d.year, d.month, 1)
    nxt_first = date(d.year + (1 if d.month == 12 else 0), 1 if d.month == 12 else d.month + 1, 1)
    return first, nxt_first - timedelta(days=1)


def backfill_month_active(db, start: date, end: date, apply: bool, sleep_ms: int) -> None:
    """对齐完整自然月起止日重算整月 MAU，并同时写入明细角色与 'ALL' 汇总行，防止单日覆写整月。"""
    src = _pick_table(db, "stats_user_daily_active", "sys_user_daily_active")
    month_start, _ = _month_bounds(start)
    _, month_end = _month_bounds(end)
    sql_role = (
        "INSERT INTO stats_user_month_active (stat_month, organ_id, garden_id, role_type, active_users) "
        "SELECT DATE_FORMAT(active_date, '%%Y-%%m'), COALESCE(organ_id, 0), COALESCE(garden_id, 0), "
        "COALESCE(NULLIF(role_type, ''), 'UNKNOWN'), COUNT(DISTINCT user_id) "
        f"FROM {src} "
        "WHERE active_date >= %s AND active_date <= %s "
        "GROUP BY DATE_FORMAT(active_date, '%%Y-%%m'), COALESCE(organ_id, 0), COALESCE(garden_id, 0), "
        "COALESCE(NULLIF(role_type, ''), 'UNKNOWN') "
        "ON DUPLICATE KEY UPDATE active_users = VALUES(active_users)"
    )
    sql_all = (
        "INSERT INTO stats_user_month_active (stat_month, organ_id, garden_id, role_type, active_users) "
        "SELECT DATE_FORMAT(active_date, '%%Y-%%m'), COALESCE(organ_id, 0), COALESCE(garden_id, 0), "
        "'ALL', COUNT(DISTINCT user_id) "
        f"FROM {src} "
        "WHERE active_date >= %s AND active_date <= %s "
        "GROUP BY DATE_FORMAT(active_date, '%%Y-%%m'), COALESCE(organ_id, 0), COALESCE(garden_id, 0) "
        "ON DUPLICATE KEY UPDATE active_users = VALUES(active_users)"
    )
    print(f"[month_active] 源表={src}, 自然月范围={month_start}..{month_end}")
    if apply:
        a1 = db.execute(sql_role, (month_start.isoformat(), month_end.isoformat()), pool="rw")
        a2 = db.execute(sql_all, (month_start.isoformat(), month_end.isoformat()), pool="rw")
        print(f"  [OK] 写入/更新 role={a1} 行, all={a2} 行")
        _sleep(sleep_ms)
    else:
        print(f"  [DRY-RUN] {sql_all}")


def backfill_retention(db, start: date, end: date, apply: bool, sleep_ms: int) -> None:
    """按队列基准日回填明细角色与 'ALL' 汇总行的次日/7日/30日留存。"""
    src = _pick_table(db, "stats_user_daily_active", "sys_user_daily_active")
    sql_role = (
        "INSERT INTO stats_retention_cohort "
        "(cohort_date, organ_id, garden_id, role_type, base_users, retained_1d, retained_7d, retained_30d) "
        "SELECT b.active_date, COALESCE(b.organ_id, 0), COALESCE(b.garden_id, 0), "
        "COALESCE(NULLIF(b.role_type, ''), 'UNKNOWN'), "
        "COUNT(DISTINCT b.user_id), "
        "COUNT(DISTINCT CASE WHEN DATEDIFF(r.active_date, b.active_date) = 1 THEN b.user_id END), "
        "COUNT(DISTINCT CASE WHEN DATEDIFF(r.active_date, b.active_date) = 7 THEN b.user_id END), "
        "COUNT(DISTINCT CASE WHEN DATEDIFF(r.active_date, b.active_date) = 30 THEN b.user_id END) "
        f"FROM {src} b "
        f"LEFT JOIN {src} r ON r.user_id = b.user_id "
        "AND r.active_date > b.active_date AND r.active_date <= DATE_ADD(b.active_date, INTERVAL 30 DAY) "
        "WHERE b.active_date = %s "
        "GROUP BY b.active_date, COALESCE(b.organ_id, 0), COALESCE(b.garden_id, 0), "
        "COALESCE(NULLIF(b.role_type, ''), 'UNKNOWN') "
        "ON DUPLICATE KEY UPDATE base_users=VALUES(base_users), retained_1d=VALUES(retained_1d), "
        "retained_7d=VALUES(retained_7d), retained_30d=VALUES(retained_30d)"
    )
    sql_all = (
        "INSERT INTO stats_retention_cohort "
        "(cohort_date, organ_id, garden_id, role_type, base_users, retained_1d, retained_7d, retained_30d) "
        "SELECT b.active_date, COALESCE(b.organ_id, 0), COALESCE(b.garden_id, 0), 'ALL', "
        "COUNT(DISTINCT b.user_id), "
        "COUNT(DISTINCT CASE WHEN DATEDIFF(r.active_date, b.active_date) = 1 THEN b.user_id END), "
        "COUNT(DISTINCT CASE WHEN DATEDIFF(r.active_date, b.active_date) = 7 THEN b.user_id END), "
        "COUNT(DISTINCT CASE WHEN DATEDIFF(r.active_date, b.active_date) = 30 THEN b.user_id END) "
        f"FROM {src} b "
        f"LEFT JOIN {src} r ON r.user_id = b.user_id "
        "AND r.active_date > b.active_date AND r.active_date <= DATE_ADD(b.active_date, INTERVAL 30 DAY) "
        "WHERE b.active_date = %s "
        "GROUP BY b.active_date, COALESCE(b.organ_id, 0), COALESCE(b.garden_id, 0) "
        "ON DUPLICATE KEY UPDATE base_users=VALUES(base_users), retained_1d=VALUES(retained_1d), "
        "retained_7d=VALUES(retained_7d), retained_30d=VALUES(retained_30d)"
    )
    print(f"[retention] 源表={src}, 逐日范围={start}..{end}")
    if not apply:
        print(f"  [DRY-RUN] 逐日执行 {sql_all}")
        return
    total = 0
    for d in _iter_dates(start, end):
        ds = d.isoformat()
        total += db.execute(sql_role, (ds,), pool="rw")
        total += db.execute(sql_all, (ds,), pool="rw")
        _sleep(sleep_ms)
    print(f"  [OK] 共写入/更新 {total} 行")


def backfill_organ_period(db, end: date, apply: bool, sleep_ms: int) -> None:
    src = _pick_table(db, "stats_organ_module_daily", "sys_organ_module_daily_stat")
    sql = (
        "INSERT INTO stats_organ_period_snapshot "
        "(snapshot_date, period_key, organ_id, garden_id, health_score, health_tier, login_count, prod_total) "
        "SELECT %s, %s, COALESCE(organ_id, 0), COALESCE(garden_id, 0), 0, 'D', "
        "COALESCE(SUM(CASE WHEN app_code = 0 THEN login_count ELSE 0 END), 0), "
        "COALESCE(SUM(CASE WHEN app_code IN (10005,10012,10003,10010) THEN record_count ELSE 0 END), 0) "
        f"FROM {src} "
        "WHERE stat_date > DATE_SUB(%s, INTERVAL %s DAY) AND stat_date <= %s "
        "GROUP BY COALESCE(organ_id, 0), COALESCE(garden_id, 0) "
        "ON DUPLICATE KEY UPDATE login_count=VALUES(login_count), prod_total=VALUES(prod_total)"
    )
    print(f"[organ_period] 源表={src}, snapshot_date={end}, 周期=7D/30D/90D")
    for label, days in (("7D", 7), ("30D", 30), ("90D", 90)):
        if apply:
            affected = db.execute(sql, (end.isoformat(), label, end.isoformat(), days, end.isoformat()), pool="rw")
            print(f"  [OK] {label}: {affected} 行")
            _sleep(sleep_ms)
        else:
            print(f"  [DRY-RUN] {label} (近 {days} 天)")


def backfill_hourly_active(db, start: date, end: date, apply: bool, sleep_ms: int) -> None:
    sql_bh = (
        "INSERT INTO stats_user_hourly_active "
        "(stat_date, stat_hour, organ_id, garden_id, role_type, behavior_users, behavior_count) "
        "SELECT DATE(create_time), HOUR(create_time), COALESCE(organ_id, 0), COALESCE(garden_id, 0), 'ALL', "
        "COUNT(DISTINCT user_id), COUNT(*) "
        "FROM sys_user_behavior_log "
        "WHERE create_time >= %s AND create_time < DATE_ADD(%s, INTERVAL 1 DAY) "
        "GROUP BY DATE(create_time), HOUR(create_time), COALESCE(organ_id, 0), COALESCE(garden_id, 0) "
        "ON DUPLICATE KEY UPDATE behavior_users=VALUES(behavior_users), behavior_count=VALUES(behavior_count)"
    )
    print(f"[hourly_active] 源表=sys_user_behavior_log, 逐日范围={start}..{end}")
    if not apply:
        print(f"  [DRY-RUN] {sql_bh}")
        return
    total = 0
    for d in _iter_dates(start, end):
        ds = d.isoformat()
        total += db.execute(sql_bh, (ds, ds), pool="rw")
        _sleep(sleep_ms)
    print(f"  [OK] 共写入/更新 {total} 行")


def backfill_behavior_daily(db, start: date, end: date, apply: bool, sleep_ms: int) -> None:
    sql_mod = (
        "INSERT INTO stats_behavior_module_daily "
        "(stat_date, organ_id, garden_id, app_code, biz_type, event_count, uv, duration_seconds) "
        "SELECT DATE(create_time), COALESCE(organ_id, 0), COALESCE(garden_id, 0), COALESCE(app_code, 0), "
        "COALESCE(biz_type, ''), COUNT(*), COUNT(DISTINCT user_id), COALESCE(SUM(COALESCE(duration_seconds, 0)), 0) "
        "FROM sys_user_behavior_log "
        "WHERE create_time >= %s AND create_time < DATE_ADD(%s, INTERVAL 1 DAY) "
        "GROUP BY DATE(create_time), COALESCE(organ_id, 0), COALESCE(garden_id, 0), "
        "COALESCE(app_code, 0), COALESCE(biz_type, '') "
        "ON DUPLICATE KEY UPDATE event_count=VALUES(event_count), uv=VALUES(uv), "
        "duration_seconds=VALUES(duration_seconds)"
    )
    sql_page = (
        "INSERT INTO stats_behavior_page_daily "
        "(stat_date, organ_id, garden_id, app_code, page_path, view_count, uv, duration_seconds) "
        "SELECT DATE(create_time), COALESCE(organ_id, 0), COALESCE(garden_id, 0), COALESCE(app_code, 0), "
        "LEFT(COALESCE(biz_name, biz_type, ''), 128), COUNT(*), COUNT(DISTINCT user_id), "
        "COALESCE(SUM(COALESCE(duration_seconds, 0)), 0) "
        "FROM sys_user_behavior_log "
        "WHERE create_time >= %s AND create_time < DATE_ADD(%s, INTERVAL 1 DAY) "
        "GROUP BY DATE(create_time), COALESCE(organ_id, 0), COALESCE(garden_id, 0), "
        "COALESCE(app_code, 0), LEFT(COALESCE(biz_name, biz_type, ''), 128) "
        "ON DUPLICATE KEY UPDATE view_count=VALUES(view_count), uv=VALUES(uv), "
        "duration_seconds=VALUES(duration_seconds)"
    )
    print(f"[behavior_daily] 源表=sys_user_behavior_log, 逐日范围={start}..{end}")
    if not apply:
        print("  [DRY-RUN] 写入 stats_behavior_module_daily & stats_behavior_page_daily")
        return
    m_total = p_total = 0
    for d in _iter_dates(start, end):
        ds = d.isoformat()
        m_total += db.execute(sql_mod, (ds, ds), pool="rw")
        p_total += db.execute(sql_page, (ds, ds), pool="rw")
        _sleep(sleep_ms)
    print(f"  [OK] module={m_total} 行, page={p_total} 行")


def backfill_gcjl_monthly(db, apply: bool, sleep_ms: int, batch_size: int = 200) -> None:
    sql_stu = (
        "INSERT INTO stats_gcjl_student_monthly "
        "(record_id, student_id, month_num, teacher_id, teacher_name, "
        "record_count, ai_count, photo_count, video_count, audio_count, parent_visible_count) "
        "SELECT grd.record_id, grs.student_id, MONTH(grd.release_time), "
        "COALESCE(grd.create_by, ''), COALESCE(grd.create_by_name, ''), "
        "COUNT(DISTINCT grd.record_detail_id), "
        "COUNT(DISTINCT CASE WHEN (grd.text_ai_status = 2 OR grd.teacher_support_strategy_ai_status = 2 "
        "OR grd.parent_support_strategy_ai_status = 2) THEN grd.record_detail_id END), "
        f"SUM({_MEDIA_PHOTO_EXPR}), SUM({_MEDIA_VIDEO_EXPR}), SUM({_MEDIA_AUDIO_EXPR}), "
        "COUNT(DISTINCT CASE WHEN (gr.parent_visible = 1 OR gr.parent_visible IS NULL) THEN grd.record_detail_id END) "
        "FROM (SELECT DISTINCT record_detail_id, student_id FROM gcjl_record_student) grs "
        "INNER JOIN gcjl_record_detail grd ON grd.record_detail_id = grs.record_detail_id AND grd.del_flag = 0 "
        "INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0 "
        "WHERE grd.record_id BETWEEN %s AND %s AND grd.release_time IS NOT NULL "
        "GROUP BY grd.record_id, grs.student_id, MONTH(grd.release_time), COALESCE(grd.create_by, ''), COALESCE(grd.create_by_name, '') "
        "ON DUPLICATE KEY UPDATE teacher_name=VALUES(teacher_name), record_count=VALUES(record_count), "
        "ai_count=VALUES(ai_count), photo_count=VALUES(photo_count), video_count=VALUES(video_count), "
        "audio_count=VALUES(audio_count), parent_visible_count=VALUES(parent_visible_count)"
    )
    sql_tea = (
        "INSERT INTO stats_gcjl_teacher_monthly "
        "(record_id, teacher_id, teacher_name, month_num, publish_count, covered_student_count, "
        "student_person_count, ai_count, text_ai_count, observation_analysis_ai_count, "
        "teacher_comment_ai_count, parent_visible_count, photo_count, video_count, audio_count) "
        "SELECT stat.record_id, stat.teacher_id, stat.teacher_name, stat.month_num, "
        "stat.publish_count, stat.covered_student_count, stat.student_person_count, "
        "stat.ai_count, stat.text_ai_count, stat.obs_ai_count, stat.comment_ai_count, "
        "stat.parent_visible_count, COALESCE(media.photo_count, 0), COALESCE(media.video_count, 0), COALESCE(media.audio_count, 0) "
        "FROM ( "
        "  SELECT grd.record_id, COALESCE(grd.create_by, '') AS teacher_id, COALESCE(grd.create_by_name, '') AS teacher_name, "
        "  MONTH(grd.release_time) AS month_num, COUNT(DISTINCT grd.record_detail_id) AS publish_count, "
        "  COUNT(DISTINCT grs.student_id) AS covered_student_count, COUNT(grs.student_id) AS student_person_count, "
        "  COUNT(DISTINCT CASE WHEN (grd.text_ai_status = 2 OR grd.teacher_support_strategy_ai_status = 2 "
        "    OR grd.parent_support_strategy_ai_status = 2) THEN grd.record_detail_id END) AS ai_count, "
        "  COUNT(DISTINCT CASE WHEN grd.text_ai_status = 2 THEN grd.record_detail_id END) AS text_ai_count, "
        "  COUNT(DISTINCT CASE WHEN grd.teacher_support_strategy_ai_status = 2 THEN grd.record_detail_id END) AS obs_ai_count, "
        "  COUNT(DISTINCT CASE WHEN grd.parent_support_strategy_ai_status = 2 THEN grd.record_detail_id END) AS comment_ai_count, "
        "  COUNT(DISTINCT CASE WHEN (gr.parent_visible = 1 OR gr.parent_visible IS NULL) THEN grd.record_detail_id END) AS parent_visible_count "
        "  FROM gcjl_record_detail grd "
        "  INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0 "
        "  LEFT JOIN (SELECT DISTINCT record_detail_id, student_id FROM gcjl_record_student) grs ON grs.record_detail_id = grd.record_detail_id "
        "  WHERE grd.del_flag = 0 AND grd.record_id BETWEEN %s AND %s AND grd.release_time IS NOT NULL "
        "  GROUP BY grd.record_id, COALESCE(grd.create_by, ''), COALESCE(grd.create_by_name, ''), MONTH(grd.release_time) "
        ") stat LEFT JOIN ( "
        "  SELECT grd.record_id, COALESCE(grd.create_by, '') AS teacher_id, MONTH(grd.release_time) AS month_num, "
        f"  SUM({_MEDIA_PHOTO_EXPR}) AS photo_count, SUM({_MEDIA_VIDEO_EXPR}) AS video_count, SUM({_MEDIA_AUDIO_EXPR}) AS audio_count "
        "  FROM gcjl_record_detail grd "
        "  INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0 "
        "  WHERE grd.del_flag = 0 AND grd.record_id BETWEEN %s AND %s AND grd.release_time IS NOT NULL "
        "  GROUP BY grd.record_id, COALESCE(grd.create_by, ''), MONTH(grd.release_time) "
        ") media ON media.record_id = stat.record_id AND media.teacher_id = stat.teacher_id AND media.month_num = stat.month_num "
        "ON DUPLICATE KEY UPDATE teacher_name=VALUES(teacher_name), publish_count=VALUES(publish_count), "
        "covered_student_count=VALUES(covered_student_count), student_person_count=VALUES(student_person_count), "
        "ai_count=VALUES(ai_count), text_ai_count=VALUES(text_ai_count), "
        "observation_analysis_ai_count=VALUES(observation_analysis_ai_count), "
        "teacher_comment_ai_count=VALUES(teacher_comment_ai_count), parent_visible_count=VALUES(parent_visible_count), "
        "photo_count=VALUES(photo_count), video_count=VALUES(video_count), audio_count=VALUES(audio_count)"
    )
    print(f"[gcjl_monthly] 按 record_id 批大小={batch_size} 回填幼儿/教师月度宽表")
    if not apply:
        print("  [DRY-RUN] 写入 stats_gcjl_student_monthly & stats_gcjl_teacher_monthly")
        return
    bounds = db.query("SELECT MIN(record_id) AS min_id, MAX(record_id) AS max_id FROM gcjl_record WHERE del_flag = 0", pool="ro")
    if not bounds or bounds[0].get("min_id") is None:
        print("  [SKIP] gcjl_record 无有效数据")
        return
    lo, hi = int(bounds[0]["min_id"]), int(bounds[0]["max_id"])
    s_total = t_total = 0
    for cur in range(lo, hi + 1, batch_size):
        end_id = min(cur + batch_size - 1, hi)
        s_total += db.execute(sql_stu, (cur, end_id), pool="rw")
        t_total += db.execute(sql_tea, (cur, end_id, cur, end_id), pool="rw")
        _sleep(sleep_ms)
    print(f"  [OK] student_monthly={s_total} 行, teacher_monthly={t_total} 行")


def backfill_teacher_module_daily(db, start: date, end: date, apply: bool, sleep_ms: int) -> None:
    sql = (
        "INSERT INTO stats_teacher_module_daily "
        "(stat_date, organ_id, garden_id, teacher_id, app_code, view_count, action_count, duration_seconds) "
        "SELECT DATE(create_time), COALESCE(organ_id, 0), COALESCE(garden_id, 0), user_id, COALESCE(app_code, 0), "
        "COUNT(*), COUNT(*), COALESCE(SUM(COALESCE(duration_seconds, 0)), 0) "
        "FROM sys_user_behavior_log "
        "WHERE create_time >= %s AND create_time < DATE_ADD(%s, INTERVAL 1 DAY) AND user_id IS NOT NULL "
        "GROUP BY DATE(create_time), COALESCE(organ_id, 0), COALESCE(garden_id, 0), user_id, COALESCE(app_code, 0) "
        "ON DUPLICATE KEY UPDATE view_count=VALUES(view_count), action_count=VALUES(action_count), "
        "duration_seconds=VALUES(duration_seconds)"
    )
    print(f"[teacher_module] 源表=sys_user_behavior_log, 逐日范围={start}..{end}")
    if not apply:
        print("  [DRY-RUN] 写入 stats_teacher_module_daily")
        return
    total = 0
    for d in _iter_dates(start, end):
        ds = d.isoformat()
        total += db.execute(sql, (ds, ds), pool="rw")
        _sleep(sleep_ms)
    print(f"  [OK] 写入/更新 {total} 行")


def backfill_class_daily(db, start: date, end: date, apply: bool, sleep_ms: int) -> None:
    sql = (
        "INSERT INTO stats_class_daily "
        "(stat_date, organ_id, garden_id, class_id, app_code, record_count, student_cnt) "
        "SELECT DATE(grd.release_time), COALESCE(sg.organ_id, 0), COALESCE(gr.garden_id, 0), "
        "gr.class_id, 10010, COUNT(DISTINCT grd.record_detail_id), COUNT(DISTINCT grs.student_id) "
        "FROM gcjl_record_detail grd "
        "INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0 "
        "LEFT JOIN sys_garden sg ON sg.garden_id = gr.garden_id AND sg.del_flag = 0 "
        "LEFT JOIN gcjl_record_student grs ON grs.record_detail_id = grd.record_detail_id "
        "WHERE grd.del_flag = 0 AND gr.class_id IS NOT NULL "
        "AND grd.release_time >= %s AND grd.release_time < DATE_ADD(%s, INTERVAL 1 DAY) "
        "GROUP BY DATE(grd.release_time), COALESCE(sg.organ_id, 0), COALESCE(gr.garden_id, 0), gr.class_id "
        "ON DUPLICATE KEY UPDATE record_count=VALUES(record_count), student_cnt=VALUES(student_cnt)"
    )
    print(f"[class_daily] 源表=gcjl_record_detail, 逐日范围={start}..{end}")
    if not apply:
        print("  [DRY-RUN] 写入 stats_class_daily")
        return
    total = 0
    for d in _iter_dates(start, end):
        ds = d.isoformat()
        total += db.execute(sql, (ds, ds), pool="rw")
        _sleep(sleep_ms)
    print(f"  [OK] 写入/更新 {total} 行")


def backfill_content_daily(db, start: date, end: date, apply: bool, sleep_ms: int) -> None:
    sql = (
        "INSERT INTO stats_content_daily "
        "(stat_date, organ_id, garden_id, app_code, biz_type, biz_id, view_count, uv, courseware_count, valid_duration_cnt, duration_seconds) "
        "SELECT stat_date, COALESCE(organ_id, 0), COALESCE(garden_id, 0), 10005, 'COURSE', COALESCE(course_id, 0), "
        "COALESCE(SUM(click_count), 0), COALESCE(SUM(active_teacher_count), 0), COALESCE(SUM(courseware_count), 0), 0, COALESCE(SUM(duration_seconds), 0) "
        "FROM sys_zhjx_usage_hourly_stat "
        "WHERE stat_date >= %s AND stat_date <= %s "
        "GROUP BY stat_date, COALESCE(organ_id, 0), COALESCE(garden_id, 0), COALESCE(course_id, 0) "
        "ON DUPLICATE KEY UPDATE view_count=VALUES(view_count), uv=VALUES(uv), "
        "courseware_count=VALUES(courseware_count), duration_seconds=VALUES(duration_seconds)"
    )
    print(f"[content_daily] 源表=sys_zhjx_usage_hourly_stat, 范围={start}..{end}")
    if not apply:
        print("  [DRY-RUN] 写入 stats_content_daily")
        return
    affected = db.execute(sql, (start.isoformat(), end.isoformat()), pool="rw")
    print(f"  [OK] 写入/更新 {affected} 行")
    _sleep(sleep_ms)


def backfill_parent_engagement_daily(db, start: date, end: date, apply: bool, sleep_ms: int) -> None:
    """按日回填 stats_parent_engagement_daily（复用 organ_sql.syncParentEngagementDailyStat 精确口径）。"""
    from app.repositories import mappers

    print(f"[parent_engagement] 目标表=stats_parent_engagement_daily, 逐日范围={start}..{end}")
    if not apply:
        print("  [DRY-RUN] 逐日执行 syncParentEngagementDailyStat 写入 stats_parent_engagement_daily")
        return
    total = 0
    for d in _iter_dates(start, end):
        affected = mappers.execute("syncParentEngagementDailyStat", {"statDate": d.isoformat()}, pool="rw")
        total += affected or 0
        _sleep(sleep_ms)
    print(f"  [OK] 写入/更新 {total} 行")


def backfill_module_semester_snapshot(db, apply: bool, sleep_ms: int) -> None:
    """全量回填 stats_module_semester_snapshot（TYSG/GCJL/JNC 学期×园所×班级×风格快照）。"""
    sql_tysg = (
        "INSERT INTO stats_module_semester_snapshot "
        "(school_year_id, semester_type, module, organ_id, garden_id, class_id, style_id, record_count, student_count, active_garden) "
        "SELECT COALESCE(rec.school_year_id, 0), COALESCE(rec.semester_type, 1), 'TYSG', "
        "sg.organ_id, rec.garden_id, COALESCE(rec.class_id, 0), 0, "
        "COUNT(DISTINCT rec.record_id), 0, 1 "
        "FROM tysg_record rec "
        "INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0 "
        "INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != 1 "
        "WHERE rec.del_flag = 0 AND rec.school_year_id IS NOT NULL "
        "GROUP BY rec.school_year_id, COALESCE(rec.semester_type, 1), sg.organ_id, rec.garden_id, COALESCE(rec.class_id, 0) "
        "ON DUPLICATE KEY UPDATE record_count=VALUES(record_count), active_garden=1"
    )
    sql_gcjl = (
        "INSERT INTO stats_module_semester_snapshot "
        "(school_year_id, semester_type, module, organ_id, garden_id, class_id, style_id, record_count, student_count, active_garden) "
        "SELECT COALESCE(rec.school_year_id, 0), COALESCE(rec.semester_type, 1), 'GCJL', "
        "sg.organ_id, rec.garden_id, COALESCE(rec.class_id, 0), 0, "
        "COUNT(DISTINCT grd.record_detail_id), COUNT(DISTINCT grs.student_id), 1 "
        "FROM gcjl_record rec "
        "INNER JOIN gcjl_record_detail grd ON grd.record_id = rec.record_id AND grd.del_flag = 0 "
        "LEFT JOIN gcjl_record_student grs ON grs.record_detail_id = grd.record_detail_id "
        "INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0 "
        "INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != 1 "
        "WHERE rec.del_flag = 0 AND rec.school_year_id IS NOT NULL "
        "GROUP BY rec.school_year_id, COALESCE(rec.semester_type, 1), sg.organ_id, rec.garden_id, COALESCE(rec.class_id, 0) "
        "ON DUPLICATE KEY UPDATE record_count=VALUES(record_count), student_count=VALUES(student_count), active_garden=1"
    )
    sql_jnc = (
        "INSERT INTO stats_module_semester_snapshot "
        "(school_year_id, semester_type, module, organ_id, garden_id, class_id, style_id, record_count, student_count, active_garden) "
        "SELECT COALESCE(jr.school_year_id, 0), COALESCE(jr.semester_type, 1), 'JNC', "
        "sg.organ_id, jr.garden_id, COALESCE(jr.class_id, 0), COALESCE(jr.style_id, 0), "
        "COUNT(DISTINCT jrdp.record_detail_page_id), COUNT(DISTINCT jrd.student_id), 1 "
        "FROM jnc_record jr "
        "INNER JOIN jnc_record_detail jrd ON jrd.record_id = jr.record_id AND jrd.del_flag = 0 "
        "INNER JOIN jnc_record_detail_page jrdp ON jrdp.record_detail_id = jrd.record_detail_id AND jrdp.del_flag = 0 "
        "INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag = 0 "
        "INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != 1 "
        "WHERE jr.del_flag = 0 AND jr.school_year_id IS NOT NULL "
        "GROUP BY jr.school_year_id, COALESCE(jr.semester_type, 1), sg.organ_id, jr.garden_id, COALESCE(jr.class_id, 0), COALESCE(jr.style_id, 0) "
        "ON DUPLICATE KEY UPDATE record_count=VALUES(record_count), student_count=VALUES(student_count), active_garden=1"
    )
    sql_garden_rollup = (
        "INSERT INTO stats_module_semester_snapshot "
        "(school_year_id, semester_type, module, organ_id, garden_id, class_id, style_id, record_count, student_count, active_garden) "
        "SELECT school_year_id, semester_type, module, organ_id, garden_id, 0, style_id, "
        "SUM(record_count), SUM(student_count), MAX(active_garden) "
        "FROM stats_module_semester_snapshot "
        "WHERE class_id != 0 "
        "GROUP BY school_year_id, semester_type, module, organ_id, garden_id, style_id "
        "ON DUPLICATE KEY UPDATE record_count=VALUES(record_count), student_count=VALUES(student_count), active_garden=VALUES(active_garden)"
    )
    print("[module_semester] 源表=tysg_record/gcjl_record/jnc_record -> stats_module_semester_snapshot")
    if not apply:
        print("  [DRY-RUN] 写入 TYSG/GCJL/JNC 学期快照与园所汇总")
        return
    c1 = db.execute(sql_tysg, pool="rw")
    _sleep(sleep_ms)
    c2 = db.execute(sql_gcjl, pool="rw")
    _sleep(sleep_ms)
    c3 = db.execute(sql_jnc, pool="rw")
    _sleep(sleep_ms)
    c4 = db.execute(sql_garden_rollup, pool="rw")
    print(f"  [OK] tysg={c1}, gcjl={c2}, jnc={c3}, rollup={c4}")


def backfill_student_semester_stat(db, apply: bool, sleep_ms: int) -> None:
    """全量回填 stats_student_semester_stat（幼儿学期三模块保教宽表）。"""
    sql_tysg = (
        "INSERT INTO stats_student_semester_stat "
        "(school_year_id, semester_type, organ_id, garden_id, class_id, student_id, tysg_count, gcjl_count, jnc_pages) "
        "SELECT COALESCE(tr.school_year_id, 0), COALESCE(tr.semester_type, 1), sg.organ_id, tr.garden_id, "
        "COALESCE(tr.class_id, 0), trms.student_id, COUNT(DISTINCT tr.record_id), 0, 0 "
        "FROM tysg_record_media_student trms "
        "INNER JOIN tysg_record tr ON tr.record_id = trms.record_id AND tr.del_flag = 0 "
        "INNER JOIN sys_garden sg ON sg.garden_id = tr.garden_id AND sg.del_flag = 0 "
        "INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != 1 "
        "WHERE tr.school_year_id IS NOT NULL AND trms.student_id IS NOT NULL "
        "GROUP BY tr.school_year_id, COALESCE(tr.semester_type, 1), sg.organ_id, tr.garden_id, COALESCE(tr.class_id, 0), trms.student_id "
        "ON DUPLICATE KEY UPDATE tysg_count=VALUES(tysg_count)"
    )
    sql_gcjl = (
        "INSERT INTO stats_student_semester_stat "
        "(school_year_id, semester_type, organ_id, garden_id, class_id, student_id, tysg_count, gcjl_count, jnc_pages) "
        "SELECT COALESCE(gr.school_year_id, 0), COALESCE(gr.semester_type, 1), sg.organ_id, gr.garden_id, "
        "COALESCE(gr.class_id, 0), grs.student_id, 0, COUNT(DISTINCT grd.record_detail_id), 0 "
        "FROM gcjl_record_student grs "
        "INNER JOIN gcjl_record_detail grd ON grd.record_detail_id = grs.record_detail_id AND grd.del_flag = 0 "
        "INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0 "
        "INNER JOIN sys_garden sg ON sg.garden_id = gr.garden_id AND sg.del_flag = 0 "
        "INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != 1 "
        "WHERE gr.school_year_id IS NOT NULL AND grs.student_id IS NOT NULL "
        "GROUP BY gr.school_year_id, COALESCE(gr.semester_type, 1), sg.organ_id, gr.garden_id, COALESCE(gr.class_id, 0), grs.student_id "
        "ON DUPLICATE KEY UPDATE gcjl_count=VALUES(gcjl_count)"
    )
    sql_jnc = (
        "INSERT INTO stats_student_semester_stat "
        "(school_year_id, semester_type, organ_id, garden_id, class_id, student_id, tysg_count, gcjl_count, jnc_pages) "
        "SELECT COALESCE(jr.school_year_id, 0), COALESCE(jr.semester_type, 1), sg.organ_id, jr.garden_id, "
        "COALESCE(jr.class_id, 0), jrd.student_id, 0, 0, COUNT(DISTINCT jrdp.record_detail_page_id) "
        "FROM jnc_record_detail_page jrdp "
        "INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = jrdp.record_detail_id AND jrd.del_flag = 0 "
        "INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = 0 "
        "INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag = 0 "
        "INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != 1 "
        "WHERE jrdp.del_flag = 0 AND jr.school_year_id IS NOT NULL AND jrd.student_id IS NOT NULL "
        "GROUP BY jr.school_year_id, COALESCE(jr.semester_type, 1), sg.organ_id, jr.garden_id, COALESCE(jr.class_id, 0), jrd.student_id "
        "ON DUPLICATE KEY UPDATE jnc_pages=VALUES(jnc_pages)"
    )
    print("[student_semester] 源表=tysg/gcjl/jnc 幼儿记录 -> stats_student_semester_stat")
    if not apply:
        print("  [DRY-RUN] 写入幼儿学期保教宽表")
        return
    c1 = db.execute(sql_tysg, pool="rw")
    _sleep(sleep_ms)
    c2 = db.execute(sql_gcjl, pool="rw")
    _sleep(sleep_ms)
    c3 = db.execute(sql_jnc, pool="rw")
    print(f"  [OK] tysg={c1}, gcjl={c2}, jnc={c3}")


def backfill_daily_core(start: date, end: date, apply: bool, sleep_ms: int) -> None:
    from app.scheduler import refresh_daily_stats

    print(f"[daily_core] 调用 scheduler.refresh_daily_stats 逐日范围={start}..{end}")
    if not apply:
        print("  [DRY-RUN] 仅预览，不执行 refresh_daily_stats")
        return
    for d in _iter_dates(start, end):
        refresh_daily_stats(d)
        print(f"  [OK] refreshed {d.isoformat()}")
        _sleep(sleep_ms)


def parse_args() -> argparse.Namespace:
    default_end = date.today() - timedelta(days=1)
    default_start = default_end - timedelta(days=30)
    p = argparse.ArgumentParser(description="evaluate-dashboard 统计宽表建表与历史回填工具（默认 dry-run）")
    p.add_argument("--apply", action="store_true", help="显式确认执行写库操作（不传则仅 dry-run 预览）")
    p.add_argument("--only-ddl", action="store_true", help="仅执行建表，不回填历史数据")
    p.add_argument("--start-date", default=default_start.isoformat(), help="回填开始日期 YYYY-MM-DD")
    p.add_argument("--end-date", default=default_end.isoformat(), help="回填结束日期 YYYY-MM-DD")
    p.add_argument("--sleep-ms", type=int, default=200, help="每批之间休眠毫秒数（默认 200ms 限速）")
    p.add_argument(
        "--tasks",
        default="month_active,retention,organ_period,hourly_active,behavior_daily,gcjl_monthly",
        help="逗号分隔的任务列表；可选：month_active,retention,organ_period,hourly_active,behavior_daily,gcjl_monthly,teacher_module,class_daily,content_daily,daily_core,parent_engagement,module_semester,student_semester",
    )
    return p.parse_args()


def main() -> None:
    args = parse_args()
    start = date.fromisoformat(args.start_date)
    end = date.fromisoformat(args.end_date)
    if start > end:
        raise SystemExit(f"开始日期 {start} 不能晚于结束日期 {end}")
    tasks = [t.strip() for t in args.tasks.split(",") if t.strip()]
    mode = "APPLY（真实写库）" if args.apply else "DRY-RUN（仅预览）"
    print(f"=== init_and_backfill_stats | 模式: {mode} | 范围: {start}..{end} | sleep={args.sleep_ms}ms ===")

    from app import db

    apply_ddl(db, args.apply)
    if args.only_ddl:
        print("=== 完成（仅 DDL） ===")
        return

    t0 = time.time()
    runners = {
        "month_active": lambda: backfill_month_active(db, start, end, args.apply, args.sleep_ms),
        "retention": lambda: backfill_retention(db, start, end, args.apply, args.sleep_ms),
        "organ_period": lambda: backfill_organ_period(db, end, args.apply, args.sleep_ms),
        "hourly_active": lambda: backfill_hourly_active(db, start, end, args.apply, args.sleep_ms),
        "behavior_daily": lambda: backfill_behavior_daily(db, start, end, args.apply, args.sleep_ms),
        "gcjl_monthly": lambda: backfill_gcjl_monthly(db, args.apply, args.sleep_ms),
        "teacher_module": lambda: backfill_teacher_module_daily(db, start, end, args.apply, args.sleep_ms),
        "class_daily": lambda: backfill_class_daily(db, start, end, args.apply, args.sleep_ms),
        "content_daily": lambda: backfill_content_daily(db, start, end, args.apply, args.sleep_ms),
        "daily_core": lambda: backfill_daily_core(start, end, args.apply, args.sleep_ms),
        "parent_engagement": lambda: backfill_parent_engagement_daily(db, start, end, args.apply, args.sleep_ms),
        "module_semester": lambda: backfill_module_semester_snapshot(db, args.apply, args.sleep_ms),
        "student_semester": lambda: backfill_student_semester_stat(db, args.apply, args.sleep_ms),
    }
    for task in tasks:
        if task not in runners:
            raise SystemExit(f"未知任务名: {task}，可选: {', '.join(runners)}")
        runners[task]()

    cost_ms = int((time.time() - t0) * 1000)
    if args.apply:
        try:
            db.execute(
                "INSERT INTO stats_job_state (job_name, status, duration_ms, last_success_time, message, updated_at) "
                "VALUES (%s, 'SUCCESS', %s, %s, %s, NOW()) "
                "ON DUPLICATE KEY UPDATE status='SUCCESS', duration_ms=VALUES(duration_ms), "
                "last_success_time=NOW(), message=VALUES(message), updated_at=NOW()",
                ("init_and_backfill_stats", cost_ms, datetime.now().strftime("%Y-%m-%d %H:%M:%S"), f"{start}..{end} tasks={','.join(tasks)}"),
                pool="rw",
            )
        except Exception as exc:
            print(f"[WARN] 写入 stats_job_state 失败（不影响已回填数据）: {exc}")
    print(f"=== 全部完成 | 耗时 {cost_ms / 1000:.2f}s ===")


if __name__ == "__main__":
    main()
