-- =============================================================================
-- 每日 02:00 滚动 T-7 刷新（由 dashboard-worker 调度执行）
-- 入口：app.scheduler.job_rolling_7_days -> refresh_daily_stats(date)
-- 实际 SQL 直接复用 mapper/SysOrganModuleDailyStatMapper.xml 中的 9 条 sync* 语句，
-- 保证与 Java 原实现逐字段一致；此处列出执行顺序与当日新增表刷新口径。
-- =============================================================================
-- 顺序：
--   1. DELETE FROM stats_organ_module_daily WHERE stat_date = :d AND app_code IN (0,10005,10012,10003,10010)
--   2. syncLoginDailyStat          (app_code=0)
--   3. syncZhjxDailyStat           (app_code=10005)
--   4. syncZhjxUsageDailyStat      (sys_zhjx_usage_daily_stat)
--   5. syncZhjxUsageHourlyStat     (sys_zhjx_usage_hourly_stat)
--   6. syncTysgDailyStat           (app_code=10012)
--   7. syncJncDailyStat            (app_code=10003)
--   8. syncGcjlDailyStat           (app_code=10010)
--   9. syncDynamicDailyMedia       (jnc / gcjl edit_data 中动态照片与视频)
--  10. syncParentEngagementDailyStat（表存在时）
--  11. syncUserClientFlags(stat_date)（由 sys_user_behavior_log 刷写 pc_active / mp_active）
--  12. 清理 stats:*:* 相关 Redis 缓存
--  13. app.dq.run_checks(T-1) 写入 stats_dq_log

-- 新增 stats_user_month_active：重算上月 + 当月（先写角色明细再写 ALL 汇总，兼容 ONLY_FULL_GROUP_BY）
INSERT INTO stats_user_month_active (stat_month, organ_id, garden_id, role_type, active_users)
SELECT DATE_FORMAT(active_date, '%Y-%m'), COALESCE(organ_id,0), COALESCE(garden_id,0),
       COALESCE(NULLIF(TRIM(role_type), ''), 'UNKNOWN'), COUNT(DISTINCT user_id)
FROM stats_user_daily_active
WHERE active_date >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m-01')
GROUP BY DATE_FORMAT(active_date, '%Y-%m'), COALESCE(organ_id,0), COALESCE(garden_id,0), COALESCE(NULLIF(TRIM(role_type), ''), 'UNKNOWN')
ON DUPLICATE KEY UPDATE active_users = VALUES(active_users);

INSERT INTO stats_user_month_active (stat_month, organ_id, garden_id, role_type, active_users)
SELECT DATE_FORMAT(active_date, '%Y-%m'), COALESCE(organ_id,0), COALESCE(garden_id,0),
       'ALL', COUNT(DISTINCT user_id)
FROM stats_user_daily_active
WHERE active_date >= DATE_FORMAT(DATE_SUB(CURDATE(), INTERVAL 1 MONTH), '%Y-%m-01')
GROUP BY DATE_FORMAT(active_date, '%Y-%m'), COALESCE(organ_id,0), COALESCE(garden_id,0)
ON DUPLICATE KEY UPDATE active_users = VALUES(active_users);

-- 新增 stats_organ_period_snapshot：昨日完整快照（7D/30D/90D）
INSERT INTO stats_organ_period_snapshot
  (snapshot_date, period_key, organ_id, garden_id, health_score, health_tier, login_count, prod_total)
SELECT CURDATE() - INTERVAL 1 DAY,
       CASE WHEN d.stat_date > CURDATE() - INTERVAL 8 DAY THEN '7D'
            WHEN d.stat_date > CURDATE() - INTERVAL 31 DAY THEN '30D'
            ELSE '90D' END,
       d.organ_id, d.garden_id,
       0, 'D',
       SUM(CASE WHEN d.app_code = 0 THEN d.login_count ELSE 0 END),
       SUM(CASE WHEN d.app_code IN (10005,10012,10003,10010) THEN d.record_count ELSE 0 END)
FROM stats_organ_module_daily d
WHERE d.stat_date > CURDATE() - INTERVAL 91 DAY AND d.stat_date <= CURDATE() - INTERVAL 1 DAY
GROUP BY period_key, d.organ_id, d.garden_id
ON DUPLICATE KEY UPDATE
  health_score = VALUES(health_score), health_tier = VALUES(health_tier),
  login_count = VALUES(login_count), prod_total = VALUES(prod_total);
