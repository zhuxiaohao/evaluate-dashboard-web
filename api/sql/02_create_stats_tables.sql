-- =============================================================================
-- evaluate-dashboard 统计宽表建表 DDL（与 scripts/init_and_backfill_stats.py TABLE_DDLS 同步）
-- 全部采用 utf8mb4，幂等 CREATE TABLE IF NOT EXISTS
-- =============================================================================

CREATE TABLE IF NOT EXISTS stats_job_state (
  job_name          VARCHAR(64)   NOT NULL COMMENT '任务标识',
  status            VARCHAR(16)   NOT NULL DEFAULT 'SUCCESS' COMMENT '最近状态(SUCCESS/FAIL/RUNNING)',
  duration_ms       BIGINT        NOT NULL DEFAULT 0 COMMENT '最近耗时(毫秒)',
  last_success_time DATETIME      DEFAULT NULL COMMENT '最近成功时间',
  message           VARCHAR(1000) DEFAULT NULL COMMENT '摘要或错误信息',
  updated_at        TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  PRIMARY KEY (job_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='运营统计-定时任务状态';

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
