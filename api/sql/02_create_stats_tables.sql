-- =============================================================================
-- evaluate-dashboard 通用预聚合宽表与运维表 DDL（统一 stats_ 前缀，最终 14 张）
-- 目标库：RW_DB（MySQL 5.7+/8.0 或现有兼容 5.1 语法）
-- 说明：
--   1) 4 张旧宽表上线切换窗口用 RENAME TABLE 更名，不拷贝数据：
--      sys_organ_module_daily_stat      -> stats_organ_module_daily
--      sys_teacher_daily_stat           -> stats_teacher_daily
--      sys_user_daily_active            -> stats_user_daily_active
--      sys_parent_engagement_daily_stat -> stats_parent_engagement_daily
--      若线上不存在 sys_parent_engagement_daily_stat，则按下文 CREATE TABLE IF NOT EXISTS 建表。
--   2) 业务原始表一张不动；所有宽表通过 app_code / biz_type / biz_id 通用化扩展。
-- =============================================================================

-- ---------- 1. 旧宽表更名（上线切换窗口执行，幂等由人工确认） ----------
-- RENAME TABLE sys_organ_module_daily_stat TO stats_organ_module_daily;
-- RENAME TABLE sys_teacher_daily_stat TO stats_teacher_daily;
-- RENAME TABLE sys_user_daily_active TO stats_user_daily_active;
-- RENAME TABLE sys_parent_engagement_daily_stat TO stats_parent_engagement_daily;

