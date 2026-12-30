-- 阶段一：为日活宽表新增 PC / 小程序端标记列（保持既有主键粒度不变，兼容 MySQL 5.6 / 5.7 / 8.0）
-- 重复执行幂等；若线上仍使用 sys_user_daily_active（Java 实时读写），自动命中该表。

SET @db_name = DATABASE();
SET @target_tbl = IF(
  EXISTS(SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = 'stats_user_daily_active'),
  'stats_user_daily_active',
  'sys_user_daily_active'
);

SET @has_pc = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = @target_tbl AND COLUMN_NAME = 'pc_active'
);
SET @sql_pc = IF(
  @has_pc = 0,
  CONCAT('ALTER TABLE `', @target_tbl, '` ADD COLUMN `pc_active` TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''当日是否在PC端有有效行为(1是0否)'''),
  'SELECT ''pc_active already exists'' AS info'
);
PREPARE stmt FROM @sql_pc; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @has_mp = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @db_name AND TABLE_NAME = @target_tbl AND COLUMN_NAME = 'mp_active'
);
SET @sql_mp = IF(
  @has_mp = 0,
  CONCAT('ALTER TABLE `', @target_tbl, '` ADD COLUMN `mp_active` TINYINT(1) NOT NULL DEFAULT 0 COMMENT ''当日是否在小程序端有有效行为(1是0否)'''),
  'SELECT ''mp_active already exists'' AS info'
);
PREPARE stmt FROM @sql_mp; EXECUTE stmt; DEALLOCATE PREPARE stmt;
