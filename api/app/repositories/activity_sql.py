"""纯 Python SQL 定义（自 SysUserDailyActiveMapper.xml 迁移，已剔除无引用语句，零 XML 依赖）。"""
from __future__ import annotations

FRAGMENTS = {'activeUserFilter': ['\n'
                      '        FROM sys_user_daily_active uda\n'
                      '        LEFT JOIN sys_organ so ON so.organ_id = uda.organ_id AND so.del_flag = 0\n'
                      '        LEFT JOIN sys_garden sg ON sg.garden_id = uda.garden_id AND sg.del_flag = 0\n'
                      '        WHERE uda.active_date >= #{startDate}\n'
                      '          AND uda.active_date <= #{endDate}\n'
                      '          AND (uda.organ_id IS NULL OR uda.organ_id != 1)\n'
                      '        ',
                      ('if',
                       "roleType != null and roleType != ''",
                       ['\n            AND uda.role_type = #{roleType}\n        ']),
                      '\n        ',
                      ('if',
                       'q != null and q.organId != null',
                       ['\n            AND uda.organ_id = #{q.organId}\n        ']),
                      '\n        ',
                      ('if',
                       'q != null and q.gardenId != null',
                       ['\n            AND uda.garden_id = #{q.gardenId}\n        ']),
                      '\n        ',
                      ('include', 'activityOrganGardenFilter', {}),
                      '\n    '],
 'activityOrganGardenFilter': ['\n        ',
                               ('if',
                                'q != null',
                                ['\n            ',
                                 ('if',
                                  "q.salesperson != null and q.salesperson != ''",
                                  ['\n                ',
                                   ('choose',
                                    [('when',
                                      "q.salesperson == '未分配'",
                                      ['\n'
                                       '                        AND (so.salesperson IS NULL OR TRIM(so.salesperson) = '
                                       "'')\n"
                                       '                    ']),
                                     ('otherwise',
                                      None,
                                      ['\n'
                                       '                        AND so.salesperson = #{q.salesperson}\n'
                                       '                    '])]),
                                   '\n            ']),
                                 '\n            ',
                                 ('if',
                                  "q.cityName != null and q.cityName != ''",
                                  ['\n'
                                   "                AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                                   '#{q.cityName}\n'
                                   '            ']),
                                 '\n            ',
                                 ('if',
                                  "q.organName != null and q.organName != ''",
                                  ['\n'
                                   "                AND (so.organ_name LIKE CONCAT('%', #{q.organName}, '%') OR "
                                   "sg.garden_name LIKE CONCAT('%', #{q.organName}, '%'))\n"
                                   '            ']),
                                 '\n            ',
                                 ('if',
                                  "q.gardenName != null and q.gardenName != ''",
                                  ['\n'
                                   "                AND sg.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n"
                                   '            ']),
                                 '\n        ']),
                               '\n    '],
 'hourlyActiveUserFilter': ['\n'
                            '        FROM sys_user_behavior_log l\n'
                            '        LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                            '        LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = 0\n'
                            '        WHERE l.behavior_date = #{statDate}\n'
                            '          AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                            '        ',
                            ('if',
                             "hourStart != null and hourStart != '' and hourEnd != null and hourEnd != ''",
                             ['\n'
                              '          AND l.create_time >= #{hourStart}\n'
                              '          AND l.create_time <= #{hourEnd}\n'
                              '        ']),
                            '\n        ',
                            ('if',
                             'q != null and q.organId != null',
                             ['\n          AND l.organ_id = #{q.organId}\n        ']),
                            '\n        ',
                            ('if',
                             'q != null and q.gardenId != null',
                             ['\n          AND l.garden_id = #{q.gardenId}\n        ']),
                            '\n        ',
                            ('if',
                             "roleType == 'PARENT'",
                             ['\n          AND COALESCE(l.app_code, 0) = 20001\n        ']),
                            '\n        ',
                            ('if',
                             "roleType == 'TEACHER'",
                             ['\n'
                              '          AND COALESCE(l.app_code, 0) >= 10000 AND COALESCE(l.app_code, 0) <= 10019\n'
                              '        ']),
                            '\n        ',
                            ('include', 'activityOrganGardenFilter', {}),
                            '\n    '],
 'hourlyLoginScopeFilter': ['\n        ',
                            ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                            '\n        ',
                            ('if', 'q.gardenId != null', ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
                            '\n        ',
                            ('include', 'activityOrganGardenFilter', {}),
                            '\n    ']}

STATEMENTS = {'countActiveUsers': ['\n        SELECT COUNT(DISTINCT uda.user_id)\n        ',
                      ('include', 'activeUserFilter', {}),
                      '\n        ',
                      ('if',
                       "keyword != null and keyword != ''",
                       ['\n'
                        '            AND EXISTS (\n'
                        '                SELECT 1\n'
                        '                FROM sys_user su\n'
                        '                WHERE su.user_id = uda.user_id\n'
                        '                  AND su.del_flag = 0\n'
                        "                  AND (su.nick_name LIKE CONCAT('%', #{keyword}, '%')\n"
                        "                       OR su.user_name LIKE CONCAT('%', #{keyword}, '%')\n"
                        "                       OR su.user_phone LIKE CONCAT('%', #{keyword}, '%'))\n"
                        '            )\n'
                        '        ']),
                      '\n    '],
 'countGardenLoginUsers': ['\n'
                           '        SELECT COUNT(*) FROM (\n'
                           '            SELECT 1\n'
                           '            FROM sys_user_daily_active d\n'
                           '            WHERE d.garden_id = #{gardenId}\n'
                           '              AND d.active_date >= #{startDate}\n'
                           '              AND d.active_date <= #{endDate}\n'
                           '            ',
                           ('if',
                            "roleType != null and roleType != '' and roleType != 'ALL'",
                            ['\n                AND d.role_type = #{roleType}\n            ']),
                           '\n            GROUP BY d.user_id, d.role_type\n        ) t\n    '],
 'countHourlyActiveUsers': ['\n        SELECT COUNT(DISTINCT l.user_id)\n        ',
                            ('include', 'hourlyActiveUserFilter', {}),
                            '\n        ',
                            ('if',
                             "keyword != null and keyword != ''",
                             ['\n'
                              '          AND EXISTS (\n'
                              '              SELECT 1\n'
                              '              FROM sys_user su\n'
                              '              WHERE su.user_id = l.user_id\n'
                              '                AND su.del_flag = 0\n'
                              "                AND (su.nick_name LIKE CONCAT('%', #{keyword}, '%')\n"
                              "                     OR su.user_name LIKE CONCAT('%', #{keyword}, '%')\n"
                              "                     OR su.user_phone LIKE CONCAT('%', #{keyword}, '%'))\n"
                              '          )\n'
                              '        ']),
                            '\n    '],
 'selectActiveUserPage': ['\n'
                          '        SELECT d.userId AS userId,\n'
                          "               CONVERT(COALESCE(NULLIF(TRIM(su.nick_name), ''), NULLIF(TRIM(su.user_name), "
                          "''), CONCAT('用户', d.userId)) USING utf8) AS userName,\n"
                          '               su.user_phone AS userPhone,\n'
                          '               d.roleType AS roleType,\n'
                          '               d.gardenId AS gardenId,\n'
                          '               d.gardenName AS gardenName,\n'
                          '               d.activeDays AS activeDays,\n'
                          '               d.activeCount AS activeCount,\n'
                          '               d.durationMinutes AS durationMinutes,\n'
                          '               d.firstActiveTime AS firstActiveTime,\n'
                          '               d.lastActiveTime AS lastActiveTime\n'
                          '        FROM (\n'
                          '            SELECT uda.user_id AS userId,\n'
                          '                   MAX(uda.role_type) AS roleType,\n'
                          '                   MAX(uda.garden_id) AS gardenId,\n'
                          '                   CONVERT(MAX(sg.garden_name) USING utf8) AS gardenName,\n'
                          '                   COUNT(DISTINCT uda.active_date) AS activeDays,\n'
                          '                   COALESCE(SUM(uda.active_count), 0) AS activeCount,\n'
                          '                   ROUND(COALESCE(SUM(uda.active_duration_seconds), 0) / 60.0) AS '
                          'durationMinutes,\n'
                          '                   MIN(uda.first_active_time) AS firstActiveTime,\n'
                          '                   MAX(uda.last_active_time) AS lastActiveTime\n'
                          '            ',
                          ('include', 'activeUserFilter', {}),
                          '\n'
                          '            GROUP BY uda.user_id\n'
                          '        ) d\n'
                          '        LEFT JOIN sys_user su ON su.user_id = d.userId AND su.del_flag = 0\n'
                          '        ',
                          ('if',
                           "sortBy == 'loginCount'",
                           ['\n            ',
                            ('if',
                             "roleType == null or roleType == '' or roleType == 'TEACHER'",
                             ['\n'
                              '                LEFT JOIN (\n'
                              '                    SELECT t.userId, COUNT(DISTINCT t.infoId) AS loginCount\n'
                              '                    FROM (\n'
                              '                        SELECT su_l.user_id AS userId, sl.info_id AS infoId\n'
                              '                        FROM sys_logininfor sl\n'
                              '                        INNER JOIN sys_user su_l ON su_l.user_name = sl.user_name AND '
                              'su_l.del_flag = 0\n'
                              "                        WHERE sl.status = '0'\n"
                              "                          AND sl.login_time >= CONCAT(#{startDate}, ' 00:00:00')\n"
                              "                          AND sl.login_time <= CONCAT(#{endDate}, ' 23:59:59')\n"
                              '                        UNION ALL\n'
                              '                        SELECT su_l.user_id AS userId, sl.info_id AS infoId\n'
                              '                        FROM sys_logininfor sl\n'
                              '                        INNER JOIN sys_user su_l ON su_l.user_phone = sl.user_name AND '
                              'su_l.del_flag = 0\n'
                              '                            AND (su_l.user_name IS NULL OR su_l.user_name != '
                              'sl.user_name)\n'
                              "                        WHERE sl.status = '0'\n"
                              "                          AND sl.login_time >= CONCAT(#{startDate}, ' 00:00:00')\n"
                              "                          AND sl.login_time <= CONCAT(#{endDate}, ' 23:59:59')\n"
                              '                    ) t\n'
                              '                    GROUP BY t.userId\n'
                              '                ) tl ON tl.userId = d.userId\n'
                              '            ']),
                            '\n            ',
                            ('if',
                             "roleType == null or roleType == '' or roleType == 'PARENT'",
                             ['\n'
                              '                LEFT JOIN (\n'
                              '                    SELECT l.user_id AS userId, COUNT(1) AS loginCount\n'
                              '                    FROM sys_user_behavior_log l\n'
                              "                    WHERE l.biz_type = 'PARENT_LOGIN'\n"
                              '                      AND l.behavior_date >= #{startDate}\n'
                              '                      AND l.behavior_date <= #{endDate}\n'
                              '                    GROUP BY l.user_id\n'
                              '                ) pl ON pl.userId = d.userId\n'
                              '            ']),
                            '\n        ']),
                          '\n        WHERE 1 = 1\n        ',
                          ('if',
                           "keyword != null and keyword != ''",
                           ['\n'
                            "            AND (su.nick_name LIKE CONCAT('%', #{keyword}, '%')\n"
                            "                 OR su.user_name LIKE CONCAT('%', #{keyword}, '%')\n"
                            "                 OR su.user_phone LIKE CONCAT('%', #{keyword}, '%'))\n"
                            '        ']),
                          '\n        ',
                          ('choose',
                           [('when',
                             "sortBy == 'activeDays'",
                             ['\n                ORDER BY d.activeDays ',
                              ('if', "sortDir == 'ASC'", ['ASC']),
                              ('if', "sortDir != 'ASC'", ['DESC']),
                              ', d.activeCount DESC, d.userId ASC\n            ']),
                            ('when',
                             "sortBy == 'durationMinutes'",
                             ['\n                ORDER BY d.durationMinutes ',
                              ('if', "sortDir == 'ASC'", ['ASC']),
                              ('if', "sortDir != 'ASC'", ['DESC']),
                              ', d.activeDays DESC, d.userId ASC\n            ']),
                            ('when',
                             "sortBy == 'loginCount'",
                             ['\n                ',
                              ('choose',
                               [('when',
                                 "roleType == 'TEACHER'",
                                 ['\n                        ORDER BY COALESCE(tl.loginCount, 0) ',
                                  ('if', "sortDir == 'ASC'", ['ASC']),
                                  ('if', "sortDir != 'ASC'", ['DESC']),
                                  ', d.activeDays DESC, d.userId ASC\n                    ']),
                                ('when',
                                 "roleType == 'PARENT'",
                                 ['\n                        ORDER BY COALESCE(pl.loginCount, 0) ',
                                  ('if', "sortDir == 'ASC'", ['ASC']),
                                  ('if', "sortDir != 'ASC'", ['DESC']),
                                  ', d.activeDays DESC, d.userId ASC\n                    ']),
                                ('otherwise',
                                 None,
                                 ['\n'
                                  "                        ORDER BY (CASE WHEN d.roleType = 'PARENT' THEN "
                                  "COALESCE(pl.loginCount, 0) WHEN d.roleType = 'TEACHER' THEN COALESCE(tl.loginCount, "
                                  '0) ELSE COALESCE(tl.loginCount, pl.loginCount, 0) END) ',
                                  ('if', "sortDir == 'ASC'", ['ASC']),
                                  ('if', "sortDir != 'ASC'", ['DESC']),
                                  ', d.activeDays DESC, d.userId ASC\n                    '])]),
                              '\n            ']),
                            ('otherwise',
                             None,
                             ['\n'
                              '                ORDER BY d.activeDays DESC, d.activeCount DESC, d.userId ASC\n'
                              '            '])]),
                          '\n        LIMIT #{offset}, #{limit}\n    '],
 'selectActivitySummary': ['\n'
                           '        SELECT\n'
                           '            #{statDate} AS statDate,\n'
                           '            COALESCE(act.dau, 0) AS dau,\n'
                           '            COALESCE(act.wau, 0) AS wau,\n'
                           '            COALESCE(act.mau, 0) AS mau,\n'
                           '            COALESCE(act.wauTeachers, 0) AS wauTeachers,\n'
                           '            COALESCE(act.wauParents, 0) AS wauParents,\n'
                           '            COALESCE(act.mauTeachers, 0) AS mauTeachers,\n'
                           '            COALESCE(act.mauParents, 0) AS mauParents,\n'
                           '            COALESCE(act.activeTeachers, 0) AS activeTeachers,\n'
                           '            COALESCE(tc.totalTeachers, 0) AS totalTeachers,\n'
                           '            CASE WHEN COALESCE(tc.totalTeachers, 0) > 0\n'
                           '                THEN LEAST(100.0, ROUND(COALESCE(act.activeTeachers, 0) * 100.0 / '
                           'tc.totalTeachers, 1))\n'
                           '                ELSE 0 END AS teacherActiveRate,\n'
                           '            COALESCE(act.activeParents, 0) AS activeParents,\n'
                           '            COALESCE(pc.totalParents, 0) AS totalParents,\n'
                           '            CASE WHEN COALESCE(pc.totalParents, 0) > 0\n'
                           '                THEN LEAST(100.0, ROUND(COALESCE(act.activeParents, 0) * 100.0 / '
                           'pc.totalParents, 1))\n'
                           '                ELSE 0 END AS parentActiveRate,\n'
                           '            ROUND(COALESCE(act.totalDurationSeconds, 0) / 60.0, 1) AS '
                           'totalDurationMinutes,\n'
                           '            ROUND(COALESCE(act.teacherDurationSeconds, 0) / 60.0, 1) AS '
                           'teacherDurationMinutes,\n'
                           '            ROUND(COALESCE(act.parentDurationSeconds, 0) / 60.0, 1) AS '
                           'parentDurationMinutes,\n'
                           '            CASE WHEN COALESCE(act.dau, 0) > 0\n'
                           '                THEN ROUND(COALESCE(act.totalDurationSeconds, 0) / 60.0 / act.dau, 1)\n'
                           '                ELSE 0 END AS avgDurationMinutes,\n'
                           '            COALESCE(bh.dailyBehaviorUsers, 0) AS dailyBehaviorUsers,\n'
                           '            COALESCE(bh.dailyParentLoginUsers, 0) AS dailyParentLoginUsers,\n'
                           '            COALESCE(lg.dailyLoginUsers, 0) AS dailyLoginUsers\n'
                           '        FROM (SELECT 1 AS k) base\n'
                           '        LEFT JOIN (\n'
                           '            SELECT\n'
                           '                COUNT(DISTINCT CASE WHEN uda.active_date = #{statDate} THEN uda.user_id '
                           'END) AS dau,\n'
                           '                COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL '
                           '6 DAY) AND uda.active_date <= #{statDate} THEN uda.user_id END) AS wau,\n'
                           '                COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL '
                           '29 DAY) AND uda.active_date <= #{statDate} THEN uda.user_id END) AS mau,\n'
                           '                COUNT(DISTINCT CASE WHEN uda.active_date = #{statDate} AND uda.role_type = '
                           "'TEACHER' THEN uda.user_id END) AS activeTeachers,\n"
                           '                COUNT(DISTINCT CASE WHEN uda.active_date = #{statDate} AND uda.role_type = '
                           "'PARENT' THEN uda.user_id END) AS activeParents,\n"
                           '                COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL '
                           "6 DAY) AND uda.active_date <= #{statDate} AND uda.role_type = 'TEACHER' THEN uda.user_id "
                           'END) AS wauTeachers,\n'
                           '                COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL '
                           "6 DAY) AND uda.active_date <= #{statDate} AND uda.role_type = 'PARENT' THEN uda.user_id "
                           'END) AS wauParents,\n'
                           '                COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL '
                           "29 DAY) AND uda.active_date <= #{statDate} AND uda.role_type = 'TEACHER' THEN uda.user_id "
                           'END) AS mauTeachers,\n'
                           '                COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL '
                           "29 DAY) AND uda.active_date <= #{statDate} AND uda.role_type = 'PARENT' THEN uda.user_id "
                           'END) AS mauParents,\n'
                           '                SUM(CASE WHEN uda.active_date = #{statDate} THEN '
                           'COALESCE(uda.active_duration_seconds, 0) ELSE 0 END) AS totalDurationSeconds,\n'
                           "                SUM(CASE WHEN uda.active_date = #{statDate} AND uda.role_type = 'TEACHER' "
                           'THEN COALESCE(uda.active_duration_seconds, 0) ELSE 0 END) AS teacherDurationSeconds,\n'
                           "                SUM(CASE WHEN uda.active_date = #{statDate} AND uda.role_type = 'PARENT' "
                           'THEN COALESCE(uda.active_duration_seconds, 0) ELSE 0 END) AS parentDurationSeconds\n'
                           '            FROM sys_user_daily_active uda\n'
                           '            ',
                           ('if',
                            "q != null and ((q.salesperson != null and q.salesperson != '') or (q.cityName != null "
                            "and q.cityName != '') or (q.organName != null and q.organName != '') or (q.gardenName "
                            "!= null and q.gardenName != ''))",
                            ['\n'
                             '                LEFT JOIN sys_organ so ON so.organ_id = uda.organ_id AND so.del_flag = 0\n'
                             '                LEFT JOIN sys_garden sg ON sg.garden_id = uda.garden_id AND sg.del_flag = 0\n'
                             '            ']),
                           '\n            WHERE uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 29 DAY)\n'
                           '              AND uda.active_date <= #{statDate}\n'
                           '              AND (uda.organ_id IS NULL OR uda.organ_id != 1)\n'
                           '            ',
                           ('if',
                            'q != null and q.organId != null',
                            ['\n                AND uda.organ_id = #{q.organId}\n            ']),
                           '\n            ',
                           ('if',
                            'q != null and q.gardenId != null',
                            ['\n                AND uda.garden_id = #{q.gardenId}\n            ']),
                           '\n            ',
                           ('include', 'activityOrganGardenFilter', {}),
                           '\n'
                           '        ) act ON 1=1\n'
                           '        LEFT JOIN (\n'
                           '            SELECT COUNT(DISTINCT stu.user_id) AS totalTeachers\n'
                           '            FROM sys_garden_teacher sgt\n'
                           '            INNER JOIN sys_teacher st ON st.teacher_id = sgt.teacher_id AND st.del_flag = '
                           '0\n'
                           '            INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag = 0\n'
                           '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                           'so.organ_id != 1\n'
                           '            INNER JOIN sys_teacher_user stu ON stu.teacher_id = sgt.teacher_id\n'
                           '            WHERE sgt.teacher_status = 0\n'
                           '            ',
                           ('if',
                            'q != null and q.organId != null',
                            ['\n                AND sg.organ_id = #{q.organId}\n            ']),
                           '\n            ',
                           ('if',
                            'q != null and q.gardenId != null',
                            ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                           '\n            ',
                           ('include', 'activityOrganGardenFilter', {}),
                           '\n'
                           '        ) tc ON 1=1\n'
                           '        LEFT JOIN (\n'
                           '            SELECT COUNT(DISTINCT ssu.user_id) AS totalParents\n'
                           '            FROM sys_student_user ssu\n'
                           '            INNER JOIN sys_student ss ON ss.student_id = ssu.student_id AND ss.del_flag = '
                           '0\n'
                           '            INNER JOIN sys_garden sg ON sg.garden_id = ss.garden_id AND sg.del_flag = 0\n'
                           '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                           'so.organ_id != 1\n'
                           '            WHERE 1=1\n'
                           '            ',
                           ('if',
                            'q != null and q.organId != null',
                            ['\n                AND sg.organ_id = #{q.organId}\n            ']),
                           '\n            ',
                           ('if',
                            'q != null and q.gardenId != null',
                            ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                           '\n            ',
                           ('include', 'activityOrganGardenFilter', {}),
                           '\n'
                           '        ) pc ON 1=1\n'
                           '        LEFT JOIN (\n'
                           '            SELECT\n'
                           '                COUNT(DISTINCT l.user_id) AS dailyBehaviorUsers,\n'
                           "                COUNT(DISTINCT CASE WHEN l.biz_type = 'PARENT_LOGIN' THEN l.user_id END) "
                           'AS dailyParentLoginUsers\n'
                           '            FROM sys_user_behavior_log l\n'
                           '            ',
                           ('if',
                            "q != null and ((q.salesperson != null and q.salesperson != '') or (q.cityName != null "
                            "and q.cityName != '') or (q.organName != null and q.organName != '') or (q.gardenName "
                            "!= null and q.gardenName != ''))",
                            ['\n'
                             '                LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                             '                LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = 0\n'
                             '            ']),
                           '\n            WHERE l.behavior_date = #{statDate}\n'
                           '              AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                           '            ',
                           ('if',
                            'q != null and q.organId != null',
                            ['\n                AND l.organ_id = #{q.organId}\n            ']),
                           '\n            ',
                           ('if',
                            'q != null and q.gardenId != null',
                            ['\n                AND l.garden_id = #{q.gardenId}\n            ']),
                           '\n            ',
                           ('include', 'activityOrganGardenFilter', {}),
                           '\n'
                           '        ) bh ON 1=1\n'
                           '        LEFT JOIN (\n'
                           '            SELECT COUNT(DISTINCT sl.user_name) AS dailyLoginUsers\n'
                           '            FROM sys_logininfor sl\n'
                           "            WHERE sl.status = '0'\n"
                           "              AND sl.login_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                           "              AND sl.login_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                           '            ',
                           ('if',
                            'q != null and (q.organId != null or q.gardenId != null or (q.salesperson != null and '
                            "q.salesperson != '') or (q.cityName != null and q.cityName != '') or (q.organName != null "
                            "and q.organName != '') or (q.gardenName != null and q.gardenName != ''))",
                            ['\n'
                             '                AND (\n'
                             '                    EXISTS (\n'
                             '                        SELECT 1\n'
                             '                        FROM sys_user su\n'
                             '                        INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                             '                        INNER JOIN sys_garden_teacher sgt ON sgt.teacher_id = '
                             'stu.teacher_id AND sgt.teacher_status = 0\n'
                             '                        INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND '
                             'sg.del_flag = 0\n'
                             '                        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND '
                             'so.del_flag = 0 AND so.organ_id != 1\n'
                             '                        WHERE su.user_name = sl.user_name\n'
                             '                          AND su.del_flag = 0\n'
                             '                        ',
                             ('include', 'hourlyLoginScopeFilter', {}),
                             '\n'
                             '                    )\n'
                             '                    OR EXISTS (\n'
                             '                        SELECT 1\n'
                             '                        FROM sys_user su\n'
                             '                        INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                             '                        INNER JOIN sys_garden_teacher sgt ON sgt.teacher_id = '
                             'stu.teacher_id AND sgt.teacher_status = 0\n'
                             '                        INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND '
                             'sg.del_flag = 0\n'
                             '                        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND '
                             'so.del_flag = 0 AND so.organ_id != 1\n'
                             '                        WHERE su.user_phone = sl.user_name\n'
                             '                          AND su.del_flag = 0\n'
                             '                        ',
                             ('include', 'hourlyLoginScopeFilter', {}),
                             '\n                    )\n                )\n            ']),
                           '\n        ) lg ON 1=1\n    '],
 'selectActivitySummaryAct': ['\n'
                              '        SELECT\n'
                              '            COUNT(DISTINCT CASE WHEN uda.active_date = #{statDate} THEN uda.user_id END) AS dau,\n'
                              '            COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 6 DAY) AND uda.active_date <= #{statDate} THEN uda.user_id END) AS wau,\n'
                              '            COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 29 DAY) AND uda.active_date <= #{statDate} THEN uda.user_id END) AS mau,\n'
                              "            COUNT(DISTINCT CASE WHEN uda.active_date = #{statDate} AND uda.role_type = 'TEACHER' THEN uda.user_id END) AS activeTeachers,\n"
                              "            COUNT(DISTINCT CASE WHEN uda.active_date = #{statDate} AND uda.role_type = 'PARENT' THEN uda.user_id END) AS activeParents,\n"
                              "            COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 6 DAY) AND uda.active_date <= #{statDate} AND uda.role_type = 'TEACHER' THEN uda.user_id END) AS wauTeachers,\n"
                              "            COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 6 DAY) AND uda.active_date <= #{statDate} AND uda.role_type = 'PARENT' THEN uda.user_id END) AS wauParents,\n"
                              "            COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 29 DAY) AND uda.active_date <= #{statDate} AND uda.role_type = 'TEACHER' THEN uda.user_id END) AS mauTeachers,\n"
                              "            COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 29 DAY) AND uda.active_date <= #{statDate} AND uda.role_type = 'PARENT' THEN uda.user_id END) AS mauParents,\n"
                              '            SUM(CASE WHEN uda.active_date = #{statDate} THEN COALESCE(uda.active_duration_seconds, 0) ELSE 0 END) AS totalDurationSeconds,\n'
                              "            SUM(CASE WHEN uda.active_date = #{statDate} AND uda.role_type = 'TEACHER' THEN COALESCE(uda.active_duration_seconds, 0) ELSE 0 END) AS teacherDurationSeconds,\n"
                              "            SUM(CASE WHEN uda.active_date = #{statDate} AND uda.role_type = 'PARENT' THEN COALESCE(uda.active_duration_seconds, 0) ELSE 0 END) AS parentDurationSeconds,\n"
                              '            COUNT(DISTINCT CASE WHEN uda.active_date = #{statDate} AND uda.pc_active = 1 THEN uda.user_id END) AS pcDau,\n'
                              '            COUNT(DISTINCT CASE WHEN uda.active_date = #{statDate} AND uda.mp_active = 1 THEN uda.user_id END) AS mpDau,\n'
                              '            COUNT(DISTINCT CASE WHEN uda.active_date = #{statDate} AND uda.pc_active = 1 AND uda.mp_active = 1 THEN uda.user_id END) AS dualDau,\n'
                              '            COUNT(DISTINCT CASE WHEN uda.active_date = #{statDate} AND COALESCE(uda.pc_active, 0) = 0 AND COALESCE(uda.mp_active, 0) = 0 THEN uda.user_id END) AS unknownDau,\n'
                              '            COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 6 DAY) AND uda.active_date <= #{statDate} AND uda.pc_active = 1 THEN uda.user_id END) AS pcWau,\n'
                              '            COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 6 DAY) AND uda.active_date <= #{statDate} AND uda.mp_active = 1 THEN uda.user_id END) AS mpWau,\n'
                              '            COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 29 DAY) AND uda.active_date <= #{statDate} AND uda.pc_active = 1 THEN uda.user_id END) AS pcMau,\n'
                              '            COUNT(DISTINCT CASE WHEN uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 29 DAY) AND uda.active_date <= #{statDate} AND uda.mp_active = 1 THEN uda.user_id END) AS mpMau\n'
                              '        FROM sys_user_daily_active uda\n'
                              '        ',
                              ('if',
                               "q != null and ((q.salesperson != null and q.salesperson != '') or (q.cityName != null "
                               "and q.cityName != '') or (q.organName != null and q.organName != '') or (q.gardenName "
                               "!= null and q.gardenName != ''))",
                               ['\n'
                                '            LEFT JOIN sys_organ so ON so.organ_id = uda.organ_id AND so.del_flag = 0\n'
                                '            LEFT JOIN sys_garden sg ON sg.garden_id = uda.garden_id AND sg.del_flag = 0\n'
                                '        ']),
                              '\n        WHERE uda.active_date >= DATE_SUB(#{statDate}, INTERVAL 29 DAY)\n'
                              '          AND uda.active_date <= #{statDate}\n'
                              '          AND (uda.organ_id IS NULL OR uda.organ_id != 1)\n'
                              '        ',
                              ('if', 'q != null and q.organId != null', ['\n            AND uda.organ_id = #{q.organId}\n        ']),
                              '\n        ',
                              ('if', 'q != null and q.gardenId != null', ['\n            AND uda.garden_id = #{q.gardenId}\n        ']),
                              '\n        ',
                              ('include', 'activityOrganGardenFilter', {}),
                              '\n    '],
 'selectActivitySummaryTeachers': ['\n'
                                   '        SELECT COUNT(DISTINCT stu.user_id) AS totalTeachers\n'
                                   '        FROM sys_garden_teacher sgt\n'
                                   '        INNER JOIN sys_teacher st ON st.teacher_id = sgt.teacher_id AND st.del_flag = 0\n'
                                   '        INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag = 0\n'
                                   '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != 1\n'
                                   '        INNER JOIN sys_teacher_user stu ON stu.teacher_id = sgt.teacher_id\n'
                                   '        WHERE sgt.teacher_status = 0\n'
                                   '        ',
                                   ('if', 'q != null and q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                                   '\n        ',
                                   ('if', 'q != null and q.gardenId != null', ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
                                   '\n        ',
                                   ('include', 'activityOrganGardenFilter', {}),
                                   '\n    '],
 'selectActivitySummaryParents': ['\n'
                                  '        SELECT COUNT(DISTINCT ssu.user_id) AS totalParents\n'
                                  '        FROM sys_student_user ssu\n'
                                  '        INNER JOIN sys_student ss ON ss.student_id = ssu.student_id AND ss.del_flag = 0\n'
                                  '        INNER JOIN sys_garden sg ON sg.garden_id = ss.garden_id AND sg.del_flag = 0\n'
                                  '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != 1\n'
                                  '        WHERE 1=1\n'
                                  '        ',
                                  ('if', 'q != null and q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                                  '\n        ',
                                  ('if', 'q != null and q.gardenId != null', ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
                                  '\n        ',
                                  ('include', 'activityOrganGardenFilter', {}),
                                  '\n    '],
 'selectActivitySummaryBehavior': ['\n'
                                   '        SELECT\n'
                                   '            COUNT(DISTINCT l.user_id) AS dailyBehaviorUsers,\n'
                                   "            COUNT(DISTINCT CASE WHEN l.biz_type = 'PARENT_LOGIN' THEN l.user_id END) AS dailyParentLoginUsers\n"
                                   '        FROM sys_user_behavior_log l\n'
                                   '        ',
                                   ('if',
                                    "q != null and ((q.salesperson != null and q.salesperson != '') or (q.cityName != null "
                                    "and q.cityName != '') or (q.organName != null and q.organName != '') or (q.gardenName "
                                    "!= null and q.gardenName != ''))",
                                    ['\n'
                                     '            LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                                     '            LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = 0\n'
                                     '        ']),
                                   '\n        WHERE l.behavior_date = #{statDate}\n'
                                   '          AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                                   '        ',
                                   ('if', 'q != null and q.organId != null', ['\n            AND l.organ_id = #{q.organId}\n        ']),
                                   '\n        ',
                                   ('if', 'q != null and q.gardenId != null', ['\n            AND l.garden_id = #{q.gardenId}\n        ']),
                                   '\n        ',
                                   ('include', 'activityOrganGardenFilter', {}),
                                   '\n    '],
 'selectActivitySummaryLogin': ['\n'
                                '        SELECT COUNT(DISTINCT sl.user_name) AS dailyLoginUsers\n'
                                '        FROM sys_logininfor sl\n'
                                "        WHERE sl.status = '0'\n"
                                "          AND sl.login_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                                "          AND sl.login_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                                '        ',
                                ('if',
                                 'q != null and (q.organId != null or q.gardenId != null or (q.salesperson != null and '
                                 "q.salesperson != '') or (q.cityName != null and q.cityName != '') or (q.organName != null "
                                 "and q.organName != '') or (q.gardenName != null and q.gardenName != ''))",
                                 ['\n'
                                  '            AND (\n'
                                  '                EXISTS (\n'
                                  '                    SELECT 1\n'
                                  '                    FROM sys_user su\n'
                                  '                    INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                                  '                    INNER JOIN sys_garden_teacher sgt ON sgt.teacher_id = stu.teacher_id AND sgt.teacher_status = 0\n'
                                  '                    INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag = 0\n'
                                  '                    INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != 1\n'
                                  '                    WHERE su.user_name = sl.user_name\n'
                                  '                      AND su.del_flag = 0\n'
                                  '                    ',
                                  ('include', 'hourlyLoginScopeFilter', {}),
                                  '\n                )\n'
                                  '                OR EXISTS (\n'
                                  '                    SELECT 1\n'
                                  '                    FROM sys_user su\n'
                                  '                    INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                                  '                    INNER JOIN sys_garden_teacher sgt ON sgt.teacher_id = stu.teacher_id AND sgt.teacher_status = 0\n'
                                  '                    INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag = 0\n'
                                  '                    INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != 1\n'
                                  '                    WHERE su.user_phone = sl.user_name\n'
                                  '                      AND su.del_flag = 0\n'
                                  '                    ',
                                  ('include', 'hourlyLoginScopeFilter', {}),
                                  '\n                )\n            )\n        ']),
                                '\n    '],
 'selectActivityTrend': ['\n'
                         '        SELECT\n'
                         '            DATE_FORMAT(uda.active_date, #{dateFormat}) AS statPeriod,\n'
                         '            COUNT(DISTINCT uda.user_id) AS activeUsers,\n'
                         "            COUNT(DISTINCT CASE WHEN uda.role_type = 'TEACHER' THEN uda.user_id END) AS "
                         'activeTeachers,\n'
                         "            COUNT(DISTINCT CASE WHEN uda.role_type = 'PARENT' THEN uda.user_id END) AS "
                         'activeParents,\n'
                         '            ROUND(COALESCE(SUM(uda.active_duration_seconds), 0) / 60.0, 1) AS '
                         'totalDurationMinutes,\n'
                         '            CASE WHEN COUNT(DISTINCT uda.user_id) > 0\n'
                         '                THEN ROUND(COALESCE(SUM(uda.active_duration_seconds), 0) / 60.0 / '
                         'COUNT(DISTINCT uda.user_id), 1)\n'
                         '                ELSE 0 END AS avgDurationMinutes,\n'
                         '            COUNT(DISTINCT CASE WHEN uda.pc_active = 1 THEN uda.user_id END) AS pcActiveUsers,\n'
                         '            COUNT(DISTINCT CASE WHEN uda.mp_active = 1 THEN uda.user_id END) AS mpActiveUsers,\n'
                         '            COUNT(DISTINCT CASE WHEN uda.pc_active = 1 AND uda.mp_active = 1 THEN uda.user_id END) AS dualActiveUsers\n'
                         '        FROM sys_user_daily_active uda\n'
                         '        ',
                         ('if',
                          "q != null and ((q.salesperson != null and q.salesperson != '') or (q.cityName != null "
                          "and q.cityName != '') or (q.organName != null and q.organName != '') or (q.gardenName "
                          "!= null and q.gardenName != ''))",
                          ['\n'
                           '            LEFT JOIN sys_organ so ON so.organ_id = uda.organ_id AND so.del_flag = 0\n'
                           '            LEFT JOIN sys_garden sg ON sg.garden_id = uda.garden_id AND sg.del_flag = 0\n'
                           '        ']),
                         '\n        WHERE (uda.organ_id IS NULL OR uda.organ_id != 1)\n'
                         '        ',
                         ('if',
                          "q != null and q.startDate != null and q.startDate != ''",
                          ['\n            AND uda.active_date >= #{q.startDate}\n        ']),
                         '\n        ',
                         ('if',
                          "q != null and q.endDate != null and q.endDate != ''",
                          ['\n            AND uda.active_date <= #{q.endDate}\n        ']),
                         '\n        ',
                         ('if',
                          'q != null and q.organId != null',
                          ['\n            AND uda.organ_id = #{q.organId}\n        ']),
                         '\n        ',
                         ('if',
                          'q != null and q.gardenId != null',
                          ['\n            AND uda.garden_id = #{q.gardenId}\n        ']),
                         '\n        ',
                         ('include', 'activityOrganGardenFilter', {}),
                         '\n'
                         '        GROUP BY DATE_FORMAT(uda.active_date, #{dateFormat})\n'
                         '        ORDER BY statPeriod ASC\n'
                         '    '],
 'selectEarliestActiveDate': ['\n'
                              "        SELECT DATE_FORMAT(MIN(uda.active_date), '%Y-%m-%d')\n"
                              '        FROM sys_user_daily_active uda\n'
                              '        LEFT JOIN sys_organ so ON so.organ_id = uda.organ_id AND so.del_flag = 0\n'
                              '        LEFT JOIN sys_garden sg ON sg.garden_id = uda.garden_id AND sg.del_flag = 0\n'
                              '        WHERE uda.active_date >= #{startDate}\n'
                              '          AND uda.active_date <= #{endDate}\n'
                              '          AND (uda.organ_id IS NULL OR uda.organ_id != 1)\n'
                              '        ',
                              ('if',
                               "roleType != null and roleType != ''",
                               ['\n            AND uda.role_type = #{roleType}\n        ']),
                              '\n        ',
                              ('if',
                               'q != null and q.organId != null',
                               ['\n            AND uda.organ_id = #{q.organId}\n        ']),
                              '\n        ',
                              ('if',
                               'q != null and q.gardenId != null',
                               ['\n            AND uda.garden_id = #{q.gardenId}\n        ']),
                              '\n        ',
                              ('include', 'activityOrganGardenFilter', {}),
                              '\n    '],
 'selectGardenLoginSummary': ['\n'
                              '        SELECT uda.garden_id AS gardenId,\n'
                              '               CONVERT(MAX(sg.garden_name) USING utf8) AS gardenName,\n'
                              '               CONVERT(MAX(so.salesperson) USING utf8) AS salesperson,\n'
                              "               COUNT(DISTINCT CASE WHEN uda.role_type = 'TEACHER' THEN uda.user_id END) AS "
                              'teacherLoginCount,\n'
                              "               COUNT(DISTINCT CASE WHEN uda.role_type = 'PARENT' THEN uda.user_id END) AS "
                              'parentLoginCount,\n'
                              "               COUNT(DISTINCT CASE WHEN uda.role_type IS NULL OR uda.role_type = '' OR "
                              "uda.role_type NOT IN ('TEACHER', 'PARENT') THEN uda.user_id END) AS unknownLoginCount,\n"
                              "               COUNT(DISTINCT CASE WHEN uda.role_type = 'TEACHER' THEN CONCAT(uda.user_id, '_', uda.active_date) END) AS "
                              'teacherLoginDays,\n'
                              "               COUNT(DISTINCT CASE WHEN uda.role_type = 'PARENT' THEN CONCAT(uda.user_id, '_', uda.active_date) END) AS "
                              'parentLoginDays,\n'
                              "               DATE_FORMAT(MIN(uda.active_date), '%Y-%m-%d') AS firstLoginDate,\n"
                              "               DATE_FORMAT(MAX(uda.active_date), '%Y-%m-%d') AS lastLoginDate,\n"
                              '               COUNT(DISTINCT CASE WHEN uda.pc_active = 1 THEN uda.user_id END) AS pcUsers,\n'
                              '               COUNT(DISTINCT CASE WHEN uda.mp_active = 1 THEN uda.user_id END) AS mpUsers,\n'
                              '               COUNT(DISTINCT CASE WHEN uda.pc_active = 1 AND uda.mp_active = 1 THEN uda.user_id END) AS dualUsers\n'
                              '        FROM sys_user_daily_active uda\n'
                              '        LEFT JOIN sys_garden sg ON sg.garden_id = uda.garden_id AND sg.del_flag = 0\n'
                              '        LEFT JOIN sys_organ so ON so.organ_id = uda.organ_id AND so.del_flag = 0\n'
                              '        WHERE uda.active_date >= #{q.startDate}\n'
                              '          AND uda.active_date <= #{q.endDate}\n'
                              '          AND (uda.organ_id IS NULL OR uda.organ_id != 1)\n'
                              '        ',
                              ('if',
                               'q != null and q.organId != null',
                               ['\n            AND uda.organ_id = #{q.organId}\n        ']),
                              '\n        ',
                              ('if',
                               'q != null and q.gardenId != null',
                               ['\n            AND uda.garden_id = #{q.gardenId}\n        ']),
                              '\n        ',
                              ('include', 'activityOrganGardenFilter', {}),
                              '\n'
                              '        GROUP BY uda.garden_id\n'
                              "        ORDER BY (COUNT(DISTINCT CASE WHEN uda.role_type = 'TEACHER' THEN uda.user_id END)\n"
                              "               + COUNT(DISTINCT CASE WHEN uda.role_type = 'PARENT' THEN uda.user_id END)) "
                              'DESC, uda.garden_id\n'
                              '    '],
 'selectGardenLoginUsers': ['\n'
                            '        SELECT d.user_id AS userId,\n'
                            '               CONVERT(COALESCE(su.nick_name, su.user_name) USING utf8) AS userName,\n'
                            '               su.user_phone AS userPhone,\n'
                            "               CASE WHEN d.role_type IS NULL OR d.role_type = '' THEN 'UNKNOWN' ELSE "
                            'd.role_type END AS roleType,\n'
                            '               COUNT(DISTINCT d.active_date) AS activeDays,\n'
                            '               MIN(d.first_active_time) AS firstActiveTime,\n'
                            '               MAX(d.last_active_time) AS lastActiveTime\n'
                            '        FROM sys_user_daily_active d\n'
                            '        LEFT JOIN sys_user su ON su.user_id = d.user_id AND su.del_flag = 0\n'
                            '        WHERE d.garden_id = #{gardenId}\n'
                            '          AND d.active_date >= #{startDate}\n'
                            '          AND d.active_date <= #{endDate}\n'
                            '        ',
                            ('if',
                             "roleType != null and roleType != '' and roleType != 'ALL'",
                             ['\n            AND d.role_type = #{roleType}\n        ']),
                            '\n'
                            '        GROUP BY d.user_id, d.role_type, su.nick_name, su.user_name, su.user_phone\n'
                            '        ORDER BY activeDays DESC, lastActiveTime DESC\n'
                            '        LIMIT #{limit}\n'
                            '    '],
 'selectGardenLoginUsersPage': ['\n'
                                '        SELECT d.user_id AS userId,\n'
                                '               CONVERT(COALESCE(su.nick_name, su.user_name) USING utf8) AS userName,\n'
                                '               su.user_phone AS userPhone,\n'
                                "               CASE WHEN d.role_type IS NULL OR d.role_type = '' THEN 'UNKNOWN' ELSE "
                                'd.role_type END AS roleType,\n'
                                '               COUNT(DISTINCT d.active_date) AS activeDays,\n'
                                '               MIN(d.first_active_time) AS firstActiveTime,\n'
                                '               MAX(d.last_active_time) AS lastActiveTime,\n'
                                '               MAX(COALESCE(d.pc_active, 0)) AS pcActive,\n'
                                '               MAX(COALESCE(d.mp_active, 0)) AS mpActive\n'
                                '        FROM sys_user_daily_active d\n'
                                '        LEFT JOIN sys_user su ON su.user_id = d.user_id AND su.del_flag = 0\n'
                                '        WHERE d.garden_id = #{gardenId}\n'
                                '          AND d.active_date >= #{startDate}\n'
                                '          AND d.active_date <= #{endDate}\n'
                                '        ',
                                ('if',
                                 "roleType != null and roleType != '' and roleType != 'ALL'",
                                 ['\n            AND d.role_type = #{roleType}\n        ']),
                                '\n'
                                '        GROUP BY d.user_id, d.role_type, su.nick_name, su.user_name, su.user_phone\n'
                                '        ORDER BY activeDays DESC, lastActiveTime DESC\n'
                                '        LIMIT #{offset}, #{limit}\n'
                                '    '],
 'selectHourlyActiveUserPage': ['\n'
                                '        SELECT b.userId AS userId,\n'
                                "               CONVERT(COALESCE(NULLIF(TRIM(su.nick_name), ''), "
                                "NULLIF(TRIM(su.user_name), ''), CONCAT('用户', b.userId)) USING utf8) AS userName,\n"
                                '               su.user_phone AS userPhone,\n'
                                '               b.roleType AS roleType,\n'
                                '               b.gardenId AS gardenId,\n'
                                '               b.gardenName AS gardenName,\n'
                                '               b.pv AS pv,\n'
                                '               b.firstActiveTime AS firstActiveTime,\n'
                                '               b.lastActiveTime AS lastActiveTime\n'
                                '        FROM (\n'
                                '            SELECT l.user_id AS userId,\n'
                                '                   CASE WHEN MAX(CASE WHEN COALESCE(l.app_code, 0) = 20001 THEN 1 '
                                "ELSE 0 END) = 1 THEN 'PARENT'\n"
                                '                        WHEN MAX(CASE WHEN COALESCE(l.app_code, 0) BETWEEN 10000 AND '
                                "10019 THEN 1 ELSE 0 END) = 1 THEN 'TEACHER'\n"
                                "                        ELSE 'UNKNOWN' END AS roleType,\n"
                                '                   MAX(l.garden_id) AS gardenId,\n'
                                '                   CONVERT(MAX(sg.garden_name) USING utf8) AS gardenName,\n'
                                '                   COUNT(*) AS pv,\n'
                                '                   MIN(l.create_time) AS firstActiveTime,\n'
                                '                   MAX(l.create_time) AS lastActiveTime\n'
                                '            ',
                                ('include', 'hourlyActiveUserFilter', {}),
                                '\n'
                                '            GROUP BY l.user_id\n'
                                '        ) b\n'
                                '        LEFT JOIN sys_user su ON su.user_id = b.userId AND su.del_flag = 0\n'
                                '        WHERE 1 = 1\n'
                                '        ',
                                ('if',
                                 "keyword != null and keyword != ''",
                                 ['\n'
                                  "          AND (su.nick_name LIKE CONCAT('%', #{keyword}, '%')\n"
                                  "               OR su.user_name LIKE CONCAT('%', #{keyword}, '%')\n"
                                  "               OR su.user_phone LIKE CONCAT('%', #{keyword}, '%'))\n"
                                  '        ']),
                                '\n'
                                '        ORDER BY b.lastActiveTime DESC, b.pv DESC, b.userId ASC\n'
                                '        LIMIT #{offset}, #{limit}\n'
                                '    '],
 'selectHourlyBehavior': ['\n'
                          '        SELECT\n'
                          "            LPAD(HOUR(l.create_time), 2, '0') AS hour,\n"
                          '            COUNT(DISTINCT l.user_id) AS activeUsers,\n'
                          '            COUNT(*) AS pv,\n'
                          '            COUNT(DISTINCT CASE WHEN COALESCE(l.app_code, 0) = 20001 THEN l.user_id END) AS '
                          'activeParents,\n'
                          '            COUNT(DISTINCT CASE WHEN COALESCE(l.app_code, 0) <> 20001 THEN l.user_id END) '
                          'AS activeTeachers,\n'
                          '            COUNT(DISTINCT CASE WHEN COALESCE(l.app_code, 0) = 20001 AND l.biz_type = '
                          "'PARENT_LOGIN' THEN l.user_id END) AS parentLoginUsers,\n"
                          "            COUNT(CASE WHEN COALESCE(l.app_code, 0) = 20001 AND l.biz_type = 'PARENT_LOGIN' "
                          'THEN 1 END) AS parentLoginCount\n'
                          '        FROM sys_user_behavior_log l\n'
                          '        ',
                          ('if',
                           "q != null and ((q.salesperson != null and q.salesperson != '') or (q.cityName != null and "
                           "q.cityName != '') or (q.organName != null and q.organName != '') or (q.gardenName != null "
                           "and q.gardenName != ''))",
                           ['\n'
                            '            LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                            '            LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = 0\n'
                            '        ']),
                          '\n'
                          '        WHERE l.behavior_date = #{statDate}\n'
                          '          AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                          '        ',
                          ('if',
                           'q != null and q.organId != null',
                           ['\n            AND l.organ_id = #{q.organId}\n        ']),
                          '\n        ',
                          ('if',
                           'q != null and q.gardenId != null',
                           ['\n            AND l.garden_id = #{q.gardenId}\n        ']),
                          '\n        ',
                          ('include', 'activityOrganGardenFilter', {}),
                          "\n        GROUP BY LPAD(HOUR(l.create_time), 2, '0')\n        ORDER BY hour ASC\n    "],
 'selectHourlyLogin': ['\n'
                       '        SELECT\n'
                       "            LPAD(HOUR(sl.login_time), 2, '0') AS hour,\n"
                       '            COUNT(DISTINCT sl.user_name) AS teacherLoginUsers,\n'
                       '            COUNT(DISTINCT sl.info_id) AS teacherLoginCount\n'
                       '        FROM sys_logininfor sl\n'
                       "        WHERE sl.status = '0'\n"
                       "          AND sl.login_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                       "          AND sl.login_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                       '        ',
                       ('if',
                        'q != null and (q.organId != null or q.gardenId != null or (q.salesperson != null and '
                        "q.salesperson != '') or (q.cityName != null and q.cityName != '') or (q.organName != null and "
                        "q.organName != '') or (q.gardenName != null and q.gardenName != ''))",
                        ['\n'
                         '            AND (\n'
                         '                EXISTS (\n'
                         '                    SELECT 1\n'
                         '                    FROM sys_user su\n'
                         '                    INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                         '                    INNER JOIN sys_garden_teacher sgt ON sgt.teacher_id = stu.teacher_id AND '
                         'sgt.teacher_status = 0\n'
                         '                    INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag '
                         '= 0\n'
                         '                    INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 '
                         'AND so.organ_id != 1\n'
                         '                    WHERE su.user_name = sl.user_name\n'
                         '                      AND su.del_flag = 0\n'
                         '                    ',
                         ('include', 'hourlyLoginScopeFilter', {}),
                         '\n'
                         '                )\n'
                         '                OR EXISTS (\n'
                         '                    SELECT 1\n'
                         '                    FROM sys_user su\n'
                         '                    INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                         '                    INNER JOIN sys_garden_teacher sgt ON sgt.teacher_id = stu.teacher_id AND '
                         'sgt.teacher_status = 0\n'
                         '                    INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag '
                         '= 0\n'
                         '                    INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 '
                         'AND so.organ_id != 1\n'
                         '                    WHERE su.user_phone = sl.user_name\n'
                         '                      AND su.del_flag = 0\n'
                         '                    ',
                         ('include', 'hourlyLoginScopeFilter', {}),
                         '\n                )\n            )\n        ']),
                       "\n        GROUP BY LPAD(HOUR(sl.login_time), 2, '0')\n        ORDER BY hour ASC\n    "],
 'selectModuleBehaviorHot': ['\n'
                             '        SELECT\n'
                             '            COALESCE(l.app_code, 0) AS appCode,\n'
                             '            COUNT(*) AS pv,\n'
                             '            COUNT(DISTINCT l.user_id) AS uv,\n'
                             '            COALESCE(SUM(l.duration_seconds), 0) AS totalDurationSeconds\n'
                             '        FROM sys_user_behavior_log l\n'
                             '        ',
                             ('if',
                              "q != null and ((q.salesperson != null and q.salesperson != '') or (q.cityName != null "
                              "and q.cityName != '') or (q.organName != null and q.organName != '') or (q.gardenName "
                              "!= null and q.gardenName != ''))",
                              ['\n'
                               '            LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                               '            LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = 0\n'
                               '        ']),
                             '\n        WHERE (l.organ_id IS NULL OR l.organ_id != 1)\n        ',
                             ('if',
                              "q != null and q.startDate != null and q.startDate != ''",
                              ['\n            AND l.behavior_date >= #{q.startDate}\n        ']),
                             '\n        ',
                             ('if',
                              "q != null and q.endDate != null and q.endDate != ''",
                              ['\n            AND l.behavior_date <= #{q.endDate}\n        ']),
                             '\n        ',
                             ('if',
                              'q != null and q.organId != null',
                              ['\n            AND l.organ_id = #{q.organId}\n        ']),
                             '\n        ',
                             ('if',
                              'q != null and q.gardenId != null',
                              ['\n            AND l.garden_id = #{q.gardenId}\n        ']),
                             '\n        ',
                             ('include', 'activityOrganGardenFilter', {}),
                             '\n        GROUP BY COALESCE(l.app_code, 0)\n        ORDER BY pv DESC, uv DESC\n    '],
 'selectOnlineUserProfiles': ['\n'
                              '        SELECT su.user_id AS userId,\n'
                              '               CONVERT(COALESCE(su.nick_name, su.user_name) USING utf8) AS userName,\n'
                              '               su.user_phone AS userPhone,\n'
                              '               MAX(d.garden_id) AS gardenId,\n'
                              '               CONVERT(MAX(sg.garden_name) USING utf8) AS gardenName,\n'
                              '               MAX(d.role_type) AS roleType\n'
                              '        FROM sys_user su\n'
                              '        LEFT JOIN sys_user_daily_active d ON d.user_id = su.user_id AND d.active_date = '
                              'CURDATE()\n'
                              '        LEFT JOIN sys_garden sg ON sg.garden_id = d.garden_id AND sg.del_flag = 0\n'
                              '        WHERE su.del_flag = 0\n'
                              '          AND su.user_id IN\n'
                              '        ',
                              ('foreach',
                               {'close': ')',
                                'collection': 'userIds',
                                'index': None,
                                'item': 'userId',
                                'open': '(',
                                'separator': ','},
                               ['\n            #{userId}\n        ']),
                              '\n        GROUP BY su.user_id, su.nick_name, su.user_name, su.user_phone\n    '],
 'selectPageBehaviorHot': ['\n'
                           '        SELECT\n'
                           '            COALESCE(l.app_code, 0) AS appCode,\n'
                           "            COALESCE(NULLIF(TRIM(l.biz_name), ''), '未知页面') AS bizName,\n"
                           '            COUNT(*) AS pv,\n'
                           '            COUNT(DISTINCT l.user_id) AS uv,\n'
                           '            COALESCE(SUM(l.duration_seconds), 0) AS totalDurationSeconds\n'
                           '        FROM sys_user_behavior_log l\n'
                           '        ',
                           ('if',
                            "q != null and ((q.salesperson != null and q.salesperson != '') or (q.cityName != null "
                            "and q.cityName != '') or (q.organName != null and q.organName != '') or (q.gardenName "
                            "!= null and q.gardenName != ''))",
                            ['\n'
                             '            LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                             '            LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = 0\n'
                             '        ']),
                           "\n        WHERE l.biz_type = 'PAGE_VIEW'\n"
                           '          AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                           '        ',
                           ('if',
                            "q != null and q.startDate != null and q.startDate != ''",
                            ['\n            AND l.behavior_date >= #{q.startDate}\n        ']),
                           '\n        ',
                           ('if',
                            "q != null and q.endDate != null and q.endDate != ''",
                            ['\n            AND l.behavior_date <= #{q.endDate}\n        ']),
                           '\n        ',
                           ('if',
                            'q != null and q.organId != null',
                            ['\n            AND l.organ_id = #{q.organId}\n        ']),
                           '\n        ',
                           ('if',
                            'q != null and q.gardenId != null',
                            ['\n            AND l.garden_id = #{q.gardenId}\n        ']),
                           '\n        ',
                           ('include', 'activityOrganGardenFilter', {}),
                           '\n'
                           "        GROUP BY COALESCE(l.app_code, 0), COALESCE(NULLIF(TRIM(l.biz_name), ''), '未知页面')\n"
                           '        ORDER BY pv DESC, uv DESC\n'
                           '        LIMIT 20\n'
                           '    '],
 'selectParentLoginStats': ['\n'
                            '        SELECT l.user_id AS userId,\n'
                            '               COUNT(1) AS loginCount,\n'
                            '               COUNT(DISTINCT l.behavior_date) AS loginDays\n'
                            '        FROM sys_user_behavior_log l\n'
                            "        WHERE l.biz_type = 'PARENT_LOGIN'\n"
                            '          AND l.behavior_date >= #{startDate}\n'
                            '          AND l.behavior_date <= #{endDate}\n'
                            '          AND l.user_id IN\n'
                            '        ',
                            ('foreach',
                             {'close': ')',
                              'collection': 'userIds',
                              'index': None,
                              'item': 'userId',
                              'open': '(',
                              'separator': ','},
                             ['\n            #{userId}\n        ']),
                            '\n        GROUP BY l.user_id\n    '],
 'selectRetention': ['\n'
                     '        SELECT\n'
                     '            #{baseDate} AS baseDate,\n'
                     '            COUNT(*) AS baseUsers,\n'
                     '            SUM(CASE WHEN EXISTS (\n'
                     '                SELECT 1 FROM sys_user_daily_active d1\n'
                     '                WHERE d1.user_id = base.user_id\n'
                     '                  AND d1.active_date = DATE_ADD(#{baseDate}, INTERVAL 1 DAY)\n'
                     '                  ',
                     ('if', 'q != null and q.organId != null', ['AND d1.organ_id = #{q.organId}']),
                     '\n                  ',
                     ('if', 'q != null and q.gardenId != null', ['AND d1.garden_id = #{q.gardenId}']),
                     '\n                  ',
                     ('if', "roleType != null and roleType != ''", ['AND d1.role_type = #{roleType}']),
                     '\n'
                     '            ) THEN 1 ELSE 0 END) AS nextDayRetained,\n'
                     '            CASE WHEN COUNT(*) > 0\n'
                     '                THEN ROUND(SUM(CASE WHEN EXISTS (\n'
                     '                    SELECT 1 FROM sys_user_daily_active d1\n'
                     '                    WHERE d1.user_id = base.user_id\n'
                     '                      AND d1.active_date = DATE_ADD(#{baseDate}, INTERVAL 1 DAY)\n'
                     '                      ',
                     ('if', 'q != null and q.organId != null', ['AND d1.organ_id = #{q.organId}']),
                     '\n                      ',
                     ('if', 'q != null and q.gardenId != null', ['AND d1.garden_id = #{q.gardenId}']),
                     '\n                      ',
                     ('if', "roleType != null and roleType != ''", ['AND d1.role_type = #{roleType}']),
                     '\n'
                     '                ) THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1)\n'
                     '                ELSE 0 END AS nextDayRate,\n'
                     '            SUM(CASE WHEN EXISTS (\n'
                     '                SELECT 1 FROM sys_user_daily_active d7\n'
                     '                WHERE d7.user_id = base.user_id\n'
                     '                  AND d7.active_date = DATE_ADD(#{baseDate}, INTERVAL 7 DAY)\n'
                     '                  ',
                     ('if', 'q != null and q.organId != null', ['AND d7.organ_id = #{q.organId}']),
                     '\n                  ',
                     ('if', 'q != null and q.gardenId != null', ['AND d7.garden_id = #{q.gardenId}']),
                     '\n                  ',
                     ('if', "roleType != null and roleType != ''", ['AND d7.role_type = #{roleType}']),
                     '\n'
                     '            ) THEN 1 ELSE 0 END) AS day7Retained,\n'
                     '            CASE WHEN COUNT(*) > 0\n'
                     '                THEN ROUND(SUM(CASE WHEN EXISTS (\n'
                     '                    SELECT 1 FROM sys_user_daily_active d7\n'
                     '                    WHERE d7.user_id = base.user_id\n'
                     '                      AND d7.active_date = DATE_ADD(#{baseDate}, INTERVAL 7 DAY)\n'
                     '                      ',
                     ('if', 'q != null and q.organId != null', ['AND d7.organ_id = #{q.organId}']),
                     '\n                      ',
                     ('if', 'q != null and q.gardenId != null', ['AND d7.garden_id = #{q.gardenId}']),
                     '\n                      ',
                     ('if', "roleType != null and roleType != ''", ['AND d7.role_type = #{roleType}']),
                     '\n'
                     '                ) THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1)\n'
                     '                ELSE 0 END AS day7Rate,\n'
                     '            SUM(CASE WHEN EXISTS (\n'
                     '                SELECT 1 FROM sys_user_daily_active d30\n'
                     '                WHERE d30.user_id = base.user_id\n'
                     '                  AND d30.active_date = DATE_ADD(#{baseDate}, INTERVAL 30 DAY)\n'
                     '                  ',
                     ('if', 'q != null and q.organId != null', ['AND d30.organ_id = #{q.organId}']),
                     '\n                  ',
                     ('if', 'q != null and q.gardenId != null', ['AND d30.garden_id = #{q.gardenId}']),
                     '\n                  ',
                     ('if', "roleType != null and roleType != ''", ['AND d30.role_type = #{roleType}']),
                     '\n'
                     '            ) THEN 1 ELSE 0 END) AS day30Retained,\n'
                     '            CASE WHEN COUNT(*) > 0\n'
                     '                THEN ROUND(SUM(CASE WHEN EXISTS (\n'
                     '                    SELECT 1 FROM sys_user_daily_active d30\n'
                     '                    WHERE d30.user_id = base.user_id\n'
                     '                      AND d30.active_date = DATE_ADD(#{baseDate}, INTERVAL 30 DAY)\n'
                     '                      ',
                     ('if', 'q != null and q.organId != null', ['AND d30.organ_id = #{q.organId}']),
                     '\n                      ',
                     ('if', 'q != null and q.gardenId != null', ['AND d30.garden_id = #{q.gardenId}']),
                     '\n                      ',
                     ('if', "roleType != null and roleType != ''", ['AND d30.role_type = #{roleType}']),
                     '\n'
                     '                ) THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1)\n'
                     '                ELSE 0 END AS day30Rate\n'
                     '        FROM (\n'
                     '            SELECT DISTINCT b.user_id\n'
                     '            FROM sys_user_daily_active b\n'
                     '            LEFT JOIN sys_organ so ON so.organ_id = b.organ_id AND so.del_flag = 0\n'
                     '            LEFT JOIN sys_garden sg ON sg.garden_id = b.garden_id AND sg.del_flag = 0\n'
                     '            WHERE b.active_date = #{baseDate}\n'
                     '              AND (b.organ_id IS NULL OR b.organ_id != 1)\n'
                     '            ',
                     ('if',
                      "roleType != null and roleType != ''",
                      ['\n                AND b.role_type = #{roleType}\n            ']),
                     '\n            ',
                     ('if',
                      'q != null and q.organId != null',
                      ['\n                AND b.organ_id = #{q.organId}\n            ']),
                     '\n            ',
                     ('if',
                      'q != null and q.gardenId != null',
                      ['\n                AND b.garden_id = #{q.gardenId}\n            ']),
                     '\n            ',
                     ('include', 'activityOrganGardenFilter', {}),
                     '\n        ) base\n    '],
 'selectSdkHealthDaily': ['\n'
                          '        SELECT\n'
                          '            COALESCE(uda.app_code, 0) AS appCode,\n'
                          '            COUNT(DISTINCT uda.user_id) AS activeUsers,\n'
                          '            ROUND(COALESCE(SUM(uda.active_duration_seconds), 0) / 60, 0) AS '
                          'durationMinutes,\n'
                          "            DATE_FORMAT(MAX(uda.last_active_time), '%Y-%m-%d %H:%i:%s') AS lastActiveTime\n"
                          '        FROM sys_user_daily_active uda\n'
                          '        WHERE uda.active_date = #{statDate}\n'
                          '          AND (uda.organ_id IS NULL OR uda.organ_id != 1)\n'
                          '        GROUP BY COALESCE(uda.app_code, 0)\n'
                          '        ORDER BY activeUsers DESC\n'
                          '    '],
 'selectSdkHealthPage': ['\n'
                         '        SELECT\n'
                         '            COALESCE(l.app_code, 0) AS appCode,\n'
                         '            COUNT(*) AS pageViewCount,\n'
                         '            COUNT(DISTINCT l.user_id) AS pageViewUsers\n'
                         '        FROM sys_user_behavior_log l\n'
                         '        WHERE l.behavior_date = #{statDate}\n'
                         "          AND l.biz_type = 'PAGE_VIEW'\n"
                         '          AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                         '        GROUP BY COALESCE(l.app_code, 0)\n'
                         '    '],
 'selectTeacherLoginStats': ['\n'
                             '        SELECT su.user_id AS userId,\n'
                             '               COUNT(1) AS loginCount,\n'
                             '               COUNT(DISTINCT DATE(sl.login_time)) AS loginDays\n'
                             '        FROM sys_logininfor sl\n'
                             '        INNER JOIN sys_user su ON su.del_flag = 0\n'
                             '            AND (su.user_name = sl.user_name OR su.user_phone = sl.user_name)\n'
                             "        WHERE sl.status = '0'\n"
                             "          AND sl.login_time >= CONCAT(#{startDate}, ' 00:00:00')\n"
                             "          AND sl.login_time <= CONCAT(#{endDate}, ' 23:59:59')\n"
                             '          AND su.user_id IN\n'
                             '        ',
                             ('foreach',
                              {'close': ')',
                               'collection': 'userIds',
                               'index': None,
                               'item': 'userId',
                               'open': '(',
                               'separator': ','},
                              ['\n            #{userId}\n        ']),
                             '\n        GROUP BY su.user_id\n    '],
 'selectUserBehaviorEvents': ['\n'
                              '        SELECT t.eventTime, t.appCode, t.bizType, t.bizName, t.extraJson, '
                              't.durationSeconds\n'
                              '        FROM (\n'
                              '            SELECT l.create_time AS sortTime,\n'
                              "                   DATE_FORMAT(l.create_time, '%Y-%m-%d %H:%i:%s') AS eventTime,\n"
                              '                   COALESCE(l.app_code, 0) AS appCode,\n'
                              '                   l.biz_type AS bizType,\n'
                              "                   CONVERT(COALESCE(l.biz_name, '') USING utf8) AS bizName,\n"
                              '                   l.extra_json AS extraJson,\n'
                              '                   COALESCE(l.duration_seconds, 0) AS durationSeconds\n'
                              '            FROM sys_user_behavior_log l\n'
                              '            WHERE l.user_id = #{userId}\n'
                              '              AND l.create_time >= #{startTime}\n'
                              '              AND l.create_time <= #{endTime}\n'
                              '            ORDER BY l.create_time DESC\n'
                              '            LIMIT 5000\n'
                              '        ) t\n'
                              '        ORDER BY t.sortTime ASC\n'
                              '    '],
 'selectUserBizActionEvents': ['\n'
                               '        SELECT t.eventTime, t.bizType, t.appCode, t.moduleName, t.bizName, t.detail\n'
                               '        FROM (\n'
                               '            SELECT\n'
                               "                DATE_FORMAT(d.create_time, '%Y-%m-%d %H:%i:%s') AS eventTime,\n"
                               "                'BIZ_ACTION' AS bizType,\n"
                               '                10010 AS appCode,\n'
                               "                '观察记录' AS moduleName,\n"
                               "                CONVERT(CONCAT('观察记录 · 明细#', d.record_detail_id) USING utf8) AS "
                               'bizName,\n'
                               "                CONVERT(CONCAT('观察记录#', d.record_id) USING utf8) AS detail\n"
                               '            FROM (\n'
                               '                SELECT record_detail_id, record_id, create_time\n'
                               '                FROM gcjl_record_detail\n'
                               '                WHERE del_flag = 0\n'
                               '                  AND create_by = CAST(#{userId} AS CHAR)\n'
                               '                  AND create_time >= #{startTime}\n'
                               '                  AND create_time <= #{endTime}\n'
                               '                ORDER BY create_time DESC\n'
                               '                LIMIT 200\n'
                               '            ) d\n'
                               '            UNION ALL\n'
                               '            SELECT\n'
                               "                DATE_FORMAT(r.create_time, '%Y-%m-%d %H:%i:%s') AS eventTime,\n"
                               "                'BIZ_ACTION' AS bizType,\n"
                               '                10012 AS appCode,\n'
                               "                '童影拾光' AS moduleName,\n"
                               "                CONVERT(COALESCE(NULLIF(TRIM(r.title), ''), '发布童年拾光') USING utf8) AS "
                               'bizName,\n'
                               "                CONVERT(CONCAT(CASE WHEN r.share_type = 2 THEN '在家分享' ELSE '在园分享' END) "
                               'USING utf8) AS detail\n'
                               '            FROM (\n'
                               '                SELECT record_id, title, share_type, create_time\n'
                               '                FROM tysg_record\n'
                               '                WHERE del_flag = 0\n'
                               '                  AND create_by = CAST(#{userId} AS CHAR)\n'
                               '                  AND create_time >= #{startTime}\n'
                               '                  AND create_time <= #{endTime}\n'
                               '                ORDER BY create_time DESC\n'
                               '                LIMIT 200\n'
                               '            ) r\n'
                               '            UNION ALL\n'
                               '            SELECT\n'
                               "                DATE_FORMAT(jrd.create_time, '%Y-%m-%d %H:%i:%s') AS eventTime,\n"
                               "                'BIZ_ACTION' AS bizType,\n"
                               '                10003 AS appCode,\n'
                               "                '成长档案' AS moduleName,\n"
                               "                CONVERT(CONCAT('成长档案 · 档案明细#', jrd.record_detail_id) USING utf8) AS "
                               'bizName,\n'
                               "                CONVERT(CONCAT('档案#', jrd.record_id) USING utf8) AS detail\n"
                               '            FROM (\n'
                               '                SELECT record_detail_id, record_id, create_time\n'
                               '                FROM jnc_record_detail\n'
                               '                WHERE del_flag = 0\n'
                               '                  AND create_by = CAST(#{userId} AS CHAR)\n'
                               '                  AND create_time >= #{startTime}\n'
                               '                  AND create_time <= #{endTime}\n'
                               '                ORDER BY create_time DESC\n'
                               '                LIMIT 200\n'
                               '            ) jrd\n'
                               '        ) t\n'
                               '        ORDER BY t.eventTime ASC\n'
                               '    '],
 'selectUserDailyActiveDurationSum': ['\n'
                                      '        SELECT COALESCE(SUM(active_duration_seconds), 0)\n'
                                      '        FROM sys_user_daily_active\n'
                                      '        WHERE user_id = #{userId}\n'
                                      '          AND active_date >= #{startDate}\n'
                                      '          AND active_date <= #{endDate}\n'
                                      '    '],
 'selectUserLoginEvents': ['\n'
                           "        SELECT DATE_FORMAT(sl.login_time, '%Y-%m-%d %H:%i:%s') AS eventTime,\n"
                           "               CONVERT(COALESCE(sl.msg, '登录系统') USING utf8) AS detail\n"
                           '        FROM sys_logininfor sl\n'
                           '        INNER JOIN sys_user su ON (su.user_name = sl.user_name OR su.user_phone = '
                           'sl.user_name) AND su.del_flag = 0\n'
                           '        WHERE su.user_id = #{userId}\n'
                           "          AND sl.status = '0'\n"
                           '          AND sl.login_time >= #{startTime}\n'
                           '          AND sl.login_time <= #{endTime}\n'
                           '        ORDER BY sl.login_time ASC\n'
                           '        LIMIT 500\n'
                           '    '],
 'selectUserTrajectoryProfile': ['\n'
                                 '        SELECT su.user_id AS userId,\n'
                                 "               CONVERT(COALESCE(NULLIF(TRIM(su.nick_name), ''), "
                                 "NULLIF(TRIM(su.user_name), ''), CONCAT('用户', su.user_id)) USING utf8) AS userName,\n"
                                 '               (SELECT uda.role_type FROM sys_user_daily_active uda WHERE '
                                 'uda.user_id = su.user_id ORDER BY uda.active_date DESC, uda.last_active_time DESC '
                                 'LIMIT 1) AS roleType,\n'
                                 '               (SELECT uda.organ_id FROM sys_user_daily_active uda WHERE uda.user_id '
                                 '= su.user_id ORDER BY uda.active_date DESC, uda.last_active_time DESC LIMIT 1) AS '
                                 'organId,\n'
                                 '               (SELECT uda.garden_id FROM sys_user_daily_active uda WHERE '
                                 'uda.user_id = su.user_id ORDER BY uda.active_date DESC, uda.last_active_time DESC '
                                 'LIMIT 1) AS gardenId,\n'
                                 '               (SELECT CONVERT(sg.garden_name USING utf8)\n'
                                 '                FROM sys_user_daily_active uda\n'
                                 '                INNER JOIN sys_garden sg ON sg.garden_id = uda.garden_id AND '
                                 'sg.del_flag = 0\n'
                                 '                WHERE uda.user_id = su.user_id\n'
                                 '                ORDER BY uda.active_date DESC, uda.last_active_time DESC\n'
                                 '                LIMIT 1) AS gardenName\n'
                                 '        FROM sys_user su\n'
                                 '        WHERE su.user_id = #{userId}\n'
                                 '          AND su.del_flag = 0\n'
                                 '        LIMIT 1\n'
                                 '    ']}