CREATE TABLE IF NOT EXISTS stats_parent_engagement_daily (
  id                         BIGINT(20) NOT NULL AUTO_INCREMENT,
  stat_date                  DATE NOT NULL COMMENT '统计日期',
  organ_id                   BIGINT(20) NOT NULL DEFAULT 0,
  garden_id                  BIGINT(20) NOT NULL DEFAULT 0,
  parent_visible_record_count INT(11) NOT NULL DEFAULT 0,
  published_page_count       INT(11) NOT NULL DEFAULT 0,
  home_share_count           INT(11) NOT NULL DEFAULT 0,
  content_view_count         INT(11) NOT NULL DEFAULT 0,
  update_time                TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_stats_ped_day (stat_date, organ_id, garden_id),
  KEY idx_stats_ped_date (stat_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-家长参与度日宽表';

-- ---------- 2. 月活去重快照（消除跨月 COUNT(DISTINCT user_id)） ----------
CREATE TABLE IF NOT EXISTS stats_user_month_active (
  stat_month   CHAR(7) NOT NULL COMMENT 'YYYY-MM',
  organ_id     BIGINT(20) NOT NULL DEFAULT 0,
  garden_id    BIGINT(20) NOT NULL DEFAULT 0,
  role_type    VARCHAR(20) NOT NULL DEFAULT 'ALL' COMMENT 'TEACHER/PARENT/ALL',
  active_users BIGINT(20) NOT NULL DEFAULT 0,
  update_time  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (stat_month, organ_id, garden_id, role_type),
  KEY idx_stats_uma_month (stat_month, role_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-月度活跃用户宽表';

-- ---------- 3. 留存队列（消除 /activity/stat/retention 重叠全表扫） ----------
CREATE TABLE IF NOT EXISTS stats_retention_cohort (
  cohort_date  DATE NOT NULL COMMENT '基准日',
  organ_id     BIGINT(20) NOT NULL DEFAULT 0,
  garden_id    BIGINT(20) NOT NULL DEFAULT 0,
  role_type    VARCHAR(20) NOT NULL DEFAULT 'ALL',
  base_users   BIGINT(20) NOT NULL DEFAULT 0,
  retained_1d  BIGINT(20) NOT NULL DEFAULT 0,
  retained_7d  BIGINT(20) NOT NULL DEFAULT 0,
  retained_30d BIGINT(20) NOT NULL DEFAULT 0,
  update_time  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (cohort_date, organ_id, garden_id, role_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-日留存队列宽表';

-- ---------- 4. 通用内容/资源日汇总（按 app_code + biz_type + biz_id 拆行） ----------
CREATE TABLE IF NOT EXISTS stats_content_daily (
  stat_date          DATE NOT NULL,
  organ_id           BIGINT(20) NOT NULL DEFAULT 0,
  garden_id          BIGINT(20) NOT NULL DEFAULT 0,
  app_code           INT(11) NOT NULL DEFAULT 0,
  biz_type           VARCHAR(32) NOT NULL DEFAULT '' COMMENT 'COURSE/THEME/ACTIVITY/COURSEWARE',
  biz_id             BIGINT(20) NOT NULL DEFAULT 0,
  view_count         BIGINT(20) NOT NULL DEFAULT 0,
  uv                 BIGINT(20) NOT NULL DEFAULT 0,
  courseware_count   BIGINT(20) NOT NULL DEFAULT 0,
  valid_duration_cnt BIGINT(20) NOT NULL DEFAULT 0,
  duration_seconds   BIGINT(20) NOT NULL DEFAULT 0,
  update_time        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (stat_date, organ_id, garden_id, app_code, biz_type, biz_id),
  KEY idx_stats_cd_query (app_code, stat_date, biz_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-通用内容日宽表';

-- ---------- 5. 通用教师×模块日汇总 ----------
CREATE TABLE IF NOT EXISTS stats_teacher_module_daily (
  stat_date        DATE NOT NULL,
  organ_id         BIGINT(20) NOT NULL DEFAULT 0,
  garden_id        BIGINT(20) NOT NULL DEFAULT 0,
  teacher_id       BIGINT(20) NOT NULL,
  app_code         INT(11) NOT NULL DEFAULT 0,
  view_count       BIGINT(20) NOT NULL DEFAULT 0,
  action_count     BIGINT(20) NOT NULL DEFAULT 0,
  duration_seconds BIGINT(20) NOT NULL DEFAULT 0,
  update_time      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (stat_date, organ_id, garden_id, teacher_id, app_code),
  KEY idx_stats_tmd_teacher (teacher_id, stat_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-教师模块日宽表';

-- ---------- 6. 模块学期覆盖/风格快照（class_id=0 为园所汇总） ----------
CREATE TABLE IF NOT EXISTS stats_module_semester_snapshot (
  school_year_id   INT(11) NOT NULL,
  semester_type    TINYINT(4) NOT NULL DEFAULT 1,
  module           VARCHAR(16) NOT NULL COMMENT 'TYSG/GCJL/JNC',
  organ_id         BIGINT(20) NOT NULL DEFAULT 0,
  garden_id        BIGINT(20) NOT NULL DEFAULT 0,
  class_id         BIGINT(20) NOT NULL DEFAULT 0,
  record_count     BIGINT(20) NOT NULL DEFAULT 0,
  student_count    BIGINT(20) NOT NULL DEFAULT 0,
  style_id         BIGINT(20) NOT NULL DEFAULT 0,
  active_garden    TINYINT(1) NOT NULL DEFAULT 0,
  update_time      TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (school_year_id, semester_type, module, organ_id, garden_id, class_id, style_id),
  KEY idx_stats_mss_scope (module, school_year_id, semester_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-模块学期覆盖与风格快照';

-- ---------- 7. 园所周期健康分/矩阵快照 ----------
CREATE TABLE IF NOT EXISTS stats_organ_period_snapshot (
  snapshot_date  DATE NOT NULL,
  period_key     VARCHAR(16) NOT NULL COMMENT '7D/30D/90D/SEMESTER',
  organ_id       BIGINT(20) NOT NULL,
  garden_id      BIGINT(20) NOT NULL DEFAULT 0,
  health_score   INT(11) NOT NULL DEFAULT 0,
  health_tier    CHAR(1) NOT NULL DEFAULT 'D',
  login_count    BIGINT(20) NOT NULL DEFAULT 0,
  prod_total     BIGINT(20) NOT NULL DEFAULT 0,
  update_time    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (snapshot_date, period_key, organ_id, garden_id),
  KEY idx_stats_ops_period (period_key, snapshot_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-园所周期健康快照';

-- ---------- 8. 班级日汇总 ----------
CREATE TABLE IF NOT EXISTS stats_class_daily (
  stat_date    DATE NOT NULL,
  organ_id     BIGINT(20) NOT NULL DEFAULT 0,
  garden_id    BIGINT(20) NOT NULL DEFAULT 0,
  class_id     BIGINT(20) NOT NULL,
  app_code     INT(11) NOT NULL DEFAULT 0,
  record_count BIGINT(20) NOT NULL DEFAULT 0,
  student_cnt  BIGINT(20) NOT NULL DEFAULT 0,
  update_time  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (stat_date, organ_id, garden_id, class_id, app_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-班级保教日宽表';

-- ---------- 9. 幼儿学期保教统计 ----------
CREATE TABLE IF NOT EXISTS stats_student_semester_stat (
  school_year_id INT(11) NOT NULL,
  semester_type  TINYINT(4) NOT NULL DEFAULT 1,
  organ_id       BIGINT(20) NOT NULL DEFAULT 0,
  garden_id      BIGINT(20) NOT NULL DEFAULT 0,
  class_id       BIGINT(20) NOT NULL DEFAULT 0,
  student_id     BIGINT(20) NOT NULL,
  tysg_count     BIGINT(20) NOT NULL DEFAULT 0,
  gcjl_count     BIGINT(20) NOT NULL DEFAULT 0,
  jnc_pages      BIGINT(20) NOT NULL DEFAULT 0,
  update_time    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (school_year_id, semester_type, organ_id, garden_id, class_id, student_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-幼儿学期保教宽表';

-- ---------- 10. Worker 任务状态（供 /syncStatus 读取） ----------
CREATE TABLE IF NOT EXISTS stats_job_state (
  job_name          VARCHAR(64) NOT NULL,
  status            VARCHAR(16) NOT NULL DEFAULT 'SUCCESS',
  duration_ms       BIGINT(20) NOT NULL DEFAULT 0,
  last_success_time DATETIME DEFAULT NULL,
  message           VARCHAR(1000) DEFAULT NULL,
  updated_at        TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (job_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-定时任务状态';

-- ---------- 11. DQ 对账日志 ----------
CREATE TABLE IF NOT EXISTS stats_dq_log (
  id          BIGINT(20) NOT NULL AUTO_INCREMENT,
  check_date  DATE NOT NULL,
  check_name  VARCHAR(100) NOT NULL,
  wide_value  BIGINT(20) NOT NULL DEFAULT 0,
  live_value  BIGINT(20) NOT NULL DEFAULT 0,
  diff_value  BIGINT(20) NOT NULL DEFAULT 0,
  ok          TINYINT(1) NOT NULL DEFAULT 1,
  checked_at  DATETIME DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_stats_dq_date (check_date)
) ENGINE=InnoDB DEFAULT CHARSET=utf8 COMMENT='运营统计-数据质量对账日志';
