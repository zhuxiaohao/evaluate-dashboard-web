-- =============================================================================
-- 统计查询联合索引（在 RO_DB 先行评估 card 与写入放大，低峰在 RW_DB 执行）
-- 对应 SysOrganModuleDailyStatMapper.xml / SysUserDailyActiveMapper.xml 的高频 WHERE/JOIN
-- =============================================================================

-- 宽表：按日期 + 模块 + 机构/园所
ALTER TABLE sys_organ_module_daily_stat
  ADD INDEX idx_stats_date_app_organ (stat_date, app_code, organ_id, garden_id);

-- 用户行为日志：按日期 + 应用 + 业务类型 + 用户
ALTER TABLE sys_user_behavior_log
  ADD INDEX idx_stats_behavior_day_app (DATE(create_time), app_code, biz_type, user_id);

-- 用户日活汇总：按日期 + 角色 + 园所
ALTER TABLE sys_user_daily_active
  ADD INDEX idx_stats_daily_day_role (stat_date, role_type, garden_id, user_id);

-- 园所/班级/学生关系：按学年 + 班级
ALTER TABLE sys_student_class_time
  ADD INDEX idx_stats_sct_year_class (school_year_id, class_id, student_id);

-- 观察记录明细：按记录 + 幼儿 + 创建时间
ALTER TABLE gcjl_record_detail
  ADD INDEX idx_stats_grd_record_student (record_id, student_id, create_time);

-- 成长档案页：按档案 + 页类型 + 编辑状态
ALTER TABLE jnc_record_detail_page
  ADD INDEX idx_stats_jrdp_record_type (record_detail_id, page_type, edit_data(64));
