"""organ_sql 按业务域拆分：risk_compare（SQL 原文零改写）。"""
from __future__ import annotations

FRAGMENTS = {
}

STATEMENTS = {
 'countParentActiveInRange': ['\n'
                              '        SELECT COUNT(DISTINCT uda.user_id)\n'
                              '        FROM sys_user_daily_active uda\n'
                              '        LEFT JOIN sys_garden sg ON sg.garden_id = uda.garden_id AND sg.del_flag = 0\n'
                              '        LEFT JOIN sys_organ so ON so.organ_id = uda.organ_id AND so.del_flag = 0\n'
                              "        WHERE uda.role_type = 'PARENT'\n"
                              '          AND (uda.organ_id IS NULL OR uda.organ_id != 1)\n'
                              '        ',
                              ('if',
                               "q.startDate != null and q.startDate != ''",
                               ['\n            AND uda.active_date >= #{q.startDate}\n        ']),
                              '\n        ',
                              ('if',
                               "q.endDate != null and q.endDate != ''",
                               ['\n            AND uda.active_date <= #{q.endDate}\n        ']),
                              '\n        ',
                              ('include', 'salespersonFilter', {}),
                              '\n        ',
                              ('if',
                               "q.cityName != null and q.cityName != ''",
                               ['\n'
                                "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                                '#{q.cityName}\n'
                                '        ']),
                              '\n        ',
                              ('if', 'q.organId != null', ['\n            AND uda.organ_id = #{q.organId}\n        ']),
                              '\n        ',
                              ('if',
                               'q.gardenId != null',
                               ['\n            AND uda.garden_id = #{q.gardenId}\n        ']),
                              '\n        ',
                              ('include', 'organNameGardenNameFilter', {}),
                              '\n    '],
 'countSilentGardens': ['\n        SELECT COUNT(1)\n        ',
                        ('include', 'silentGardenBaseWhere', {}),
                        '\n        ',
                        ('include', 'silentGardenNotExists', {}),
                        '\n    '],
 'selectCockpitScatterPoints': ['\n'
                                '        SELECT\n'
                                '            m.organId, m.gardenId, m.organName, m.gardenName,\n'
                                '            m.provinceName, m.cityName, m.areaName, m.salesperson,\n'
                                '            m.teacherCount,\n'
                                '            m.healthScore, m.healthTier, m.loginCount,\n'
                                '            m.zhjxCount, m.tysgRecordCount, m.tysgPhotoCount, m.tysgVideoCount, '
                                'm.jncPageCount, m.gcjlCount, m.aiUseCount\n'
                                '        FROM (',
                                ('include', 'cockpitMatrixBase', {}),
                                ') m\n        ORDER BY m.healthScore DESC, m.prodCount DESC\n    '],
 'selectGardenHealthScores': ['\n'
                              '        SELECT\n'
                              '            hsv.organ_id AS organId,\n'
                              '            hsv.garden_id AS gardenId,\n'
                              '            so.organ_name AS organName,\n'
                              "            CONVERT(COALESCE(NULLIF(TRIM(sg.garden_name), ''), '') USING utf8) AS "
                              'gardenName,\n'
                              "            CONVERT(COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) USING utf8) "
                              'AS cityName,\n'
                              "            COALESCE(NULLIF(TRIM(so.salesperson), ''), '未分配') AS salesperson,\n"
                              '            hsv.healthScore AS healthScore,\n'
                              '            CASE\n'
                              "                WHEN hsv.healthScore >= 80 THEN 'A'\n"
                              "                WHEN hsv.healthScore >= 60 THEN 'B'\n"
                              "                WHEN hsv.healthScore >= 30 THEN 'C'\n"
                              "                ELSE 'D'\n"
                              '            END AS healthTier\n'
                              '        FROM (',
                              ('include', 'gardenHealthScoreView', {}),
                              ') hsv\n'
                              '        INNER JOIN sys_organ so ON so.organ_id = hsv.organ_id AND so.del_flag = 0\n'
                              '        LEFT JOIN sys_garden sg ON sg.garden_id = hsv.garden_id AND sg.organ_id = '
                              'so.organ_id AND sg.del_flag = 0\n'
                              '        WHERE 1 = 1\n'
                              '        ',
                              ('if', 'q.organId != null', ['\n            AND so.organ_id = #{q.organId}\n        ']),
                              '\n        ',
                              ('if',
                               'q.gardenId != null',
                               ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
                              '\n        ',
                              ('include', 'salespersonFilter', {}),
                              '\n        ',
                              ('if',
                               "q.cityName != null and q.cityName != ''",
                               ['\n'
                                "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                                '#{q.cityName}\n'
                                '        ']),
                              '\n        ',
                              ('if',
                               "q.provinceName != null and q.provinceName != ''",
                               ['\n'
                                "            AND COALESCE(NULLIF(TRIM(sg.province_name), ''), so.province_name) = "
                                '#{q.provinceName}\n'
                                '        ']),
                              '\n        ',
                              ('if',
                               'q.onlyMultiGarden != null and q.onlyMultiGarden',
                               ['\n            AND COALESCE(so.branch_garden_quantity, 1) > 1\n        ']),
                              '\n        ',
                              ('include', 'organNameGardenNameFilter', {}),
                              '\n    '],
 'selectLoginTrend': ['\n'
                      '        SELECT\n'
                      '            DATE_FORMAT(t.login_time, #{dateFormat}) AS statPeriod,\n'
                      '            COUNT(DISTINCT t.info_id) AS loginPv,\n'
                      '            COUNT(DISTINCT t.teacher_id) AS activeTeacherUv\n'
                      '        FROM (\n'
                      '            SELECT sl.info_id, sl.login_time, sgt.teacher_id\n'
                      '            FROM sys_logininfor sl\n'
                      '            INNER JOIN sys_user su ON su.user_name = sl.user_name AND su.del_flag = 0\n'
                      '            INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                      '            INNER JOIN sys_garden_teacher sgt ON sgt.teacher_id = stu.teacher_id AND '
                      'sgt.teacher_status = 0\n'
                      '            INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag = 0\n'
                      '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                      'so.organ_id != 1\n'
                      "            WHERE sl.status = '0'\n"
                      '            ',
                      ('if', 'q.organId != null', ['\n                AND sg.organ_id = #{q.organId}\n            ']),
                      '\n            ',
                      ('if',
                       'q.gardenId != null',
                       ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                      '\n            ',
                      ('if',
                       "q.startDate != null and q.startDate != ''",
                       ["\n                AND sl.login_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n            "]),
                      '\n            ',
                      ('if',
                       "q.endDate != null and q.endDate != ''",
                       ["\n                AND sl.login_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n            "]),
                      '\n'
                      '            UNION ALL\n'
                      '            SELECT sl.info_id, sl.login_time, sgt.teacher_id\n'
                      '            FROM sys_logininfor sl\n'
                      '            INNER JOIN sys_user su ON su.user_phone = sl.user_name AND su.del_flag = 0 AND '
                      '(su.user_name IS NULL OR su.user_name != sl.user_name)\n'
                      '            INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                      '            INNER JOIN sys_garden_teacher sgt ON sgt.teacher_id = stu.teacher_id AND '
                      'sgt.teacher_status = 0\n'
                      '            INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag = 0\n'
                      '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                      'so.organ_id != 1\n'
                      "            WHERE sl.status = '0'\n"
                      '            ',
                      ('if', 'q.organId != null', ['\n                AND sg.organ_id = #{q.organId}\n            ']),
                      '\n            ',
                      ('if',
                       'q.gardenId != null',
                       ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                      '\n            ',
                      ('if',
                       "q.startDate != null and q.startDate != ''",
                       ["\n                AND sl.login_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n            "]),
                      '\n            ',
                      ('if',
                       "q.endDate != null and q.endDate != ''",
                       ["\n                AND sl.login_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n            "]),
                      '\n'
                      '        ) t\n'
                      '        GROUP BY DATE_FORMAT(t.login_time, #{dateFormat})\n'
                      '        ORDER BY statPeriod ASC\n'
                      '    '],
 'selectModuleTrend': ['\n'
                       '        SELECT\n'
                       '            DATE_FORMAT(d.stat_date, #{dateFormat}) AS statPeriod,\n'
                       '            COALESCE(SUM(d.login_count), 0) AS loginCount,\n'
                       '            COUNT(DISTINCT CASE WHEN d.login_count > 0 THEN d.organ_id END) AS '
                       'loginOrganCount,\n'
                       '            COUNT(DISTINCT CASE WHEN d.app_code IN (10005, 10012, 10003, 10010) AND '
                       'd.record_count > 0 THEN d.organ_id END) AS activeOrganCount,\n'
                       '            COALESCE(SUM(CASE WHEN d.app_code = 0 THEN d.active_teachers ELSE 0 END), 0) AS '
                       'activeTeachers,\n'
                       '            COALESCE(SUM(CASE WHEN d.app_code = 10005 THEN d.record_count ELSE 0 END), 0) AS '
                       'zhjxCount,\n'
                       '            COALESCE(SUM(CASE WHEN d.app_code = 10012 THEN d.record_count ELSE 0 END), 0) AS '
                       'tysgRecordCount,\n'
                       '            COALESCE(SUM(CASE WHEN d.app_code = 10012 THEN d.photo_count ELSE 0 END), 0) AS '
                       'tysgPhotoCount,\n'
                       '            COALESCE(SUM(CASE WHEN d.app_code = 10012 THEN d.video_count ELSE 0 END), 0) AS '
                       'tysgVideoCount,\n'
                       '            COALESCE(SUM(CASE WHEN d.app_code = 10003 THEN d.record_count ELSE 0 END), 0) AS '
                       'jncPageCount,\n'
                       '            COALESCE(SUM(CASE WHEN d.app_code = 10010 THEN d.record_count ELSE 0 END), 0) AS '
                       'gcjlCount,\n'
                       '            COALESCE(SUM(d.ai_use_count), 0) AS aiUseCount\n'
                       '        FROM sys_organ_module_daily_stat d\n'
                       '        INNER JOIN sys_organ so ON so.organ_id = d.organ_id AND so.del_flag = 0 AND '
                       'so.organ_id != 1\n'
                       '        LEFT JOIN sys_garden sg ON sg.garden_id = d.garden_id AND sg.del_flag = 0\n'
                       '        WHERE 1=1\n'
                       '        ',
                       ('if',
                        "q.salesperson != null and q.salesperson != ''",
                        ['\n            ',
                         ('choose',
                          [('when',
                            "q.salesperson == '未分配'",
                            ['\n'
                             "                    AND (so.salesperson IS NULL OR TRIM(so.salesperson) = '')\n"
                             '                ']),
                           ('otherwise',
                            None,
                            ['\n                    AND so.salesperson = #{q.salesperson}\n                '])]),
                         '\n        ']),
                       '\n        ',
                       ('if', 'q.organId != null', ['\n            AND d.organ_id = #{q.organId}\n        ']),
                       '\n        ',
                       ('if', 'q.gardenId != null', ['\n            AND d.garden_id = #{q.gardenId}\n        ']),
                       '\n        ',
                       ('if',
                        "q.cityName != null and q.cityName != ''",
                        ['\n'
                         "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = #{q.cityName}\n"
                         '        ']),
                       '\n        ',
                       ('if',
                        "q.organName != null and q.organName != ''",
                        ['\n'
                         '            AND (\n'
                         "                so.organ_name LIKE CONCAT('%', #{q.organName}, '%')\n"
                         '                OR EXISTS (\n'
                         '                    SELECT 1 FROM sys_garden sgo\n'
                         '                    WHERE sgo.organ_id = so.organ_id AND sgo.del_flag = 0\n'
                         "                      AND sgo.garden_name LIKE CONCAT('%', #{q.organName}, '%')\n"
                         '                )\n'
                         '            )\n'
                         '        ']),
                       '\n        ',
                       ('if',
                        "q.gardenName != null and q.gardenName != ''",
                        ['\n'
                         '            AND EXISTS (\n'
                         '                SELECT 1 FROM sys_garden sgf\n'
                         '                WHERE sgf.garden_id = d.garden_id AND sgf.del_flag = 0\n'
                         "                  AND sgf.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n"
                         '            )\n'
                         '        ']),
                       '\n        ',
                       ('if',
                        "q.startDate != null and q.startDate != ''",
                        ['\n            AND d.stat_date >= #{q.startDate}\n        ']),
                       '\n        ',
                       ('if',
                        "q.endDate != null and q.endDate != ''",
                        ['\n            AND d.stat_date <= #{q.endDate}\n        ']),
                       '\n'
                       '        GROUP BY DATE_FORMAT(d.stat_date, #{dateFormat})\n'
                       '        ORDER BY statPeriod ASC\n'
                       '    '],
 'selectOrganFunnel': ['\n'
                       '        SELECT\n'
                       '            COUNT(DISTINCT so.organ_id) AS l1TotalOrgans,\n'
                       '            COUNT(DISTINCT CASE WHEN auth.organ_id IS NOT NULL THEN so.organ_id END) AS '
                       'l2AuthorizedOrgans,\n'
                       '            COUNT(DISTINCT CASE WHEN COALESCE(stat.loginSum, 0) > 0 OR COALESCE(stat.prodSum, '
                       '0) > 0 THEN so.organ_id END) AS l3LoginOrgans,\n'
                       '            COUNT(DISTINCT CASE WHEN COALESCE(stat.prodSum, 0) > 0 THEN so.organ_id END) AS '
                       'l4ActiveOrgans,\n'
                       '            COUNT(DISTINCT CASE WHEN COALESCE(stat.modCnt, 0) >= 2 THEN so.organ_id END) AS '
                       'l5DeepOrgans\n'
                       '        FROM sys_organ so\n'
                       '        LEFT JOIN (\n'
                       '            SELECT DISTINCT sbo.organ_id\n'
                       '            FROM sys_biz_organ sbo\n'
                       '            INNER JOIN sys_biz_use_auth sbua ON sbua.biz_organ_id = sbo.biz_organ_id\n'
                       '            WHERE sbo.del_flag = 0 AND sbua.del_flag = 0 AND sbua.use_status = 1 AND '
                       'sbua.forbidden = 0\n'
                       '        ) auth ON auth.organ_id = so.organ_id\n'
                       '        LEFT JOIN (\n'
                       '            SELECT\n'
                       '                d.organ_id,\n'
                       '                SUM(d.login_count) AS loginSum,\n'
                       '                SUM(CASE WHEN d.app_code IN (10005, 10012, 10003, 10010) THEN d.record_count '
                       'ELSE 0 END) AS prodSum,\n'
                       '                COUNT(DISTINCT CASE WHEN d.app_code IN (10005, 10012, 10003, 10010) AND '
                       'd.record_count > 0 THEN d.app_code END) AS modCnt\n'
                       '            FROM sys_organ_module_daily_stat d\n'
                       '            INNER JOIN sys_organ so_stat ON so_stat.organ_id = d.organ_id AND so_stat.del_flag '
                       '= 0\n'
                       '            LEFT JOIN sys_garden sg_stat ON sg_stat.garden_id = d.garden_id AND '
                       'sg_stat.del_flag = 0\n'
                       '            WHERE 1=1\n'
                       '            ',
                       ('if',
                        "q.startDate != null and q.startDate != ''",
                        ['\n                AND d.stat_date >= #{q.startDate}\n            ']),
                       '\n            ',
                       ('if',
                        "q.endDate != null and q.endDate != ''",
                        ['\n                AND d.stat_date <= #{q.endDate}\n            ']),
                       '\n            ',
                       ('if',
                        'q.gardenId != null',
                        ['\n                AND d.garden_id = #{q.gardenId}\n            ']),
                       '\n            ',
                       ('if',
                        "q.cityName != null and q.cityName != ''",
                        ['\n'
                         "                AND COALESCE(NULLIF(TRIM(sg_stat.city_name), ''), so_stat.city_name) = "
                         '#{q.cityName}\n'
                         '            ']),
                       '\n            ',
                       ('if',
                        "q.gardenName != null and q.gardenName != ''",
                        ['\n'
                         "                AND sg_stat.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n"
                         '            ']),
                       '\n'
                       '            GROUP BY d.organ_id\n'
                       '        ) stat ON stat.organ_id = so.organ_id\n'
                       '        WHERE so.del_flag = 0 AND so.organ_id != 1\n'
                       "          AND so.organ_name NOT LIKE '%测试%'\n"
                       "          AND so.organ_name NOT LIKE '%演示%'\n"
                       '        ',
                       ('if', 'q.organId != null', ['\n            AND so.organ_id = #{q.organId}\n        ']),
                       '\n        ',
                       ('if',
                        'q.gardenId != null',
                        ['\n'
                         '            AND EXISTS (\n'
                         '                SELECT 1 FROM sys_garden sgg\n'
                         '                WHERE sgg.organ_id = so.organ_id AND sgg.garden_id = #{q.gardenId} AND '
                         'sgg.del_flag = 0\n'
                         '            )\n'
                         '        ']),
                       '\n        ',
                       ('if',
                        "q.salesperson != null and q.salesperson != ''",
                        ['\n            ',
                         ('choose',
                          [('when',
                            "q.salesperson == '未分配'",
                            ['\n'
                             "                    AND (so.salesperson IS NULL OR TRIM(so.salesperson) = '')\n"
                             '                ']),
                           ('otherwise',
                            None,
                            ['\n                    AND so.salesperson = #{q.salesperson}\n                '])]),
                         '\n        ']),
                       '\n        ',
                       ('if',
                        "q.cityName != null and q.cityName != ''",
                        ['\n'
                         '            AND (\n'
                         '                EXISTS (\n'
                         '                    SELECT 1 FROM sys_garden sgc\n'
                         '                    WHERE sgc.organ_id = so.organ_id AND sgc.del_flag = 0\n'
                         "                      AND COALESCE(NULLIF(TRIM(sgc.city_name), ''), so.city_name) = "
                         '#{q.cityName}\n'
                         '                )\n'
                         '                OR (\n'
                         '                    NOT EXISTS (SELECT 1 FROM sys_garden sge WHERE sge.organ_id = '
                         'so.organ_id AND sge.del_flag = 0)\n'
                         '                    AND so.city_name = #{q.cityName}\n'
                         '                )\n'
                         '            )\n'
                         '        ']),
                       '\n        ',
                       ('if',
                        "q.organName != null and q.organName != ''",
                        ['\n'
                         '            AND (\n'
                         "                so.organ_name LIKE CONCAT('%', #{q.organName}, '%')\n"
                         '                OR EXISTS (\n'
                         '                    SELECT 1 FROM sys_garden sgo\n'
                         '                    WHERE sgo.organ_id = so.organ_id AND sgo.del_flag = 0\n'
                         "                      AND sgo.garden_name LIKE CONCAT('%', #{q.organName}, '%')\n"
                         '                )\n'
                         '            )\n'
                         '        ']),
                       '\n        ',
                       ('if',
                        "q.gardenName != null and q.gardenName != ''",
                        ['\n'
                         '            AND EXISTS (\n'
                         '                SELECT 1 FROM sys_garden sgf\n'
                         '                WHERE sgf.organ_id = so.organ_id AND sgf.del_flag = 0\n'
                         "                  AND sgf.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n"
                         '            )\n'
                         '        ']),
                       '\n    '],
 'selectParentBehaviorMetrics': ['\n'
                                 '        SELECT\n'
                                 "            COUNT(DISTINCT CASE WHEN l.biz_type IN ('PARENT_LOGIN', "
                                 "'PARENT_CONTENT_VIEW') THEN l.user_id END) AS parentMau,\n"
                                 "            COUNT(DISTINCT CASE WHEN l.biz_type = 'PARENT_CONTENT_VIEW' THEN "
                                 'l.user_id END) AS viewUsers\n'
                                 '        FROM sys_user_behavior_log l\n'
                                 '        LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = 0\n'
                                 '        LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                                 '        WHERE l.app_code = 20001\n'
                                 "          AND l.biz_type IN ('PARENT_LOGIN', 'PARENT_CONTENT_VIEW')\n"
                                 '          AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                                 '        ',
                                 ('if',
                                  "q.startDate != null and q.startDate != ''",
                                  ['\n            AND l.behavior_date >= #{q.startDate}\n        ']),
                                 '\n        ',
                                 ('if',
                                  "q.endDate != null and q.endDate != ''",
                                  ['\n            AND l.behavior_date <= #{q.endDate}\n        ']),
                                 '\n        ',
                                 ('include', 'salespersonFilter', {}),
                                 '\n        ',
                                 ('if',
                                  "q.cityName != null and q.cityName != ''",
                                  ['\n'
                                   "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                                   '#{q.cityName}\n'
                                   '        ']),
                                 '\n        ',
                                 ('if', 'q.organId != null', ['\n            AND l.organ_id = #{q.organId}\n        ']),
                                 '\n        ',
                                 ('if',
                                  'q.gardenId != null',
                                  ['\n            AND l.garden_id = #{q.gardenId}\n        ']),
                                 '\n        ',
                                 ('include', 'organNameGardenNameFilter', {}),
                                 '\n    '],
 'selectParentEngagement': ['\n'
                            '        SELECT\n'
                            '            COALESCE(st.studentCount, 0) AS studentCount,\n'
                            '            COALESCE(st.boundStudentCount, 0) AS boundStudentCount,\n'
                            '            COALESCE(st.boundParentCount, 0) AS boundParentCount,\n'
                            '            CASE WHEN COALESCE(st.studentCount, 0) > 0\n'
                            '                THEN ROUND(COALESCE(st.boundStudentCount, 0) * 100.0 / st.studentCount, '
                            '1) ELSE 0 END AS bindRate,\n'
                            '            COALESCE(vis.parentVisibleRecordCount, 0) AS parentVisibleRecordCount,\n'
                            '            COALESCE(pub.publishedPageCount, 0) AS publishedPageCount,\n'
                            '            COALESCE(hs.homeShareCount, 0) AS homeShareCount,\n'
                            '            COALESCE(bhv.parentMau, 0) AS parentMau,\n'
                            '            COALESCE(bhv.contentViewCount, 0) AS contentViewCount,\n'
                            '            COALESCE(hs.homeShareCount, 0) AS interactionCount,\n'
                            '            CASE WHEN COALESCE(st.boundParentCount, 0) > 0\n'
                            '                THEN LEAST(100.0, ROUND(COALESCE(bhv.viewUsers, 0) * 100.0 / '
                            'st.boundParentCount, 1)) ELSE 0 END AS viewRate,\n'
                            '            CASE WHEN COALESCE(bhv.parentMau, 0) > 0 OR COALESCE(bhv.contentViewCount, 0) '
                            '> 0\n'
                            "                THEN 'READY' ELSE 'PENDING_TRACKING' END AS dataStatus\n"
                            '        FROM (SELECT 1 AS k) base\n'
                            '        LEFT JOIN (\n'
                            '            SELECT COUNT(DISTINCT ss.student_id) AS studentCount, COUNT(DISTINCT '
                            'ssu.student_id) AS boundStudentCount, COUNT(DISTINCT ssu.user_id) AS boundParentCount\n'
                            '            FROM sys_student ss\n'
                            '            INNER JOIN sys_garden sg ON sg.garden_id = ss.garden_id AND sg.del_flag = 0\n'
                            '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                            'so.organ_id != 1\n'
                            '            LEFT JOIN sys_student_user ssu ON ssu.student_id = ss.student_id\n'
                            '            WHERE ss.del_flag = 0\n'
                            '            ',
                            ('include', 'salespersonFilter', {}),
                            '\n            ',
                            ('if',
                             "q.cityName != null and q.cityName != ''",
                             ['\n'
                              "                AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                              '#{q.cityName}\n'
                              '            ']),
                            '\n            ',
                            ('if',
                             'q.organId != null',
                             ['\n                AND so.organ_id = #{q.organId}\n            ']),
                            '\n            ',
                            ('if',
                             'q.gardenId != null',
                             ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                            '\n            ',
                            ('include', 'organNameGardenNameFilter', {}),
                            '\n'
                            '        ) st ON 1=1\n'
                            '        LEFT JOIN (\n'
                            '            SELECT COUNT(DISTINCT gr.record_id) AS parentVisibleRecordCount\n'
                            '            FROM gcjl_record gr\n'
                            '            INNER JOIN sys_garden sg ON sg.garden_id = gr.garden_id AND sg.del_flag = 0\n'
                            '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                            'so.organ_id != 1\n'
                            '            WHERE gr.del_flag = 0 AND (gr.parent_visible = 1 OR gr.parent_visible IS '
                            'NULL)\n'
                            '            ',
                            ('if',
                             "q.startDate != null and q.startDate != ''",
                             ['\n'
                              "                AND gr.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                              '            ']),
                            '\n            ',
                            ('if',
                             "q.endDate != null and q.endDate != ''",
                             ['\n'
                              "                AND gr.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                              '            ']),
                            '\n            ',
                            ('if',
                             "q.salesperson != null and q.salesperson != ''",
                             ['\n                ',
                              ('choose',
                               [('when',
                                 "q.salesperson == '未分配'",
                                 ['\n'
                                  "                        AND (so.salesperson IS NULL OR TRIM(so.salesperson) = '')\n"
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
                             'q.organId != null',
                             ['\n                AND so.organ_id = #{q.organId}\n            ']),
                            '\n            ',
                            ('if',
                             'q.gardenId != null',
                             ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                            '\n            ',
                            ('include', 'organNameGardenNameFilter', {}),
                            '\n'
                            '        ) vis ON 1=1\n'
                            '        LEFT JOIN (\n'
                            '            SELECT COUNT(DISTINCT jrdp.record_detail_page_id) AS publishedPageCount\n'
                            '            FROM jnc_record_detail_page jrdp\n'
                            '            INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = '
                            'jrdp.record_detail_id AND jrd.del_flag = 0\n'
                            '            INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = 0\n'
                            '            INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag = 0\n'
                            '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                            'so.organ_id != 1\n'
                            '            WHERE jrdp.del_flag = 0 AND COALESCE(jrdp.page_type, 0) = 0 AND '
                            'jrdp.release_time IS NOT NULL\n'
                            '            ',
                            ('if',
                             "q.startDate != null and q.startDate != ''",
                             ['\n'
                              "                AND jrdp.release_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                              '            ']),
                            '\n            ',
                            ('if',
                             "q.endDate != null and q.endDate != ''",
                             ['\n'
                              "                AND jrdp.release_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                              '            ']),
                            '\n            ',
                            ('if',
                             "q.salesperson != null and q.salesperson != ''",
                             ['\n                ',
                              ('choose',
                               [('when',
                                 "q.salesperson == '未分配'",
                                 ['\n'
                                  "                        AND (so.salesperson IS NULL OR TRIM(so.salesperson) = '')\n"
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
                             'q.organId != null',
                             ['\n                AND so.organ_id = #{q.organId}\n            ']),
                            '\n            ',
                            ('if',
                             'q.gardenId != null',
                             ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                            '\n            ',
                            ('include', 'organNameGardenNameFilter', {}),
                            '\n'
                            '        ) pub ON 1=1\n'
                            '        LEFT JOIN (\n'
                            '            SELECT COUNT(DISTINCT tr.record_id) AS homeShareCount\n'
                            '            FROM tysg_record tr\n'
                            '            INNER JOIN sys_garden sg ON sg.garden_id = tr.garden_id AND sg.del_flag = 0\n'
                            '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                            'so.organ_id != 1\n'
                            '            WHERE tr.del_flag = 0 AND tr.share_type = 2\n'
                            '            ',
                            ('if',
                             "q.startDate != null and q.startDate != ''",
                             ['\n'
                              "                AND tr.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                              '            ']),
                            '\n            ',
                            ('if',
                             "q.endDate != null and q.endDate != ''",
                             ['\n'
                              "                AND tr.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                              '            ']),
                            '\n            ',
                            ('if',
                             "q.salesperson != null and q.salesperson != ''",
                             ['\n                ',
                              ('choose',
                               [('when',
                                 "q.salesperson == '未分配'",
                                 ['\n'
                                  "                        AND (so.salesperson IS NULL OR TRIM(so.salesperson) = '')\n"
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
                             'q.organId != null',
                             ['\n                AND so.organ_id = #{q.organId}\n            ']),
                            '\n            ',
                            ('if',
                             'q.gardenId != null',
                             ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                            '\n            ',
                            ('include', 'organNameGardenNameFilter', {}),
                            '\n'
                            '        ) hs ON 1=1\n'
                            '        LEFT JOIN (\n'
                            '            SELECT\n'
                            "                COUNT(DISTINCT CASE WHEN l.biz_type IN ('PARENT_LOGIN', "
                            "'PARENT_CONTENT_VIEW') THEN l.user_id END) AS parentMau,\n"
                            "                COUNT(CASE WHEN l.biz_type = 'PARENT_CONTENT_VIEW' THEN 1 END) AS "
                            'contentViewCount,\n'
                            "                COUNT(DISTINCT CASE WHEN l.biz_type = 'PARENT_CONTENT_VIEW' THEN "
                            'l.user_id END) AS viewUsers\n'
                            '            FROM sys_user_behavior_log l\n'
                            '            LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = 0\n'
                            '            LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                            '            WHERE l.app_code = 20001\n'
                            "              AND l.biz_type IN ('PARENT_LOGIN', 'PARENT_CONTENT_VIEW')\n"
                            '              AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                            '            ',
                            ('if',
                             "q.startDate != null and q.startDate != ''",
                             ['\n                AND l.behavior_date >= #{q.startDate}\n            ']),
                            '\n            ',
                            ('if',
                             "q.endDate != null and q.endDate != ''",
                             ['\n                AND l.behavior_date <= #{q.endDate}\n            ']),
                            '\n            ',
                            ('if',
                             "q.salesperson != null and q.salesperson != ''",
                             ['\n                ',
                              ('choose',
                               [('when',
                                 "q.salesperson == '未分配'",
                                 ['\n'
                                  "                        AND (so.salesperson IS NULL OR TRIM(so.salesperson) = '')\n"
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
                             'q.organId != null',
                             ['\n                AND l.organ_id = #{q.organId}\n            ']),
                            '\n            ',
                            ('if',
                             'q.gardenId != null',
                             ['\n                AND l.garden_id = #{q.gardenId}\n            ']),
                            '\n            ',
                            ('include', 'organNameGardenNameFilter', {}),
                            '\n        ) bhv ON 1=1\n    '],
 'selectParentEngagementFromDailyStat': ['\n'
                                         '        SELECT\n'
                                         '            COALESCE(SUM(p.parent_visible_record_count), 0) AS '
                                         'parentVisibleRecordCount,\n'
                                         '            COALESCE(SUM(p.published_page_count), 0) AS publishedPageCount,\n'
                                         '            COALESCE(SUM(p.home_share_count), 0) AS homeShareCount,\n'
                                         '            COALESCE(SUM(p.content_view_count), 0) AS contentViewCount\n'
                                         '        FROM stats_parent_engagement_daily p\n'
                                         '        LEFT JOIN sys_garden sg ON sg.garden_id = p.garden_id AND '
                                         'sg.del_flag = 0\n'
                                         '        LEFT JOIN sys_organ so ON so.organ_id = p.organ_id AND so.del_flag = '
                                         '0\n'
                                         '        WHERE (p.organ_id = 0 OR p.organ_id != 1)\n'
                                         '        ',
                                         ('if',
                                          "q.startDate != null and q.startDate != ''",
                                          ['\n            AND p.stat_date >= #{q.startDate}\n        ']),
                                         '\n        ',
                                         ('if',
                                          "q.endDate != null and q.endDate != ''",
                                          ['\n            AND p.stat_date <= #{q.endDate}\n        ']),
                                         '\n        ',
                                         ('include', 'salespersonFilter', {}),
                                         '\n        ',
                                         ('if',
                                          "q.cityName != null and q.cityName != ''",
                                          ['\n'
                                           "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                                           '#{q.cityName}\n'
                                           '        ']),
                                         '\n        ',
                                         ('if',
                                          'q.organId != null',
                                          ['\n            AND p.organ_id = #{q.organId}\n        ']),
                                         '\n        ',
                                         ('if',
                                          'q.gardenId != null',
                                          ['\n            AND p.garden_id = #{q.gardenId}\n        ']),
                                         '\n        ',
                                         ('include', 'organNameGardenNameFilter', {}),
                                         '\n    '],
 'selectParentEngagementTrendFromWide': ['\n'
                                         '        SELECT\n'
                                         '            DATE_FORMAT(p.stat_date, #{dateFormat}) AS statPeriod,\n'
                                         '            COALESCE(SUM(p.parent_visible_record_count), 0) AS '
                                         'parentVisibleRecordCount,\n'
                                         '            COALESCE(SUM(p.published_page_count), 0) AS publishedPageCount,\n'
                                         '            COALESCE(SUM(p.home_share_count), 0) AS homeShareCount,\n'
                                         '            COALESCE(SUM(p.content_view_count), 0) AS contentViewCount\n'
                                         '        FROM stats_parent_engagement_daily p\n'
                                         '        LEFT JOIN sys_garden sg ON sg.garden_id = p.garden_id AND '
                                         'sg.del_flag = 0\n'
                                         '        LEFT JOIN sys_organ so ON so.organ_id = p.organ_id AND so.del_flag = '
                                         '0\n'
                                         '        WHERE (p.organ_id = 0 OR p.organ_id != 1)\n'
                                         '        ',
                                         ('if',
                                          "q.startDate != null and q.startDate != ''",
                                          ['\n            AND p.stat_date >= #{q.startDate}\n        ']),
                                         '\n        ',
                                         ('if',
                                          "q.endDate != null and q.endDate != ''",
                                          ['\n            AND p.stat_date <= #{q.endDate}\n        ']),
                                         '\n        ',
                                         ('include', 'salespersonFilter', {}),
                                         '\n        ',
                                         ('if',
                                          "q.cityName != null and q.cityName != ''",
                                          ['\n'
                                           "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                                           '#{q.cityName}\n'
                                           '        ']),
                                         '\n        ',
                                         ('if',
                                          'q.organId != null',
                                          ['\n            AND p.organ_id = #{q.organId}\n        ']),
                                         '\n        ',
                                         ('if',
                                          'q.gardenId != null',
                                          ['\n            AND p.garden_id = #{q.gardenId}\n        ']),
                                         '\n        ',
                                         ('include', 'organNameGardenNameFilter', {}),
                                         '\n        GROUP BY DATE_FORMAT(p.stat_date, #{dateFormat})\n'
                                         '        ORDER BY statPeriod ASC\n'
                                         '    '],
 'selectParentActiveTrend': ['\n'
                             '        SELECT\n'
                             '            DATE_FORMAT(uda.active_date, #{dateFormat}) AS statPeriod,\n'
                             '            COUNT(DISTINCT uda.user_id) AS parentActiveCount\n'
                             '        FROM sys_user_daily_active uda\n'
                             '        LEFT JOIN sys_garden sg ON sg.garden_id = uda.garden_id AND sg.del_flag = 0\n'
                             '        LEFT JOIN sys_organ so ON so.organ_id = uda.organ_id AND so.del_flag = 0\n'
                             "        WHERE uda.role_type = 'PARENT'\n"
                             '          AND (uda.organ_id IS NULL OR uda.organ_id != 1)\n'
                             '        ',
                             ('if',
                              "q.startDate != null and q.startDate != ''",
                              ['\n            AND uda.active_date >= #{q.startDate}\n        ']),
                             '\n        ',
                             ('if',
                              "q.endDate != null and q.endDate != ''",
                              ['\n            AND uda.active_date <= #{q.endDate}\n        ']),
                             '\n        ',
                             ('include', 'salespersonFilter', {}),
                             '\n        ',
                             ('if',
                              "q.cityName != null and q.cityName != ''",
                              ['\n'
                               "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                               '#{q.cityName}\n'
                               '        ']),
                             '\n        ',
                             ('if', 'q.organId != null', ['\n            AND uda.organ_id = #{q.organId}\n        ']),
                             '\n        ',
                             ('if',
                              'q.gardenId != null',
                              ['\n            AND uda.garden_id = #{q.gardenId}\n        ']),
                             '\n        ',
                             ('include', 'organNameGardenNameFilter', {}),
                             '\n        GROUP BY DATE_FORMAT(uda.active_date, #{dateFormat})\n'
                             '        ORDER BY statPeriod ASC\n'
                             '    '],
 'selectParentEngagementTrend': ['\n'
                                 '        SELECT\n'
                                 '            statPeriod,\n'
                                 '            SUM(parentVisibleRecordCount) AS parentVisibleRecordCount,\n'
                                 '            SUM(publishedPageCount) AS publishedPageCount,\n'
                                 '            SUM(homeShareCount) AS homeShareCount,\n'
                                 '            SUM(parentActiveCount) AS parentActiveCount,\n'
                                 '            SUM(contentViewCount) AS contentViewCount\n'
                                 '        FROM (\n'
                                 '            SELECT DATE_FORMAT(gr.create_time, #{dateFormat}) AS statPeriod,\n'
                                 '                   COUNT(DISTINCT gr.record_id) AS parentVisibleRecordCount,\n'
                                 '                   0 AS publishedPageCount,\n'
                                 '                   0 AS homeShareCount,\n'
                                 '                   0 AS parentActiveCount,\n'
                                 '                   0 AS contentViewCount\n'
                                 '            FROM gcjl_record gr\n'
                                 '            INNER JOIN sys_garden sg ON sg.garden_id = gr.garden_id AND sg.del_flag '
                                 '= 0\n'
                                 '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 '
                                 'AND so.organ_id != 1\n'
                                 '            WHERE gr.del_flag = 0 AND (gr.parent_visible = 1 OR gr.parent_visible IS '
                                 'NULL)\n'
                                 '            ',
                                 ('if',
                                  "q.startDate != null and q.startDate != ''",
                                  ['\n'
                                   "                AND gr.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                                   '            ']),
                                 '\n            ',
                                 ('if',
                                  "q.endDate != null and q.endDate != ''",
                                  ['\n'
                                   "                AND gr.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                                   '            ']),
                                 '\n            ',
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
                                  'q.organId != null',
                                  ['\n                AND so.organ_id = #{q.organId}\n            ']),
                                 '\n            ',
                                 ('if',
                                  'q.gardenId != null',
                                  ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                                 '\n            ',
                                 ('include', 'organNameGardenNameFilter', {}),
                                 '\n'
                                 '            GROUP BY DATE_FORMAT(gr.create_time, #{dateFormat})\n'
                                 '            UNION ALL\n'
                                 '            SELECT DATE_FORMAT(jrdp.release_time, #{dateFormat}) AS statPeriod,\n'
                                 '                   0 AS parentVisibleRecordCount,\n'
                                 '                   COUNT(DISTINCT jrdp.record_detail_page_id) AS '
                                 'publishedPageCount,\n'
                                 '                   0 AS homeShareCount,\n'
                                 '                   0 AS parentActiveCount,\n'
                                 '                   0 AS contentViewCount\n'
                                 '            FROM jnc_record_detail_page jrdp\n'
                                 '            INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = '
                                 'jrdp.record_detail_id AND jrd.del_flag = 0\n'
                                 '            INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag '
                                 '= 0\n'
                                 '            INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag '
                                 '= 0\n'
                                 '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 '
                                 'AND so.organ_id != 1\n'
                                 '            WHERE jrdp.del_flag = 0 AND COALESCE(jrdp.page_type, 0) = 0 AND '
                                 'jrdp.release_time IS NOT NULL\n'
                                 '            ',
                                 ('if',
                                  "q.startDate != null and q.startDate != ''",
                                  ['\n'
                                   "                AND jrdp.release_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                                   '            ']),
                                 '\n            ',
                                 ('if',
                                  "q.endDate != null and q.endDate != ''",
                                  ['\n'
                                   "                AND jrdp.release_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                                   '            ']),
                                 '\n            ',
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
                                  'q.organId != null',
                                  ['\n                AND so.organ_id = #{q.organId}\n            ']),
                                 '\n            ',
                                 ('if',
                                  'q.gardenId != null',
                                  ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                                 '\n            ',
                                 ('include', 'organNameGardenNameFilter', {}),
                                 '\n'
                                 '            GROUP BY DATE_FORMAT(jrdp.release_time, #{dateFormat})\n'
                                 '            UNION ALL\n'
                                 '            SELECT DATE_FORMAT(tr.create_time, #{dateFormat}) AS statPeriod,\n'
                                 '                   0 AS parentVisibleRecordCount,\n'
                                 '                   0 AS publishedPageCount,\n'
                                 '                   COUNT(DISTINCT tr.record_id) AS homeShareCount,\n'
                                 '                   0 AS parentActiveCount,\n'
                                 '                   0 AS contentViewCount\n'
                                 '            FROM tysg_record tr\n'
                                 '            INNER JOIN sys_garden sg ON sg.garden_id = tr.garden_id AND sg.del_flag '
                                 '= 0\n'
                                 '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 '
                                 'AND so.organ_id != 1\n'
                                 '            WHERE tr.del_flag = 0 AND tr.share_type = 2\n'
                                 '            ',
                                 ('if',
                                  "q.startDate != null and q.startDate != ''",
                                  ['\n'
                                   "                AND tr.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                                   '            ']),
                                 '\n            ',
                                 ('if',
                                  "q.endDate != null and q.endDate != ''",
                                  ['\n'
                                   "                AND tr.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                                   '            ']),
                                 '\n            ',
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
                                  'q.organId != null',
                                  ['\n                AND so.organ_id = #{q.organId}\n            ']),
                                 '\n            ',
                                 ('if',
                                  'q.gardenId != null',
                                  ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                                 '\n            ',
                                 ('include', 'organNameGardenNameFilter', {}),
                                 '\n'
                                 '            GROUP BY DATE_FORMAT(tr.create_time, #{dateFormat})\n'
                                 '            UNION ALL\n'
                                 '            SELECT DATE_FORMAT(l.behavior_date, #{dateFormat}) AS statPeriod,\n'
                                 '                   0 AS parentVisibleRecordCount,\n'
                                 '                   0 AS publishedPageCount,\n'
                                 '                   0 AS homeShareCount,\n'
                                 "                   COUNT(DISTINCT CASE WHEN l.biz_type IN ('PARENT_LOGIN', "
                                 "'PARENT_CONTENT_VIEW') THEN l.user_id END) AS parentActiveCount,\n"
                                 "                   COUNT(CASE WHEN l.biz_type = 'PARENT_CONTENT_VIEW' THEN 1 END) AS "
                                 'contentViewCount\n'
                                 '            FROM sys_user_behavior_log l\n'
                                 '            LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = '
                                 '0\n'
                                 '            LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                                 '            WHERE l.app_code = 20001\n'
                                 "              AND l.biz_type IN ('PARENT_LOGIN', 'PARENT_CONTENT_VIEW')\n"
                                 '              AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                                 '            ',
                                 ('if',
                                  "q.startDate != null and q.startDate != ''",
                                  ['\n                AND l.behavior_date >= #{q.startDate}\n            ']),
                                 '\n            ',
                                 ('if',
                                  "q.endDate != null and q.endDate != ''",
                                  ['\n                AND l.behavior_date <= #{q.endDate}\n            ']),
                                 '\n            ',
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
                                  'q.organId != null',
                                  ['\n                AND l.organ_id = #{q.organId}\n            ']),
                                 '\n            ',
                                 ('if',
                                  'q.gardenId != null',
                                  ['\n                AND l.garden_id = #{q.gardenId}\n            ']),
                                 '\n            ',
                                 ('include', 'organNameGardenNameFilter', {}),
                                 '\n'
                                 '            GROUP BY DATE_FORMAT(l.behavior_date, #{dateFormat})\n'
                                 '        ) t\n'
                                 '        GROUP BY statPeriod\n'
                                 '        ORDER BY statPeriod ASC\n'
                                 '    '],
 'selectPrincipalGcjlTrend': ['\n'
                              '        SELECT\n'
                              '            DATE_FORMAT(grd.create_time, #{dateFormat}) AS statPeriod,\n'
                              '            COUNT(DISTINCT grd.record_detail_id) AS detailCount,\n'
                              '            COUNT(DISTINCT CASE WHEN (gr.parent_visible = 1 OR gr.parent_visible IS '
                              'NULL) THEN grd.record_detail_id END) AS parentVisibleCount,\n'
                              '            COUNT(DISTINCT CASE WHEN grd.text_ai_status = 2 THEN grd.record_detail_id '
                              'END)\n'
                              '                + COUNT(DISTINCT CASE WHEN grd.teacher_support_strategy_ai_status = 2 '
                              'THEN grd.record_detail_id END)\n'
                              '                + COUNT(DISTINCT CASE WHEN grd.parent_support_strategy_ai_status = 2 '
                              'THEN grd.record_detail_id END) AS aiUseCount\n'
                              '        FROM gcjl_record_detail grd\n'
                              '        INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0\n'
                              '        INNER JOIN sys_garden sg ON sg.garden_id = gr.garden_id AND sg.del_flag = 0\n'
                              '        WHERE grd.del_flag = 0\n'
                              '        ',
                              ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                              '\n        ',
                              ('if',
                               'q.gardenId != null',
                               ['\n            AND gr.garden_id = #{q.gardenId}\n        ']),
                              '\n        ',
                              ('if',
                               "q.startDate != null and q.startDate != ''",
                               ["\n            AND grd.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n        "]),
                              '\n        ',
                              ('if',
                               "q.endDate != null and q.endDate != ''",
                               ["\n            AND grd.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n        "]),
                              '\n'
                              '        GROUP BY DATE_FORMAT(grd.create_time, #{dateFormat})\n'
                              '        ORDER BY statPeriod ASC\n'
                              '    '],
 'selectPrincipalJncTrend': ['\n'
                             '        SELECT\n'
                             '            DATE_FORMAT(jrdp.create_time, #{dateFormat}) AS statPeriod,\n'
                             '            COUNT(DISTINCT jrdp.record_detail_page_id) AS totalPages,\n'
                             '            COUNT(DISTINCT CASE WHEN jrdp.compile_status = 1\n'
                             "                OR (jrdp.edit_data IS NOT NULL AND TRIM(jrdp.edit_data) != '' AND "
                             "jrdp.edit_data != '{}')\n"
                             '                THEN jrdp.record_detail_page_id END) AS editedPages,\n'
                             '            COUNT(DISTINCT CASE WHEN jrdp.text_ai_status = 2 THEN '
                             'jrdp.record_detail_page_id END)\n'
                             '                + COUNT(DISTINCT CASE WHEN jrdp.observation_analysis_ai_status = 2 THEN '
                             'jrdp.record_detail_page_id END)\n'
                             '                + COUNT(DISTINCT CASE WHEN jrdp.teacher_comment_ai_status = 2 THEN '
                             'jrdp.record_detail_page_id END) AS aiUseCount,\n'
                             '            COUNT(DISTINCT CASE WHEN jrdp.same_batch_id IS NOT NULL AND '
                             "TRIM(jrdp.same_batch_id) != '' AND jrdp.same_batch_id != '0' THEN jrdp.same_batch_id "
                             'END) AS publishBatches\n'
                             '        FROM jnc_record_detail_page jrdp\n'
                             '        INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = jrdp.record_detail_id '
                             'AND jrd.del_flag = 0\n'
                             '        INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = 0\n'
                             '        INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag = 0\n'
                             '        WHERE jrdp.del_flag = 0 AND COALESCE(jrdp.page_type, 0) = 0\n'
                             '        ',
                             ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                             '\n        ',
                             ('if', 'q.gardenId != null', ['\n            AND jr.garden_id = #{q.gardenId}\n        ']),
                             '\n        ',
                             ('if',
                              "q.startDate != null and q.startDate != ''",
                              ["\n            AND jrdp.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n        "]),
                             '\n        ',
                             ('if',
                              "q.endDate != null and q.endDate != ''",
                              ["\n            AND jrdp.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n        "]),
                             '\n'
                             '        GROUP BY DATE_FORMAT(jrdp.create_time, #{dateFormat})\n'
                             '        ORDER BY statPeriod ASC\n'
                             '    '],
 'selectPrincipalTysgTrend': ['\n'
                              '        SELECT\n'
                              '            DATE_FORMAT(tr.create_time, #{dateFormat}) AS statPeriod,\n'
                              '            COUNT(DISTINCT tr.record_id) AS recordCount,\n'
                              '            COUNT(DISTINCT CASE WHEN COALESCE(tr.share_type, 1) = 1 THEN tr.record_id '
                              'END) AS gardenShareCount,\n'
                              '            COUNT(DISTINCT CASE WHEN tr.share_type = 2 THEN tr.record_id END) AS '
                              'homeShareCount,\n'
                              '            COUNT(DISTINCT CASE WHEN trm.record_media_id IS NOT NULL AND NOT (',
                              ('include', 'isVideoMediaUrl', {}),
                              ') THEN trm.record_media_id END) AS photoCount,\n'
                              '            COUNT(DISTINCT CASE WHEN trm.record_media_id IS NOT NULL AND (',
                              ('include', 'isVideoMediaUrl', {}),
                              ') THEN trm.record_media_id END) AS videoCount\n'
                              '        FROM tysg_record tr\n'
                              '        INNER JOIN sys_garden sg ON sg.garden_id = tr.garden_id AND sg.del_flag = 0\n'
                              '        LEFT JOIN tysg_record_media trm ON trm.record_id = tr.record_id AND '
                              'trm.del_flag = 0\n'
                              '        WHERE tr.del_flag = 0\n'
                              '        ',
                              ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                              '\n        ',
                              ('if',
                               'q.gardenId != null',
                               ['\n            AND tr.garden_id = #{q.gardenId}\n        ']),
                              '\n        ',
                              ('if',
                               "q.startDate != null and q.startDate != ''",
                               ["\n            AND tr.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n        "]),
                              '\n        ',
                              ('if',
                               "q.endDate != null and q.endDate != ''",
                               ["\n            AND tr.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n        "]),
                              '\n'
                              '        GROUP BY DATE_FORMAT(tr.create_time, #{dateFormat})\n'
                              '        ORDER BY statPeriod ASC\n'
                              '    '],
 'selectSilentGardenPage': ['\n'
                            '        SELECT sg.garden_id AS gardenId,\n'
                            '               CONVERT(sg.garden_name USING utf8) AS gardenName,\n'
                            '               so.organ_id AS organId,\n'
                            '               CONVERT(so.organ_name USING utf8) AS organName,\n'
                            "               CONVERT(COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) USING utf8) "
                            'AS cityName,\n'
                            '               CONVERT(so.salesperson USING utf8) AS salesperson,\n'
                            '               0 AS recordCount,\n'
                            '               0 AS classCount,\n'
                            '               NULL AS lastRecordDate\n'
                            '        ',
                            ('include', 'silentGardenBaseWhere', {}),
                            '\n        ',
                            ('include', 'silentGardenNotExists', {}),
                            '\n'
                            '        ORDER BY so.organ_id ASC, sg.garden_id ASC\n'
                            '        LIMIT #{offset}, #{limit}\n'
                            '    '],
}
