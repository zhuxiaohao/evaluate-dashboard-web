-- =============================================================================
-- 历史回填（业务低峰执行，分批小事务 + 限速，避免主库 binlog 与只读库延迟飙升）
-- 主链路：由 dashboard-api 调用 app.scheduler.refresh_daily_stats(day) 逐日回填，
-- 逐日执行原 MyBatis 的 9 条 sync* 语句（与 Java 口径完全一致）。
-- 本文件提供新增 stats_* 预聚合表的历史回填 SQL 样例。
-- =============================================================================

-- 1) 月活去重快照：从 stats_user_daily_active（更名后的用户日活表）回填
INSERT INTO stats_user_month_active (stat_month, organ_id, garden_id, role_type, active_users)
SELECT DATE_FORMAT(active_date, '%Y-%m') AS stat_month,
       COALESCE(organ_id, 0) AS organ_id,
       COALESCE(garden_id, 0) AS garden_id,
       COALESCE(role_type, 'ALL') AS role_type,
       COUNT(DISTINCT user_id) AS active_users
FROM stats_user_daily_active
WHERE active_date >= '2025-01-01'
GROUP BY DATE_FORMAT(active_date, '%Y-%m'), organ_id, garden_id, role_type
ON DUPLICATE KEY UPDATE active_users = VALUES(active_users);

-- 2) 留存队列：按基准日回填（每次限制 35 天窗口）
INSERT INTO stats_retention_cohort
  (cohort_date, organ_id, garden_id, role_type, base_users, retained_1d, retained_7d, retained_30d)
SELECT b.active_date AS cohort_date,
       b.organ_id, b.garden_id, COALESCE(b.role_type, 'ALL') AS role_type,
       COUNT(DISTINCT b.user_id) AS base_users,
       COUNT(DISTINCT CASE WHEN DATEDIFF(r.active_date, b.active_date) = 1 THEN b.user_id END) AS retained_1d,
       COUNT(DISTINCT CASE WHEN DATEDIFF(r.active_date, b.active_date) = 7 THEN b.user_id END) AS retained_7d,
       COUNT(DISTINCT CASE WHEN DATEDIFF(r.active_date, b.active_date) = 30 THEN b.user_id END) AS retained_30d
FROM stats_user_daily_active b
LEFT JOIN stats_user_daily_active r
  ON r.user_id = b.user_id AND r.active_date > b.active_date AND r.active_date <= DATE_ADD(b.active_date, INTERVAL 30 DAY)
WHERE b.active_date >= DATE_SUB(CURDATE(), INTERVAL 90 DAY)
GROUP BY b.active_date, b.organ_id, b.garden_id, role_type
ON DUPLICATE KEY UPDATE
  base_users = VALUES(base_users), retained_1d = VALUES(retained_1d),
  retained_7d = VALUES(retained_7d), retained_30d = VALUES(retained_30d);

-- 3) 园所周期快照：从 stats_organ_module_daily 按近 30 天滚动汇总
INSERT INTO stats_organ_period_snapshot
  (snapshot_date, period_key, organ_id, garden_id, health_score, health_tier, login_count, prod_total)
SELECT CURDATE() - INTERVAL 1 DAY AS snapshot_date,
       '30D' AS period_key,
       organ_id, garden_id,
       0 AS health_score, 'D' AS health_tier,
       COALESCE(SUM(CASE WHEN app_code = 0 THEN login_count ELSE 0 END), 0) AS login_count,
       COALESCE(SUM(CASE WHEN app_code IN (10005,10012,10003,10010) THEN record_count ELSE 0 END), 0) AS prod_total
FROM stats_organ_module_daily
WHERE stat_date > CURDATE() - INTERVAL 31 DAY AND stat_date <= CURDATE() - INTERVAL 1 DAY
GROUP BY organ_id, garden_id
ON DUPLICATE KEY UPDATE
  health_score = VALUES(health_score), health_tier = VALUES(health_tier),
  login_count = VALUES(login_count), prod_total = VALUES(prod_total);
