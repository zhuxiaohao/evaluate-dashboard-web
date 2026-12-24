# -*- coding: utf-8 -*-
"""纯 Python SQL 定义（自 SysOrganModuleDailyStatMapper.xml 迁移，已剔除无引用语句，零 XML 依赖）。"""
from __future__ import annotations

FRAGMENTS = {'classScopeFilter': ['\n        ',
                      ('if', 'q.organId != null', ['\n            AND so.organ_id = #{q.organId}\n        ']),
                      '\n        ',
                      ('if', 'q.gardenId != null', ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
                      '\n        ',
                      ('if', 'q.classId != null', ['\n            AND sc.class_id = #{q.classId}\n        ']),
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
                        "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = #{q.cityName}\n"
                        '        ']),
                      '\n        ',
                      ('include', 'organNameGardenNameFilter', {}),
                      '\n    '],
 'cockpitMatrixBase': ['\n        SELECT\n            OHF.*,\n            ',
                       ('include', 'healthScoreExpr', {}),
                       ' AS healthScore,\n            CASE\n                WHEN ',
                       ('include', 'healthScoreExpr', {}),
                       " >= 80 THEN 'A'\n                WHEN ",
                       ('include', 'healthScoreExpr', {}),
                       " >= 60 THEN 'B'\n                WHEN ",
                       ('include', 'healthScoreExpr', {}),
                       " >= 30 THEN 'C'\n"
                       "                ELSE 'D'\n"
                       '            END AS healthTier\n'
                       '        FROM (\n'
                       '            SELECT\n'
                       '                so.organ_id AS organId,\n'
                       '                sg.garden_id AS gardenId,\n'
                       '                so.organ_name AS organName,\n'
                       "                COALESCE(NULLIF(TRIM(sg.garden_name), ''), '') AS gardenName,\n"
                       "                COALESCE(NULLIF(TRIM(sg.province_name), ''), so.province_name) AS "
                       'provinceName,\n'
                       "                COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) AS cityName,\n"
                       "                COALESCE(NULLIF(TRIM(sg.area_name), ''), so.area_name) AS areaName,\n"
                       "                COALESCE(NULLIF(TRIM(so.salesperson), ''), '未分配') AS salesperson,\n"
                       '                COALESCE(tc.teacherCount, 0) AS teacherCount,\n'
                       '                COALESCE(agg.activeTeachers, 0) AS activeTeachers,\n'
                       '                COALESCE(agg.activeModules, 0) AS activeModules,\n'
                       '                COALESCE(agg.aiUseCount, 0) AS aiCount,\n'
                       '                COALESCE(agg.jncPageCount, 0) AS jncCount,\n'
                       '                COALESCE(agg.loginCount, 0) AS loginCount,\n'
                       '                COALESCE(agg.zhjxCount, 0) AS zhjxCount,\n'
                       '                COALESCE(agg.tysgRecordCount, 0) AS tysgRecordCount,\n'
                       '                COALESCE(agg.tysgPhotoCount, 0) AS tysgPhotoCount,\n'
                       '                COALESCE(agg.tysgVideoCount, 0) AS tysgVideoCount,\n'
                       '                COALESCE(agg.jncPageCount, 0) AS jncPageCount,\n'
                       '                COALESCE(agg.gcjlCount, 0) AS gcjlCount,\n'
                       '                COALESCE(agg.aiUseCount, 0) AS aiUseCount,\n'
                       '                COALESCE(agg.prodCount, 0) AS prodCount\n'
                       '            FROM sys_organ so\n'
                       '            LEFT JOIN sys_garden sg ON sg.organ_id = so.organ_id AND sg.del_flag = 0\n'
                       '            LEFT JOIN (\n'
                       '                SELECT sgt.garden_id, COUNT(DISTINCT sgt.teacher_id) AS teacherCount\n'
                       '                FROM sys_garden_teacher sgt\n'
                       '                INNER JOIN sys_teacher st ON st.teacher_id = sgt.teacher_id AND st.del_flag = '
                       '0\n'
                       '                WHERE sgt.teacher_status = 0\n'
                       '                GROUP BY sgt.garden_id\n'
                       '            ) tc ON tc.garden_id = sg.garden_id\n'
                       '            LEFT JOIN (\n'
                       '                SELECT\n'
                       '                    organ_id,\n'
                       '                    garden_id,\n'
                       '                    MAX(CASE WHEN app_code = 0 THEN active_teachers ELSE 0 END) AS '
                       'activeTeachers,\n'
                       '                    COUNT(DISTINCT CASE WHEN app_code IN (10005, 10012, 10003, 10010) AND '
                       'record_count > 0 THEN app_code END) AS activeModules,\n'
                       '                    SUM(login_count) AS loginCount,\n'
                       '                    SUM(ai_use_count) AS aiUseCount,\n'
                       '                    SUM(CASE WHEN app_code = 10005 THEN record_count ELSE 0 END) AS '
                       'zhjxCount,\n'
                       '                    SUM(CASE WHEN app_code = 10012 THEN record_count ELSE 0 END) AS '
                       'tysgRecordCount,\n'
                       '                    SUM(CASE WHEN app_code = 10012 THEN photo_count ELSE 0 END) AS '
                       'tysgPhotoCount,\n'
                       '                    SUM(CASE WHEN app_code = 10012 THEN video_count ELSE 0 END) AS '
                       'tysgVideoCount,\n'
                       '                    SUM(CASE WHEN app_code = 10003 THEN record_count ELSE 0 END) AS '
                       'jncPageCount,\n'
                       '                    SUM(CASE WHEN app_code = 10010 THEN record_count ELSE 0 END) AS '
                       'gcjlCount,\n'
                       '                    SUM(CASE WHEN app_code IN (10005, 10012, 10003, 10010) THEN record_count '
                       'ELSE 0 END) AS prodCount\n'
                       '                FROM sys_organ_module_daily_stat\n'
                       '                WHERE 1=1\n'
                       '                ',
                       ('if',
                        "q.startDate != null and q.startDate != ''",
                        ['\n                    AND stat_date >= #{q.startDate}\n                ']),
                       '\n                ',
                       ('if',
                        "q.endDate != null and q.endDate != ''",
                        ['\n                    AND stat_date <= #{q.endDate}\n                ']),
                       '\n'
                       '                GROUP BY organ_id, garden_id\n'
                       '            ) agg ON agg.organ_id = so.organ_id AND ((sg.garden_id IS NULL AND agg.garden_id = '
                       '0) OR agg.garden_id = sg.garden_id)\n'
                       '            WHERE so.del_flag = 0 AND so.organ_id != 1\n'
                       "              AND so.organ_name NOT LIKE '%测试%'\n"
                       "              AND so.organ_name NOT LIKE '%演示%'\n"
                       "              AND (sg.garden_name IS NULL OR (sg.garden_name NOT LIKE '%测试%' AND "
                       "sg.garden_name NOT LIKE '%演示%'))\n"
                       '            ',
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
                       ('if', 'q.organId != null', ['\n                AND so.organ_id = #{q.organId}\n            ']),
                       '\n            ',
                       ('if',
                        'q.gardenId != null',
                        ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
                       '\n            ',
                       ('if',
                        "q.organName != null and q.organName != ''",
                        ['\n'
                         "                AND (so.organ_name LIKE CONCAT('%', #{q.organName}, '%') OR sg.garden_name "
                         "LIKE CONCAT('%', #{q.organName}, '%'))\n"
                         '            ']),
                       '\n            ',
                       ('if',
                        "q.gardenName != null and q.gardenName != ''",
                        ["\n                AND sg.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n            "]),
                       '\n            ',
                       ('if',
                        "q.cityName != null and q.cityName != ''",
                        ['\n'
                         "                AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = #{q.cityName}\n"
                         '            ']),
                       '\n        ) OHF\n    '],
 'coveredGardenKeywordFilter': ['\n        ',
                                ('if',
                                 "keyword != null and keyword != ''",
                                 ['\n'
                                  "            AND (sg.garden_name LIKE CONCAT('%', #{keyword}, '%')\n"
                                  "                 OR so.organ_name LIKE CONCAT('%', #{keyword}, '%')\n"
                                  "                 OR COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) LIKE "
                                  "CONCAT('%', #{keyword}, '%')\n"
                                  "                 OR so.salesperson LIKE CONCAT('%', #{keyword}, '%'))\n"
                                  '        ']),
                                '\n    '],
 'gardenHealthFactors': ['\n'
                         '        SELECT\n'
                         '            so.organ_id,\n'
                         '            COALESCE(sg.garden_id, 0) AS garden_id,\n'
                         '            COALESCE(tc.teacherCount, 0) AS teacherCount,\n'
                         '            COALESCE(agg.activeTeachers, 0) AS activeTeachers,\n'
                         '            COALESCE(agg.prodCount, 0) AS prodCount,\n'
                         '            COALESCE(agg.activeModules, 0) AS activeModules,\n'
                         '            COALESCE(agg.aiCount, 0) AS aiCount,\n'
                         '            COALESCE(agg.jncCount, 0) AS jncCount\n'
                         '        FROM sys_organ so\n'
                         '        LEFT JOIN sys_garden sg ON sg.organ_id = so.organ_id AND sg.del_flag = 0\n'
                         '        LEFT JOIN (\n'
                         '            SELECT sgt.garden_id, COUNT(DISTINCT sgt.teacher_id) AS teacherCount\n'
                         '            FROM sys_garden_teacher sgt\n'
                         '            INNER JOIN sys_teacher st ON st.teacher_id = sgt.teacher_id AND st.del_flag = 0\n'
                         '            WHERE sgt.teacher_status = 0\n'
                         '            GROUP BY sgt.garden_id\n'
                         '        ) tc ON tc.garden_id = sg.garden_id\n'
                         '        LEFT JOIN (\n'
                         '            SELECT\n'
                         '                organ_id,\n'
                         '                garden_id,\n'
                         '                MAX(CASE WHEN app_code = 0 THEN active_teachers ELSE 0 END) AS '
                         'activeTeachers,\n'
                         '                SUM(CASE WHEN app_code IN (10005, 10012, 10003, 10010) THEN record_count '
                         'ELSE 0 END) AS prodCount,\n'
                         '                COUNT(DISTINCT CASE WHEN app_code IN (10005, 10012, 10003, 10010) AND '
                         'record_count > 0 THEN app_code END) AS activeModules,\n'
                         '                SUM(ai_use_count) AS aiCount,\n'
                         '                SUM(CASE WHEN app_code = 10003 THEN record_count ELSE 0 END) AS jncCount\n'
                         '            FROM sys_organ_module_daily_stat\n'
                         '            WHERE 1=1\n'
                         '            ',
                         ('if',
                          "q.startDate != null and q.startDate != ''",
                          ['\n                AND stat_date >= #{q.startDate}\n            ']),
                         '\n            ',
                         ('if',
                          "q.endDate != null and q.endDate != ''",
                          ['\n                AND stat_date <= #{q.endDate}\n            ']),
                         '\n'
                         '            GROUP BY organ_id, garden_id\n'
                         '        ) agg ON agg.organ_id = so.organ_id AND ((sg.garden_id IS NULL AND agg.garden_id = '
                         '0) OR agg.garden_id = sg.garden_id)\n'
                         '        WHERE so.del_flag = 0 AND so.organ_id != 1\n'
                         "          AND so.organ_name NOT LIKE '%测试%'\n"
                         "          AND so.organ_name NOT LIKE '%演示%'\n"
                         '    '],
 'gardenHealthScoreView': ['\n        SELECT\n            OHF.organ_id,\n            OHF.garden_id,\n            ',
                           ('include', 'healthScoreExpr', {}),
                           ' AS healthScore\n        FROM (',
                           ('include', 'gardenHealthFactors', {}),
                           ') OHF\n    '],
 'gcjlActiveGardenFilter': ['\n'
                            '        AND EXISTS (\n'
                            '            SELECT 1 FROM gcjl_record ag_rec\n'
                            '            INNER JOIN gcjl_record_detail ag_d ON ag_d.record_id = ag_rec.record_id AND '
                            'ag_d.del_flag = 0\n'
                            '            WHERE ag_rec.del_flag = 0\n'
                            '              AND ag_rec.garden_id = rec.garden_id\n'
                            '              AND ag_rec.school_year_id = rec.school_year_id\n'
                            '              AND ag_rec.semester_type = rec.semester_type\n'
                            '        )\n'
                            '    '],
 'gcjlActiveSemesterJoin': ['\n'
                            '        INNER JOIN (\n'
                            '            SELECT ar.school_year_id AS sy, ar.semester_type AS st\n'
                            '            FROM gcjl_record ar\n'
                            '            INNER JOIN gcjl_record_detail ad ON ad.record_id = ar.record_id AND '
                            'ad.del_flag = 0\n'
                            '            INNER JOIN sys_garden ag ON ag.garden_id = ar.garden_id AND ag.del_flag = 0\n'
                            '            INNER JOIN sys_organ ao ON ao.organ_id = ag.organ_id AND ao.del_flag = 0 AND '
                            'ao.organ_id != 1\n'
                            '            WHERE ar.del_flag = 0\n'
                            '            ',
                            ('if',
                             'q.organId != null',
                             ['\n                AND ao.organ_id = #{q.organId}\n            ']),
                            '\n            ',
                            ('if',
                             'q.gardenId != null',
                             ['\n                AND ar.garden_id = #{q.gardenId}\n            ']),
                            '\n            ',
                            ('if',
                             'q.classId != null',
                             ['\n                AND ar.class_id = #{q.classId}\n            ']),
                            '\n            ',
                            ('if',
                             "q.salesperson != null and q.salesperson != ''",
                             ['\n                ',
                              ('choose',
                               [('when',
                                 "q.salesperson == '未分配'",
                                 ['\n'
                                  '                        AND (ao.salesperson IS NULL OR TRIM(ao.salesperson) = '
                                  "'')\n"
                                  '                    ']),
                                ('otherwise',
                                 None,
                                 ['\n'
                                  '                        AND ao.salesperson = #{q.salesperson}\n'
                                  '                    '])]),
                              '\n            ']),
                            '\n            ',
                            ('if',
                             "q.cityName != null and q.cityName != ''",
                             ['\n'
                              "                AND COALESCE(NULLIF(TRIM(ag.city_name), ''), ao.city_name) = "
                              '#{q.cityName}\n'
                              '            ']),
                            '\n            ',
                            ('if',
                             "q.organName != null and q.organName != ''",
                             ['\n'
                              "                AND (ao.organ_name LIKE CONCAT('%', #{q.organName}, '%') OR "
                              "ag.garden_name LIKE CONCAT('%', #{q.organName}, '%'))\n"
                              '            ']),
                            '\n            ',
                            ('if',
                             "q.gardenName != null and q.gardenName != ''",
                             ['\n'
                              "                AND ag.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n"
                              '            ']),
                            '\n'
                            '            GROUP BY ar.school_year_id, ar.semester_type\n'
                            '            HAVING COUNT(DISTINCT ad.record_detail_id) > 1\n'
                            '        ) active ON active.sy = rec.school_year_id AND active.st = rec.semester_type\n'
                            '    '],
 'gcjlActiveSemesterFilter': ['\n'
                              '        AND EXISTS (\n'
                              '            SELECT 1 FROM (\n'
                              '                SELECT ar.school_year_id AS sy, ar.semester_type AS st, COUNT(DISTINCT '
                              'ad.record_detail_id) AS dc\n'
                              '                FROM gcjl_record ar\n'
                              '                INNER JOIN gcjl_record_detail ad ON ad.record_id = ar.record_id AND '
                              'ad.del_flag = 0\n'
                              '                INNER JOIN sys_garden ag ON ag.garden_id = ar.garden_id AND ag.del_flag '
                              '= 0\n'
                              '                INNER JOIN sys_organ ao ON ao.organ_id = ag.organ_id AND ao.del_flag = '
                              '0 AND ao.organ_id != 1\n'
                              '                WHERE ar.del_flag = 0\n'
                              '                ',
                              ('if',
                               'q.organId != null',
                               ['\n                    AND ao.organ_id = #{q.organId}\n                ']),
                              '\n                ',
                              ('if',
                               'q.gardenId != null',
                               ['\n                    AND ar.garden_id = #{q.gardenId}\n                ']),
                              '\n                ',
                              ('if',
                               'q.classId != null',
                               ['\n                    AND ar.class_id = #{q.classId}\n                ']),
                              '\n                ',
                              ('if',
                               "q.salesperson != null and q.salesperson != ''",
                               ['\n                    ',
                                ('choose',
                                 [('when',
                                   "q.salesperson == '未分配'",
                                   ['\n'
                                    '                            AND (ao.salesperson IS NULL OR TRIM(ao.salesperson) = '
                                    "'')\n"
                                    '                        ']),
                                  ('otherwise',
                                   None,
                                   ['\n'
                                    '                            AND ao.salesperson = #{q.salesperson}\n'
                                    '                        '])]),
                                '\n                ']),
                              '\n                ',
                              ('if',
                               "q.cityName != null and q.cityName != ''",
                               ['\n'
                                "                    AND COALESCE(NULLIF(TRIM(ag.city_name), ''), ao.city_name) = "
                                '#{q.cityName}\n'
                                '                ']),
                              '\n                ',
                              ('if',
                               "q.organName != null and q.organName != ''",
                               ['\n'
                                "                    AND (ao.organ_name LIKE CONCAT('%', #{q.organName}, '%') OR "
                                "ag.garden_name LIKE CONCAT('%', #{q.organName}, '%'))\n"
                                '                ']),
                              '\n                ',
                              ('if',
                               "q.gardenName != null and q.gardenName != ''",
                               ['\n'
                                "                    AND ag.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n"
                                '                ']),
                              '\n'
                              '                GROUP BY ar.school_year_id, ar.semester_type\n'
                              '                HAVING COUNT(DISTINCT ad.record_detail_id) > 1\n'
                              '            ) active\n'
                              '            WHERE active.sy = rec.school_year_id AND active.st = rec.semester_type\n'
                              '        )\n'
                              '    '],
 'healthScoreExpr': ['\n'
                     '        CASE\n'
                     '            WHEN COALESCE(OHF.teacherCount, 0) <= 0 THEN 0\n'
                     '            ELSE LEAST(100,\n'
                     '                LEAST(25, ROUND(OHF.activeTeachers * 25.0 / OHF.teacherCount))\n'
                     '                + LEAST(35, ROUND(OHF.prodCount * 35.0 / (OHF.teacherCount * 12)))\n'
                     '                + LEAST(20, ROUND(OHF.activeModules * 20.0 / 4.0))\n'
                     '                + (CASE WHEN OHF.aiCount > 0 THEN 10 ELSE 0 END)\n'
                     '                + (CASE WHEN OHF.jncCount > 0 THEN 10 ELSE 0 END)\n'
                     '            )\n'
                     '        END\n'
                     '    '],
 'isVideoMediaUrl': ['\n'
                     "        LOWER(SUBSTRING_INDEX(trm.media_url, '?', 1)) REGEXP "
                     "'\\\\.(mp4|mov|avi|wmv|flv|mkv|webm|m4v|3gp)$'\n"
                     '    '],
 'jncArchiveVersionFilter': ['\n        ',
                             ('if',
                              'q.archiveVersion != null',
                              ['\n'
                               '            AND COALESCE(jr.parent_archive_version, 1) = #{q.archiveVersion}\n'
                               '        ']),
                             '\n        ',
                             ('if',
                              'q.studentPageCountGt != null',
                              ['\n'
                               '            AND EXISTS (\n'
                               '                SELECT 1 FROM jnc_record_detail jrdf\n'
                               '                INNER JOIN jnc_record_detail_page jrdfp\n'
                               '                    ON jrdfp.record_detail_id = jrdf.record_detail_id\n'
                               '                    AND jrdfp.del_flag = 0\n'
                               '                    AND COALESCE(jrdfp.page_type, 0) = 0\n'
                               '                WHERE jrdf.record_id = jr.record_id\n'
                               '                  AND jrdf.del_flag = 0\n'
                               '                GROUP BY jrdf.record_detail_id\n'
                               '                HAVING COUNT(DISTINCT jrdfp.record_detail_page_id) > '
                               '#{q.studentPageCountGt}\n'
                               '            )\n'
                               '        ']),
                             '\n    '],
 'jncPageFilter': ['\n        ',
                   ('if', 'q.organId != null', ['\n            AND so.organ_id = #{q.organId}\n        ']),
                   '\n        ',
                   ('if', 'q.gardenId != null', ['\n            AND jr.garden_id = #{q.gardenId}\n        ']),
                   '\n        ',
                   ('if', 'q.classId != null', ['\n            AND jr.class_id = #{q.classId}\n        ']),
                   '\n        ',
                   ('if',
                    "q.startDate != null and q.startDate != ''",
                    ["\n            AND jrdp.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n        "]),
                   '\n        ',
                   ('if',
                    "q.endDate != null and q.endDate != ''",
                    ["\n            AND jrdp.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n        "]),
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
                     "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = #{q.cityName}\n"
                     '        ']),
                   '\n        ',
                   ('include', 'organNameGardenNameFilter', {}),
                   '\n        ',
                   ('include', 'jncArchiveVersionFilter', {}),
                   '\n    '],
 'jncPageJoins': ['\n'
                  '        FROM jnc_record_detail_page jrdp\n'
                  '        INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = jrdp.record_detail_id AND '
                  'jrd.del_flag = 0\n'
                  '        INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = 0\n'
                  '        ',
                  ('include', 'rosterStudentJoin', {'classAlias': 'jr.class_id', 'studentAlias': 'jrd'}),
                  '\n'
                  '        INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag = 0\n'
                  '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND so.organ_id != '
                  '1\n'
                  '        LEFT JOIN jnc_style js ON js.style_id = jr.style_id AND js.del_flag = 0\n'
                  '    '],
 'jncStyleUsageSource': ['\n        ',
                         ('include', 'jncPageJoins', {}),
                         '\n        WHERE jrdp.del_flag = 0\n          AND COALESCE(jrdp.page_type, 0) = 0\n        ',
                         ('include', 'jncPageFilter', {}),
                         '\n    '],
 'moduleCoverageFilter': ['\n        ',
                          ('if', 'q.organId != null', ['\n            AND so.organ_id = #{q.organId}\n        ']),
                          '\n        ',
                          ('if', 'q.gardenId != null', ['\n            AND rec.garden_id = #{q.gardenId}\n        ']),
                          '\n        ',
                          ('if', 'q.classId != null', ['\n            AND rec.class_id = #{q.classId}\n        ']),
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
                            "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = #{q.cityName}\n"
                            '        ']),
                          '\n        ',
                          ('include', 'organNameGardenNameFilter', {}),
                          '\n    '],
 'orgHealthFactors': ['\n'
                      '        SELECT\n'
                      '            so.organ_id,\n'
                      '            COALESCE(tc.teacherCount, 0) AS teacherCount,\n'
                      '            COALESCE(agg.activeTeachers, 0) AS activeTeachers,\n'
                      '            COALESCE(agg.prodCount, 0) AS prodCount,\n'
                      '            COALESCE(agg.activeModules, 0) AS activeModules,\n'
                      '            COALESCE(agg.aiCount, 0) AS aiCount,\n'
                      '            COALESCE(agg.jncCount, 0) AS jncCount\n'
                      '        FROM sys_organ so\n'
                      '        LEFT JOIN (\n'
                      '            SELECT sg.organ_id, COUNT(DISTINCT sgt.teacher_id) AS teacherCount\n'
                      '            FROM sys_garden sg\n'
                      '            INNER JOIN sys_garden_teacher sgt ON sgt.garden_id = sg.garden_id AND '
                      'sgt.teacher_status = 0\n'
                      '            INNER JOIN sys_teacher st ON st.teacher_id = sgt.teacher_id AND st.del_flag = 0\n'
                      '            WHERE sg.del_flag = 0\n'
                      '            GROUP BY sg.organ_id\n'
                      '        ) tc ON tc.organ_id = so.organ_id\n'
                      '        LEFT JOIN (\n'
                      '            SELECT\n'
                      '                organ_id,\n'
                      '                MAX(CASE WHEN app_code = 0 THEN active_teachers ELSE 0 END) AS activeTeachers,\n'
                      '                SUM(CASE WHEN app_code IN (10005, 10012, 10003, 10010) THEN record_count ELSE 0 '
                      'END) AS prodCount,\n'
                      '                COUNT(DISTINCT CASE WHEN app_code IN (10005, 10012, 10003, 10010) AND '
                      'record_count > 0 THEN app_code END) AS activeModules,\n'
                      '                SUM(ai_use_count) AS aiCount,\n'
                      '                SUM(CASE WHEN app_code = 10003 THEN record_count ELSE 0 END) AS jncCount\n'
                      '            FROM sys_organ_module_daily_stat\n'
                      '            WHERE 1=1\n'
                      '            ',
                      ('if',
                       "q.startDate != null and q.startDate != ''",
                       ['\n                AND stat_date >= #{q.startDate}\n            ']),
                      '\n            ',
                      ('if',
                       "q.endDate != null and q.endDate != ''",
                       ['\n                AND stat_date <= #{q.endDate}\n            ']),
                      '\n'
                      '            GROUP BY organ_id\n'
                      '        ) agg ON agg.organ_id = so.organ_id\n'
                      '        WHERE so.del_flag = 0 AND so.organ_id != 1\n'
                      "          AND so.organ_name NOT LIKE '%测试%'\n"
                      "          AND so.organ_name NOT LIKE '%演示%'\n"
                      '    '],
 'organHealthScoreView': ['\n        SELECT\n            OHF.organ_id,\n            ',
                          ('include', 'healthScoreExpr', {}),
                          ' AS healthScore\n        FROM (',
                          ('include', 'orgHealthFactors', {}),
                          ') OHF\n    '],
 'organNameGardenNameFilter': ['\n        ',
                               ('if',
                                "q.organName != null and q.organName != ''",
                                ['\n'
                                 "            AND (so.organ_name LIKE CONCAT('%', #{q.organName}, '%') OR "
                                 "sg.garden_name LIKE CONCAT('%', #{q.organName}, '%'))\n"
                                 '        ']),
                               '\n        ',
                               ('if',
                                "q.gardenName != null and q.gardenName != ''",
                                ["\n            AND sg.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n        "]),
                               '\n    '],
 'rosterStudentCount': ['\n'
                        '        COUNT(DISTINCT CASE WHEN rsct.student_id IS NOT NULL THEN ${studentAlias}.student_id '
                        'END)\n'
                        '    '],
 'rosterStudentJoin': ['\n'
                       '        LEFT JOIN sys_student_class_time rsct\n'
                       '               ON rsct.student_id = ${studentAlias}.student_id\n'
                       '              AND rsct.class_id = ${classAlias}\n'
                       '    '],
 'salespersonFilter': ['\n        ',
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
                       '\n    '],
 'silentGardenBaseWhere': ['\n'
                           '        FROM sys_garden sg\n'
                           '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                           'so.organ_id != 1\n'
                           '        WHERE sg.del_flag = 0\n'
                           '        ',
                           ('if', 'q.organId != null', ['\n            AND so.organ_id = #{q.organId}\n        ']),
                           '\n        ',
                           ('if', 'q.gardenId != null', ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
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
                             "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = #{q.cityName}\n"
                             '        ']),
                           '\n        ',
                           ('if',
                            "q.organName != null and q.organName != ''",
                            ['\n'
                             "            AND (so.organ_name LIKE CONCAT('%', #{q.organName}, '%') OR sg.garden_name "
                             "LIKE CONCAT('%', #{q.organName}, '%'))\n"
                             '        ']),
                           '\n        ',
                           ('if',
                            "q.gardenName != null and q.gardenName != ''",
                            ["\n            AND sg.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n        "]),
                           '\n        ',
                           ('if',
                            "keyword != null and keyword != ''",
                            ['\n'
                             "            AND (sg.garden_name LIKE CONCAT('%', #{keyword}, '%')\n"
                             "                 OR so.organ_name LIKE CONCAT('%', #{keyword}, '%')\n"
                             "                 OR COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) LIKE "
                             "CONCAT('%', #{keyword}, '%')\n"
                             "                 OR so.salesperson LIKE CONCAT('%', #{keyword}, '%'))\n"
                             '        ']),
                           '\n    '],
 'silentGardenNotExists': ['\n        ',
                           ('choose',
                            [('when',
                              "module == 'TYSG'",
                              ['\n'
                               '                AND NOT EXISTS (\n'
                               '                    SELECT 1 FROM tysg_record sr\n'
                               '                    WHERE sr.del_flag = 0 AND sr.garden_id = sg.garden_id\n'
                               '                    ',
                               ('if',
                                'schoolYearId != null',
                                ['\n'
                                 '                        AND sr.school_year_id = #{schoolYearId}\n'
                                 '                    ']),
                               '\n                    ',
                               ('if',
                                'semesterType != null',
                                ['\n'
                                 '                        AND sr.semester_type = #{semesterType}\n'
                                 '                    ']),
                               '\n                )\n            ']),
                             ('when',
                              "module == 'GCJL'",
                              ['\n'
                               '                AND NOT EXISTS (\n'
                               '                    SELECT 1 FROM gcjl_record sr\n'
                               '                    INNER JOIN gcjl_record_detail sd ON sd.record_id = sr.record_id '
                               'AND sd.del_flag = 0\n'
                               '                    WHERE sr.del_flag = 0 AND sr.garden_id = sg.garden_id\n'
                               '                    ',
                               ('if',
                                'schoolYearId != null',
                                ['\n'
                                 '                        AND sr.school_year_id = #{schoolYearId}\n'
                                 '                    ']),
                               '\n                    ',
                               ('if',
                                'semesterType != null',
                                ['\n'
                                 '                        AND sr.semester_type = #{semesterType}\n'
                                 '                    ']),
                               '\n                )\n            ']),
                             ('otherwise',
                              None,
                              ['\n'
                               '                AND NOT EXISTS (\n'
                               '                    SELECT 1 FROM jnc_record_detail_page sp\n'
                               '                    INNER JOIN jnc_record_detail sd ON sd.record_detail_id = '
                               'sp.record_detail_id AND sd.del_flag = 0\n'
                               '                    INNER JOIN jnc_record sr ON sr.record_id = sd.record_id AND '
                               'sr.del_flag = 0\n'
                               '                    WHERE sp.del_flag = 0 AND COALESCE(sp.page_type, 0) = 0 AND '
                               'sr.garden_id = sg.garden_id\n'
                               '                    ',
                               ('if',
                                'schoolYearId != null',
                                ['\n'
                                 '                        AND sr.school_year_id = #{schoolYearId}\n'
                                 '                    ']),
                               '\n                    ',
                               ('if',
                                'semesterType != null',
                                ['\n'
                                 '                        AND sr.semester_type = #{semesterType}\n'
                                 '                    ']),
                               '\n                )\n            '])]),
                           '\n    '],
 'tysgVideoUrlCondition': ['\n'
                           "        (m.media_url LIKE '%.mp4%'\n"
                           "        OR m.media_url LIKE '%.mov%'\n"
                           "        OR m.media_url LIKE '%.avi%'\n"
                           "        OR m.media_url LIKE '%.wmv%'\n"
                           "        OR m.media_url LIKE '%.mkv%'\n"
                           "        OR m.media_url LIKE '%.flv%'\n"
                           "        OR m.media_url LIKE '%.webm%'\n"
                           "        OR m.media_url LIKE '%.m4v%'\n"
                           "        OR m.media_url LIKE '%.3gp%'\n"
                           "        OR m.media_url LIKE '%.rmvb%'\n"
                           "        OR m.media_url LIKE '%.mp3%'\n"
                           "        OR m.media_url LIKE '%.wav%'\n"
                           "        OR m.media_url LIKE '%.m4a%'\n"
                           "        OR m.media_url LIKE '%.wma%'\n"
                           "        OR m.media_url LIKE '%.aac%'\n"
                           "        OR m.media_url LIKE '%.flac%'\n"
                           "        OR m.media_url LIKE '%.ogg%')\n"
                           '    '],
 'zhjxDetailCommonWhere': ['\n'
                           '        WHERE l.app_code = 10005\n'
                           "          AND l.biz_type IN ('COURSE_VIEW', 'THEME_VIEW', 'ACTIVITY_VIEW', "
                           "'COURSEWARE_VIEW', 'ZHJX_DURATION')\n"
                           '          AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                           '        ',
                           ('if', 'q.organId != null', ['\n            AND l.organ_id = #{q.organId}\n        ']),
                           '\n        ',
                           ('if', 'q.gardenId != null', ['\n            AND l.garden_id = #{q.gardenId}\n        ']),
                           '\n        ',
                           ('if',
                            'q.teacherId != null',
                            ['\n'
                             '            AND EXISTS (\n'
                             '                SELECT 1 FROM sys_teacher_user stu0\n'
                             '                WHERE stu0.user_id = l.user_id AND stu0.teacher_id = #{q.teacherId}\n'
                             '            )\n'
                             '        ']),
                           '\n        ',
                           ('if',
                            "q.teacherName != null and q.teacherName != ''",
                            ['\n'
                             '            AND EXISTS (\n'
                             '                SELECT 1 FROM sys_user su0\n'
                             '                WHERE su0.user_id = l.user_id AND su0.del_flag = 0\n'
                             "                  AND (su0.nick_name LIKE CONCAT('%', #{q.teacherName}, '%')\n"
                             "                       OR su0.user_name LIKE CONCAT('%', #{q.teacherName}, '%'))\n"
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
                             "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = #{q.cityName}\n"
                             '        ']),
                           '\n        ',
                           ('include', 'organNameGardenNameFilter', {}),
                           '\n        ',
                           ('if',
                            "q.startDate != null and q.startDate != ''",
                            ['\n            AND l.behavior_date >= #{q.startDate}\n        ']),
                           '\n        ',
                           ('if',
                            "q.endDate != null and q.endDate != ''",
                            ['\n            AND l.behavior_date <= #{q.endDate}\n        ']),
                           '\n        ',
                           ('if',
                            "q.bizType != null and q.bizType != ''",
                            ['\n            AND l.biz_type = #{q.bizType}\n        ']),
                           '\n        ',
                           ('if',
                            'q.activityId != null',
                            ['\n            ',
                             ('choose',
                              [('when',
                                'q.activityId < 0',
                                ['\n'
                                 '                    AND l.biz_id = (0 - #{q.activityId})\n'
                                 '                    AND l.extra_json LIKE \'%"source":"KC%\'\n'
                                 '                ']),
                               ('otherwise',
                                None,
                                ['\n'
                                 '                    AND l.biz_id = #{q.activityId}\n'
                                 '                    AND (l.extra_json IS NULL OR l.extra_json NOT LIKE '
                                 '\'%"source":"KC%\')\n'
                                 '                '])]),
                             '\n'
                             '            AND (\n'
                             "                l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW')\n"
                             "                OR (l.biz_type = 'ZHJX_DURATION' AND (l.extra_json IS NULL OR "
                             '(l.extra_json NOT LIKE \'%"targetBizType"%COURSE_VIEW%\' AND l.extra_json NOT LIKE '
                             '\'%"targetBizType"%THEME_VIEW%\')))\n'
                             '            )\n'
                             '        ']),
                           '\n        ',
                           ('if',
                            'q.activityId == null and q.courseId != null',
                            ['\n            ',
                             ('choose',
                              [('when',
                                'q.courseId < 0',
                                ['\n'
                                 '                    AND l.extra_json LIKE \'%"source":"KC%\'\n'
                                 '                    AND (\n'
                                 "                        (l.biz_type = 'COURSE_VIEW' AND l.biz_id = (0 - "
                                 '#{q.courseId}))\n'
                                 "                        OR (l.biz_type = 'THEME_VIEW' AND l.extra_json NOT LIKE "
                                 '\'%"themeId":%\' AND l.biz_id = (0 - #{q.courseId}))\n'
                                 "                        OR (l.biz_type = 'THEME_VIEW' AND l.extra_json LIKE "
                                 '\'%"themeId":%\' AND ktt.textbook_id = (0 - #{q.courseId}))\n'
                                 "                        OR (l.biz_type = 'ZHJX_DURATION' AND l.extra_json LIKE "
                                 '\'%"targetBizType"%COURSE_VIEW%\' AND l.biz_id = (0 - #{q.courseId}))\n'
                                 "                        OR (l.biz_type = 'ZHJX_DURATION' AND l.extra_json LIKE "
                                 '\'%"targetBizType"%THEME_VIEW%\' AND l.extra_json NOT LIKE \'%"themeId":%\' AND '
                                 'l.biz_id = (0 - #{q.courseId}))\n'
                                 "                        OR (l.biz_type = 'ZHJX_DURATION' AND l.extra_json LIKE "
                                 '\'%"targetBizType"%THEME_VIEW%\' AND l.extra_json LIKE \'%"themeId":%\' AND '
                                 'ktt.textbook_id = (0 - #{q.courseId}))\n'
                                 "                        OR (l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW', "
                                 "'ZHJX_DURATION') AND COALESCE(kta.textbook_id, ktt.textbook_id) = (0 - "
                                 '#{q.courseId}))\n'
                                 '                    )\n'
                                 '                ']),
                               ('otherwise',
                                None,
                                ['\n'
                                 '                    AND (l.extra_json IS NULL OR l.extra_json NOT LIKE '
                                 '\'%"source":"KC%\')\n'
                                 '                    AND (\n'
                                 "                        (l.biz_type = 'COURSE_VIEW' AND l.biz_id = #{q.courseId})\n"
                                 "                        OR (l.biz_type = 'THEME_VIEW' AND t.course_id = "
                                 '#{q.courseId})\n'
                                 "                        OR (l.biz_type = 'ZHJX_DURATION' AND l.extra_json LIKE "
                                 '\'%"targetBizType"%COURSE_VIEW%\' AND l.biz_id = #{q.courseId})\n'
                                 "                        OR (l.biz_type = 'ZHJX_DURATION' AND l.extra_json LIKE "
                                 '\'%"targetBizType"%THEME_VIEW%\' AND t.course_id = #{q.courseId})\n'
                                 "                        OR (l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW', "
                                 "'ZHJX_DURATION') AND COALESCE(a.course_id, t.course_id) = #{q.courseId})\n"
                                 '                    )\n'
                                 '                '])]),
                             '\n        ']),
                           '\n        ',
                           ('if',
                            'q.gradeCode != null',
                            ['\n'
                             '            AND COALESCE(ktg.grade_code, a.grade_code, t.grade, -1) = #{q.gradeCode}\n'
                             '        ']),
                           '\n        ',
                           ('if',
                            'q.semester != null',
                            ['\n            AND COALESCE(ktg.semester, 0) = #{q.semester}\n        ']),
                           '\n        ',
                           ('if',
                            'q.onlyValidDuration != null and q.onlyValidDuration',
                            ['\n            AND l.duration_seconds > 0\n        ']),
                           '\n        ',
                           ('if',
                            "q.weekdayType == 'WORKDAY'",
                            ['\n            AND DAYOFWEEK(l.behavior_date) BETWEEN 2 AND 6\n        ']),
                           '\n        ',
                           ('if',
                            "q.weekdayType == 'WEEKEND'",
                            ['\n            AND DAYOFWEEK(l.behavior_date) IN (1, 7)\n        ']),
                           '\n    '],
 'zhjxDetailCourseJoins': ['\n'
                           '        LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                           '        LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = 0\n'
                           '        LEFT JOIN edu_activity a ON a.del_flag = 0 AND a.id = l.biz_id AND (l.extra_json '
                           'IS NULL OR l.extra_json NOT LIKE \'%"source":"KC%\') AND (\n'
                           "            l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW')\n"
                           "            OR (l.biz_type = 'ZHJX_DURATION' AND (l.extra_json IS NULL OR (l.extra_json "
                           'NOT LIKE \'%"targetBizType"%COURSE_VIEW%\' AND l.extra_json NOT LIKE '
                           '\'%"targetBizType"%THEME_VIEW%\')))\n'
                           '        )\n'
                           '        LEFT JOIN edu_module m ON m.del_flag = 0 AND m.id = a.module_id\n'
                           '        LEFT JOIN edu_theme t ON t.del_flag = 0 AND (l.extra_json IS NULL OR l.extra_json '
                           'NOT LIKE \'%"source":"KC%\') AND t.id = CASE\n'
                           "            WHEN l.biz_type = 'THEME_VIEW' OR (l.biz_type = 'ZHJX_DURATION' AND "
                           'l.extra_json LIKE \'%"targetBizType"%THEME_VIEW%\') THEN l.biz_id\n'
                           '            ELSE m.theme_id\n'
                           '        END\n'
                           '        LEFT JOIN edu_course c ON c.del_flag = 0 AND (l.extra_json IS NULL OR l.extra_json '
                           'NOT LIKE \'%"source":"KC%\') AND c.id = CASE\n'
                           "            WHEN l.biz_type = 'COURSE_VIEW' OR (l.biz_type = 'ZHJX_DURATION' AND "
                           'l.extra_json LIKE \'%"targetBizType"%COURSE_VIEW%\') THEN l.biz_id\n'
                           '            ELSE COALESCE(a.course_id, t.course_id)\n'
                           '        END\n'
                           '        LEFT JOIN kc_activity ka ON ka.del_flag = 0 AND ka.activity_id = l.biz_id AND '
                           'l.extra_json LIKE \'%"source":"KC%\' AND (\n'
                           "            l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW')\n"
                           "            OR (l.biz_type = 'ZHJX_DURATION' AND (l.extra_json IS NULL OR (l.extra_json "
                           'NOT LIKE \'%"targetBizType"%COURSE_VIEW%\' AND l.extra_json NOT LIKE '
                           '\'%"targetBizType"%THEME_VIEW%\')))\n'
                           '        )\n'
                           '        LEFT JOIN (\n'
                           '            SELECT activity_id, MIN(theme_id) AS theme_id, MIN(textbook_id) AS '
                           'textbook_id\n'
                           '            FROM kc_textbook_activity\n'
                           '            WHERE del_flag = 0\n'
                           '            GROUP BY activity_id\n'
                           '        ) kta ON kta.activity_id = l.biz_id AND l.extra_json LIKE \'%"source":"KC%\' AND '
                           '(\n'
                           "            l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW')\n"
                           "            OR (l.biz_type = 'ZHJX_DURATION' AND (l.extra_json IS NULL OR (l.extra_json "
                           'NOT LIKE \'%"targetBizType"%COURSE_VIEW%\' AND l.extra_json NOT LIKE '
                           '\'%"targetBizType"%THEME_VIEW%\')))\n'
                           '        )\n'
                           '        LEFT JOIN kc_textbook_theme ktt ON ktt.del_flag = 0 AND l.extra_json LIKE '
                           '\'%"source":"KC%\' AND ktt.theme_id = CASE\n'
                           "            WHEN (l.biz_type = 'THEME_VIEW' OR (l.biz_type = 'ZHJX_DURATION' AND "
                           'l.extra_json LIKE \'%"targetBizType"%THEME_VIEW%\')) AND l.extra_json LIKE '
                           '\'%"themeId":%\' THEN l.biz_id\n'
                           '            ELSE kta.theme_id\n'
                           '        END\n'
                           '        LEFT JOIN kc_textbook kt ON kt.del_flag = 0 AND l.extra_json LIKE '
                           '\'%"source":"KC%\' AND kt.textbook_id = CASE\n'
                           "            WHEN l.biz_type = 'COURSE_VIEW' OR (l.biz_type = 'ZHJX_DURATION' AND "
                           'l.extra_json LIKE \'%"targetBizType"%COURSE_VIEW%\') THEN l.biz_id\n'
                           "            WHEN (l.biz_type = 'THEME_VIEW' OR (l.biz_type = 'ZHJX_DURATION' AND "
                           'l.extra_json LIKE \'%"targetBizType"%THEME_VIEW%\')) AND l.extra_json NOT LIKE '
                           '\'%"themeId":%\' THEN l.biz_id\n'
                           '            ELSE COALESCE(kta.textbook_id, ktt.textbook_id)\n'
                           '        END\n'
                           '        LEFT JOIN kc_textbook_grade ktg ON ktg.del_flag = 0 AND ktg.grade_id = '
                           'ktt.grade_id\n'
                           '    '],
 'zhjxDetailFilterJoins': ['\n        ',
                           ('if',
                            "(q.salesperson != null and q.salesperson != '') or (q.cityName != null and q.cityName != "
                            "'') or (q.organName != null and q.organName != '') or (q.gardenName != null and "
                            "q.gardenName != '')",
                            ['\n'
                             '            LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                             '            LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = 0\n'
                             '        ']),
                           '\n        ',
                           ('if',
                            '(q.activityId == null and q.courseId != null) or q.gradeCode != null or q.semester != '
                            'null',
                            ['\n'
                             '            LEFT JOIN edu_activity a ON a.del_flag = 0 AND a.id = l.biz_id AND '
                             '(l.extra_json IS NULL OR l.extra_json NOT LIKE \'%"source":"KC%\') AND (\n'
                             "                l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW')\n"
                             "                OR (l.biz_type = 'ZHJX_DURATION' AND (l.extra_json IS NULL OR "
                             '(l.extra_json NOT LIKE \'%"targetBizType"%COURSE_VIEW%\' AND l.extra_json NOT LIKE '
                             '\'%"targetBizType"%THEME_VIEW%\')))\n'
                             '            )\n'
                             '            LEFT JOIN edu_module m ON m.del_flag = 0 AND m.id = a.module_id\n'
                             '            LEFT JOIN edu_theme t ON t.del_flag = 0 AND (l.extra_json IS NULL OR '
                             'l.extra_json NOT LIKE \'%"source":"KC%\') AND t.id = CASE\n'
                             "                WHEN l.biz_type = 'THEME_VIEW' OR (l.biz_type = 'ZHJX_DURATION' AND "
                             'l.extra_json LIKE \'%"targetBizType"%THEME_VIEW%\') THEN l.biz_id\n'
                             '                ELSE m.theme_id\n'
                             '            END\n'
                             '            LEFT JOIN (\n'
                             '                SELECT activity_id, MIN(theme_id) AS theme_id, MIN(textbook_id) AS '
                             'textbook_id\n'
                             '                FROM kc_textbook_activity\n'
                             '                WHERE del_flag = 0\n'
                             '                GROUP BY activity_id\n'
                             '            ) kta ON kta.activity_id = l.biz_id AND l.extra_json LIKE \'%"source":"KC%\' '
                             'AND (\n'
                             "                l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW')\n"
                             "                OR (l.biz_type = 'ZHJX_DURATION' AND (l.extra_json IS NULL OR "
                             '(l.extra_json NOT LIKE \'%"targetBizType"%COURSE_VIEW%\' AND l.extra_json NOT LIKE '
                             '\'%"targetBizType"%THEME_VIEW%\')))\n'
                             '            )\n'
                             '            LEFT JOIN kc_textbook_theme ktt ON ktt.del_flag = 0 AND l.extra_json LIKE '
                             '\'%"source":"KC%\' AND ktt.theme_id = CASE\n'
                             "                WHEN (l.biz_type = 'THEME_VIEW' OR (l.biz_type = 'ZHJX_DURATION' AND "
                             'l.extra_json LIKE \'%"targetBizType"%THEME_VIEW%\')) AND l.extra_json LIKE '
                             '\'%"themeId":%\' THEN l.biz_id\n'
                             '                ELSE kta.theme_id\n'
                             '            END\n'
                             '            LEFT JOIN kc_textbook_grade ktg ON ktg.del_flag = 0 AND ktg.grade_id = '
                             'ktt.grade_id\n'
                             '        ']),
                           '\n    ']}

STATEMENTS = {'batchUpdateDailyMediaCounts': ['\n'
                                 '        INSERT INTO sys_organ_module_daily_stat (stat_date, organ_id, garden_id, '
                                 'app_code, photo_count, video_count)\n'
                                 '        VALUES\n'
                                 '        ',
                                 ('foreach',
                                  {'close': '',
                                   'collection': 'items',
                                   'index': None,
                                   'item': 'item',
                                   'open': '',
                                   'separator': ','},
                                  ['\n'
                                   '            (#{statDate}, #{item.organId}, #{item.gardenId}, #{appCode}, '
                                   '#{item.photoCount}, #{item.videoCount})\n'
                                   '        ']),
                                 '\n'
                                 '        ON DUPLICATE KEY UPDATE\n'
                                 '            photo_count = VALUES(photo_count),\n'
                                 '            video_count = VALUES(video_count)\n'
                                 '    '],
 'countGcjlCoveredGardens': ['\n'
                             '        SELECT COUNT(DISTINCT rec.garden_id)\n'
                             '        FROM gcjl_record rec\n'
                             '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND d.del_flag = '
                             '0\n'
                             '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                             '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                             'so.organ_id != 1\n'
                             '        ',
                             ('include', 'gcjlActiveSemesterJoin', {}),
                             '\n        WHERE rec.del_flag = 0\n        ',
                             ('if',
                              'schoolYearId != null',
                              ['\n            AND rec.school_year_id = #{schoolYearId}\n        ']),
                             '\n        ',
                             ('if',
                              'semesterType != null',
                              ['\n            AND rec.semester_type = #{semesterType}\n        ']),
                             '\n        ',
                             ('include', 'moduleCoverageFilter', {}),
                             '\n        ',
                             ('include', 'coveredGardenKeywordFilter', {}),
                             '\n    '],
 'countJncCoveredGardens': ['\n        SELECT COUNT(DISTINCT jr.garden_id)\n        ',
                            ('include', 'jncStyleUsageSource', {}),
                            '\n        ',
                            ('if',
                             'schoolYearId != null',
                             ['\n            AND jr.school_year_id = #{schoolYearId}\n        ']),
                            '\n        ',
                            ('if',
                             'semesterType != null',
                             ['\n            AND jr.semester_type = #{semesterType}\n        ']),
                            '\n        ',
                            ('include', 'coveredGardenKeywordFilter', {}),
                            '\n    '],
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
 'countParentEngagementDailyRows': ['\n'
                                    '        SELECT COUNT(DISTINCT stat_date)\n'
                                    '        FROM stats_parent_engagement_daily\n'
                                    '        WHERE 1=1\n'
                                    '        ',
                                    ('if',
                                     "q.startDate != null and q.startDate != ''",
                                     ['\n            AND stat_date >= #{q.startDate}\n        ']),
                                    '\n        ',
                                    ('if',
                                     "q.endDate != null and q.endDate != ''",
                                     ['\n            AND stat_date <= #{q.endDate}\n        ']),
                                    '\n    '],
 'countSilentGardens': ['\n        SELECT COUNT(1)\n        ',
                        ('include', 'silentGardenBaseWhere', {}),
                        '\n        ',
                        ('include', 'silentGardenNotExists', {}),
                        '\n    '],
 'countTysgCoveredGardens': ['\n'
                             '        SELECT COUNT(DISTINCT rec.garden_id)\n'
                             '        FROM tysg_record rec\n'
                             '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                             '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                             'so.organ_id != 1\n'
                             '        WHERE rec.del_flag = 0\n'
                             '        ',
                             ('if',
                              'schoolYearId != null',
                              ['\n            AND rec.school_year_id = #{schoolYearId}\n        ']),
                             '\n        ',
                             ('if',
                              'semesterType != null',
                              ['\n            AND rec.semester_type = #{semesterType}\n        ']),
                             '\n        ',
                             ('include', 'moduleCoverageFilter', {}),
                             '\n        ',
                             ('include', 'coveredGardenKeywordFilter', {}),
                             '\n    '],
 'countZhjxCourseGardens': ['\n'
                            '        SELECT COUNT(*) FROM (\n'
                            '            SELECT\n'
                            "                SUM(CASE WHEN l.biz_type != 'ZHJX_DURATION' THEN 1 ELSE 0 END) AS "
                            'clickCount,\n'
                            "                SUM(CASE WHEN l.biz_type = 'COURSEWARE_VIEW' THEN 1 ELSE 0 END) AS "
                            'coursewareCount,\n'
                            '                COALESCE(SUM(l.duration_seconds), 0) AS durationSeconds\n'
                            '            FROM sys_user_behavior_log l\n'
                            '            ',
                            ('include', 'zhjxDetailFilterJoins', {}),
                            '\n            ',
                            ('include', 'zhjxDetailCommonWhere', {}),
                            '\n'
                            '            AND (l.garden_id IS NOT NULL AND l.garden_id > 0)\n'
                            '            GROUP BY COALESCE(l.organ_id, 0), COALESCE(l.garden_id, 0)\n'
                            '            ',
                            ('if',
                             "q.depthLabel != null and q.depthLabel != ''",
                             ['\n                HAVING\n                ',
                              ('choose',
                               [('when',
                                 "q.depthLabel == '深度高频'",
                                 ['\n'
                                  '                        coursewareCount >= 5 AND (durationSeconds > 0 OR '
                                  'coursewareCount >= 15)\n'
                                  '                    ']),
                                ('when',
                                 "q.depthLabel == '浅层浏览'",
                                 ['\n'
                                  '                        NOT (coursewareCount >= 5 AND (durationSeconds > 0 OR '
                                  'coursewareCount >= 15))\n'
                                  '                        AND clickCount >= 5 AND (coursewareCount = 0 OR '
                                  'coursewareCount * 100.0 / clickCount < 15)\n'
                                  '                    ']),
                                ('otherwise',
                                 None,
                                 ['\n'
                                  '                        NOT (coursewareCount >= 5 AND (durationSeconds > 0 OR '
                                  'coursewareCount >= 15))\n'
                                  '                        AND NOT (clickCount >= 5 AND (coursewareCount = 0 OR '
                                  'coursewareCount * 100.0 / clickCount < 15))\n'
                                  '                    '])]),
                              '\n            ']),
                            '\n        ) t\n    '],
 'countZhjxCourseTeachers': ['\n'
                             '        SELECT COUNT(DISTINCT l.user_id)\n'
                             '        FROM sys_user_behavior_log l\n'
                             '        ',
                             ('include', 'zhjxDetailFilterJoins', {}),
                             '\n        ',
                             ('include', 'zhjxDetailCommonWhere', {}),
                             '\n    '],
 'countZhjxUsageRecords': ['\n        SELECT COUNT(*)\n        FROM sys_user_behavior_log l\n        ',
                           ('include', 'zhjxDetailFilterJoins', {}),
                           '\n        ',
                           ('include', 'zhjxDetailCommonWhere', {}),
                           '\n    '],
 'selectClassStudentStats': ['\n'
                             '        SELECT\n'
                             '            ss.student_id AS studentId,\n'
                             "            CONVERT(COALESCE(NULLIF(TRIM(ss.student_name), ''), CONCAT('幼儿#', "
                             'ss.student_id)) USING utf8) AS studentName,\n'
                             '            sc.class_id AS classId,\n'
                             "            CONVERT(COALESCE(NULLIF(TRIM(MAX(sct.class_name)), ''), CONCAT('班级#', "
                             'sc.class_id)) USING utf8) AS className,\n'
                             '            MAX(CASE WHEN ssu.student_id IS NOT NULL THEN 1 ELSE 0 END) AS parentBound,\n'
                             '            COALESCE(MAX(ty.tysgRecordCount), 0) AS tysgRecordCount,\n'
                             '            COALESCE(MAX(ty.tysgPhotoCount), 0) AS tysgPhotoCount,\n'
                             '            COALESCE(MAX(ty.tysgVideoCount), 0) AS tysgVideoCount,\n'
                             '            COALESCE(MAX(gc.gcjlCount), 0) AS gcjlCount,\n'
                             '            MAX(gc.lastObserveTime) AS lastObserveTime,\n'
                             '            COALESCE(MAX(jn.jncPageCount), 0) AS jncPageCount,\n'
                             '            COALESCE(MAX(jn.jncEditedPages), 0) AS jncEditedPages,\n'
                             '            COALESCE(MAX(jn.jncPublishBatches), 0) AS jncPublishBatches,\n'
                             '            (COALESCE(MAX(ty.tysgRecordCount), 0) + COALESCE(MAX(gc.gcjlCount), 0) + '
                             'COALESCE(MAX(jn.jncPageCount), 0)) AS totalOutput\n'
                             '        FROM sys_student_class_time ssct\n'
                             '        INNER JOIN sys_class sc ON sc.class_id = ssct.class_id AND sc.del_flag = 0\n'
                             '        INNER JOIN sys_garden sg ON sg.garden_id = sc.garden_id AND sg.del_flag = 0\n'
                             '        INNER JOIN sys_student ss ON ss.student_id = ssct.student_id AND ss.del_flag = '
                             '0\n'
                             '        LEFT JOIN sys_student_user ssu ON ssu.student_id = ss.student_id\n'
                             '        LEFT JOIN (\n'
                             '            SELECT class_id, MAX(class_name) AS class_name\n'
                             '            FROM sys_class_time\n'
                             "            WHERE class_name IS NOT NULL AND TRIM(class_name) != ''\n"
                             '            GROUP BY class_id\n'
                             '        ) sct ON sct.class_id = sc.class_id\n'
                             '        LEFT JOIN (\n'
                             '            SELECT\n'
                             '                trms.student_id,\n'
                             '                COUNT(DISTINCT tr.record_id) AS tysgRecordCount,\n'
                             '                COUNT(DISTINCT CASE WHEN NOT (',
                             ('include', 'isVideoMediaUrl', {}),
                             ') THEN trm.record_media_id END) AS tysgPhotoCount,\n'
                             '                COUNT(DISTINCT CASE WHEN (',
                             ('include', 'isVideoMediaUrl', {}),
                             ') THEN trm.record_media_id END) AS tysgVideoCount\n'
                             '            FROM tysg_record_media_student trms\n'
                             '            INNER JOIN tysg_record_media trm ON trm.record_media_id = '
                             'trms.record_media_id AND trm.del_flag = 0\n'
                             '            INNER JOIN tysg_record tr ON tr.record_id = trm.record_id AND tr.del_flag = '
                             '0\n'
                             '            WHERE 1=1\n'
                             '            ',
                             ('if',
                              'q.classId != null',
                              ['\n                AND tr.class_id = #{q.classId}\n            ']),
                             '\n            ',
                             ('if',
                              'q.gardenId != null',
                              ['\n                AND tr.garden_id = #{q.gardenId}\n            ']),
                             '\n            ',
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
                             '\n'
                             '            GROUP BY trms.student_id\n'
                             '        ) ty ON ty.student_id = ss.student_id\n'
                             '        LEFT JOIN (\n'
                             '            SELECT\n'
                             '                grs.student_id,\n'
                             '                COUNT(DISTINCT grd.record_detail_id) AS gcjlCount,\n'
                             "                DATE_FORMAT(MAX(grd.create_time), '%Y-%m-%d %H:%i') AS lastObserveTime\n"
                             '            FROM gcjl_record_student grs\n'
                             '            INNER JOIN gcjl_record_detail grd ON grd.record_detail_id = '
                             'grs.record_detail_id AND grd.del_flag = 0\n'
                             '            INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = '
                             '0\n'
                             '            WHERE 1=1\n'
                             '            ',
                             ('if',
                              'q.classId != null',
                              ['\n                AND gr.class_id = #{q.classId}\n            ']),
                             '\n            ',
                             ('if',
                              'q.gardenId != null',
                              ['\n                AND gr.garden_id = #{q.gardenId}\n            ']),
                             '\n            ',
                             ('if',
                              "q.startDate != null and q.startDate != ''",
                              ['\n'
                               "                AND grd.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                               '            ']),
                             '\n            ',
                             ('if',
                              "q.endDate != null and q.endDate != ''",
                              ['\n'
                               "                AND grd.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                               '            ']),
                             '\n'
                             '            GROUP BY grs.student_id\n'
                             '        ) gc ON gc.student_id = ss.student_id\n'
                             '        LEFT JOIN (\n'
                             '            SELECT\n'
                             '                jrd.student_id,\n'
                             '                COUNT(DISTINCT jrdp.record_detail_page_id) AS jncPageCount,\n'
                             '                COUNT(DISTINCT CASE WHEN jrdp.compile_status = 1\n'
                             "                    OR (jrdp.edit_data IS NOT NULL AND TRIM(jrdp.edit_data) != '' AND "
                             "jrdp.edit_data != '{}')\n"
                             '                    THEN jrdp.record_detail_page_id END) AS jncEditedPages,\n'
                             '                COUNT(DISTINCT jrdp.same_batch_id) AS jncPublishBatches\n'
                             '            FROM jnc_record_detail_page jrdp\n'
                             '            INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = '
                             'jrdp.record_detail_id AND jrd.del_flag = 0\n'
                             '            INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = '
                             '0\n'
                             '            WHERE jrdp.del_flag = 0 AND COALESCE(jrdp.page_type, 0) = 0\n'
                             '            ',
                             ('if',
                              'q.classId != null',
                              ['\n                AND jr.class_id = #{q.classId}\n            ']),
                             '\n            ',
                             ('if',
                              'q.gardenId != null',
                              ['\n                AND jr.garden_id = #{q.gardenId}\n            ']),
                             '\n            ',
                             ('if',
                              "q.startDate != null and q.startDate != ''",
                              ['\n'
                               "                AND jrdp.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                               '            ']),
                             '\n            ',
                             ('if',
                              "q.endDate != null and q.endDate != ''",
                              ['\n'
                               "                AND jrdp.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                               '            ']),
                             '\n'
                             '            GROUP BY jrd.student_id\n'
                             '        ) jn ON jn.student_id = ss.student_id\n'
                             '        WHERE 1=1\n'
                             '        ',
                             ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                             '\n        ',
                             ('if', 'q.gardenId != null', ['\n            AND sc.garden_id = #{q.gardenId}\n        ']),
                             '\n        ',
                             ('if', 'q.classId != null', ['\n            AND sc.class_id = #{q.classId}\n        ']),
                             '\n'
                             '        GROUP BY ss.student_id, ss.student_name, sc.class_id\n'
                             '        ORDER BY totalOutput DESC, ss.student_id ASC\n'
                             '    '],
 'selectClassSummary': ['\n'
                        '        SELECT\n'
                        '            sc.class_id AS classId,\n'
                        "            CONVERT(COALESCE(NULLIF(TRIM(MAX(sct.class_name)), ''), CONCAT('班级#', "
                        'sc.class_id)) USING utf8) AS className,\n'
                        "            CONVERT(COALESCE(NULLIF(TRIM(MAX(sct.class_stage_name)), ''), '') USING utf8) AS "
                        'stageName,\n'
                        '            sg.garden_id AS gardenId,\n'
                        "            CONVERT(COALESCE(NULLIF(TRIM(sg.garden_name), ''), '') USING utf8) AS "
                        'gardenName,\n'
                        '            COALESCE(MAX(st.studentCount), 0) AS studentCount,\n'
                        '            COALESCE(MAX(bt.boundStudentCount), 0) AS boundStudentCount,\n'
                        '            COALESCE(MAX(ty.tysgRecordCount), 0) AS tysgRecordCount,\n'
                        '            COALESCE(MAX(ty.tysgGardenShareCount), 0) AS tysgGardenShareCount,\n'
                        '            COALESCE(MAX(ty.tysgHomeShareCount), 0) AS tysgHomeShareCount,\n'
                        '            COALESCE(MAX(ty.tysgPhotoCount), 0) AS tysgPhotoCount,\n'
                        '            COALESCE(MAX(ty.tysgVideoCount), 0) AS tysgVideoCount,\n'
                        '            COALESCE(MAX(jn.jncPageCount), 0) AS jncPageCount,\n'
                        '            COALESCE(MAX(jn.jncEditedPages), 0) AS jncEditedPages,\n'
                        '            COALESCE(MAX(jn.jncPublishBatches), 0) AS jncPublishBatches,\n'
                        '            COALESCE(MAX(jn.jncAiUseCount), 0) AS jncAiUseCount,\n'
                        '            COALESCE(MAX(gc.gcjlCount), 0) AS gcjlCount,\n'
                        '            COALESCE(MAX(gc.gcjlCoveredStudents), 0) AS gcjlCoveredStudents,\n'
                        '            COALESCE(MAX(gc.gcjlParentVisibleCount), 0) AS gcjlParentVisibleCount,\n'
                        '            COALESCE(MAX(gc.gcjlAiUseCount), 0) AS gcjlAiUseCount,\n'
                        '            COALESCE(MAX(gc.gcjlAiPolishCount), 0) AS gcjlAiPolishCount,\n'
                        '            COALESCE(MAX(gc.gcjlAiTeacherStrategyCount), 0) AS gcjlAiTeacherStrategyCount,\n'
                        '            COALESCE(MAX(gc.gcjlAiParentStrategyCount), 0) AS gcjlAiParentStrategyCount,\n'
                        '            (COALESCE(MAX(ty.tysgRecordCount), 0) + COALESCE(MAX(jn.jncPageCount), 0) + '
                        'COALESCE(MAX(gc.gcjlCount), 0)) AS totalOutput\n'
                        '        FROM sys_class sc\n'
                        '        INNER JOIN sys_garden sg ON sg.garden_id = sc.garden_id AND sg.del_flag = 0\n'
                        '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                        'so.organ_id != 1\n'
                        '        LEFT JOIN (\n'
                        '            SELECT class_id, MAX(class_name) AS class_name, MAX(class_stage_name) AS '
                        'class_stage_name\n'
                        '            FROM sys_class_time\n'
                        "            WHERE class_name IS NOT NULL AND TRIM(class_name) != ''\n"
                        '            GROUP BY class_id\n'
                        '        ) sct ON sct.class_id = sc.class_id\n'
                        '        LEFT JOIN (\n'
                        '            SELECT ssct.class_id, COUNT(DISTINCT ss.student_id) AS studentCount\n'
                        '            FROM sys_student_class_time ssct\n'
                        '            INNER JOIN sys_student ss ON ss.student_id = ssct.student_id AND ss.del_flag = 0\n'
                        '            WHERE ssct.class_id IS NOT NULL\n'
                        '            ',
                        ('if',
                         'q.gardenId != null',
                         ['\n                AND ss.garden_id = #{q.gardenId}\n            ']),
                        '\n'
                        '            GROUP BY ssct.class_id\n'
                        '        ) st ON st.class_id = sc.class_id\n'
                        '        LEFT JOIN (\n'
                        '            SELECT ssct.class_id, COUNT(DISTINCT ssu.student_id) AS boundStudentCount\n'
                        '            FROM sys_student_class_time ssct\n'
                        '            INNER JOIN sys_student ss ON ss.student_id = ssct.student_id AND ss.del_flag = 0\n'
                        '            INNER JOIN sys_student_user ssu ON ssu.student_id = ss.student_id\n'
                        '            WHERE ssct.class_id IS NOT NULL\n'
                        '            ',
                        ('if',
                         'q.gardenId != null',
                         ['\n                AND ss.garden_id = #{q.gardenId}\n            ']),
                        '\n'
                        '            GROUP BY ssct.class_id\n'
                        '        ) bt ON bt.class_id = sc.class_id\n'
                        '        LEFT JOIN (\n'
                        '            SELECT\n'
                        '                tr.class_id,\n'
                        '                COUNT(DISTINCT tr.record_id) AS tysgRecordCount,\n'
                        '                COUNT(DISTINCT CASE WHEN COALESCE(tr.share_type, 1) = 1 THEN tr.record_id '
                        'END) AS tysgGardenShareCount,\n'
                        '                COUNT(DISTINCT CASE WHEN tr.share_type = 2 THEN tr.record_id END) AS '
                        'tysgHomeShareCount,\n'
                        '                COUNT(DISTINCT CASE WHEN trm.record_media_id IS NOT NULL AND NOT (',
                        ('include', 'isVideoMediaUrl', {}),
                        ') THEN trm.record_media_id END) AS tysgPhotoCount,\n'
                        '                COUNT(DISTINCT CASE WHEN trm.record_media_id IS NOT NULL AND (',
                        ('include', 'isVideoMediaUrl', {}),
                        ') THEN trm.record_media_id END) AS tysgVideoCount\n'
                        '            FROM tysg_record tr\n'
                        '            INNER JOIN sys_garden sg_ty ON sg_ty.garden_id = tr.garden_id AND sg_ty.del_flag '
                        '= 0\n'
                        '            LEFT JOIN tysg_record_media trm ON trm.record_id = tr.record_id AND trm.del_flag '
                        '= 0\n'
                        '            WHERE tr.del_flag = 0\n'
                        '            ',
                        ('if',
                         'q.organId != null',
                         ['\n                AND sg_ty.organ_id = #{q.organId}\n            ']),
                        '\n            ',
                        ('if',
                         'q.gardenId != null',
                         ['\n                AND tr.garden_id = #{q.gardenId}\n            ']),
                        '\n            ',
                        ('if',
                         "q.startDate != null and q.startDate != ''",
                         ["\n                AND tr.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n            "]),
                        '\n            ',
                        ('if',
                         "q.endDate != null and q.endDate != ''",
                         ["\n                AND tr.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n            "]),
                        '\n'
                        '            GROUP BY tr.class_id\n'
                        '        ) ty ON ty.class_id = sc.class_id\n'
                        '        LEFT JOIN (\n'
                        '            SELECT\n'
                        '                jr.class_id,\n'
                        '                COUNT(DISTINCT jrdp.record_detail_page_id) AS jncPageCount,\n'
                        '                COUNT(DISTINCT CASE WHEN jrdp.compile_status = 1\n'
                        "                    OR (jrdp.edit_data IS NOT NULL AND TRIM(jrdp.edit_data) != '' AND "
                        "jrdp.edit_data != '{}')\n"
                        '                    THEN jrdp.record_detail_page_id END) AS jncEditedPages,\n'
                        '                COUNT(DISTINCT jrdp.same_batch_id) AS jncPublishBatches,\n'
                        '                SUM(CASE WHEN jrdp.text_ai_status = 2 THEN 1 ELSE 0 END)\n'
                        '                    + SUM(CASE WHEN jrdp.observation_analysis_ai_status = 2 THEN 1 ELSE 0 '
                        'END)\n'
                        '                    + SUM(CASE WHEN jrdp.teacher_comment_ai_status = 2 THEN 1 ELSE 0 END) AS '
                        'jncAiUseCount\n'
                        '            FROM jnc_record_detail_page jrdp\n'
                        '            INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = jrdp.record_detail_id '
                        'AND jrd.del_flag = 0\n'
                        '            INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = 0\n'
                        '            INNER JOIN sys_garden sg_jn ON sg_jn.garden_id = jr.garden_id AND sg_jn.del_flag '
                        '= 0\n'
                        '            WHERE jrdp.del_flag = 0 AND COALESCE(jrdp.page_type, 0) = 0\n'
                        '            ',
                        ('if',
                         'q.organId != null',
                         ['\n                AND sg_jn.organ_id = #{q.organId}\n            ']),
                        '\n            ',
                        ('if',
                         'q.gardenId != null',
                         ['\n                AND jr.garden_id = #{q.gardenId}\n            ']),
                        '\n            ',
                        ('if',
                         "q.startDate != null and q.startDate != ''",
                         ['\n'
                          "                AND jrdp.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                          '            ']),
                        '\n            ',
                        ('if',
                         "q.endDate != null and q.endDate != ''",
                         ["\n                AND jrdp.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n            "]),
                        '\n'
                        '            GROUP BY jr.class_id\n'
                        '        ) jn ON jn.class_id = sc.class_id\n'
                        '        LEFT JOIN (\n'
                        '            SELECT\n'
                        '                gr.class_id,\n'
                        '                COUNT(DISTINCT grd.record_detail_id) AS gcjlCount,\n'
                        '                ',
                        ('include', 'rosterStudentCount', {'studentAlias': 'grs'}),
                        ' AS gcjlCoveredStudents,\n'
                        '                COUNT(DISTINCT CASE WHEN (gr.parent_visible = 1 OR gr.parent_visible IS NULL) '
                        'THEN grd.record_detail_id END) AS gcjlParentVisibleCount,\n'
                        '                COUNT(DISTINCT CASE WHEN grd.text_ai_status = 2 THEN grd.record_detail_id '
                        'END)\n'
                        '                    + COUNT(DISTINCT CASE WHEN grd.teacher_support_strategy_ai_status = 2 '
                        'THEN grd.record_detail_id END)\n'
                        '                    + COUNT(DISTINCT CASE WHEN grd.parent_support_strategy_ai_status = 2 THEN '
                        'grd.record_detail_id END) AS gcjlAiUseCount,\n'
                        '                COUNT(DISTINCT CASE WHEN grd.text_ai_status = 2 THEN grd.record_detail_id '
                        'END) AS gcjlAiPolishCount,\n'
                        '                COUNT(DISTINCT CASE WHEN grd.teacher_support_strategy_ai_status = 2 THEN '
                        'grd.record_detail_id END) AS gcjlAiTeacherStrategyCount,\n'
                        '                COUNT(DISTINCT CASE WHEN grd.parent_support_strategy_ai_status = 2 THEN '
                        'grd.record_detail_id END) AS gcjlAiParentStrategyCount\n'
                        '            FROM gcjl_record_detail grd\n'
                        '            INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0\n'
                        '            INNER JOIN sys_garden sg_gc ON sg_gc.garden_id = gr.garden_id AND sg_gc.del_flag '
                        '= 0\n'
                        '            LEFT JOIN gcjl_record_student grs ON grs.record_detail_id = grd.record_detail_id\n'
                        '            ',
                        ('include', 'rosterStudentJoin', {'classAlias': 'gr.class_id', 'studentAlias': 'grs'}),
                        '\n            WHERE grd.del_flag = 0\n            ',
                        ('if',
                         'q.organId != null',
                         ['\n                AND sg_gc.organ_id = #{q.organId}\n            ']),
                        '\n            ',
                        ('if',
                         'q.gardenId != null',
                         ['\n                AND gr.garden_id = #{q.gardenId}\n            ']),
                        '\n            ',
                        ('if',
                         "q.startDate != null and q.startDate != ''",
                         ['\n'
                          "                AND grd.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                          '            ']),
                        '\n            ',
                        ('if',
                         "q.endDate != null and q.endDate != ''",
                         ["\n                AND grd.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n            "]),
                        '\n'
                        '            GROUP BY gr.class_id\n'
                        '        ) gc ON gc.class_id = sc.class_id\n'
                        '        WHERE sc.del_flag = 0\n'
                        '        ',
                        ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                        '\n        ',
                        ('if', 'q.gardenId != null', ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
                        '\n'
                        '        GROUP BY sc.class_id, sg.garden_id, sg.garden_name\n'
                        '        ORDER BY totalOutput DESC, studentCount DESC, sc.class_id ASC\n'
                        '    '],
 'selectClassTeachers': ['\n'
                         '        SELECT\n'
                         '            sc.class_id AS classId,\n'
                         '            st.teacher_id AS teacherId,\n'
                         "            CONVERT(COALESCE(NULLIF(TRIM(su.nick_name), ''), CONCAT('教师#', st.teacher_id)) "
                         'USING utf8) AS teacherName,\n'
                         '            MAX(COALESCE(ctct.director, 0)) AS director\n'
                         '        FROM sys_class sc\n'
                         '        INNER JOIN sys_garden sg ON sg.garden_id = sc.garden_id AND sg.del_flag = 0\n'
                         '        INNER JOIN sys_teacher_class_time ctct ON ctct.class_id = sc.class_id\n'
                         '        INNER JOIN sys_teacher st ON st.teacher_id = ctct.teacher_id AND st.del_flag = 0\n'
                         '        LEFT JOIN sys_teacher_user stu ON stu.teacher_id = st.teacher_id\n'
                         '        LEFT JOIN sys_user su ON su.user_id = stu.user_id AND su.del_flag = 0\n'
                         '        WHERE sc.del_flag = 0\n'
                         '        ',
                         ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                         '\n        ',
                         ('if', 'q.gardenId != null', ['\n            AND sc.garden_id = #{q.gardenId}\n        ']),
                         '\n'
                         '        GROUP BY sc.class_id, st.teacher_id, su.nick_name\n'
                         '        ORDER BY director DESC, st.teacher_id ASC\n'
                         '    '],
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
 'selectGcjlClassStats': ['\n'
                          '        SELECT\n'
                          '            gr.class_id AS classId,\n'
                          "            CONVERT(COALESCE(NULLIF(TRIM(MAX(gr.class_name)), ''), "
                          "NULLIF(TRIM(MAX(sct.class_name)), ''), CONCAT('班级#', gr.class_id)) USING utf8) AS "
                          'className,\n'
                          '            DATE_FORMAT(grd.create_time, #{dateFormat}) AS statPeriod,\n'
                          '            COUNT(DISTINCT grd.record_detail_id) AS detailCount,\n'
                          '            ',
                          ('include', 'rosterStudentCount', {'studentAlias': 'grs'}),
                          ' AS coveredStudents,\n'
                          '            0 AS photoCount,\n'
                          '            0 AS videoCount,\n'
                          '            COUNT(DISTINCT CASE WHEN grd.text_ai_status = 2 THEN grd.record_detail_id END)\n'
                          '                + COUNT(DISTINCT CASE WHEN grd.teacher_support_strategy_ai_status = 2 THEN '
                          'grd.record_detail_id END)\n'
                          '                + COUNT(DISTINCT CASE WHEN grd.parent_support_strategy_ai_status = 2 THEN '
                          'grd.record_detail_id END) AS aiUseCount,\n'
                          '            COUNT(DISTINCT CASE WHEN (gr.parent_visible = 1 OR gr.parent_visible IS NULL) '
                          'THEN grd.record_detail_id END) AS parentVisibleCount\n'
                          '        FROM gcjl_record_detail grd\n'
                          '        INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0\n'
                          '        INNER JOIN sys_garden sg ON sg.garden_id = gr.garden_id AND sg.del_flag = 0\n'
                          '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                          'so.organ_id != 1\n'
                          '        LEFT JOIN gcjl_record_student grs ON grs.record_detail_id = grd.record_detail_id\n'
                          '        ',
                          ('include', 'rosterStudentJoin', {'classAlias': 'gr.class_id', 'studentAlias': 'grs'}),
                          '\n'
                          '        LEFT JOIN (\n'
                          '            SELECT class_id, MAX(class_name) AS class_name\n'
                          '            FROM sys_class_time\n'
                          "            WHERE class_name IS NOT NULL AND TRIM(class_name) != ''\n"
                          '            GROUP BY class_id\n'
                          '        ) sct ON sct.class_id = gr.class_id\n'
                          '        WHERE grd.del_flag = 0\n'
                          '        ',
                          ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                          '\n        ',
                          ('if', 'q.gardenId != null', ['\n            AND gr.garden_id = #{q.gardenId}\n        ']),
                          '\n        ',
                          ('if', 'q.classId != null', ['\n            AND gr.class_id = #{q.classId}\n        ']),
                          '\n        ',
                          ('if',
                           "q.startDate != null and q.startDate != ''",
                           ["\n            AND grd.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n        "]),
                          '\n        ',
                          ('if',
                           "q.endDate != null and q.endDate != ''",
                           ["\n            AND grd.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n        "]),
                          '\n'
                          '        GROUP BY gr.class_id, DATE_FORMAT(grd.create_time, #{dateFormat})\n'
                          '        ORDER BY statPeriod DESC, gr.class_id\n'
                          '    '],
 'selectGcjlCoverageBySemester': ['\n'
                                  '        SELECT\n'
                                  '            rec.school_year_id AS schoolYearId,\n'
                                  '            rec.semester_type AS semesterType,\n'
                                  '            COUNT(d.record_detail_id) AS recordCount,\n'
                                  '            COUNT(DISTINCT rec.garden_id) AS gardenCount,\n'
                                  '            COUNT(DISTINCT rec.class_id) AS classCount,\n'
                                  '            COUNT(CASE WHEN rec.parent_visible = 1 OR rec.parent_visible IS NULL '
                                  'THEN d.record_detail_id END) AS parentVisibleCount,\n'
                                  "            DATE_FORMAT(MAX(d.create_time), '%Y-%m-%d') AS lastRecordDate\n"
                                  '        FROM gcjl_record rec\n'
                                  '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND '
                                  'd.del_flag = 0\n'
                                  '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = '
                                  '0\n'
                                  '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 '
                                  'AND so.organ_id != 1\n'
                                  '        ',
                                  ('include', 'gcjlActiveSemesterJoin', {}),
                                  '\n        WHERE rec.del_flag = 0\n        ',
                                  ('include', 'moduleCoverageFilter', {}),
                                  '\n'
                                  '        GROUP BY rec.school_year_id, rec.semester_type\n'
                                  '        ORDER BY schoolYearId DESC, semesterType ASC\n'
                                  '        LIMIT 200\n'
                                  '    '],
 'selectGcjlCoverageTotal': ['\n'
                             '        SELECT\n'
                             '            COUNT(d.record_detail_id) AS recordCount,\n'
                             '            COUNT(DISTINCT rec.garden_id) AS gardenCount,\n'
                             '            COUNT(DISTINCT rec.class_id) AS classCount,\n'
                             "            DATE_FORMAT(MAX(d.create_time), '%Y-%m-%d') AS lastRecordDate\n"
                             '        FROM gcjl_record rec\n'
                             '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND d.del_flag = '
                             '0\n'
                             '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                             '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                             'so.organ_id != 1\n'
                             '        ',
                             ('include', 'gcjlActiveSemesterJoin', {}),
                             '\n        WHERE rec.del_flag = 0\n        ',
                             ('include', 'moduleCoverageFilter', {}),
                             '\n    '],
 'selectGcjlCoveredGardenClasses': ['\n'
                                    '        SELECT rec.class_id AS classId,\n'
                                    "               CONVERT(COALESCE(NULLIF(TRIM(MAX(sct.class_name)), ''), "
                                    "CONCAT('班级', rec.class_id)) USING utf8) AS className,\n"
                                    '               COUNT(DISTINCT d.record_detail_id) AS recordCount,\n'
                                    '               ',
                                    ('include', 'rosterStudentCount', {'studentAlias': 'rs'}),
                                    ' AS studentCount,\n'
                                    "               DATE_FORMAT(MAX(d.create_time), '%Y-%m-%d') AS lastRecordDate\n"
                                    '        FROM gcjl_record rec\n'
                                    '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND '
                                    'd.del_flag = 0\n'
                                    '        INNER JOIN sys_class sc ON sc.class_id = rec.class_id AND sc.del_flag = '
                                    '0\n'
                                    '        LEFT JOIN (\n'
                                    '            SELECT class_id, MAX(class_name) AS class_name\n'
                                    '            FROM sys_class_time\n'
                                    "            WHERE class_name IS NOT NULL AND TRIM(class_name) != ''\n"
                                    '            GROUP BY class_id\n'
                                    '        ) sct ON sct.class_id = rec.class_id\n'
                                    '        LEFT JOIN gcjl_record_student rs ON rs.record_detail_id = '
                                    'd.record_detail_id\n'
                                    '        ',
                                    ('include',
                                     'rosterStudentJoin',
                                     {'classAlias': 'rec.class_id', 'studentAlias': 'rs'}),
                                    '\n'
                                    '        LEFT JOIN sys_student ss ON ss.student_id = rs.student_id AND ss.del_flag '
                                    '= 0\n'
                                    '        WHERE rec.del_flag = 0\n'
                                    '          AND rec.garden_id = #{gardenId}\n'
                                    '          AND rec.class_id IS NOT NULL\n'
                                    '        ',
                                    ('if',
                                     'schoolYearId != null',
                                     ['\n            AND rec.school_year_id = #{schoolYearId}\n        ']),
                                    '\n        ',
                                    ('if',
                                     'semesterType != null',
                                     ['\n            AND rec.semester_type = #{semesterType}\n        ']),
                                    '\n        ',
                                    ('include', 'gcjlActiveSemesterFilter', {}),
                                    '\n'
                                    '        GROUP BY rec.class_id\n'
                                    '        ORDER BY recordCount DESC, lastRecordDate DESC, rec.class_id ASC\n'
                                    '        LIMIT 200\n'
                                    '    '],
 'selectGcjlCoveredGardenPage': ['\n'
                                 '        SELECT rec.garden_id AS gardenId,\n'
                                 '               CONVERT(MAX(sg.garden_name) USING utf8) AS gardenName,\n'
                                 '               MAX(so.organ_id) AS organId,\n'
                                 '               CONVERT(MAX(so.organ_name) USING utf8) AS organName,\n'
                                 "               CONVERT(MAX(COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name)) "
                                 'USING utf8) AS cityName,\n'
                                 '               CONVERT(MAX(so.salesperson) USING utf8) AS salesperson,\n'
                                 '               COUNT(DISTINCT d.record_detail_id) AS recordCount,\n'
                                 '               COUNT(DISTINCT rec.class_id) AS classCount,\n'
                                 '               ',
                                 ('if',
                                  "sortBy == 'studentCount'",
                                  ['\n                   ',
                                   ('include', 'rosterStudentCount', {'studentAlias': 'rs'}),
                                   ' AS studentCount,\n               ']),
                                 '\n'
                                 "               DATE_FORMAT(MAX(d.create_time), '%Y-%m-%d') AS lastRecordDate\n"
                                 '        FROM gcjl_record rec\n'
                                 '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND '
                                 'd.del_flag = 0\n'
                                 '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = '
                                 '0\n'
                                 '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                                 'so.organ_id != 1\n'
                                 '        ',
                                 ('include', 'gcjlActiveSemesterJoin', {}),
                                 '\n        ',
                                 ('if',
                                  "sortBy == 'studentCount'",
                                  ['\n'
                                   '            LEFT JOIN gcjl_record_student rs ON rs.record_detail_id = '
                                   'd.record_detail_id\n'
                                   '            LEFT JOIN sys_student ss ON ss.student_id = rs.student_id AND '
                                   'ss.del_flag = 0\n'
                                   '            ',
                                   ('include',
                                    'rosterStudentJoin',
                                    {'classAlias': 'rec.class_id', 'studentAlias': 'rs'}),
                                   '\n        ']),
                                 '\n        WHERE rec.del_flag = 0\n        ',
                                 ('if',
                                  'schoolYearId != null',
                                  ['\n            AND rec.school_year_id = #{schoolYearId}\n        ']),
                                 '\n        ',
                                 ('if',
                                  'semesterType != null',
                                  ['\n            AND rec.semester_type = #{semesterType}\n        ']),
                                 '\n        ',
                                 ('include', 'moduleCoverageFilter', {}),
                                 '\n        ',
                                 ('include', 'coveredGardenKeywordFilter', {}),
                                 '\n        GROUP BY rec.garden_id\n        ',
                                 ('choose',
                                  [('when',
                                    "sortBy == 'classCount'",
                                    ['\n                ORDER BY classCount ',
                                     ('if', "sortDir == 'ASC'", ['ASC']),
                                     ('if', "sortDir != 'ASC'", ['DESC']),
                                     ', recordCount DESC, rec.garden_id ASC\n            ']),
                                   ('when',
                                    "sortBy == 'studentCount'",
                                    ['\n                ORDER BY studentCount ',
                                     ('if', "sortDir == 'ASC'", ['ASC']),
                                     ('if', "sortDir != 'ASC'", ['DESC']),
                                     ', recordCount DESC, rec.garden_id ASC\n            ']),
                                   ('when',
                                    "sortBy == 'lastRecordDate'",
                                    ['\n                ORDER BY lastRecordDate ',
                                     ('if', "sortDir == 'ASC'", ['ASC']),
                                     ('if', "sortDir != 'ASC'", ['DESC']),
                                     ', recordCount DESC, rec.garden_id ASC\n            ']),
                                   ('otherwise',
                                    None,
                                    ['\n                ORDER BY recordCount ',
                                     ('if', "sortDir == 'ASC'", ['ASC']),
                                     ('if', "sortDir != 'ASC'", ['DESC']),
                                     ', lastRecordDate DESC, rec.garden_id ASC\n            '])]),
                                 '\n        LIMIT #{offset}, #{limit}\n    '],
 'selectGcjlDailyEditData': ['\n'
                             '        SELECT\n'
                             '            sg.organ_id AS organId,\n'
                             '            gr.garden_id AS gardenId,\n'
                             '            grd.edit_data AS editData\n'
                             '        FROM gcjl_record_detail grd\n'
                             '        INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0\n'
                             '        INNER JOIN sys_garden sg ON sg.garden_id = gr.garden_id AND sg.del_flag = 0\n'
                             '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                             'so.organ_id != 1\n'
                             '        WHERE grd.del_flag = 0\n'
                             "          AND grd.edit_data IS NOT NULL AND TRIM(grd.edit_data) != ''\n"
                             "          AND grd.create_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                             "          AND grd.create_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                             '    '],
 'selectGcjlDetailBySemester': ['\n'
                                '        SELECT\n'
                                '            rec.school_year_id AS schoolYearId,\n'
                                '            rec.semester_type AS semesterType,\n'
                                '            COUNT(CASE WHEN (d.text_ai_status = 2 OR '
                                'd.teacher_support_strategy_ai_status = 2 OR d.parent_support_strategy_ai_status = 2) '
                                'THEN d.record_detail_id END) AS aiAdoptionCount,\n'
                                '            COUNT(CASE WHEN (d.teacher_support_strategy IS NOT NULL AND '
                                "TRIM(d.teacher_support_strategy) != ''\n"
                                '                AND d.parent_support_strategy IS NOT NULL AND '
                                "TRIM(d.parent_support_strategy) != '') THEN d.record_detail_id END) AS "
                                'strategyFullCount\n'
                                '        FROM gcjl_record rec\n'
                                '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND d.del_flag '
                                '= 0\n'
                                '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                                '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                                'so.organ_id != 1\n'
                                '        ',
                                ('include', 'gcjlActiveSemesterJoin', {}),
                                '\n        WHERE rec.del_flag = 0\n        ',
                                ('include', 'moduleCoverageFilter', {}),
                                '\n        GROUP BY rec.school_year_id, rec.semester_type\n    '],
 'selectGcjlEditDataRows': ['\n'
                            '        SELECT\n'
                            '            gr.class_id AS classId,\n'
                            '            DATE_FORMAT(grd.create_time, #{dateFormat}) AS statPeriod,\n'
                            '            grd.edit_data AS editData\n'
                            '        FROM gcjl_record_detail grd\n'
                            '        INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0\n'
                            '        INNER JOIN sys_garden sg ON sg.garden_id = gr.garden_id AND sg.del_flag = 0\n'
                            '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                            'so.organ_id != 1\n'
                            '        WHERE grd.del_flag = 0\n'
                            "          AND grd.edit_data IS NOT NULL AND TRIM(grd.edit_data) != ''\n"
                            '        ',
                            ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                            '\n        ',
                            ('if', 'q.gardenId != null', ['\n            AND gr.garden_id = #{q.gardenId}\n        ']),
                            '\n        ',
                            ('if', 'q.classId != null', ['\n            AND gr.class_id = #{q.classId}\n        ']),
                            '\n        ',
                            ('if',
                             "q.startDate != null and q.startDate != ''",
                             ["\n            AND grd.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n        "]),
                            '\n        ',
                            ('if',
                             "q.endDate != null and q.endDate != ''",
                             ["\n            AND grd.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n        "]),
                            '\n    '],
 'selectGcjlGardenSemesters': ['\n'
                               '        SELECT\n'
                               '            rec.school_year_id AS schoolYearId,\n'
                               '            rec.semester_type AS semesterType,\n'
                               '            rec.garden_id AS gardenId\n'
                               '        FROM gcjl_record rec\n'
                               '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND d.del_flag = 0\n'
                               '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                               '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                               'so.organ_id != 1\n'
                               '        ',
                               ('include', 'gcjlActiveSemesterJoin', {}),
                               '\n        WHERE rec.del_flag = 0 AND rec.garden_id IS NOT NULL\n        ',
                               ('include', 'moduleCoverageFilter', {}),
                               '\n'
                               '        GROUP BY rec.school_year_id, rec.semester_type, rec.garden_id\n'
                               '        LIMIT 20000\n'
                               '    '],
 'selectGcjlGardenStudentCounts': ['\n        SELECT rec.garden_id AS gardenId,\n               ',
                                   ('include', 'rosterStudentCount', {'studentAlias': 'rs'}),
                                   ' AS studentCount\n'
                                   '        FROM gcjl_record rec\n'
                                   '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND '
                                   'd.del_flag = 0\n'
                                   '        INNER JOIN gcjl_record_student rs ON rs.record_detail_id = '
                                   'd.record_detail_id\n'
                                   '        ',
                                   ('include',
                                    'rosterStudentJoin',
                                    {'classAlias': 'rec.class_id', 'studentAlias': 'rs'}),
                                   '\n'
                                   '        INNER JOIN sys_student ss ON ss.student_id = rs.student_id AND ss.del_flag '
                                   '= 0\n'
                                   '        WHERE rec.del_flag = 0\n'
                                   '          AND rs.student_id IS NOT NULL\n'
                                   '          AND rec.garden_id IN\n'
                                   '        ',
                                   ('foreach',
                                    {'close': ')',
                                     'collection': 'gardenIds',
                                     'index': None,
                                     'item': 'gid',
                                     'open': '(',
                                     'separator': ','},
                                    ['\n            #{gid}\n        ']),
                                   '\n        ',
                                   ('if',
                                    'schoolYearId != null',
                                    ['\n            AND rec.school_year_id = #{schoolYearId}\n        ']),
                                   '\n        ',
                                   ('if',
                                    'semesterType != null',
                                    ['\n            AND rec.semester_type = #{semesterType}\n        ']),
                                   '\n        GROUP BY rec.garden_id\n    '],
 'selectGcjlInSchoolClassCountBySemester': ['\n'
                                            '        SELECT\n'
                                            '            ct.school_year_id AS schoolYearId,\n'
                                            '            ag.st AS semesterType,\n'
                                            '            COUNT(DISTINCT ct.class_id) AS classCount\n'
                                            '        FROM sys_class_time ct\n'
                                            '        INNER JOIN sys_class sc ON sc.class_id = ct.class_id AND '
                                            'sc.del_flag = 0\n'
                                            '        INNER JOIN sys_garden sg ON sg.garden_id = sc.garden_id AND '
                                            'sg.del_flag = 0\n'
                                            '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND '
                                            'so.del_flag = 0 AND so.organ_id != 1\n'
                                            '        INNER JOIN (\n'
                                            '            SELECT ar.school_year_id AS sy, ar.semester_type AS st, '
                                            'ar.garden_id AS garden_id\n'
                                            '            FROM gcjl_record ar\n'
                                            '            INNER JOIN gcjl_record_detail ad ON ad.record_id = '
                                            'ar.record_id AND ad.del_flag = 0\n'
                                            '            WHERE ar.del_flag = 0\n'
                                            '            GROUP BY ar.school_year_id, ar.semester_type, ar.garden_id\n'
                                            '        ) ag ON ag.garden_id = sg.garden_id AND ag.sy = '
                                            'ct.school_year_id\n'
                                            '        WHERE ct.school_year_id IS NOT NULL\n'
                                            '        ',
                                            ('include', 'classScopeFilter', {}),
                                            '\n        GROUP BY ct.school_year_id, ag.st\n    '],
 'selectGcjlStudentBySemester': ['\n'
                                 '        SELECT\n'
                                 '            rec.school_year_id AS schoolYearId,\n'
                                 '            rec.semester_type AS semesterType,\n'
                                 '            ',
                                 ('include', 'rosterStudentCount', {'studentAlias': 'rs'}),
                                 ' AS studentCount\n'
                                 '        FROM gcjl_record rec\n'
                                 '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND '
                                 'd.del_flag = 0\n'
                                 '        INNER JOIN gcjl_record_student rs ON rs.record_detail_id = '
                                 'd.record_detail_id\n'
                                 '        ',
                                 ('include', 'rosterStudentJoin', {'classAlias': 'rec.class_id', 'studentAlias': 'rs'}),
                                 '\n'
                                 '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = '
                                 '0\n'
                                 '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                                 'so.organ_id != 1\n'
                                 '        ',
                                 ('include', 'gcjlActiveSemesterJoin', {}),
                                 '\n        WHERE rec.del_flag = 0 AND rs.student_id IS NOT NULL\n        ',
                                 ('include', 'moduleCoverageFilter', {}),
                                 '\n        GROUP BY rec.school_year_id, rec.semester_type\n    '],
 'selectGcjlStudentTotal': ['\n        SELECT\n            ',
                            ('include', 'rosterStudentCount', {'studentAlias': 'rs'}),
                            ' AS studentCount\n'
                            '        FROM gcjl_record rec\n'
                            '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND d.del_flag = '
                            '0\n'
                            '        INNER JOIN gcjl_record_student rs ON rs.record_detail_id = d.record_detail_id\n'
                            '        ',
                            ('include', 'rosterStudentJoin', {'classAlias': 'rec.class_id', 'studentAlias': 'rs'}),
                            '\n'
                            '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                            '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                            'so.organ_id != 1\n'
                            '        ',
                            ('include', 'gcjlActiveSemesterJoin', {}),
                            '\n        WHERE rec.del_flag = 0 AND rs.student_id IS NOT NULL\n        ',
                            ('include', 'moduleCoverageFilter', {}),
                            '\n    '],
 'selectGcjlWeeklyBySemester': ['\n'
                                '        SELECT\n'
                                '            rec.school_year_id AS schoolYearId,\n'
                                '            rec.semester_type AS semesterType,\n'
                                '            FLOOR(DATEDIFF(d.create_time, STR_TO_DATE(CONCAT(\n'
                                '                CAST(rec.school_year_id + CASE WHEN rec.semester_type = 2 THEN 2023 '
                                'ELSE 2022 END AS CHAR),\n'
                                "                CASE WHEN rec.semester_type = 2 THEN '-02-01' ELSE '-09-01' END), "
                                "'%Y-%m-%d')) / 7) AS weekIndex,\n"
                                '            COUNT(d.record_detail_id) AS recordCount\n'
                                '        FROM gcjl_record rec\n'
                                '        INNER JOIN gcjl_record_detail d ON d.record_id = rec.record_id AND d.del_flag '
                                '= 0\n'
                                '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                                '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                                'so.organ_id != 1\n'
                                '        ',
                                ('include', 'gcjlActiveSemesterJoin', {}),
                                '\n'
                                '        WHERE rec.del_flag = 0\n'
                                '          AND rec.school_year_id IS NOT NULL\n'
                                '          AND rec.semester_type IN (1, 2)\n'
                                '        ',
                                ('include', 'moduleCoverageFilter', {}),
                                '\n'
                                '        GROUP BY rec.school_year_id, rec.semester_type, weekIndex\n'
                                '        ORDER BY schoolYearId DESC, semesterType ASC, weekIndex ASC\n'
                                '        LIMIT 4000\n'
                                '    '],
 'selectInSchoolClassCountByYear': ['\n'
                                    '        SELECT\n'
                                    '            ct.school_year_id AS schoolYearId,\n'
                                    '            COUNT(DISTINCT ct.class_id) AS classCount\n'
                                    '        FROM sys_class_time ct\n'
                                    '        INNER JOIN sys_class sc ON sc.class_id = ct.class_id AND sc.del_flag = 0\n'
                                    '        INNER JOIN sys_garden sg ON sg.garden_id = sc.garden_id AND sg.del_flag = '
                                    '0\n'
                                    '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 '
                                    'AND so.organ_id != 1\n'
                                    '        WHERE ct.school_year_id IS NOT NULL\n'
                                    '        ',
                                    ('include', 'classScopeFilter', {}),
                                    '\n        GROUP BY ct.school_year_id\n    '],
 'selectJncClassStats': ['\n'
                         '        SELECT\n'
                         '            jr.class_id AS classId,\n'
                         "            CONVERT(COALESCE(NULLIF(TRIM(MAX(sct.class_name)), ''), CONCAT('班级#', "
                         'jr.class_id)) USING utf8) AS className,\n'
                         '            COALESCE(MAX(jr.parent_archive_version), 1) AS archiveVersion,\n'
                         '            DATE_FORMAT(jrdp.create_time, #{dateFormat}) AS statPeriod,\n'
                         '            COUNT(DISTINCT jrdp.record_detail_page_id) AS totalPages,\n'
                         '            COUNT(DISTINCT CASE WHEN jrdp.compile_status = 1\n'
                         "                OR (jrdp.edit_data IS NOT NULL AND TRIM(jrdp.edit_data) != '' AND "
                         "jrdp.edit_data != '{}')\n"
                         '                THEN jrdp.record_detail_page_id END) AS editedPages,\n'
                         '            COUNT(DISTINCT jrdp.same_batch_id) AS publishBatches,\n'
                         '            0 AS photoCount,\n'
                         '            0 AS videoCount,\n'
                         '            COUNT(DISTINCT CASE WHEN jrdp.text_ai_status = 2 THEN jrdp.record_detail_page_id '
                         'END)\n'
                         '                + COUNT(DISTINCT CASE WHEN jrdp.observation_analysis_ai_status = 2 THEN '
                         'jrdp.record_detail_page_id END)\n'
                         '                + COUNT(DISTINCT CASE WHEN jrdp.teacher_comment_ai_status = 2 THEN '
                         'jrdp.record_detail_page_id END) AS aiUseCount,\n'
                         '            COUNT(DISTINCT CASE WHEN jrdp.same_batch_id IS NOT NULL AND '
                         "TRIM(jrdp.same_batch_id) != '' AND jrdp.same_batch_id != '0' THEN jrdp.same_batch_id END) AS "
                         'publishBatches\n'
                         '        FROM jnc_record_detail_page jrdp\n'
                         '        INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = jrdp.record_detail_id AND '
                         'jrd.del_flag = 0\n'
                         '        INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = 0\n'
                         '        INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag = 0\n'
                         '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                         'so.organ_id != 1\n'
                         '        LEFT JOIN (\n'
                         '            SELECT class_id, MAX(class_name) AS class_name\n'
                         '            FROM sys_class_time\n'
                         "            WHERE class_name IS NOT NULL AND TRIM(class_name) != ''\n"
                         '            GROUP BY class_id\n'
                         '        ) sct ON sct.class_id = jr.class_id\n'
                         '        WHERE jrdp.del_flag = 0 AND COALESCE(jrdp.page_type, 0) = 0\n'
                         '        ',
                         ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                         '\n        ',
                         ('if', 'q.gardenId != null', ['\n            AND jr.garden_id = #{q.gardenId}\n        ']),
                         '\n        ',
                         ('if', 'q.classId != null', ['\n            AND jr.class_id = #{q.classId}\n        ']),
                         '\n        ',
                         ('if',
                          "q.startDate != null and q.startDate != ''",
                          ["\n            AND jrdp.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n        "]),
                         '\n        ',
                         ('if',
                          "q.endDate != null and q.endDate != ''",
                          ["\n            AND jrdp.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n        "]),
                         '\n        ',
                         ('include', 'jncArchiveVersionFilter', {}),
                         '\n'
                         '        GROUP BY jr.class_id, DATE_FORMAT(jrdp.create_time, #{dateFormat})\n'
                         '        ORDER BY statPeriod DESC, jr.class_id\n'
                         '    '],
 'selectJncCoveredGardenClasses': ['\n'
                                   '        SELECT jr.class_id AS classId,\n'
                                   "               CONVERT(COALESCE(NULLIF(TRIM(MAX(sct.class_name)), ''), "
                                   "CONCAT('班级', jr.class_id)) USING utf8) AS className,\n"
                                   '               COUNT(DISTINCT jr.record_id) AS recordCount,\n'
                                   '               COUNT(DISTINCT jrdp.record_detail_page_id) AS pageCount,\n'
                                   '               ',
                                   ('include', 'rosterStudentCount', {'studentAlias': 'jrd'}),
                                   ' AS studentCount,\n'
                                   "               DATE_FORMAT(MAX(jrdp.create_time), '%Y-%m-%d') AS lastRecordDate\n"
                                   '        FROM jnc_record_detail_page jrdp\n'
                                   '        INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = '
                                   'jrdp.record_detail_id AND jrd.del_flag = 0\n'
                                   '        INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = '
                                   '0\n'
                                   '        INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag = '
                                   '0\n'
                                   '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 '
                                   'AND so.organ_id != 1\n'
                                   '        INNER JOIN sys_class sc ON sc.class_id = jr.class_id AND sc.del_flag = 0\n'
                                   '        ',
                                   ('include',
                                    'rosterStudentJoin',
                                    {'classAlias': 'jr.class_id', 'studentAlias': 'jrd'}),
                                   '\n'
                                   '        LEFT JOIN sys_student ss ON ss.student_id = jrd.student_id AND ss.del_flag '
                                   '= 0\n'
                                   '        LEFT JOIN (\n'
                                   '            SELECT class_id, MAX(class_name) AS class_name\n'
                                   '            FROM sys_class_time\n'
                                   "            WHERE class_name IS NOT NULL AND TRIM(class_name) != ''\n"
                                   '            GROUP BY class_id\n'
                                   '        ) sct ON sct.class_id = jr.class_id\n'
                                   '        WHERE jrdp.del_flag = 0\n'
                                   '          AND COALESCE(jrdp.page_type, 0) = 0\n'
                                   '          AND jr.garden_id = #{gardenId}\n'
                                   '          AND jr.class_id IS NOT NULL\n'
                                   '        ',
                                   ('include', 'jncPageFilter', {}),
                                   '\n        ',
                                   ('if',
                                    'schoolYearId != null',
                                    ['\n            AND jr.school_year_id = #{schoolYearId}\n        ']),
                                   '\n        ',
                                   ('if',
                                    'semesterType != null',
                                    ['\n            AND jr.semester_type = #{semesterType}\n        ']),
                                   '\n'
                                   '        GROUP BY jr.class_id\n'
                                   '        ORDER BY pageCount DESC, recordCount DESC, lastRecordDate DESC, '
                                   'jr.class_id ASC\n'
                                   '        LIMIT 200\n'
                                   '    '],
 'selectJncCoveredGardenPage': ['\n'
                                '        SELECT jr.garden_id AS gardenId,\n'
                                '               CONVERT(MAX(sg.garden_name) USING utf8) AS gardenName,\n'
                                '               MAX(so.organ_id) AS organId,\n'
                                '               CONVERT(MAX(so.organ_name) USING utf8) AS organName,\n'
                                "               CONVERT(MAX(COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name)) "
                                'USING utf8) AS cityName,\n'
                                '               CONVERT(MAX(so.salesperson) USING utf8) AS salesperson,\n'
                                '               COUNT(DISTINCT jr.record_id) AS recordCount,\n'
                                '               COUNT(DISTINCT jrdp.record_detail_page_id) AS pageCount,\n'
                                '               COUNT(DISTINCT jr.class_id) AS classCount,\n'
                                '               ',
                                ('include', 'rosterStudentCount', {'studentAlias': 'jrd'}),
                                ' AS studentCount,\n'
                                "               DATE_FORMAT(MAX(jrdp.create_time), '%Y-%m-%d') AS lastRecordDate\n"
                                '        ',
                                ('include', 'jncPageJoins', {}),
                                '\n'
                                '        LEFT JOIN sys_student ss ON ss.student_id = jrd.student_id AND ss.del_flag = '
                                '0\n'
                                '        WHERE jrdp.del_flag = 0\n'
                                '          AND COALESCE(jrdp.page_type, 0) = 0\n'
                                '        ',
                                ('include', 'jncPageFilter', {}),
                                '\n        ',
                                ('if',
                                 'schoolYearId != null',
                                 ['\n            AND jr.school_year_id = #{schoolYearId}\n        ']),
                                '\n        ',
                                ('if',
                                 'semesterType != null',
                                 ['\n            AND jr.semester_type = #{semesterType}\n        ']),
                                '\n        ',
                                ('include', 'coveredGardenKeywordFilter', {}),
                                '\n        GROUP BY jr.garden_id\n        ',
                                ('choose',
                                 [('when',
                                   "sortBy == 'pageCount'",
                                   ['\n                ORDER BY pageCount ',
                                    ('if', "sortDir == 'ASC'", ['ASC']),
                                    ('if', "sortDir != 'ASC'", ['DESC']),
                                    ', recordCount DESC, jr.garden_id ASC\n            ']),
                                  ('when',
                                   "sortBy == 'classCount'",
                                   ['\n                ORDER BY classCount ',
                                    ('if', "sortDir == 'ASC'", ['ASC']),
                                    ('if', "sortDir != 'ASC'", ['DESC']),
                                    ', pageCount DESC, jr.garden_id ASC\n            ']),
                                  ('when',
                                   "sortBy == 'studentCount'",
                                   ['\n                ORDER BY studentCount ',
                                    ('if', "sortDir == 'ASC'", ['ASC']),
                                    ('if', "sortDir != 'ASC'", ['DESC']),
                                    ', pageCount DESC, jr.garden_id ASC\n            ']),
                                  ('when',
                                   "sortBy == 'lastRecordDate'",
                                   ['\n                ORDER BY lastRecordDate ',
                                    ('if', "sortDir == 'ASC'", ['ASC']),
                                    ('if', "sortDir != 'ASC'", ['DESC']),
                                    ', pageCount DESC, jr.garden_id ASC\n            ']),
                                  ('otherwise',
                                   None,
                                   ['\n                ORDER BY recordCount ',
                                    ('if', "sortDir == 'ASC'", ['ASC']),
                                    ('if', "sortDir != 'ASC'", ['DESC']),
                                    ', pageCount DESC, lastRecordDate DESC, jr.garden_id ASC\n            '])]),
                                '\n        LIMIT #{offset}, #{limit}\n    '],
 'selectJncDailyEditData': ['\n'
                            '        SELECT\n'
                            '            sg.organ_id AS organId,\n'
                            '            jr.garden_id AS gardenId,\n'
                            '            jrdp.edit_data AS editData\n'
                            '        FROM jnc_record_detail_page jrdp\n'
                            '        INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = jrdp.record_detail_id '
                            'AND jrd.del_flag = 0\n'
                            '        INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = 0\n'
                            '        INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag = 0\n'
                            '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                            'so.organ_id != 1\n'
                            '        WHERE jrdp.del_flag = 0 AND COALESCE(jrdp.page_type, 0) = 0\n'
                            "          AND jrdp.edit_data IS NOT NULL AND TRIM(jrdp.edit_data) != ''\n"
                            "          AND jrdp.create_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                            "          AND jrdp.create_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                            '    '],
 'selectJncEditDataRows': ['\n'
                           '        SELECT\n'
                           '            jr.class_id AS classId,\n'
                           '            DATE_FORMAT(jrdp.create_time, #{dateFormat}) AS statPeriod,\n'
                           '            jrdp.edit_data AS editData\n'
                           '        FROM jnc_record_detail_page jrdp\n'
                           '        INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = jrdp.record_detail_id '
                           'AND jrd.del_flag = 0\n'
                           '        INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = 0\n'
                           '        INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag = 0\n'
                           '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                           'so.organ_id != 1\n'
                           '        WHERE jrdp.del_flag = 0 AND COALESCE(jrdp.page_type, 0) = 0\n'
                           "          AND jrdp.edit_data IS NOT NULL AND TRIM(jrdp.edit_data) != ''\n"
                           '        ',
                           ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                           '\n        ',
                           ('if', 'q.gardenId != null', ['\n            AND jr.garden_id = #{q.gardenId}\n        ']),
                           '\n        ',
                           ('if', 'q.classId != null', ['\n            AND jr.class_id = #{q.classId}\n        ']),
                           '\n        ',
                           ('if',
                            "q.startDate != null and q.startDate != ''",
                            ["\n            AND jrdp.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n        "]),
                           '\n        ',
                           ('if',
                            "q.endDate != null and q.endDate != ''",
                            ["\n            AND jrdp.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n        "]),
                           '\n    '],
 'selectJncGardenSemesters': ['\n'
                              '        SELECT\n'
                              '            jr.school_year_id AS schoolYearId,\n'
                              '            jr.semester_type AS semesterType,\n'
                              '            jr.garden_id AS gardenId\n'
                              '        ',
                              ('include', 'jncStyleUsageSource', {}),
                              '\n'
                              '          AND jr.garden_id IS NOT NULL\n'
                              '        GROUP BY jr.school_year_id, jr.semester_type, jr.garden_id\n'
                              '        LIMIT 20000\n'
                              '    '],
 'selectJncPageStatBySemester': ['\n'
                                 '        SELECT\n'
                                 '            jr.school_year_id AS schoolYearId,\n'
                                 '            jr.semester_type AS semesterType,\n'
                                 '            COUNT(DISTINCT jrdp.record_detail_page_id) AS totalPages,\n'
                                 '            COUNT(DISTINCT CASE WHEN jrdp.compile_status = 1\n'
                                 "                OR (jrdp.edit_data IS NOT NULL AND TRIM(jrdp.edit_data) != '' AND "
                                 "jrdp.edit_data != '{}')\n"
                                 '                THEN jrdp.record_detail_page_id END) AS editedPages,\n'
                                 '            COUNT(DISTINCT CASE WHEN jrdp.text_ai_status = 2\n'
                                 '                OR jrdp.observation_analysis_ai_status = 2\n'
                                 '                OR jrdp.teacher_comment_ai_status = 2\n'
                                 '                THEN jrdp.record_detail_page_id END) AS aiUsedPages,\n'
                                 "            DATE_FORMAT(MAX(jrdp.create_time), '%Y-%m-%d') AS lastPageDate\n"
                                 '        ',
                                 ('include', 'jncStyleUsageSource', {}),
                                 '\n'
                                 '        GROUP BY jr.school_year_id, jr.semester_type\n'
                                 '        ORDER BY schoolYearId DESC, semesterType ASC\n'
                                 '        LIMIT 200\n'
                                 '    '],
 'selectJncPageStatTotal': ['\n'
                            '        SELECT\n'
                            '            COUNT(DISTINCT jrdp.record_detail_page_id) AS totalPages,\n'
                            '            COUNT(DISTINCT CASE WHEN jrdp.compile_status = 1\n'
                            "                OR (jrdp.edit_data IS NOT NULL AND TRIM(jrdp.edit_data) != '' AND "
                            "jrdp.edit_data != '{}')\n"
                            '                THEN jrdp.record_detail_page_id END) AS editedPages,\n'
                            '            COUNT(DISTINCT CASE WHEN jrdp.text_ai_status = 2\n'
                            '                OR jrdp.observation_analysis_ai_status = 2\n'
                            '                OR jrdp.teacher_comment_ai_status = 2\n'
                            '                THEN jrdp.record_detail_page_id END) AS aiUsedPages,\n'
                            "            DATE_FORMAT(MAX(jrdp.create_time), '%Y-%m-%d') AS lastPageDate\n"
                            '        ',
                            ('include', 'jncStyleUsageSource', {}),
                            '\n    '],
 'selectJncStyleUsage': ['\n'
                         '        SELECT\n'
                         '            jr.style_id AS styleId,\n'
                         "            CONVERT(COALESCE(NULLIF(TRIM(MAX(js.style_name)), ''), '未设置风格') USING utf8) AS "
                         'styleName,\n'
                         "            CONVERT(COALESCE(TRIM(MAX(js.style_another_name)), '') USING utf8) AS "
                         'styleAnotherName,\n'
                         '            MAX(js.style_another_ord) AS styleAnotherOrd,\n'
                         '            COUNT(DISTINCT jr.record_id) AS recordCount,\n'
                         '            COUNT(DISTINCT jr.garden_id) AS gardenCount,\n'
                         '            COUNT(DISTINCT jr.class_id) AS classCount,\n'
                         '            ',
                         ('include', 'rosterStudentCount', {'studentAlias': 'jrd'}),
                         ' AS studentCount\n        ',
                         ('include', 'jncStyleUsageSource', {}),
                         '\n        GROUP BY jr.style_id\n        ORDER BY recordCount DESC\n        LIMIT 500\n    '],
 'selectJncStyleUsageBySemester': ['\n'
                                   '        SELECT\n'
                                   '            jr.school_year_id AS schoolYearId,\n'
                                   '            jr.semester_type AS semesterType,\n'
                                   '            jr.style_id AS styleId,\n'
                                   "            CONVERT(COALESCE(NULLIF(TRIM(MAX(js.style_name)), ''), '未设置风格') USING "
                                   'utf8) AS styleName,\n'
                                   "            CONVERT(COALESCE(TRIM(MAX(js.style_another_name)), '') USING utf8) AS "
                                   'styleAnotherName,\n'
                                   '            MAX(js.style_another_ord) AS styleAnotherOrd,\n'
                                   '            COUNT(DISTINCT jr.record_id) AS recordCount,\n'
                                   '            COUNT(DISTINCT jr.garden_id) AS gardenCount,\n'
                                   '            COUNT(DISTINCT jr.class_id) AS classCount,\n'
                                   '            ',
                                   ('include', 'rosterStudentCount', {'studentAlias': 'jrd'}),
                                   ' AS studentCount\n        ',
                                   ('include', 'jncStyleUsageSource', {}),
                                   '\n'
                                   '        GROUP BY jr.school_year_id, jr.semester_type, jr.style_id\n'
                                   '        ORDER BY schoolYearId DESC, semesterType ASC, recordCount DESC\n'
                                   '        LIMIT 1000\n'
                                   '    '],
 'selectJncStyleUsageScope': ['\n'
                              '        SELECT\n'
                              '            COUNT(DISTINCT jr.record_id) AS totalRecords,\n'
                              '            COUNT(DISTINCT CASE WHEN jr.style_id IS NOT NULL THEN jr.record_id END) AS '
                              'styledRecords,\n'
                              '            COUNT(DISTINCT jr.garden_id) AS gardenCount,\n'
                              '            COUNT(DISTINCT jr.class_id) AS classCount,\n'
                              '            COUNT(DISTINCT CASE WHEN jr.style_id IS NOT NULL THEN jr.class_id END) AS '
                              'styledClassCount,\n'
                              '            ',
                              ('include', 'rosterStudentCount', {'studentAlias': 'jrd'}),
                              ' AS studentCount\n        ',
                              ('include', 'jncStyleUsageSource', {}),
                              '\n    '],
 'selectJncStyleUsageScopeBySemester': ['\n'
                                        '        SELECT\n'
                                        '            jr.school_year_id AS schoolYearId,\n'
                                        '            jr.semester_type AS semesterType,\n'
                                        '            COUNT(DISTINCT jr.record_id) AS totalRecords,\n'
                                        '            COUNT(DISTINCT CASE WHEN jr.style_id IS NOT NULL THEN '
                                        'jr.record_id END) AS styledRecords,\n'
                                        '            COUNT(DISTINCT jr.garden_id) AS gardenCount,\n'
                                        '            COUNT(DISTINCT jr.class_id) AS classCount,\n'
                                        '            COUNT(DISTINCT CASE WHEN jr.style_id IS NOT NULL THEN jr.class_id '
                                        'END) AS styledClassCount,\n'
                                        '            ',
                                        ('include', 'rosterStudentCount', {'studentAlias': 'jrd'}),
                                        ' AS studentCount\n        ',
                                        ('include', 'jncStyleUsageSource', {}),
                                        '\n'
                                        '        GROUP BY jr.school_year_id, jr.semester_type\n'
                                        '        ORDER BY schoolYearId DESC, semesterType ASC\n'
                                        '    '],
 'selectJncWeeklyPagesBySemester': ['\n'
                                    '        SELECT\n'
                                    '            jr.school_year_id AS schoolYearId,\n'
                                    '            jr.semester_type AS semesterType,\n'
                                    '            FLOOR(DATEDIFF(jrdp.create_time, STR_TO_DATE(CONCAT(\n'
                                    '                CAST(jr.school_year_id + CASE WHEN jr.semester_type = 2 THEN 2023 '
                                    'ELSE 2022 END AS CHAR),\n'
                                    "                CASE WHEN jr.semester_type = 2 THEN '-02-01' ELSE '-09-01' END), "
                                    "'%Y-%m-%d')) / 7) AS weekIndex,\n"
                                    '            COUNT(DISTINCT jrdp.record_detail_page_id) AS recordCount\n'
                                    '        ',
                                    ('include', 'jncStyleUsageSource', {}),
                                    '\n'
                                    '          AND jr.school_year_id IS NOT NULL\n'
                                    '          AND jr.semester_type IN (1, 2)\n'
                                    '        GROUP BY jr.school_year_id, jr.semester_type, weekIndex\n'
                                    '        ORDER BY schoolYearId DESC, semesterType ASC, weekIndex ASC\n'
                                    '        LIMIT 8000\n'
                                    '    '],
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
 'countOrganMatrixFast': ['\n'
                          '        SELECT COUNT(*)\n'
                          '        FROM sys_organ so\n'
                          '        LEFT JOIN sys_garden sg ON sg.organ_id = so.organ_id AND sg.del_flag = 0\n'
                          '        WHERE so.del_flag = 0 AND so.organ_id != 1\n'
                          "          AND so.organ_name NOT LIKE '%测试%'\n"
                          "          AND so.organ_name NOT LIKE '%演示%'\n"
                          "          AND (sg.garden_name IS NULL OR (sg.garden_name NOT LIKE '%测试%' AND "
                          "sg.garden_name NOT LIKE '%演示%'))\n"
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
                          ('if', 'q.organId != null', ['\n            AND so.organ_id = #{q.organId}\n        ']),
                          '\n        ',
                          ('if', 'q.gardenId != null', ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
                          '\n        ',
                          ('if',
                           "q.organName != null and q.organName != ''",
                           ['\n'
                            "            AND (so.organ_name LIKE CONCAT('%', #{q.organName}, '%') OR sg.garden_name "
                            "LIKE CONCAT('%', #{q.organName}, '%'))\n"
                            '        ']),
                          '\n        ',
                          ('if',
                           "q.gardenName != null and q.gardenName != ''",
                           ["\n            AND sg.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n        "]),
                          '\n        ',
                          ('if',
                           "q.cityName != null and q.cityName != ''",
                           ['\n'
                            "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = #{q.cityName}\n"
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
                          ('if',
                           'q.organGardenKeys != null and q.organGardenKeys.size() > 0',
                           ["\n            AND CONCAT(so.organ_id, '-', COALESCE(sg.garden_id, 0)) IN\n            ",
                            ('foreach',
                             {'close': ')',
                              'collection': 'q.organGardenKeys',
                              'index': None,
                              'item': 'k',
                              'open': '(',
                              'separator': ','},
                             ['\n                #{k}\n            ']),
                            '\n        ']),
                          '\n        ',
                          ('if',
                           'q.excludeOrganGardenKeys != null and q.excludeOrganGardenKeys.size() > 0',
                           ['\n'
                            "            AND CONCAT(so.organ_id, '-', COALESCE(sg.garden_id, 0)) NOT IN\n"
                            '            ',
                            ('foreach',
                             {'close': ')',
                              'collection': 'q.excludeOrganGardenKeys',
                              'index': None,
                              'item': 'k',
                              'open': '(',
                              'separator': ','},
                             ['\n                #{k}\n            ']),
                            '\n        ']),
                          '\n    '],
 'selectOrganMatrixPage': ['\n'
                           '        SELECT\n'
                           '            OHF.organId,\n'
                           '            OHF.organName,\n'
                           '            OHF.gardenId,\n'
                           '            OHF.gardenName,\n'
                           '            OHF.gardenNames,\n'
                           '            OHF.provinceName,\n'
                           '            OHF.cityName,\n'
                           '            OHF.areaName,\n'
                           '            OHF.createByName,\n'
                           '            OHF.salesperson,\n'
                           '            OHF.branchGardenQuantity,\n'
                           '            OHF.teacherCount,\n'
                           '            0 AS studentCount,\n'
                           '            0 AS boundStudentCount,\n'
                           '            OHF.activeTeachers,\n'
                           '            OHF.aiUseCount,\n'
                           '            OHF.loginCount,\n'
                           '            OHF.zhjxCount,\n'
                           '            OHF.tysgRecordCount,\n'
                           '            OHF.tysgPhotoCount,\n'
                           '            OHF.tysgVideoCount,\n'
                           '            OHF.jncPageCount,\n'
                           '            OHF.jncAiCount,\n'
                           '            OHF.gcjlCount,\n'
                           '            ',
                           ('include', 'healthScoreExpr', {}),
                           ' AS healthScore,\n'
                           '            CASE\n'
                           '                WHEN ',
                           ('include', 'healthScoreExpr', {}),
                           " >= 80 THEN 'A'\n"
                           '                WHEN ',
                           ('include', 'healthScoreExpr', {}),
                           " >= 60 THEN 'B'\n"
                           '                WHEN ',
                           ('include', 'healthScoreExpr', {}),
                           " >= 30 THEN 'C'\n"
                           "                ELSE 'D'\n"
                           '            END AS healthTier\n'
                           '        FROM (\n'
                           '            SELECT\n'
                           '                so.organ_id AS organId,\n'
                           '                so.organ_name AS organName,\n'
                           '                sg.garden_id AS gardenId,\n'
                           "                CONVERT(COALESCE(NULLIF(TRIM(sg.garden_name), ''), '') USING utf8) AS "
                           'gardenName,\n'
                           "                CONVERT(COALESCE(NULLIF(TRIM(sg.garden_name), ''), '') USING utf8) AS "
                           'gardenNames,\n'
                           "                CONVERT(COALESCE(NULLIF(TRIM(sg.province_name), ''), so.province_name) "
                           'USING utf8) AS provinceName,\n'
                           "                CONVERT(COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) USING "
                           'utf8) AS cityName,\n'
                           "                CONVERT(COALESCE(NULLIF(TRIM(sg.area_name), ''), so.area_name) USING "
                           'utf8) AS areaName,\n'
                           '                so.create_by_name AS createByName,\n'
                           "                COALESCE(NULLIF(TRIM(so.salesperson), ''), '未分配') AS salesperson,\n"
                           '                COALESCE(so.branch_garden_quantity, 1) AS branchGardenQuantity,\n'
                           '                COALESCE(tc.teacherCount, 0) AS teacherCount,\n'
                           '                COALESCE(agg.activeTeachers, 0) AS activeTeachers,\n'
                           '                COALESCE(agg.activeModules, 0) AS activeModules,\n'
                           '                COALESCE(agg.aiUseCount, 0) AS aiCount,\n'
                           '                COALESCE(agg.jncPageCount, 0) AS jncCount,\n'
                           '                COALESCE(agg.aiUseCount, 0) AS aiUseCount,\n'
                           '                COALESCE(agg.loginCount, 0) AS loginCount,\n'
                           '                COALESCE(agg.zhjxCount, 0) AS zhjxCount,\n'
                           '                COALESCE(agg.tysgRecordCount, 0) AS tysgRecordCount,\n'
                           '                COALESCE(agg.tysgPhotoCount, 0) AS tysgPhotoCount,\n'
                           '                COALESCE(agg.tysgVideoCount, 0) AS tysgVideoCount,\n'
                           '                COALESCE(agg.jncPageCount, 0) AS jncPageCount,\n'
                           '                COALESCE(agg.jncAiCount, 0) AS jncAiCount,\n'
                           '                COALESCE(agg.gcjlCount, 0) AS gcjlCount,\n'
                           '                COALESCE(agg.prodCount, 0) AS prodCount\n'
                           '            FROM sys_organ so\n'
                           '            LEFT JOIN sys_garden sg ON sg.organ_id = so.organ_id AND sg.del_flag = 0\n'
                           '            LEFT JOIN (\n'
                           '                SELECT sgt.garden_id, COUNT(DISTINCT sgt.teacher_id) AS teacherCount\n'
                           '                FROM sys_garden_teacher sgt\n'
                           '                INNER JOIN sys_teacher st ON st.teacher_id = sgt.teacher_id AND '
                           'st.del_flag = 0\n'
                           '                WHERE sgt.teacher_status = 0\n'
                           '                ',
                           ('if',
                            'q.gardenId != null',
                            ['\n                    AND sgt.garden_id = #{q.gardenId}\n                ']),
                           '\n'
                           '                GROUP BY sgt.garden_id\n'
                           '            ) tc ON tc.garden_id = sg.garden_id\n'
                           '            LEFT JOIN (\n'
                           '                SELECT\n'
                           '                    organ_id,\n'
                           '                    garden_id,\n'
                           '                    MAX(CASE WHEN app_code = 0 THEN active_teachers ELSE 0 END) AS '
                           'activeTeachers,\n'
                           '                    COUNT(DISTINCT CASE WHEN app_code IN (10005, 10012, 10003, 10010) AND '
                           'record_count > 0 THEN app_code END) AS activeModules,\n'
                           '                    SUM(login_count) AS loginCount,\n'
                           '                    SUM(ai_use_count) AS aiUseCount,\n'
                           '                    SUM(CASE WHEN app_code = 10005 THEN record_count ELSE 0 END) AS '
                           'zhjxCount,\n'
                           '                    SUM(CASE WHEN app_code = 10012 THEN record_count ELSE 0 END) AS '
                           'tysgRecordCount,\n'
                           '                    SUM(CASE WHEN app_code = 10012 THEN photo_count ELSE 0 END) AS '
                           'tysgPhotoCount,\n'
                           '                    SUM(CASE WHEN app_code = 10012 THEN video_count ELSE 0 END) AS '
                           'tysgVideoCount,\n'
                           '                    SUM(CASE WHEN app_code = 10003 THEN record_count ELSE 0 END) AS '
                           'jncPageCount,\n'
                           '                    SUM(CASE WHEN app_code = 10003 THEN ai_use_count ELSE 0 END) AS '
                           'jncAiCount,\n'
                           '                    SUM(CASE WHEN app_code = 10010 THEN record_count ELSE 0 END) AS '
                           'gcjlCount,\n'
                           '                    SUM(CASE WHEN app_code IN (10005, 10012, 10003, 10010) THEN '
                           'record_count ELSE 0 END) AS prodCount\n'
                           '                FROM sys_organ_module_daily_stat\n'
                           '                WHERE 1=1\n'
                           '                ',
                           ('if',
                            "q.startDate != null and q.startDate != ''",
                            ['\n                    AND stat_date >= #{q.startDate}\n                ']),
                           '\n                ',
                           ('if',
                            "q.endDate != null and q.endDate != ''",
                            ['\n                    AND stat_date <= #{q.endDate}\n                ']),
                           '\n'
                           '                GROUP BY organ_id, garden_id\n'
                           '            ) agg ON agg.organ_id = so.organ_id AND ((sg.garden_id IS NULL AND '
                           'agg.garden_id = 0) OR agg.garden_id = sg.garden_id)\n'
                           '            WHERE so.del_flag = 0 AND so.organ_id != 1\n'
                           "              AND so.organ_name NOT LIKE '%测试%'\n"
                           "              AND so.organ_name NOT LIKE '%演示%'\n"
                           "              AND (sg.garden_name IS NULL OR (sg.garden_name NOT LIKE '%测试%' AND "
                           "sg.garden_name NOT LIKE '%演示%'))\n"
                           '            ',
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
                           ('if', 'q.organId != null', ['\n                AND so.organ_id = #{q.organId}\n            ']),
                           '\n            ',
                           ('if', 'q.gardenId != null', ['\n                AND sg.garden_id = #{q.gardenId}\n            ']),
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
                            ["\n                AND sg.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n            "]),
                           '\n            ',
                           ('if',
                            "q.cityName != null and q.cityName != ''",
                            ['\n'
                             "                AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                             '#{q.cityName}\n'
                             '            ']),
                           '\n            ',
                           ('if',
                            "q.provinceName != null and q.provinceName != ''",
                            ['\n'
                             "                AND COALESCE(NULLIF(TRIM(sg.province_name), ''), so.province_name) = "
                             '#{q.provinceName}\n'
                             '            ']),
                           '\n            ',
                           ('if',
                            'q.onlyMultiGarden != null and q.onlyMultiGarden',
                            ['\n                AND COALESCE(so.branch_garden_quantity, 1) > 1\n            ']),
                           '\n            ',
                           ('if',
                            'q.organGardenKeys != null and q.organGardenKeys.size() > 0',
                            ["\n                AND CONCAT(so.organ_id, '-', COALESCE(sg.garden_id, 0)) IN\n                ",
                             ('foreach',
                              {'close': ')',
                               'collection': 'q.organGardenKeys',
                               'index': None,
                               'item': 'k',
                               'open': '(',
                               'separator': ','},
                              ['\n                    #{k}\n                ']),
                             '\n            ']),
                           '\n            ',
                           ('if',
                            'q.excludeOrganGardenKeys != null and q.excludeOrganGardenKeys.size() > 0',
                            ['\n'
                             "                AND CONCAT(so.organ_id, '-', COALESCE(sg.garden_id, 0)) NOT IN\n"
                             '                ',
                             ('foreach',
                              {'close': ')',
                               'collection': 'q.excludeOrganGardenKeys',
                               'index': None,
                               'item': 'k',
                               'open': '(',
                               'separator': ','},
                              ['\n                    #{k}\n                ']),
                             '\n            ']),
                           '\n        ) OHF\n        ',
                           ('if',
                            "q.healthTier != null and q.healthTier != ''",
                            ['\n            WHERE ',
                             ('choose',
                              [('when',
                                'q.healthTier == "A"',
                                ['(', ('include', 'healthScoreExpr', {}), ') >= 80']),
                               ('when',
                                'q.healthTier == "B"',
                                ['(', ('include', 'healthScoreExpr', {}), ') >= 60 AND (', ('include', 'healthScoreExpr', {}), ') < 80']),
                               ('when',
                                'q.healthTier == "C"',
                                ['(', ('include', 'healthScoreExpr', {}), ') >= 30 AND (', ('include', 'healthScoreExpr', {}), ') < 60']),
                               ('when',
                                'q.healthTier == "D"',
                                ['(', ('include', 'healthScoreExpr', {}), ') < 30'])]),
                             '\n        ']),
                           '\n        ',
                           ('choose',
                            [('when',
                              "q.sortBy == 'healthAsc'",
                              ['\n                ORDER BY healthScore ASC, OHF.organId DESC, OHF.gardenId ASC\n            ']),
                             ('when',
                              "q.sortBy == 'healthDesc'",
                              ['\n                ORDER BY healthScore DESC, OHF.organId DESC, OHF.gardenId ASC\n            ']),
                             ('when',
                              "q.sortBy == 'activeDesc'",
                              ['\n                ORDER BY (OHF.loginCount + OHF.prodCount) DESC, OHF.organId DESC, OHF.gardenId ASC\n            ']),
                             ('when',
                              "q.sortBy == 'loginDesc'",
                              ['\n                ORDER BY OHF.loginCount DESC, OHF.organId DESC, OHF.gardenId ASC\n            ']),
                             ('when',
                              "q.sortBy == 'zhjxDesc'",
                              ['\n                ORDER BY OHF.zhjxCount DESC, OHF.organId DESC, OHF.gardenId ASC\n            ']),
                             ('when',
                              "q.sortBy == 'tysgDesc'",
                              ['\n                ORDER BY OHF.tysgRecordCount DESC, OHF.organId DESC, OHF.gardenId ASC\n            ']),
                             ('when',
                              "q.sortBy == 'jncDesc'",
                              ['\n                ORDER BY OHF.jncPageCount DESC, OHF.organId DESC, OHF.gardenId ASC\n            ']),
                             ('when',
                              "q.sortBy == 'gcjlDesc'",
                              ['\n                ORDER BY OHF.gcjlCount DESC, OHF.organId DESC, OHF.gardenId ASC\n            ']),
                             ('when',
                              "q.sortBy == 'activeAsc'",
                              ['\n                ORDER BY (OHF.loginCount + OHF.prodCount) ASC, OHF.organId DESC, OHF.gardenId ASC\n            ']),
                             ('otherwise',
                              None,
                              ['\n                ORDER BY OHF.organId DESC, OHF.gardenId ASC\n            '])]),
                           '\n    '],
 'selectOrganMatrixRow': ['\n'
                          '        SELECT\n'
                          '            so.organ_id AS organId,\n'
                          '            so.organ_name AS organName,\n'
                          '            sg.garden_id AS gardenId,\n'
                          "            CONVERT(COALESCE(NULLIF(TRIM(sg.garden_name), ''), '') USING utf8) AS "
                          'gardenName,\n'
                          "            CONVERT(COALESCE(NULLIF(TRIM(sg.garden_name), ''), '') USING utf8) AS "
                          'gardenNames,\n'
                          "            CONVERT(COALESCE(NULLIF(TRIM(sg.province_name), ''), so.province_name) USING "
                          'utf8) AS provinceName,\n'
                          "            CONVERT(COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) USING utf8) AS "
                          'cityName,\n'
                          "            CONVERT(COALESCE(NULLIF(TRIM(sg.area_name), ''), so.area_name) USING utf8) AS "
                          'areaName,\n'
                          '            so.create_by_name AS createByName,\n'
                          "            COALESCE(NULLIF(TRIM(so.salesperson), ''), '未分配') AS salesperson,\n"
                          '            COALESCE(so.branch_garden_quantity, 1) AS branchGardenQuantity,\n'
                          '            COALESCE(MAX(tc.teacherCount), 0) AS teacherCount,\n'
                          '            COALESCE(MAX(sc.studentCount), 0) AS studentCount,\n'
                          '            COALESCE(MAX(bc.boundStudentCount), 0) AS boundStudentCount,\n'
                          '            COALESCE(MAX(CASE WHEN agg.app_code = 0 THEN agg.active_teachers ELSE 0 END), '
                          '0) AS activeTeachers,\n'
                          '            COALESCE(SUM(agg.ai_use_count), 0) AS aiUseCount,\n'
                          '            COALESCE(SUM(agg.login_count), 0) AS loginCount,\n'
                          '            COALESCE(SUM(CASE WHEN agg.app_code = 10005 THEN agg.record_count ELSE 0 END), '
                          '0) AS zhjxCount,\n'
                          '            COALESCE(SUM(CASE WHEN agg.app_code = 10012 THEN agg.record_count ELSE 0 END), '
                          '0) AS tysgRecordCount,\n'
                          '            COALESCE(SUM(CASE WHEN agg.app_code = 10012 THEN agg.photo_count ELSE 0 END), '
                          '0) AS tysgPhotoCount,\n'
                          '            COALESCE(SUM(CASE WHEN agg.app_code = 10012 THEN agg.video_count ELSE 0 END), '
                          '0) AS tysgVideoCount,\n'
                          '            COALESCE(SUM(CASE WHEN agg.app_code = 10003 THEN agg.record_count ELSE 0 END), '
                          '0) AS jncPageCount,\n'
                          '            COALESCE(SUM(CASE WHEN agg.app_code = 10003 THEN agg.ai_use_count ELSE 0 END), '
                          '0) AS jncAiCount,\n'
                          '            COALESCE(SUM(CASE WHEN agg.app_code = 10010 THEN agg.record_count ELSE 0 END), '
                          '0) AS gcjlCount,\n'
                          '            COALESCE(MAX(hsv.healthScore), 0) AS healthScore,\n'
                          '            CASE\n'
                          "                WHEN COALESCE(MAX(hsv.healthScore), 0) >= 80 THEN 'A'\n"
                          "                WHEN COALESCE(MAX(hsv.healthScore), 0) >= 60 THEN 'B'\n"
                          "                WHEN COALESCE(MAX(hsv.healthScore), 0) >= 30 THEN 'C'\n"
                          "                ELSE 'D'\n"
                          '            END AS healthTier\n'
                          '        FROM sys_organ so\n'
                          '        LEFT JOIN sys_garden sg ON sg.organ_id = so.organ_id AND sg.del_flag = 0\n'
                          '        LEFT JOIN (',
                          ('include', 'gardenHealthScoreView', {}),
                          ') hsv ON hsv.organ_id = so.organ_id AND hsv.garden_id = COALESCE(sg.garden_id, 0)\n'
                          '        LEFT JOIN (\n'
                          '            SELECT sgt.garden_id, COUNT(DISTINCT sgt.teacher_id) AS teacherCount\n'
                          '            FROM sys_garden_teacher sgt\n'
                          '            INNER JOIN sys_teacher st ON st.teacher_id = sgt.teacher_id AND st.del_flag = '
                          '0\n'
                          '            WHERE sgt.teacher_status = 0\n'
                          '            ',
                          ('if',
                           'q.gardenId != null',
                           ['\n                AND sgt.garden_id = #{q.gardenId}\n            ']),
                          '\n'
                          '            GROUP BY sgt.garden_id\n'
                          '        ) tc ON tc.garden_id = sg.garden_id\n'
                          '        LEFT JOIN (\n'
                          '            SELECT garden_id, COUNT(DISTINCT student_id) AS studentCount\n'
                          '            FROM sys_student\n'
                          '            WHERE del_flag = 0 AND garden_id IS NOT NULL\n'
                          '            ',
                          ('if',
                           'q.gardenId != null',
                           ['\n                AND garden_id = #{q.gardenId}\n            ']),
                          '\n'
                          '            GROUP BY garden_id\n'
                          '        ) sc ON sc.garden_id = sg.garden_id\n'
                          '        LEFT JOIN (\n'
                          '            SELECT ss.garden_id, COUNT(DISTINCT ssu.student_id) AS boundStudentCount\n'
                          '            FROM sys_student ss\n'
                          '            INNER JOIN sys_student_user ssu ON ssu.student_id = ss.student_id\n'
                          '            WHERE ss.del_flag = 0\n'
                          '            ',
                          ('if',
                           'q.gardenId != null',
                           ['\n                AND ss.garden_id = #{q.gardenId}\n            ']),
                          '\n'
                          '            GROUP BY ss.garden_id\n'
                          '        ) bc ON bc.garden_id = sg.garden_id\n'
                          '        LEFT JOIN sys_organ_module_daily_stat agg ON agg.organ_id = so.organ_id AND '
                          '((sg.garden_id IS NULL AND agg.garden_id = 0) OR agg.garden_id = sg.garden_id)\n'
                          '        ',
                          ('if',
                           "q.startDate != null and q.startDate != ''",
                           ['\n            AND agg.stat_date >= #{q.startDate}\n        ']),
                          '\n        ',
                          ('if',
                           "q.endDate != null and q.endDate != ''",
                           ['\n            AND agg.stat_date <= #{q.endDate}\n        ']),
                          '\n        WHERE so.del_flag = 0 AND so.organ_id != 1\n        ',
                          ('if', 'q.organId != null', ['\n            AND so.organ_id = #{q.organId}\n        ']),
                          '\n        ',
                          ('if', 'q.gardenId != null', ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
                          '\n'
                          '        GROUP BY so.organ_id, sg.garden_id, so.organ_name, sg.garden_name, '
                          'so.province_name, sg.province_name, so.city_name, sg.city_name, so.area_name, sg.area_name, '
                          'so.create_by_name, so.salesperson, so.branch_garden_quantity\n'
                          '        LIMIT 1\n'
                          '    '],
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
 'selectSalespersonSummary': ['\n'
                              '        SELECT\n'
                              '            salesperson,\n'
                              '            COUNT(*) AS totalOrgans,\n'
                              '            SUM(CASE WHEN prodCount > 0 THEN 1 ELSE 0 END) AS activeOrgans,\n'
                              '            SUM(CASE WHEN healthScore >= 80 THEN 1 ELSE 0 END) AS tierA,\n'
                              '            SUM(CASE WHEN healthScore >= 60 AND healthScore < 80 THEN 1 ELSE 0 END) AS '
                              'tierB,\n'
                              '            SUM(CASE WHEN healthScore >= 30 AND healthScore < 60 THEN 1 ELSE 0 END) AS '
                              'tierC,\n'
                              '            SUM(CASE WHEN healthScore < 30 THEN 1 ELSE 0 END) AS tierD,\n'
                              '            COALESCE(SUM(loginCount), 0) AS loginCount,\n'
                              '            COALESCE(SUM(zhjxCount), 0) AS zhjxCount,\n'
                              '            COALESCE(SUM(tysgCount), 0) AS tysgCount,\n'
                              '            COALESCE(SUM(jncCount), 0) AS jncCount,\n'
                              '            COALESCE(SUM(gcjlCount), 0) AS gcjlCount,\n'
                              '            COALESCE(SUM(aiUseCount), 0) AS aiUseCount\n'
                              '        FROM (\n'
                              '            SELECT\n'
                              '                so.organ_id,\n'
                              "                COALESCE(NULLIF(TRIM(so.salesperson), ''), '未分配') AS salesperson,\n"
                              '                COALESCE(agg.loginCount, 0) AS loginCount,\n'
                              '                COALESCE(agg.zhjxCount, 0) AS zhjxCount,\n'
                              '                COALESCE(agg.tysgCount, 0) AS tysgCount,\n'
                              '                COALESCE(agg.jncCount, 0) AS jncCount,\n'
                              '                COALESCE(agg.gcjlCount, 0) AS gcjlCount,\n'
                              '                COALESCE(agg.aiUseCount, 0) AS aiUseCount,\n'
                              '                COALESCE(agg.prodCount, 0) AS prodCount,\n'
                              '                COALESCE(hsv.healthScore, 0) AS healthScore\n'
                              '            FROM sys_organ so\n'
                              '            LEFT JOIN (\n'
                              '                SELECT\n'
                              '                    d.organ_id,\n'
                              '                    SUM(d.login_count) AS loginCount,\n'
                              '                    SUM(CASE WHEN d.app_code = 10005 THEN d.record_count ELSE 0 END) AS '
                              'zhjxCount,\n'
                              '                    SUM(CASE WHEN d.app_code = 10012 THEN d.record_count ELSE 0 END) AS '
                              'tysgCount,\n'
                              '                    SUM(CASE WHEN d.app_code = 10003 THEN d.record_count ELSE 0 END) AS '
                              'jncCount,\n'
                              '                    SUM(CASE WHEN d.app_code = 10010 THEN d.record_count ELSE 0 END) AS '
                              'gcjlCount,\n'
                              '                    SUM(d.ai_use_count) AS aiUseCount,\n'
                              '                    SUM(CASE WHEN d.app_code IN (10005, 10012, 10003, 10010) THEN '
                              'd.record_count ELSE 0 END) AS prodCount\n'
                              '                FROM sys_organ_module_daily_stat d\n'
                              '                INNER JOIN sys_organ so_agg ON so_agg.organ_id = d.organ_id AND '
                              'so_agg.del_flag = 0\n'
                              '                LEFT JOIN sys_garden sg_agg ON sg_agg.garden_id = d.garden_id AND '
                              'sg_agg.del_flag = 0\n'
                              '                WHERE 1=1\n'
                              '                ',
                              ('if',
                               "q.startDate != null and q.startDate != ''",
                               ['\n                    AND d.stat_date >= #{q.startDate}\n                ']),
                              '\n                ',
                              ('if',
                               "q.endDate != null and q.endDate != ''",
                               ['\n                    AND d.stat_date <= #{q.endDate}\n                ']),
                              '\n                ',
                              ('if',
                               'q.gardenId != null',
                               ['\n                    AND d.garden_id = #{q.gardenId}\n                ']),
                              '\n                ',
                              ('if',
                               "q.cityName != null and q.cityName != ''",
                               ['\n'
                                "                    AND COALESCE(NULLIF(TRIM(sg_agg.city_name), ''), "
                                'so_agg.city_name) = #{q.cityName}\n'
                                '                ']),
                              '\n                ',
                              ('if',
                               "q.gardenName != null and q.gardenName != ''",
                               ['\n'
                                "                    AND sg_agg.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n"
                                '                ']),
                              '\n'
                              '                GROUP BY d.organ_id\n'
                              '            ) agg ON agg.organ_id = so.organ_id\n'
                              '            LEFT JOIN (',
                              ('include', 'organHealthScoreView', {}),
                              ') hsv ON hsv.organ_id = so.organ_id\n'
                              '            WHERE so.del_flag = 0 AND so.organ_id != 1\n'
                              "          AND so.organ_name NOT LIKE '%测试%'\n"
                              "          AND so.organ_name NOT LIKE '%演示%'\n"
                              '            ',
                              ('if',
                               'q.organId != null',
                               ['\n                AND so.organ_id = #{q.organId}\n            ']),
                              '\n            ',
                              ('if',
                               'q.gardenId != null',
                               ['\n'
                                '                AND EXISTS (\n'
                                '                    SELECT 1 FROM sys_garden sgg\n'
                                '                    WHERE sgg.organ_id = so.organ_id AND sgg.garden_id = '
                                '#{q.gardenId} AND sgg.del_flag = 0\n'
                                '                )\n'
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
                                '                AND (\n'
                                '                    EXISTS (\n'
                                '                        SELECT 1 FROM sys_garden sgc\n'
                                '                        WHERE sgc.organ_id = so.organ_id AND sgc.del_flag = 0\n'
                                "                          AND COALESCE(NULLIF(TRIM(sgc.city_name), ''), so.city_name) "
                                '= #{q.cityName}\n'
                                '                    )\n'
                                '                    OR (\n'
                                '                        NOT EXISTS (SELECT 1 FROM sys_garden sge WHERE sge.organ_id = '
                                'so.organ_id AND sge.del_flag = 0)\n'
                                '                        AND so.city_name = #{q.cityName}\n'
                                '                    )\n'
                                '                )\n'
                                '            ']),
                              '\n            ',
                              ('if',
                               "q.organName != null and q.organName != ''",
                               ['\n'
                                '                AND (\n'
                                "                    so.organ_name LIKE CONCAT('%', #{q.organName}, '%')\n"
                                '                    OR EXISTS (\n'
                                '                        SELECT 1 FROM sys_garden sgo\n'
                                '                        WHERE sgo.organ_id = so.organ_id AND sgo.del_flag = 0\n'
                                "                          AND sgo.garden_name LIKE CONCAT('%', #{q.organName}, '%')\n"
                                '                    )\n'
                                '                )\n'
                                '            ']),
                              '\n            ',
                              ('if',
                               "q.gardenName != null and q.gardenName != ''",
                               ['\n'
                                '                AND EXISTS (\n'
                                '                    SELECT 1 FROM sys_garden sgf\n'
                                '                    WHERE sgf.organ_id = so.organ_id AND sgf.del_flag = 0\n'
                                "                      AND sgf.garden_name LIKE CONCAT('%', #{q.gardenName}, '%')\n"
                                '                )\n'
                                '            ']),
                              '\n        ) t\n        GROUP BY salesperson\n        ORDER BY totalOrgans DESC\n    '],
 'selectScopedGardenCount': ['\n'
                             '        SELECT COUNT(DISTINCT sg.garden_id)\n'
                             '        FROM sys_garden sg\n'
                             '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                             'so.organ_id != 1\n'
                             '        WHERE sg.del_flag = 0\n'
                             '        ',
                             ('if', 'q.organId != null', ['\n            AND so.organ_id = #{q.organId}\n        ']),
                             '\n        ',
                             ('if', 'q.gardenId != null', ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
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
                               "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                               '#{q.cityName}\n'
                               '        ']),
                             '\n        ',
                             ('include', 'organNameGardenNameFilter', {}),
                             '\n    '],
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
 'selectStudentBindSnapshot': ['\n'
                               '        SELECT\n'
                               '            COUNT(DISTINCT ss.student_id) AS studentCount,\n'
                               '            COUNT(DISTINCT ssu.student_id) AS boundStudentCount,\n'
                               '            COUNT(DISTINCT ssu.user_id) AS boundParentCount\n'
                               '        FROM sys_student ss\n'
                               '        INNER JOIN sys_garden sg ON sg.garden_id = ss.garden_id AND sg.del_flag = 0\n'
                               '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                               'so.organ_id != 1\n'
                               '        LEFT JOIN sys_student_user ssu ON ssu.student_id = ss.student_id\n'
                               '        WHERE ss.del_flag = 0\n'
                               '        ',
                               ('include', 'salespersonFilter', {}),
                               '\n        ',
                               ('if',
                                "q.cityName != null and q.cityName != ''",
                                ['\n'
                                 "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                                 '#{q.cityName}\n'
                                 '        ']),
                               '\n        ',
                               ('if', 'q.organId != null', ['\n            AND so.organ_id = #{q.organId}\n        ']),
                               '\n        ',
                               ('if',
                                'q.gardenId != null',
                                ['\n            AND sg.garden_id = #{q.gardenId}\n        ']),
                               '\n        ',
                               ('include', 'organNameGardenNameFilter', {}),
                               '\n    '],
 'selectTeacherDailyStatCount': ['\n'
                                 '        SELECT COUNT(*)\n'
                                 '        FROM sys_garden_teacher sgt\n'
                                 '        INNER JOIN sys_teacher st ON st.teacher_id = sgt.teacher_id AND st.del_flag '
                                 '= 0\n'
                                 '        INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag = '
                                 '0\n'
                                 '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                                 'so.organ_id != 1\n'
                                 '        LEFT JOIN sys_teacher_user stu ON stu.teacher_id = sgt.teacher_id\n'
                                 '        LEFT JOIN sys_user su ON su.user_id = stu.user_id AND su.del_flag = 0\n'
                                 '        WHERE sgt.teacher_status = 0\n'
                                 '        ',
                                 ('if',
                                  'q.gardenId != null',
                                  ['\n            AND sgt.garden_id = #{q.gardenId}\n        ']),
                                 '\n        ',
                                 ('if',
                                  'q.organId != null and q.gardenId == null',
                                  ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                                 '\n        ',
                                 ('if',
                                  "q.teacherName != null and q.teacherName != ''",
                                  ['\n'
                                   "            AND (su.nick_name LIKE CONCAT('%', #{q.teacherName}, '%') OR "
                                   "su.user_name LIKE CONCAT('%', #{q.teacherName}, '%'))\n"
                                   '        ']),
                                 '\n        ',
                                 ('if',
                                  'q.teacherId != null',
                                  ['\n            AND sgt.teacher_id = #{q.teacherId}\n        ']),
                                 '\n    '],
 'selectTeacherDailyStatPage': ['\n'
                                '        SELECT\n'
                                '            sgt.teacher_id AS teacherId,\n'
                                "            COALESCE(su.nick_name, su.user_name, '未知教师') AS teacherName,\n"
                                '            sg.organ_id AS organId,\n'
                                '            sg.garden_id AS gardenId,\n'
                                '            sg.garden_name AS gardenName,\n'
                                "            COALESCE(NULLIF(TRIM(#{q.startDate, jdbcType=VARCHAR}), ''), "
                                'CURRENT_DATE()) AS statDate,\n'
                                '            COALESCE(log_stat.login_count, 0) AS loginCount,\n'
                                "            DATE_FORMAT(log_stat.first_login_time, '%Y-%m-%d %H:%i:%s') AS "
                                'firstLoginTime,\n'
                                "            DATE_FORMAT(log_stat.last_active_time, '%Y-%m-%d %H:%i:%s') AS "
                                'lastActiveTime,\n'
                                '            COALESCE(\n'
                                '                ROUND((\n'
                                '                    COALESCE(gcjl_stat.gcjl_count, 0) * 10\n'
                                '                    + COALESCE(zhjx_stat.zhjx_count, 0) * 2\n'
                                '                    + COALESCE(tysg_stat.tysg_record_count, 0) * 4\n'
                                '                    + COALESCE(tysg_stat.tysg_photo_count, 0) * 2\n'
                                '                    + COALESCE(tysg_stat.tysg_video_count, 0) * 5\n'
                                '                    + COALESCE(jnc_stat.jnc_page_count, 0) * 5\n'
                                '                    + (COALESCE(jnc_stat.ai_count, 0) + COALESCE(gcjl_stat.ai_count, '
                                '0)) * 1.5\n'
                                '                    + COALESCE(log_stat.login_count, 0) * 2\n'
                                '                )), 0\n'
                                '            ) AS estimatedActiveMinutes,\n'
                                '            COALESCE(dur_stat.real_active_minutes, 0) AS realActiveMinutes,\n'
                                '            COALESCE(zhjx_stat.zhjx_count, 0) AS zhjxCount,\n'
                                '            COALESCE(tysg_stat.tysg_record_count, 0) AS tysgRecordCount,\n'
                                '            COALESCE(tysg_stat.tysg_photo_count, 0) AS tysgPhotoCount,\n'
                                '            COALESCE(tysg_stat.tysg_video_count, 0) AS tysgVideoCount,\n'
                                '            COALESCE(jnc_stat.jnc_page_count, 0) AS jncPageCount,\n'
                                '            COALESCE(gcjl_stat.gcjl_count, 0) AS gcjlCount,\n'
                                '            COALESCE(jnc_stat.ai_count, 0) + COALESCE(gcjl_stat.ai_count, 0) AS '
                                'aiUseCount,\n'
                                '            COALESCE(zhjx_stat.zhjx_count, 0) + COALESCE(tysg_stat.tysg_record_count, '
                                '0) + COALESCE(jnc_stat.jnc_page_count, 0) + COALESCE(gcjl_stat.gcjl_count, 0) AS '
                                'totalOps,\n'
                                '            CASE\n'
                                '                WHEN COALESCE(gcjl_stat.gcjl_count, 0) >= '
                                'GREATEST(COALESCE(tysg_stat.tysg_record_count, 0), COALESCE(zhjx_stat.zhjx_count, 0), '
                                'COALESCE(jnc_stat.jnc_page_count, 0)) AND COALESCE(gcjl_stat.gcjl_count, 0) > 0 THEN '
                                "'观察记录深度教研'\n"
                                '                WHEN COALESCE(tysg_stat.tysg_record_count, 0) >= '
                                'GREATEST(COALESCE(gcjl_stat.gcjl_count, 0), COALESCE(zhjx_stat.zhjx_count, 0), '
                                'COALESCE(jnc_stat.jnc_page_count, 0)) AND COALESCE(tysg_stat.tysg_record_count, 0) > '
                                "0 THEN '童影拾光多媒体采集'\n"
                                "                WHEN COALESCE(zhjx_stat.zhjx_count, 0) > 0 THEN '智慧教学课堂互动'\n"
                                "                WHEN COALESCE(jnc_stat.jnc_page_count, 0) > 0 THEN '成长档案排版归档'\n"
                                "                WHEN COALESCE(log_stat.login_count, 0) > 0 THEN '日常登录浏览'\n"
                                "                ELSE '暂未活跃'\n"
                                '            END AS primaryAction,\n'
                                '            cls_stat.class_names AS classNames\n'
                                '        FROM sys_garden_teacher sgt\n'
                                '        INNER JOIN sys_teacher st ON st.teacher_id = sgt.teacher_id AND st.del_flag = '
                                '0\n'
                                '        INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag = 0\n'
                                '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                                'so.organ_id != 1\n'
                                '        LEFT JOIN sys_teacher_user stu ON stu.teacher_id = sgt.teacher_id\n'
                                '        LEFT JOIN sys_user su ON su.user_id = stu.user_id AND su.del_flag = 0\n'
                                '        LEFT JOIN (\n'
                                '            SELECT\n'
                                '                uda.user_id,\n'
                                '                ',
                                ('choose',
                                 [('when',
                                   'q.gardenId != null',
                                   ['\n'
                                    '                        COALESCE(uda.garden_id, #{q.gardenId}) AS garden_id,\n'
                                    '                    ']),
                                  ('otherwise',
                                   None,
                                   ['\n                        uda.garden_id AS garden_id,\n                    '])]),
                                '\n'
                                '                CASE\n'
                                '                    WHEN COALESCE(SUM(uda.active_duration_seconds), 0) > 0\n'
                                '                        THEN GREATEST(1, ROUND(SUM(uda.active_duration_seconds) / '
                                '60.0, 0))\n'
                                '                    ELSE 0\n'
                                '                END AS real_active_minutes\n'
                                '            FROM sys_user_daily_active uda\n'
                                '            WHERE 1=1\n'
                                '            ',
                                ('if',
                                 'q.organId != null',
                                 ['\n'
                                  '                AND (uda.organ_id = #{q.organId} OR uda.organ_id IS NULL)\n'
                                  '            ']),
                                '\n            ',
                                ('if',
                                 'q.gardenId != null',
                                 ['\n'
                                  '                AND (uda.garden_id = #{q.gardenId} OR uda.garden_id IS NULL)\n'
                                  '            ']),
                                '\n            ',
                                ('if',
                                 "q.startDate != null and q.startDate != ''",
                                 ['\n                AND uda.active_date >= #{q.startDate}\n            ']),
                                '\n            ',
                                ('if',
                                 "q.endDate != null and q.endDate != ''",
                                 ['\n                AND uda.active_date <= #{q.endDate}\n            ']),
                                '\n            ',
                                ('choose',
                                 [('when',
                                   'q.gardenId != null',
                                   ['\n'
                                    '                    GROUP BY uda.user_id, COALESCE(uda.garden_id, #{q.gardenId})\n'
                                    '                ']),
                                  ('otherwise',
                                   None,
                                   ['\n                    GROUP BY uda.user_id, uda.garden_id\n                '])]),
                                '\n'
                                '        ) dur_stat ON dur_stat.user_id = stu.user_id AND dur_stat.garden_id = '
                                'sgt.garden_id\n'
                                '        LEFT JOIN (\n'
                                '            SELECT\n'
                                '                t_u.teacher_id,\n'
                                '                COUNT(sl.info_id) AS login_count,\n'
                                '                MIN(sl.login_time) AS first_login_time,\n'
                                '                MAX(sl.login_time) AS last_active_time\n'
                                '            FROM (\n'
                                '                SELECT sgt0.teacher_id, su0.user_name AS login_account\n'
                                '                FROM sys_garden_teacher sgt0\n'
                                '                INNER JOIN sys_garden sg0 ON sg0.garden_id = sgt0.garden_id AND '
                                'sg0.del_flag = 0\n'
                                '                INNER JOIN sys_teacher_user stu0 ON stu0.teacher_id = '
                                'sgt0.teacher_id\n'
                                '                INNER JOIN sys_user su0 ON su0.user_id = stu0.user_id AND '
                                'su0.del_flag = 0\n'
                                '                WHERE sgt0.teacher_status = 0 AND su0.user_name IS NOT NULL AND '
                                "su0.user_name != ''\n"
                                '                ',
                                ('if',
                                 'q.gardenId != null',
                                 ['\n                    AND sgt0.garden_id = #{q.gardenId}\n                ']),
                                '\n                ',
                                ('if',
                                 'q.organId != null and q.gardenId == null',
                                 ['\n                    AND sg0.organ_id = #{q.organId}\n                ']),
                                '\n                ',
                                ('if',
                                 'q.teacherId != null',
                                 ['\n                    AND sgt0.teacher_id = #{q.teacherId}\n                ']),
                                '\n'
                                '                UNION\n'
                                '                SELECT sgt0.teacher_id, su0.user_phone AS login_account\n'
                                '                FROM sys_garden_teacher sgt0\n'
                                '                INNER JOIN sys_garden sg0 ON sg0.garden_id = sgt0.garden_id AND '
                                'sg0.del_flag = 0\n'
                                '                INNER JOIN sys_teacher_user stu0 ON stu0.teacher_id = '
                                'sgt0.teacher_id\n'
                                '                INNER JOIN sys_user su0 ON su0.user_id = stu0.user_id AND '
                                'su0.del_flag = 0\n'
                                '                WHERE sgt0.teacher_status = 0 AND su0.user_phone IS NOT NULL AND '
                                "su0.user_phone != ''\n"
                                '                ',
                                ('if',
                                 'q.gardenId != null',
                                 ['\n                    AND sgt0.garden_id = #{q.gardenId}\n                ']),
                                '\n                ',
                                ('if',
                                 'q.organId != null and q.gardenId == null',
                                 ['\n                    AND sg0.organ_id = #{q.organId}\n                ']),
                                '\n                ',
                                ('if',
                                 'q.teacherId != null',
                                 ['\n                    AND sgt0.teacher_id = #{q.teacherId}\n                ']),
                                '\n'
                                '            ) t_u\n'
                                '            INNER JOIN sys_logininfor sl ON sl.user_name = t_u.login_account\n'
                                "            WHERE sl.status = '0'\n"
                                '            ',
                                ('if',
                                 "q.startDate != null and q.startDate != ''",
                                 ['\n'
                                  "                AND sl.login_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                                  '            ']),
                                '\n            ',
                                ('if',
                                 "q.endDate != null and q.endDate != ''",
                                 ['\n'
                                  "                AND sl.login_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                                  '            ']),
                                '\n'
                                '            GROUP BY t_u.teacher_id\n'
                                '        ) log_stat ON log_stat.teacher_id = sgt.teacher_id\n'
                                '        LEFT JOIN (\n'
                                '            SELECT\n'
                                '                tmd.teacher_id AS user_id,\n'
                                '                tmd.garden_id,\n'
                                '                SUM(tmd.action_count) AS zhjx_count\n'
                                '            FROM stats_teacher_module_daily tmd\n'
                                '            WHERE tmd.app_code = 10005\n'
                                '            ',
                                ('if',
                                 'q.gardenId != null',
                                 ['\n                AND tmd.garden_id = #{q.gardenId}\n            ']),
                                '\n            ',
                                ('if',
                                 'q.organId != null and q.gardenId == null',
                                 ['\n                AND tmd.organ_id = #{q.organId}\n            ']),
                                '\n            ',
                                ('if',
                                 "q.startDate != null and q.startDate != ''",
                                 ['\n                AND tmd.stat_date >= #{q.startDate}\n            ']),
                                '\n            ',
                                ('if',
                                 "q.endDate != null and q.endDate != ''",
                                 ['\n                AND tmd.stat_date <= #{q.endDate}\n            ']),
                                '\n'
                                '            GROUP BY tmd.teacher_id, tmd.garden_id\n'
                                '        ) zhjx_stat ON zhjx_stat.user_id = stu.user_id AND zhjx_stat.garden_id '
                                '= sgt.garden_id\n'
                                '        LEFT JOIN (\n'
                                '            SELECT\n'
                                '                tr.create_by AS user_id,\n'
                                '                tr.garden_id,\n'
                                '                COUNT(DISTINCT tr.record_id) AS tysg_record_count,\n'
                                '                COUNT(DISTINCT CASE WHEN trm.record_media_id IS NOT NULL AND NOT (\n'
                                '                    ',
                                ('include', 'isVideoMediaUrl', {}),
                                '\n'
                                '                ) THEN trm.record_media_id END) AS tysg_photo_count,\n'
                                '                COUNT(DISTINCT CASE WHEN trm.record_media_id IS NOT NULL AND (\n'
                                '                    ',
                                ('include', 'isVideoMediaUrl', {}),
                                '\n'
                                '                ) THEN trm.record_media_id END) AS tysg_video_count\n'
                                '            FROM tysg_record tr\n'
                                '            INNER JOIN sys_garden sg_t ON sg_t.garden_id = tr.garden_id AND '
                                'sg_t.del_flag = 0\n'
                                '            LEFT JOIN tysg_record_media trm ON trm.record_id = tr.record_id AND '
                                'trm.del_flag = 0\n'
                                '            WHERE tr.del_flag = 0\n'
                                '            ',
                                ('if',
                                 'q.gardenId != null',
                                 ['\n                AND tr.garden_id = #{q.gardenId}\n            ']),
                                '\n            ',
                                ('if',
                                 'q.organId != null and q.gardenId == null',
                                 ['\n                AND sg_t.organ_id = #{q.organId}\n            ']),
                                '\n            ',
                                ('if',
                                 'q.teacherId != null',
                                 ['\n'
                                  '                AND EXISTS (\n'
                                  '                    SELECT 1 FROM sys_teacher_user stu_t\n'
                                  '                    WHERE stu_t.user_id = tr.create_by AND stu_t.teacher_id = '
                                  '#{q.teacherId}\n'
                                  '                )\n'
                                  '            ']),
                                '\n            ',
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
                                '\n'
                                '            GROUP BY tr.create_by, tr.garden_id\n'
                                '        ) tysg_stat ON tysg_stat.user_id = stu.user_id AND tysg_stat.garden_id = '
                                'sgt.garden_id\n'
                                '        LEFT JOIN (\n'
                                '            SELECT\n'
                                '                jrdp.create_by AS user_id,\n'
                                '                jr.garden_id,\n'
                                '                COUNT(DISTINCT jrdp.record_detail_page_id) AS jnc_page_count,\n'
                                '                SUM((CASE WHEN jrdp.text_ai_status = 2 THEN 1 ELSE 0 END) + (CASE '
                                'WHEN jrdp.observation_analysis_ai_status = 2 THEN 1 ELSE 0 END) + (CASE WHEN '
                                'jrdp.teacher_comment_ai_status = 2 THEN 1 ELSE 0 END)) AS ai_count\n'
                                '            FROM jnc_record_detail_page jrdp\n'
                                '            INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = '
                                'jrdp.record_detail_id AND jrd.del_flag = 0\n'
                                '            INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag '
                                '= 0\n'
                                '            INNER JOIN sys_garden sg_j ON sg_j.garden_id = jr.garden_id AND '
                                'sg_j.del_flag = 0\n'
                                '            WHERE jrdp.del_flag = 0\n'
                                '            ',
                                ('if',
                                 'q.gardenId != null',
                                 ['\n                AND jr.garden_id = #{q.gardenId}\n            ']),
                                '\n            ',
                                ('if',
                                 'q.organId != null and q.gardenId == null',
                                 ['\n                AND sg_j.organ_id = #{q.organId}\n            ']),
                                '\n            ',
                                ('if',
                                 'q.teacherId != null',
                                 ['\n'
                                  '                AND EXISTS (\n'
                                  '                    SELECT 1 FROM sys_teacher_user stu_j\n'
                                  '                    WHERE stu_j.user_id = jrdp.create_by AND stu_j.teacher_id = '
                                  '#{q.teacherId}\n'
                                  '                )\n'
                                  '            ']),
                                '\n            ',
                                ('if',
                                 "q.startDate != null and q.startDate != ''",
                                 ['\n'
                                  "                AND jrdp.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                                  '            ']),
                                '\n            ',
                                ('if',
                                 "q.endDate != null and q.endDate != ''",
                                 ['\n'
                                  "                AND jrdp.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                                  '            ']),
                                '\n'
                                '            GROUP BY jrdp.create_by, jr.garden_id\n'
                                '        ) jnc_stat ON jnc_stat.user_id = stu.user_id AND jnc_stat.garden_id = '
                                'sgt.garden_id\n'
                                '        LEFT JOIN (\n'
                                '            SELECT\n'
                                '                grd.create_by AS user_id,\n'
                                '                gr.garden_id,\n'
                                '                COUNT(DISTINCT grd.record_detail_id) AS gcjl_count,\n'
                                '                SUM((CASE WHEN grd.text_ai_status = 2 THEN 1 ELSE 0 END) + (CASE WHEN '
                                'grd.teacher_support_strategy_ai_status = 2 THEN 1 ELSE 0 END) + (CASE WHEN '
                                'grd.parent_support_strategy_ai_status = 2 THEN 1 ELSE 0 END)) AS ai_count\n'
                                '            FROM gcjl_record_detail grd\n'
                                '            INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag '
                                '= 0\n'
                                '            INNER JOIN sys_garden sg_g ON sg_g.garden_id = gr.garden_id AND '
                                'sg_g.del_flag = 0\n'
                                '            WHERE grd.del_flag = 0\n'
                                '            ',
                                ('if',
                                 'q.gardenId != null',
                                 ['\n                AND gr.garden_id = #{q.gardenId}\n            ']),
                                '\n            ',
                                ('if',
                                 'q.organId != null and q.gardenId == null',
                                 ['\n                AND sg_g.organ_id = #{q.organId}\n            ']),
                                '\n            ',
                                ('if',
                                 'q.teacherId != null',
                                 ['\n'
                                  '                AND EXISTS (\n'
                                  '                    SELECT 1 FROM sys_teacher_user stu_g\n'
                                  '                    WHERE stu_g.user_id = grd.create_by AND stu_g.teacher_id = '
                                  '#{q.teacherId}\n'
                                  '                )\n'
                                  '            ']),
                                '\n            ',
                                ('if',
                                 "q.startDate != null and q.startDate != ''",
                                 ['\n'
                                  "                AND grd.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n"
                                  '            ']),
                                '\n            ',
                                ('if',
                                 "q.endDate != null and q.endDate != ''",
                                 ['\n'
                                  "                AND grd.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n"
                                  '            ']),
                                '\n'
                                '            GROUP BY grd.create_by, gr.garden_id\n'
                                '        ) gcjl_stat ON gcjl_stat.user_id = stu.user_id AND gcjl_stat.garden_id = '
                                'sgt.garden_id\n'
                                '        LEFT JOIN (\n'
                                '            SELECT\n'
                                '                ctct.teacher_id,\n'
                                '                sc_t.garden_id,\n'
                                "                GROUP_CONCAT(DISTINCT COALESCE(NULLIF(TRIM(sct.class_name), ''), "
                                "CONCAT('班级#', sc_t.class_id)) ORDER BY ctct.director DESC, sc_t.class_id ASC "
                                "SEPARATOR '、') AS class_names\n"
                                '            FROM sys_teacher_class_time ctct\n'
                                '            INNER JOIN sys_class sc_t ON sc_t.class_id = ctct.class_id AND '
                                'sc_t.del_flag = 0\n'
                                '            LEFT JOIN sys_class_time sct ON sct.class_id = sc_t.class_id AND '
                                "sct.class_name IS NOT NULL AND TRIM(sct.class_name) != ''\n"
                                '            WHERE 1=1\n'
                                '            ',
                                ('if',
                                 'q.gardenId != null',
                                 ['\n                AND sc_t.garden_id = #{q.gardenId}\n            ']),
                                '\n'
                                '            GROUP BY ctct.teacher_id, sc_t.garden_id\n'
                                '        ) cls_stat ON cls_stat.teacher_id = sgt.teacher_id AND cls_stat.garden_id = '
                                'sgt.garden_id\n'
                                '        WHERE sgt.teacher_status = 0\n'
                                '        ',
                                ('if',
                                 'q.gardenId != null',
                                 ['\n            AND sgt.garden_id = #{q.gardenId}\n        ']),
                                '\n        ',
                                ('if',
                                 'q.organId != null and q.gardenId == null',
                                 ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                                '\n        ',
                                ('if',
                                 "q.teacherName != null and q.teacherName != ''",
                                 ['\n'
                                  "            AND (su.nick_name LIKE CONCAT('%', #{q.teacherName}, '%') OR "
                                  "su.user_name LIKE CONCAT('%', #{q.teacherName}, '%'))\n"
                                  '        ']),
                                '\n        ',
                                ('if',
                                 'q.teacherId != null',
                                 ['\n            AND sgt.teacher_id = #{q.teacherId}\n        ']),
                                '\n        ORDER BY totalOps DESC, loginCount DESC, sgt.teacher_id ASC\n    '],
 'selectTeacherTimeline': ['\n'
                           '        SELECT * FROM (\n'
                           '            SELECT\n'
                           "                DATE_FORMAT(sl.login_time, '%m-%d %H:%i:%s') AS actionTime,\n"
                           '                0 AS appCode,\n'
                           "                '系统登录' AS moduleName,\n"
                           "                'LOGIN' AS actionType,\n"
                           "                '登录系统' AS title,\n"
                           "                CONCAT('教师端 Web 登录成功，客户端 IP: ', COALESCE(sl.ipaddr, '-')) AS detail,\n"
                           '                sl.login_time AS sortTime\n'
                           '            FROM sys_logininfor sl\n'
                           '            INNER JOIN sys_user su ON (su.user_name = sl.user_name OR su.user_phone = '
                           'sl.user_name) AND su.del_flag = 0\n'
                           '            INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                           '            WHERE stu.teacher_id = #{teacherId}\n'
                           "              AND sl.status = '0'\n"
                           "              AND sl.login_time >= CONCAT(#{startDate}, ' 00:00:00')\n"
                           "              AND sl.login_time <= CONCAT(#{endDate}, ' 23:59:59')\n"
                           '\n'
                           '            UNION ALL\n'
                           '\n'
                           '            SELECT\n'
                           "                DATE_FORMAT(grd.create_time, '%m-%d %H:%i:%s') AS actionTime,\n"
                           '                10010 AS appCode,\n'
                           "                '观察记录' AS moduleName,\n"
                           "                'CREATE' AS actionType,\n"
                           "                '发布幼儿观察记录' AS title,\n"
                           "                CONCAT('完成观察随笔与行为分析记录，字数 ', CHAR_LENGTH(COALESCE(grd.edit_data, ''))) AS "
                           'detail,\n'
                           '                grd.create_time AS sortTime\n'
                           '            FROM gcjl_record_detail grd\n'
                           '            INNER JOIN sys_teacher_user stu_g ON stu_g.user_id = grd.create_by\n'
                           '            WHERE grd.del_flag = 0\n'
                           '              AND stu_g.teacher_id = #{teacherId}\n'
                           "              AND grd.create_time >= CONCAT(#{startDate}, ' 00:00:00')\n"
                           "              AND grd.create_time <= CONCAT(#{endDate}, ' 23:59:59')\n"
                           '\n'
                           '            UNION ALL\n'
                           '\n'
                           '            SELECT\n'
                           "                DATE_FORMAT(tr.create_time, '%m-%d %H:%i:%s') AS actionTime,\n"
                           '                10012 AS appCode,\n'
                           "                '童影拾光' AS moduleName,\n"
                           "                'UPLOAD' AS actionType,\n"
                           "                '发布童影拾光动态' AS title,\n"
                           "                CONCAT('发布了班级童影拾光记录') AS detail,\n"
                           '                tr.create_time AS sortTime\n'
                           '            FROM tysg_record tr\n'
                           '            INNER JOIN sys_teacher_user stu_t ON stu_t.user_id = tr.create_by\n'
                           '            WHERE tr.del_flag = 0\n'
                           '              AND stu_t.teacher_id = #{teacherId}\n'
                           "              AND tr.create_time >= CONCAT(#{startDate}, ' 00:00:00')\n"
                           "              AND tr.create_time <= CONCAT(#{endDate}, ' 23:59:59')\n"
                           '\n'
                           '            UNION ALL\n'
                           '\n'
                           '            SELECT\n'
                           "                DATE_FORMAT(jrdp.create_time, '%m-%d %H:%i:%s') AS actionTime,\n"
                           '                10003 AS appCode,\n'
                           "                '成长档案' AS moduleName,\n"
                           "                'EDIT' AS actionType,\n"
                           "                '排版成长纪念册页面' AS title,\n"
                           "                '完成了成长纪念册页面排版与设计' AS detail,\n"
                           '                jrdp.create_time AS sortTime\n'
                           '            FROM jnc_record_detail_page jrdp\n'
                           '            INNER JOIN sys_teacher_user stu_j ON stu_j.user_id = jrdp.create_by\n'
                           '            WHERE jrdp.del_flag = 0\n'
                           '              AND stu_j.teacher_id = #{teacherId}\n'
                           "              AND jrdp.create_time >= CONCAT(#{startDate}, ' 00:00:00')\n"
                           "              AND jrdp.create_time <= CONCAT(#{endDate}, ' 23:59:59')\n"
                           '\n'
                           '            UNION ALL\n'
                           '\n'
                           '            SELECT\n'
                           "                DATE_FORMAT(ubl.create_time, '%m-%d %H:%i:%s') AS actionTime,\n"
                           '                10005 AS appCode,\n'
                           "                '智慧教学' AS moduleName,\n"
                           "                'VIEW' AS actionType,\n"
                           "                '参与课程互动' AS title,\n"
                           "                CONCAT('访问并使用了课程活动：', COALESCE(ubl.biz_name, '互动教学资源')) AS detail,\n"
                           '                ubl.create_time AS sortTime\n'
                           '            FROM sys_user_behavior_log ubl\n'
                           '            INNER JOIN sys_teacher_user stu ON stu.user_id = ubl.user_id\n'
                           '            WHERE stu.teacher_id = #{teacherId}\n'
                           '              AND ubl.app_code = 10005\n'
                           '              AND ubl.behavior_date >= #{startDate}\n'
                           '              AND ubl.behavior_date <= #{endDate}\n'
                           '        ) t\n'
                           '        WHERE 1=1\n'
                           '        ',
                           ('if',
                            'organId != null or gardenId != null',
                            ['\n'
                             '            AND EXISTS (\n'
                             '                SELECT 1 FROM sys_garden_teacher sgt_s\n'
                             '                INNER JOIN sys_garden sg_s ON sg_s.garden_id = sgt_s.garden_id AND '
                             'sg_s.del_flag = 0\n'
                             '                WHERE sgt_s.teacher_id = #{teacherId}\n'
                             '                  AND sgt_s.teacher_status = 0\n'
                             '                ',
                             ('if',
                              'organId != null',
                              ['\n                    AND sg_s.organ_id = #{organId}\n                ']),
                             '\n                ',
                             ('if',
                              'gardenId != null',
                              ['\n                    AND sg_s.garden_id = #{gardenId}\n                ']),
                             '\n            )\n        ']),
                           '\n        ORDER BY sortTime DESC\n        LIMIT 200\n    '],
 'selectTysgClassStats': ['\n'
                          '        SELECT\n'
                          '            tr.class_id AS classId,\n'
                          "            CONVERT(COALESCE(NULLIF(TRIM(MAX(sct.class_name)), ''), CONCAT('班级#', "
                          'tr.class_id)) USING utf8) AS className,\n'
                          '            DATE_FORMAT(tr.create_time, #{dateFormat}) AS statPeriod,\n'
                          '            COUNT(DISTINCT tr.record_id) AS recordCount,\n'
                          '            COUNT(DISTINCT CASE WHEN COALESCE(tr.share_type, 1) = 1 THEN tr.record_id END) '
                          'AS gardenShareCount,\n'
                          '            COUNT(DISTINCT CASE WHEN tr.share_type = 2 THEN tr.record_id END) AS '
                          'homeShareCount,\n'
                          '            COUNT(DISTINCT trm.record_media_id) AS totalMediaCount,\n'
                          '            COUNT(DISTINCT CASE WHEN trm.record_media_id IS NOT NULL AND (\n'
                          '                ',
                          ('include', 'isVideoMediaUrl', {}),
                          '\n'
                          '            ) THEN trm.record_media_id END) AS videoCount,\n'
                          '            COUNT(DISTINCT CASE WHEN trm.record_media_id IS NOT NULL AND NOT (\n'
                          '                ',
                          ('include', 'isVideoMediaUrl', {}),
                          '\n'
                          '            ) THEN trm.record_media_id END) AS photoCount\n'
                          '        FROM tysg_record tr\n'
                          '        INNER JOIN sys_garden sg ON sg.garden_id = tr.garden_id AND sg.del_flag = 0\n'
                          '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                          'so.organ_id != 1\n'
                          '        LEFT JOIN tysg_record_media trm ON trm.record_id = tr.record_id AND trm.del_flag = '
                          '0\n'
                          '        LEFT JOIN (\n'
                          '            SELECT class_id, MAX(class_name) AS class_name\n'
                          '            FROM sys_class_time\n'
                          "            WHERE class_name IS NOT NULL AND TRIM(class_name) != ''\n"
                          '            GROUP BY class_id\n'
                          '        ) sct ON sct.class_id = tr.class_id\n'
                          '        WHERE tr.del_flag = 0\n'
                          '        ',
                          ('if', 'q.organId != null', ['\n            AND sg.organ_id = #{q.organId}\n        ']),
                          '\n        ',
                          ('if', 'q.gardenId != null', ['\n            AND tr.garden_id = #{q.gardenId}\n        ']),
                          '\n        ',
                          ('if', 'q.classId != null', ['\n            AND tr.class_id = #{q.classId}\n        ']),
                          '\n        ',
                          ('if',
                           "q.startDate != null and q.startDate != ''",
                           ["\n            AND tr.create_time >= CONCAT(#{q.startDate}, ' 00:00:00')\n        "]),
                          '\n        ',
                          ('if',
                           "q.endDate != null and q.endDate != ''",
                           ["\n            AND tr.create_time <= CONCAT(#{q.endDate}, ' 23:59:59')\n        "]),
                          '\n'
                          '        GROUP BY tr.class_id, DATE_FORMAT(tr.create_time, #{dateFormat})\n'
                          '        ORDER BY statPeriod DESC, tr.class_id\n'
                          '    '],
 'selectTysgCoverageBySemester': ['\n'
                                  '        SELECT\n'
                                  '            rec.school_year_id AS schoolYearId,\n'
                                  '            rec.semester_type AS semesterType,\n'
                                  '            COUNT(DISTINCT rec.record_id) AS recordCount,\n'
                                  '            COUNT(DISTINCT rec.garden_id) AS gardenCount,\n'
                                  '            COUNT(DISTINCT rec.class_id) AS classCount,\n'
                                  '            COUNT(DISTINCT CASE WHEN rec.share_type = 1 THEN rec.record_id END) AS '
                                  'inGardenCount,\n'
                                  '            COUNT(DISTINCT CASE WHEN rec.share_type = 2 THEN rec.record_id END) AS '
                                  'homeCount,\n'
                                  '            COUNT(DISTINCT rec.create_by) AS teacherCount,\n'
                                  '            COUNT(m.record_media_id) AS mediaCount,\n'
                                  '            SUM(CASE WHEN ',
                                  ('include', 'tysgVideoUrlCondition', {}),
                                  ' THEN 1 ELSE 0 END) AS videoCount,\n'
                                  "            DATE_FORMAT(MAX(rec.create_time), '%Y-%m-%d') AS lastRecordDate\n"
                                  '        FROM tysg_record rec\n'
                                  '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = '
                                  '0\n'
                                  '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 '
                                  'AND so.organ_id != 1\n'
                                  '        LEFT JOIN tysg_record_media m ON m.record_id = rec.record_id AND m.del_flag '
                                  '= 0\n'
                                  '        WHERE rec.del_flag = 0\n'
                                  '        ',
                                  ('include', 'moduleCoverageFilter', {}),
                                  '\n'
                                  '        GROUP BY rec.school_year_id, rec.semester_type\n'
                                  '        ORDER BY schoolYearId DESC, semesterType ASC\n'
                                  '        LIMIT 200\n'
                                  '    '],
 'selectTysgCoverageTotal': ['\n'
                             '        SELECT\n'
                             '            COUNT(DISTINCT rec.record_id) AS recordCount,\n'
                             '            COUNT(DISTINCT rec.garden_id) AS gardenCount,\n'
                             '            COUNT(DISTINCT rec.class_id) AS classCount,\n'
                             "            DATE_FORMAT(MAX(rec.create_time), '%Y-%m-%d') AS lastRecordDate\n"
                             '        FROM tysg_record rec\n'
                             '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                             '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                             'so.organ_id != 1\n'
                             '        WHERE rec.del_flag = 0\n'
                             '        ',
                             ('include', 'moduleCoverageFilter', {}),
                             '\n    '],
 'selectTysgCoveredGardenClasses': ['\n'
                                    '        SELECT rec.class_id AS classId,\n'
                                    "               CONVERT(COALESCE(NULLIF(TRIM(MAX(sct.class_name)), ''), "
                                    "CONCAT('班级', rec.class_id)) USING utf8) AS className,\n"
                                    '               COUNT(DISTINCT rec.record_id) AS recordCount,\n'
                                    '               ',
                                    ('include', 'rosterStudentCount', {'studentAlias': 'ms'}),
                                    ' AS studentCount,\n'
                                    "               DATE_FORMAT(MAX(rec.create_time), '%Y-%m-%d') AS lastRecordDate\n"
                                    '        FROM tysg_record rec\n'
                                    '        INNER JOIN sys_class sc ON sc.class_id = rec.class_id AND sc.del_flag = '
                                    '0\n'
                                    '        LEFT JOIN (\n'
                                    '            SELECT class_id, MAX(class_name) AS class_name\n'
                                    '            FROM sys_class_time\n'
                                    "            WHERE class_name IS NOT NULL AND TRIM(class_name) != ''\n"
                                    '            GROUP BY class_id\n'
                                    '        ) sct ON sct.class_id = rec.class_id\n'
                                    '        LEFT JOIN tysg_record_media m ON m.record_id = rec.record_id AND '
                                    'm.del_flag = 0\n'
                                    '        LEFT JOIN tysg_record_media_student ms\n'
                                    '            ON ms.record_media_id = m.record_media_id AND ms.record_id = '
                                    'rec.record_id\n'
                                    '        ',
                                    ('include',
                                     'rosterStudentJoin',
                                     {'classAlias': 'rec.class_id', 'studentAlias': 'ms'}),
                                    '\n'
                                    '        LEFT JOIN sys_student ss ON ss.student_id = ms.student_id AND ss.del_flag '
                                    '= 0\n'
                                    '        WHERE rec.del_flag = 0\n'
                                    '          AND rec.garden_id = #{gardenId}\n'
                                    '          AND rec.class_id IS NOT NULL\n'
                                    '        ',
                                    ('if',
                                     'schoolYearId != null',
                                     ['\n            AND rec.school_year_id = #{schoolYearId}\n        ']),
                                    '\n        ',
                                    ('if',
                                     'semesterType != null',
                                     ['\n            AND rec.semester_type = #{semesterType}\n        ']),
                                    '\n'
                                    '        GROUP BY rec.class_id\n'
                                    '        ORDER BY recordCount DESC, lastRecordDate DESC, rec.class_id ASC\n'
                                    '        LIMIT 200\n'
                                    '    '],
 'selectTysgCoveredGardenPage': ['\n'
                                 '        SELECT rec.garden_id AS gardenId,\n'
                                 '               CONVERT(MAX(sg.garden_name) USING utf8) AS gardenName,\n'
                                 '               MAX(so.organ_id) AS organId,\n'
                                 '               CONVERT(MAX(so.organ_name) USING utf8) AS organName,\n'
                                 "               CONVERT(MAX(COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name)) "
                                 'USING utf8) AS cityName,\n'
                                 '               CONVERT(MAX(so.salesperson) USING utf8) AS salesperson,\n'
                                 '               COUNT(DISTINCT rec.record_id) AS recordCount,\n'
                                 '               COUNT(DISTINCT rec.class_id) AS classCount,\n'
                                 '               ',
                                 ('if',
                                  "sortBy == 'studentCount'",
                                  ['\n                   ',
                                   ('include', 'rosterStudentCount', {'studentAlias': 'ms'}),
                                   ' AS studentCount,\n               ']),
                                 '\n'
                                 "               DATE_FORMAT(MAX(rec.create_time), '%Y-%m-%d') AS lastRecordDate\n"
                                 '        FROM tysg_record rec\n'
                                 '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = '
                                 '0\n'
                                 '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                                 'so.organ_id != 1\n'
                                 '        ',
                                 ('if',
                                  "sortBy == 'studentCount'",
                                  ['\n'
                                   '            LEFT JOIN tysg_record_media m ON m.record_id = rec.record_id AND '
                                   'm.del_flag = 0\n'
                                   '            LEFT JOIN tysg_record_media_student ms\n'
                                   '                ON ms.record_media_id = m.record_media_id AND ms.record_id = '
                                   'rec.record_id\n'
                                   '            LEFT JOIN sys_student ss ON ss.student_id = ms.student_id AND '
                                   'ss.del_flag = 0\n'
                                   '            ',
                                   ('include',
                                    'rosterStudentJoin',
                                    {'classAlias': 'rec.class_id', 'studentAlias': 'ms'}),
                                   '\n        ']),
                                 '\n        WHERE rec.del_flag = 0\n        ',
                                 ('if',
                                  'schoolYearId != null',
                                  ['\n            AND rec.school_year_id = #{schoolYearId}\n        ']),
                                 '\n        ',
                                 ('if',
                                  'semesterType != null',
                                  ['\n            AND rec.semester_type = #{semesterType}\n        ']),
                                 '\n        ',
                                 ('include', 'moduleCoverageFilter', {}),
                                 '\n        ',
                                 ('include', 'coveredGardenKeywordFilter', {}),
                                 '\n        GROUP BY rec.garden_id\n        ',
                                 ('choose',
                                  [('when',
                                    "sortBy == 'classCount'",
                                    ['\n                ORDER BY classCount ',
                                     ('if', "sortDir == 'ASC'", ['ASC']),
                                     ('if', "sortDir != 'ASC'", ['DESC']),
                                     ', recordCount DESC, rec.garden_id ASC\n            ']),
                                   ('when',
                                    "sortBy == 'studentCount'",
                                    ['\n                ORDER BY studentCount ',
                                     ('if', "sortDir == 'ASC'", ['ASC']),
                                     ('if', "sortDir != 'ASC'", ['DESC']),
                                     ', recordCount DESC, rec.garden_id ASC\n            ']),
                                   ('when',
                                    "sortBy == 'lastRecordDate'",
                                    ['\n                ORDER BY lastRecordDate ',
                                     ('if', "sortDir == 'ASC'", ['ASC']),
                                     ('if', "sortDir != 'ASC'", ['DESC']),
                                     ', recordCount DESC, rec.garden_id ASC\n            ']),
                                   ('otherwise',
                                    None,
                                    ['\n                ORDER BY recordCount ',
                                     ('if', "sortDir == 'ASC'", ['ASC']),
                                     ('if', "sortDir != 'ASC'", ['DESC']),
                                     ', lastRecordDate DESC, rec.garden_id ASC\n            '])]),
                                 '\n        LIMIT #{offset}, #{limit}\n    '],
 'selectTysgGardenSemesters': ['\n'
                               '        SELECT\n'
                               '            rec.school_year_id AS schoolYearId,\n'
                               '            rec.semester_type AS semesterType,\n'
                               '            rec.garden_id AS gardenId\n'
                               '        FROM tysg_record rec\n'
                               '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                               '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                               'so.organ_id != 1\n'
                               '        WHERE rec.del_flag = 0 AND rec.garden_id IS NOT NULL\n'
                               '        ',
                               ('include', 'moduleCoverageFilter', {}),
                               '\n'
                               '        GROUP BY rec.school_year_id, rec.semester_type, rec.garden_id\n'
                               '        LIMIT 20000\n'
                               '    '],
 'selectTysgGardenStudentCounts': ['\n        SELECT rec.garden_id AS gardenId,\n               ',
                                   ('include', 'rosterStudentCount', {'studentAlias': 'ms'}),
                                   ' AS studentCount\n'
                                   '        FROM tysg_record rec\n'
                                   '        INNER JOIN tysg_record_media m ON m.record_id = rec.record_id AND '
                                   'm.del_flag = 0\n'
                                   '        INNER JOIN tysg_record_media_student ms\n'
                                   '            ON ms.record_media_id = m.record_media_id AND ms.record_id = '
                                   'rec.record_id\n'
                                   '        ',
                                   ('include',
                                    'rosterStudentJoin',
                                    {'classAlias': 'rec.class_id', 'studentAlias': 'ms'}),
                                   '\n'
                                   '        INNER JOIN sys_student ss ON ss.student_id = ms.student_id AND ss.del_flag '
                                   '= 0\n'
                                   '        WHERE rec.del_flag = 0\n'
                                   '          AND ms.student_id IS NOT NULL\n'
                                   '          AND rec.garden_id IN\n'
                                   '        ',
                                   ('foreach',
                                    {'close': ')',
                                     'collection': 'gardenIds',
                                     'index': None,
                                     'item': 'gid',
                                     'open': '(',
                                     'separator': ','},
                                    ['\n            #{gid}\n        ']),
                                   '\n        ',
                                   ('if',
                                    'schoolYearId != null',
                                    ['\n            AND rec.school_year_id = #{schoolYearId}\n        ']),
                                   '\n        ',
                                   ('if',
                                    'semesterType != null',
                                    ['\n            AND rec.semester_type = #{semesterType}\n        ']),
                                   '\n        GROUP BY rec.garden_id\n    '],
 'selectTysgStudentBySemester': ['\n'
                                 '        SELECT\n'
                                 '            rec.school_year_id AS schoolYearId,\n'
                                 '            rec.semester_type AS semesterType,\n'
                                 '            ',
                                 ('include', 'rosterStudentCount', {'studentAlias': 'ms'}),
                                 ' AS studentCount\n'
                                 '        FROM tysg_record rec\n'
                                 '        INNER JOIN tysg_record_media m ON m.record_id = rec.record_id AND m.del_flag '
                                 '= 0\n'
                                 '        INNER JOIN tysg_record_media_student ms\n'
                                 '            ON ms.record_media_id = m.record_media_id AND ms.record_id = '
                                 'rec.record_id\n'
                                 '        ',
                                 ('include', 'rosterStudentJoin', {'classAlias': 'rec.class_id', 'studentAlias': 'ms'}),
                                 '\n'
                                 '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = '
                                 '0\n'
                                 '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                                 'so.organ_id != 1\n'
                                 '        WHERE rec.del_flag = 0 AND ms.student_id IS NOT NULL\n'
                                 '        ',
                                 ('include', 'moduleCoverageFilter', {}),
                                 '\n        GROUP BY rec.school_year_id, rec.semester_type\n    '],
 'selectTysgStudentTotal': ['\n        SELECT\n            ',
                            ('include', 'rosterStudentCount', {'studentAlias': 'ms'}),
                            ' AS studentCount\n'
                            '        FROM tysg_record rec\n'
                            '        INNER JOIN tysg_record_media m ON m.record_id = rec.record_id AND m.del_flag = 0\n'
                            '        INNER JOIN tysg_record_media_student ms\n'
                            '            ON ms.record_media_id = m.record_media_id AND ms.record_id = rec.record_id\n'
                            '        ',
                            ('include', 'rosterStudentJoin', {'classAlias': 'rec.class_id', 'studentAlias': 'ms'}),
                            '\n'
                            '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                            '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                            'so.organ_id != 1\n'
                            '        WHERE rec.del_flag = 0 AND ms.student_id IS NOT NULL\n'
                            '        ',
                            ('include', 'moduleCoverageFilter', {}),
                            '\n    '],
 'selectTysgWeeklyBySemester': ['\n'
                                '        SELECT\n'
                                '            rec.school_year_id AS schoolYearId,\n'
                                '            rec.semester_type AS semesterType,\n'
                                '            FLOOR(DATEDIFF(rec.create_time, STR_TO_DATE(CONCAT(\n'
                                '                CAST(rec.school_year_id + CASE WHEN rec.semester_type = 2 THEN 2023 '
                                'ELSE 2022 END AS CHAR),\n'
                                "                CASE WHEN rec.semester_type = 2 THEN '-02-01' ELSE '-09-01' END), "
                                "'%Y-%m-%d')) / 7) AS weekIndex,\n"
                                '            COUNT(DISTINCT rec.record_id) AS recordCount\n'
                                '        FROM tysg_record rec\n'
                                '        INNER JOIN sys_garden sg ON sg.garden_id = rec.garden_id AND sg.del_flag = 0\n'
                                '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                                'so.organ_id != 1\n'
                                '        WHERE rec.del_flag = 0\n'
                                '          AND rec.school_year_id IS NOT NULL\n'
                                '          AND rec.semester_type IN (1, 2)\n'
                                '        ',
                                ('include', 'moduleCoverageFilter', {}),
                                '\n'
                                '        GROUP BY rec.school_year_id, rec.semester_type, weekIndex\n'
                                '        ORDER BY schoolYearId DESC, semesterType ASC, weekIndex ASC\n'
                                '        LIMIT 4000\n'
                                '    '],
 'selectZhjxActivityTopStats': ['\n'
                                '        SELECT\n'
                                '            agg.activityId,\n'
                                "            CONVERT(COALESCE(NULLIF(TRIM(agg.rawBizName), ''), a.name, "
                                "ka.activity_name, CONCAT('活动#', ABS(agg.activityId))) USING utf8) AS activityName,\n"
                                '            CONVERT(COALESCE(c.name, kt.name) USING utf8) AS courseName,\n'
                                '            CONVERT(COALESCE(t.name, ktt.name) USING utf8) AS themeName,\n'
                                '            agg.bizType,\n'
                                '            agg.extraJson,\n'
                                '            agg.statPeriod,\n'
                                '            agg.clickCount,\n'
                                '            agg.activeUsers,\n'
                                '            agg.gardenCount,\n'
                                '            agg.durationSeconds,\n'
                                '            agg.lastUseTime\n'
                                '        FROM (\n'
                                '            SELECT\n'
                                '                CASE WHEN l.extra_json LIKE \'%"source":"KC%\' THEN -l.biz_id ELSE '
                                'l.biz_id END AS activityId,\n'
                                '                CASE WHEN l.extra_json LIKE \'%"source":"KC%\' THEN 1 ELSE 0 END AS '
                                'isKc,\n'
                                '                MAX(l.biz_name) AS rawBizName,\n'
                                '                l.biz_type AS bizType,\n'
                                '                MAX(l.extra_json) AS extraJson,\n'
                                '                DATE_FORMAT(l.behavior_date, #{dateFormat}) AS statPeriod,\n'
                                '                COUNT(*) AS clickCount,\n'
                                '                COUNT(DISTINCT l.user_id) AS activeUsers,\n'
                                '                COUNT(DISTINCT CASE WHEN l.garden_id IS NOT NULL AND l.garden_id > 0 '
                                'THEN l.garden_id END) AS gardenCount,\n'
                                '                COALESCE(SUM(l.duration_seconds), 0) AS durationSeconds,\n'
                                "                DATE_FORMAT(MAX(l.create_time), '%Y-%m-%d %H:%i:%s') AS lastUseTime\n"
                                '            FROM sys_user_behavior_log l\n'
                                '            ',
                                ('if',
                                 "(q.salesperson != null and q.salesperson != '') or (q.cityName != null and "
                                 "q.cityName != '') or (q.organName != null and q.organName != '') or (q.gardenName != "
                                 "null and q.gardenName != '')",
                                 ['\n'
                                  '                LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag '
                                  '= 0\n'
                                  '                LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND '
                                  'sg.del_flag = 0\n'
                                  '            ']),
                                '\n'
                                '            WHERE l.app_code = 10005\n'
                                "              AND l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW')\n"
                                '              AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                                '            ',
                                ('if',
                                 'q.organId != null',
                                 ['\n                AND l.organ_id = #{q.organId}\n            ']),
                                '\n            ',
                                ('if',
                                 'q.gardenId != null',
                                 ['\n                AND l.garden_id = #{q.gardenId}\n            ']),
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
                                ('include', 'organNameGardenNameFilter', {}),
                                '\n            ',
                                ('if',
                                 "q.startDate != null and q.startDate != ''",
                                 ['\n                AND l.behavior_date >= #{q.startDate}\n            ']),
                                '\n            ',
                                ('if',
                                 "q.endDate != null and q.endDate != ''",
                                 ['\n                AND l.behavior_date <= #{q.endDate}\n            ']),
                                '\n'
                                '            GROUP BY CASE WHEN l.extra_json LIKE \'%"source":"KC%\' THEN -l.biz_id '
                                'ELSE l.biz_id END, l.biz_type, DATE_FORMAT(l.behavior_date, #{dateFormat}), CASE WHEN '
                                'l.extra_json LIKE \'%"source":"KC%\' THEN 1 ELSE 0 END\n'
                                '            ORDER BY clickCount DESC, statPeriod DESC\n'
                                '            ',
                                ('choose',
                                 [('when',
                                   'q.pageSize != null and q.pageSize > 0',
                                   ['\n                    ',
                                    ('bind', 'actLimit', 'q.pageSize > 200 ? 200 : q.pageSize'),
                                    '\n                    ',
                                    ('bind',
                                     'actOffset',
                                     '(q.pageNum != null and q.pageNum > 0 ? q.pageNum - 1 : 0) * actLimit'),
                                    '\n                    LIMIT #{actOffset}, #{actLimit}\n                ']),
                                  ('otherwise', None, ['\n                    LIMIT 50\n                '])]),
                                '\n'
                                '        ) agg\n'
                                '        LEFT JOIN edu_activity a ON a.del_flag = 0 AND a.id = agg.activityId AND '
                                'agg.isKc = 0\n'
                                '        LEFT JOIN edu_module m ON m.del_flag = 0 AND m.id = a.module_id\n'
                                '        LEFT JOIN edu_theme t ON t.del_flag = 0 AND t.id = m.theme_id\n'
                                '        LEFT JOIN edu_course c ON c.del_flag = 0 AND c.id = COALESCE(a.course_id, '
                                't.course_id)\n'
                                '        LEFT JOIN kc_activity ka ON ka.del_flag = 0 AND ka.activity_id = '
                                '-agg.activityId AND agg.isKc = 1\n'
                                '        LEFT JOIN (\n'
                                '            SELECT activity_id, MIN(theme_id) AS theme_id, MIN(textbook_id) AS '
                                'textbook_id\n'
                                '            FROM kc_textbook_activity\n'
                                '            WHERE del_flag = 0\n'
                                '            GROUP BY activity_id\n'
                                '        ) kta ON kta.activity_id = -agg.activityId AND agg.isKc = 1\n'
                                '        LEFT JOIN kc_textbook_theme ktt ON ktt.del_flag = 0 AND ktt.theme_id = '
                                'kta.theme_id\n'
                                '        LEFT JOIN kc_textbook kt ON kt.del_flag = 0 AND kt.textbook_id = '
                                'kta.textbook_id\n'
                                '        ORDER BY agg.clickCount DESC, agg.statPeriod DESC\n'
                                '    '],
 'selectZhjxContentTreeRows': ['\n'
                               '        SELECT\n'
                               '            CASE WHEN c.id IS NOT NULL THEN c.id WHEN kt.textbook_id IS NOT NULL THEN '
                               '-kt.textbook_id ELSE 0 END AS courseId,\n'
                               "            CONVERT(COALESCE(NULLIF(TRIM(c.name), ''), NULLIF(TRIM(kt.name), ''), "
                               "'未归属课程') USING utf8) AS courseName,\n"
                               "            CASE WHEN kt.textbook_id IS NOT NULL THEN 'KC' ELSE 'STANDARD' END AS "
                               'sourceType,\n'
                               '            COALESCE(ktg.grade_code, a.grade_code, t.grade, -1) AS gradeCode,\n'
                               '            COALESCE(ktg.semester, 0) AS semester,\n'
                               '            COALESCE(t.id, ktt.theme_id, 0) AS themeId,\n'
                               "            CONVERT(COALESCE(NULLIF(TRIM(t.name), ''), NULLIF(TRIM(ktt.name), ''), "
                               "'未归属主题') USING utf8) AS themeName,\n"
                               '            CASE\n'
                               "                WHEN l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW') OR (l.biz_type "
                               "= 'ZHJX_DURATION' AND (l.extra_json IS NULL OR (l.extra_json NOT LIKE "
                               '\'%"targetBizType"%COURSE_VIEW%\' AND l.extra_json NOT LIKE '
                               '\'%"targetBizType"%THEME_VIEW%\')))\n'
                               '                THEN CASE WHEN l.extra_json LIKE \'%"source":"KC%\' THEN -l.biz_id '
                               'ELSE l.biz_id END\n'
                               '                ELSE 0\n'
                               '            END AS activityId,\n'
                               "            CONVERT(COALESCE(NULLIF(TRIM(a.name), ''), NULLIF(TRIM(ka.activity_name), "
                               "''), '') USING utf8) AS activityName,\n"
                               '            COUNT(DISTINCT CASE WHEN l.garden_id IS NOT NULL AND l.garden_id > 0 THEN '
                               'l.garden_id END) AS gardenCount,\n'
                               '            COUNT(DISTINCT l.user_id) AS teacherCount,\n'
                               "            SUM(CASE WHEN l.biz_type != 'ZHJX_DURATION' THEN 1 ELSE 0 END) AS "
                               'viewCount,\n'
                               "            SUM(CASE WHEN l.biz_type = 'COURSEWARE_VIEW' THEN 1 ELSE 0 END) AS "
                               'coursewareCount,\n'
                               '            SUM(CASE WHEN l.duration_seconds > 0 THEN 1 ELSE 0 END) AS '
                               'validDurationCount,\n'
                               '            COALESCE(SUM(l.duration_seconds), 0) AS durationSeconds\n'
                               '        FROM sys_user_behavior_log l\n'
                               '        ',
                               ('include', 'zhjxDetailCourseJoins', {}),
                               '\n        ',
                               ('include', 'zhjxDetailCommonWhere', {}),
                               '\n'
                               '        AND COALESCE(c.id, kt.textbook_id) IS NOT NULL\n'
                               '        GROUP BY\n'
                               '            CASE WHEN c.id IS NOT NULL THEN c.id WHEN kt.textbook_id IS NOT NULL THEN '
                               '-kt.textbook_id ELSE 0 END,\n'
                               "            COALESCE(NULLIF(TRIM(c.name), ''), NULLIF(TRIM(kt.name), ''), '未归属课程'),\n"
                               "            CASE WHEN kt.textbook_id IS NOT NULL THEN 'KC' ELSE 'STANDARD' END,\n"
                               '            COALESCE(ktg.grade_code, a.grade_code, t.grade, -1),\n'
                               '            COALESCE(ktg.semester, 0),\n'
                               '            COALESCE(t.id, ktt.theme_id, 0),\n'
                               "            COALESCE(NULLIF(TRIM(t.name), ''), NULLIF(TRIM(ktt.name), ''), '未归属主题'),\n"
                               '            CASE\n'
                               "                WHEN l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW') OR (l.biz_type "
                               "= 'ZHJX_DURATION' AND (l.extra_json IS NULL OR (l.extra_json NOT LIKE "
                               '\'%"targetBizType"%COURSE_VIEW%\' AND l.extra_json NOT LIKE '
                               '\'%"targetBizType"%THEME_VIEW%\')))\n'
                               '                THEN CASE WHEN l.extra_json LIKE \'%"source":"KC%\' THEN -l.biz_id '
                               'ELSE l.biz_id END\n'
                               '                ELSE 0\n'
                               '            END,\n'
                               "            COALESCE(NULLIF(TRIM(a.name), ''), NULLIF(TRIM(ka.activity_name), ''), "
                               "'')\n"
                               '        ORDER BY viewCount DESC, durationSeconds DESC\n'
                               '        LIMIT 800\n'
                               '    '],
 'selectZhjxCourseGardens': ['\n'
                             '        SELECT\n'
                             '            p.organId AS organId,\n'
                             "            CONVERT(COALESCE(NULLIF(TRIM(so.organ_name), ''), CONCAT('机构#', p.organId)) "
                             'USING utf8) AS organName,\n'
                             '            p.gardenId AS gardenId,\n'
                             "            CONVERT(COALESCE(NULLIF(TRIM(sg.garden_name), ''), CONCAT('园所#', "
                             'p.gardenId)) USING utf8) AS gardenName,\n'
                             "            CONVERT(COALESCE(NULLIF(TRIM(sg.city_name), ''), NULLIF(TRIM(so.city_name), "
                             "''), '未标注城市') USING utf8) AS cityName,\n"
                             "            CONVERT(COALESCE(NULLIF(TRIM(so.salesperson), ''), '未分配') USING utf8) AS "
                             'salesperson,\n'
                             '            p.activeTeachers AS activeTeachers,\n'
                             '            COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN c.id WHEN kt.textbook_id IS '
                             'NOT NULL THEN -kt.textbook_id END) AS courseCount,\n'
                             '            p.clickCount AS clickCount,\n'
                             '            p.coursewareCount AS coursewareCount,\n'
                             '            CASE WHEN p.clickCount > 0 THEN ROUND(p.coursewareCount * 100.0 / '
                             'p.clickCount, 1) ELSE 0.0 END AS conversionRate,\n'
                             '            CASE\n'
                             '                WHEN p.coursewareCount >= 5 AND (p.durationSeconds > 0 OR '
                             "p.coursewareCount >= 15) THEN '深度高频'\n"
                             '                WHEN p.clickCount >= 5 AND (p.coursewareCount = 0 OR p.coursewareCount * '
                             "100.0 / p.clickCount < 15) THEN '浅层浏览'\n"
                             "                ELSE '偶发尝试'\n"
                             '            END AS depthLabel,\n'
                             '            p.durationSeconds AS durationSeconds,\n'
                             "            DATE_FORMAT(p.lastUseTimeRaw, '%Y-%m-%d %H:%i:%s') AS lastUseTime\n"
                             '        FROM (\n'
                             '            SELECT\n'
                             '                COALESCE(l.organ_id, 0) AS organId,\n'
                             '                COALESCE(l.garden_id, 0) AS gardenId,\n'
                             '                COUNT(DISTINCT l.user_id) AS activeTeachers,\n'
                             "                SUM(CASE WHEN l.biz_type != 'ZHJX_DURATION' THEN 1 ELSE 0 END) AS "
                             'clickCount,\n'
                             "                SUM(CASE WHEN l.biz_type = 'COURSEWARE_VIEW' THEN 1 ELSE 0 END) AS "
                             'coursewareCount,\n'
                             '                COALESCE(SUM(l.duration_seconds), 0) AS durationSeconds,\n'
                             '                MAX(l.create_time) AS lastUseTimeRaw\n'
                             '            FROM sys_user_behavior_log l\n'
                             '            ',
                             ('include', 'zhjxDetailFilterJoins', {}),
                             '\n            ',
                             ('include', 'zhjxDetailCommonWhere', {}),
                             '\n'
                             '            AND (l.garden_id IS NOT NULL AND l.garden_id > 0)\n'
                             '            GROUP BY COALESCE(l.organ_id, 0), COALESCE(l.garden_id, 0)\n'
                             '            ',
                             ('if',
                              "q.depthLabel != null and q.depthLabel != ''",
                              ['\n                HAVING\n                ',
                               ('choose',
                                [('when',
                                  "q.depthLabel == '深度高频'",
                                  ['\n'
                                   '                        coursewareCount >= 5 AND (durationSeconds > 0 OR '
                                   'coursewareCount >= 15)\n'
                                   '                    ']),
                                 ('when',
                                  "q.depthLabel == '浅层浏览'",
                                  ['\n'
                                   '                        NOT (coursewareCount >= 5 AND (durationSeconds > 0 OR '
                                   'coursewareCount >= 15))\n'
                                   '                        AND clickCount >= 5 AND (coursewareCount = 0 OR '
                                   'coursewareCount * 100.0 / clickCount < 15)\n'
                                   '                    ']),
                                 ('otherwise',
                                  None,
                                  ['\n'
                                   '                        NOT (coursewareCount >= 5 AND (durationSeconds > 0 OR '
                                   'coursewareCount >= 15))\n'
                                   '                        AND NOT (clickCount >= 5 AND (coursewareCount = 0 OR '
                                   'coursewareCount * 100.0 / clickCount < 15))\n'
                                   '                    '])]),
                               '\n            ']),
                             '\n'
                             '            ORDER BY clickCount DESC, durationSeconds DESC, lastUseTimeRaw DESC\n'
                             '            LIMIT #{offset}, #{limit}\n'
                             '        ) p\n'
                             '        INNER JOIN sys_user_behavior_log l ON l.garden_id = p.gardenId AND (l.organ_id = '
                             'p.organId OR (p.organId = 0 AND l.organ_id IS NULL))\n'
                             '        ',
                             ('include', 'zhjxDetailCourseJoins', {}),
                             '\n        ',
                             ('include', 'zhjxDetailCommonWhere', {}),
                             '\n'
                             '        GROUP BY p.organId, so.organ_name, p.gardenId, sg.garden_name, sg.city_name, '
                             'so.city_name, so.salesperson, p.activeTeachers, p.clickCount, p.coursewareCount, '
                             'p.durationSeconds, p.lastUseTimeRaw\n'
                             '        ORDER BY p.clickCount DESC, p.durationSeconds DESC, p.lastUseTimeRaw DESC\n'
                             '    '],
 'selectZhjxCourseTeachers': ['\n'
                              '        SELECT\n'
                              '            p.userId AS userId,\n'
                              '            (SELECT MAX(stu.teacher_id) FROM sys_teacher_user stu WHERE stu.user_id = '
                              'p.userId) AS teacherId,\n'
                              "            CONVERT(COALESCE(NULLIF(TRIM(MAX(su.nick_name)), ''), MAX(su.user_name), "
                              "CONCAT('教师#', p.userId)) USING utf8) AS teacherName,\n"
                              '            p.organId AS organId,\n'
                              "            CONVERT(COALESCE(NULLIF(TRIM(MAX(so.organ_name)), ''), CONCAT('机构#', "
                              'p.organId)) USING utf8) AS organName,\n'
                              '            p.gardenId AS gardenId,\n'
                              "            CONVERT(COALESCE(NULLIF(TRIM(MAX(sg.garden_name)), ''), CONCAT('园所#', "
                              'p.gardenId)) USING utf8) AS gardenName,\n'
                              '            COUNT(DISTINCT CASE WHEN c.id IS NOT NULL THEN c.id WHEN kt.textbook_id IS '
                              'NOT NULL THEN -kt.textbook_id END) AS courseCount,\n'
                              '            p.clickCount AS clickCount,\n'
                              '            p.coursewareCount AS coursewareCount,\n'
                              '            p.activeDays AS activeDays,\n'
                              '            p.durationSeconds AS durationSeconds,\n'
                              '            CASE WHEN p.validDurationCount > 0 THEN ROUND(p.durationSeconds / '
                              'p.validDurationCount) ELSE 0 END AS avgDurationSeconds,\n'
                              "            DATE_FORMAT(p.firstUseTimeRaw, '%Y-%m-%d %H:%i:%s') AS firstUseTime,\n"
                              "            DATE_FORMAT(p.lastUseTimeRaw, '%Y-%m-%d %H:%i:%s') AS lastUseTime,\n"
                              "            CONVERT(COALESCE(NULLIF(TRIM(MAX(c.name)), ''), NULLIF(TRIM(MAX(kt.name)), "
                              "''), '') USING utf8) AS topCourseName,\n"
                              "            CONVERT(COALESCE(NULLIF(TRIM(MAX(a.name)), ''), "
                              "NULLIF(TRIM(MAX(ka.activity_name)), ''), NULLIF(TRIM(MAX(c.name)), ''), "
                              "NULLIF(TRIM(MAX(kt.name)), ''), MAX(l.biz_name), '') USING utf8) AS topActivityName\n"
                              '        FROM (\n'
                              '            SELECT\n'
                              '                l.user_id AS userId,\n'
                              '                COALESCE(MAX(l.organ_id), 0) AS organId,\n'
                              '                COALESCE(MAX(l.garden_id), 0) AS gardenId,\n'
                              "                SUM(CASE WHEN l.biz_type != 'ZHJX_DURATION' THEN 1 ELSE 0 END) AS "
                              'clickCount,\n'
                              "                SUM(CASE WHEN l.biz_type = 'COURSEWARE_VIEW' THEN 1 ELSE 0 END) AS "
                              'coursewareCount,\n'
                              '                COUNT(DISTINCT l.behavior_date) AS activeDays,\n'
                              '                SUM(CASE WHEN l.duration_seconds > 0 THEN 1 ELSE 0 END) AS '
                              'validDurationCount,\n'
                              '                COALESCE(SUM(l.duration_seconds), 0) AS durationSeconds,\n'
                              '                MIN(l.create_time) AS firstUseTimeRaw,\n'
                              '                MAX(l.create_time) AS lastUseTimeRaw\n'
                              '            FROM sys_user_behavior_log l\n'
                              '            ',
                              ('include', 'zhjxDetailFilterJoins', {}),
                              '\n            ',
                              ('include', 'zhjxDetailCommonWhere', {}),
                              '\n'
                              '            GROUP BY l.user_id\n'
                              '            ORDER BY clickCount DESC, durationSeconds DESC, lastUseTimeRaw DESC\n'
                              '            LIMIT #{offset}, #{limit}\n'
                              '        ) p\n'
                              '        INNER JOIN sys_user_behavior_log l ON l.user_id = p.userId\n'
                              '        ',
                              ('include', 'zhjxDetailCourseJoins', {}),
                              '\n        LEFT JOIN sys_user su ON su.user_id = p.userId AND su.del_flag = 0\n        ',
                              ('include', 'zhjxDetailCommonWhere', {}),
                              '\n'
                              '        GROUP BY p.userId, p.organId, p.gardenId, p.clickCount, p.coursewareCount, '
                              'p.activeDays, p.validDurationCount, p.durationSeconds, p.firstUseTimeRaw, '
                              'p.lastUseTimeRaw\n'
                              '        ORDER BY p.clickCount DESC, p.durationSeconds DESC, p.lastUseTimeRaw DESC\n'
                              '    '],
 'selectZhjxCourseTopStats': ['\n'
                              '        SELECT\n'
                              '            CASE WHEN c.id IS NOT NULL THEN c.id ELSE -kt.textbook_id END AS courseId,\n'
                              '            CONVERT(COALESCE(c.name, kt.name) USING utf8) AS courseName,\n'
                              "            SUM(CASE WHEN l.biz_type != 'ZHJX_DURATION' THEN 1 ELSE 0 END) AS "
                              'clickCount,\n'
                              '            COUNT(DISTINCT l.user_id) AS activeUsers,\n'
                              '            COUNT(DISTINCT CASE WHEN l.garden_id IS NOT NULL AND l.garden_id > 0 THEN '
                              'l.garden_id END) AS gardenCount,\n'
                              '            COALESCE(SUM(l.duration_seconds), 0) AS durationSeconds,\n'
                              "            DATE_FORMAT(MAX(l.create_time), '%Y-%m-%d %H:%i:%s') AS lastUseTime,\n"
                              "            SUM(CASE WHEN l.biz_type IN ('COURSE_VIEW', 'THEME_VIEW') THEN 1 ELSE 0 "
                              'END) AS courseViewCount,\n'
                              "            SUM(CASE WHEN l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW') THEN 1 "
                              'ELSE 0 END) AS activityClickCount\n'
                              '        FROM sys_user_behavior_log l\n'
                              '        ',
                              ('if',
                               "(q.salesperson != null and q.salesperson != '') or (q.cityName != null and q.cityName "
                               "!= '') or (q.organName != null and q.organName != '') or (q.gardenName != null and "
                               "q.gardenName != '')",
                               ['\n'
                                '            LEFT JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0\n'
                                '            LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id AND sg.del_flag = '
                                '0\n'
                                '        ']),
                              '\n'
                              '        LEFT JOIN edu_activity a ON a.del_flag = 0 AND a.id = l.biz_id AND l.biz_type '
                              "IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW') AND (l.extra_json IS NULL OR l.extra_json NOT "
                              'LIKE \'%"source":"KC%\')\n'
                              '        LEFT JOIN edu_module m ON m.del_flag = 0 AND m.id = a.module_id\n'
                              '        LEFT JOIN edu_theme t ON t.del_flag = 0 AND t.id = CASE\n'
                              "            WHEN l.biz_type = 'THEME_VIEW' THEN l.biz_id\n"
                              '            ELSE m.theme_id\n'
                              '        END AND (l.extra_json IS NULL OR l.extra_json NOT LIKE \'%"source":"KC%\')\n'
                              '        LEFT JOIN edu_course c ON c.del_flag = 0 AND c.id = CASE\n'
                              "            WHEN l.biz_type = 'COURSE_VIEW' THEN l.biz_id\n"
                              '            ELSE COALESCE(a.course_id, t.course_id)\n'
                              '        END AND (l.extra_json IS NULL OR l.extra_json NOT LIKE \'%"source":"KC%\')\n'
                              '        LEFT JOIN (\n'
                              '            SELECT activity_id, MIN(theme_id) AS theme_id, MIN(textbook_id) AS '
                              'textbook_id\n'
                              '            FROM kc_textbook_activity\n'
                              '            WHERE del_flag = 0\n'
                              '            GROUP BY activity_id\n'
                              '        ) kta ON kta.activity_id = l.biz_id AND l.extra_json LIKE \'%"source":"KC%\' '
                              'AND (\n'
                              "            l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW')\n"
                              "            OR (l.biz_type = 'ZHJX_DURATION' AND (l.extra_json IS NULL OR (l.extra_json "
                              'NOT LIKE \'%"targetBizType"%COURSE_VIEW%\' AND l.extra_json NOT LIKE '
                              '\'%"targetBizType"%THEME_VIEW%\')))\n'
                              '        )\n'
                              '        LEFT JOIN kc_textbook_theme ktt ON ktt.del_flag = 0 AND l.extra_json LIKE '
                              '\'%"source":"KC%\' AND ktt.theme_id = CASE\n'
                              "            WHEN (l.biz_type = 'THEME_VIEW' OR (l.biz_type = 'ZHJX_DURATION' AND "
                              'l.extra_json LIKE \'%"targetBizType"%THEME_VIEW%\')) AND l.extra_json LIKE '
                              '\'%"themeId":%\' THEN l.biz_id\n'
                              '            ELSE kta.theme_id\n'
                              '        END\n'
                              '        LEFT JOIN kc_textbook kt ON kt.del_flag = 0 AND l.extra_json LIKE '
                              '\'%"source":"KC%\' AND kt.textbook_id = CASE\n'
                              "            WHEN l.biz_type = 'COURSE_VIEW' OR (l.biz_type = 'ZHJX_DURATION' AND "
                              'l.extra_json LIKE \'%"targetBizType"%COURSE_VIEW%\') THEN l.biz_id\n'
                              "            WHEN (l.biz_type = 'THEME_VIEW' OR (l.biz_type = 'ZHJX_DURATION' AND "
                              'l.extra_json LIKE \'%"targetBizType"%THEME_VIEW%\')) AND l.extra_json NOT LIKE '
                              '\'%"themeId":%\' THEN l.biz_id\n'
                              '            ELSE COALESCE(kta.textbook_id, ktt.textbook_id)\n'
                              '        END\n'
                              '        LEFT JOIN kc_textbook_grade ktg ON ktg.del_flag = 0 AND ktg.grade_id = '
                              'ktt.grade_id\n'
                              '        WHERE l.app_code = 10005\n'
                              "          AND l.biz_type IN ('COURSE_VIEW', 'THEME_VIEW', 'ACTIVITY_VIEW', "
                              "'COURSEWARE_VIEW', 'ZHJX_DURATION')\n"
                              '          AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                              '          AND COALESCE(c.id, kt.textbook_id) IS NOT NULL\n'
                              '        ',
                              ('if', 'q.organId != null', ['\n            AND l.organ_id = #{q.organId}\n        ']),
                              '\n        ',
                              ('if', 'q.gardenId != null', ['\n            AND l.garden_id = #{q.gardenId}\n        ']),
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
                                "            AND COALESCE(NULLIF(TRIM(sg.city_name), ''), so.city_name) = "
                                '#{q.cityName}\n'
                                '        ']),
                              '\n        ',
                              ('include', 'organNameGardenNameFilter', {}),
                              '\n        ',
                              ('if',
                               "q.startDate != null and q.startDate != ''",
                               ['\n            AND l.behavior_date >= #{q.startDate}\n        ']),
                              '\n        ',
                              ('if',
                               "q.endDate != null and q.endDate != ''",
                               ['\n            AND l.behavior_date <= #{q.endDate}\n        ']),
                              '\n        ',
                              ('if',
                               'q.gradeCode != null',
                               ['\n'
                                '            AND COALESCE(ktg.grade_code, a.grade_code, t.grade, -1) = #{q.gradeCode}\n'
                                '        ']),
                              '\n        ',
                              ('if',
                               'q.semester != null',
                               ['\n            AND COALESCE(ktg.semester, 0) = #{q.semester}\n        ']),
                              '\n'
                              '        GROUP BY CASE WHEN c.id IS NOT NULL THEN c.id ELSE -kt.textbook_id END, '
                              'COALESCE(c.name, kt.name)\n'
                              '        ORDER BY clickCount DESC, activeUsers DESC\n'
                              '        ',
                              ('choose',
                               [('when',
                                 'q.pageSize != null and q.pageSize > 0 and q.pageSize <= 200',
                                 ['\n                LIMIT #{q.pageSize}\n            ']),
                                ('otherwise', None, ['\n                LIMIT 20\n            '])]),
                              '\n    '],
 'selectZhjxHourlyHeatmap': ['\n'
                             '        SELECT\n'
                             '            CASE DAYOFWEEK(l.behavior_date) WHEN 1 THEN 7 ELSE '
                             'DAYOFWEEK(l.behavior_date) - 1 END AS weekday,\n'
                             '            HOUR(l.create_time) AS hour,\n'
                             "            SUM(CASE WHEN l.biz_type != 'ZHJX_DURATION' THEN 1 ELSE 0 END) AS "
                             'clickCount,\n'
                             '            COUNT(DISTINCT l.user_id) AS activeTeachers,\n'
                             '            COALESCE(SUM(l.duration_seconds), 0) AS durationSeconds\n'
                             '        FROM sys_user_behavior_log l\n'
                             '        ',
                             ('include', 'zhjxDetailFilterJoins', {}),
                             '\n        ',
                             ('include', 'zhjxDetailCommonWhere', {}),
                             '\n'
                             '        GROUP BY CASE DAYOFWEEK(l.behavior_date) WHEN 1 THEN 7 ELSE '
                             'DAYOFWEEK(l.behavior_date) - 1 END, HOUR(l.create_time)\n'
                             '        ORDER BY weekday ASC, hour ASC\n'
                             '    '],
 'selectZhjxHourlyStats': ['\n'
                           '        SELECT\n'
                           '            HOUR(l.create_time) AS hour,\n'
                           "            SUM(CASE WHEN l.biz_type != 'ZHJX_DURATION' THEN 1 ELSE 0 END) AS clickCount,\n"
                           '            COUNT(DISTINCT l.user_id) AS activeTeachers,\n'
                           '            COALESCE(SUM(l.duration_seconds), 0) AS durationSeconds\n'
                           '        FROM sys_user_behavior_log l\n'
                           '        ',
                           ('include', 'zhjxDetailFilterJoins', {}),
                           '\n        ',
                           ('include', 'zhjxDetailCommonWhere', {}),
                           '\n        GROUP BY HOUR(l.create_time)\n        ORDER BY hour ASC\n    '],
 'selectZhjxOverview': ['\n'
                        '        SELECT\n'
                        '            COUNT(DISTINCT CASE WHEN l.garden_id IS NOT NULL AND l.garden_id > 0 THEN '
                        'l.garden_id END) AS coveredGardens,\n'
                        '            COUNT(DISTINCT l.user_id) AS activeTeachers,\n'
                        "            SUM(CASE WHEN l.biz_type != 'ZHJX_DURATION' THEN 1 ELSE 0 END) AS totalClicks,\n"
                        "            SUM(CASE WHEN l.biz_type = 'COURSE_VIEW' THEN 1 ELSE 0 END) AS courseViews,\n"
                        "            SUM(CASE WHEN l.biz_type = 'THEME_VIEW' THEN 1 ELSE 0 END) AS themeViews,\n"
                        "            SUM(CASE WHEN l.biz_type = 'ACTIVITY_VIEW' THEN 1 ELSE 0 END) AS activityViews,\n"
                        "            SUM(CASE WHEN l.biz_type = 'COURSEWARE_VIEW' THEN 1 ELSE 0 END) AS "
                        'coursewareViews,\n'
                        '            SUM(CASE WHEN l.duration_seconds > 0 THEN 1 ELSE 0 END) AS validDurationCount,\n'
                        '            COUNT(DISTINCT CASE WHEN l.duration_seconds > 30 THEN l.user_id END) AS '
                        'validDurationUsers,\n'
                        '            COALESCE(SUM(l.duration_seconds), 0) AS totalDurationSeconds\n'
                        '        FROM sys_user_behavior_log l\n'
                        '        ',
                        ('include', 'zhjxDetailFilterJoins', {}),
                        '\n        ',
                        ('include', 'zhjxDetailCommonWhere', {}),
                        '\n    '],
 'selectZhjxStats': ['\n'
                     '        SELECT\n'
                     '            CONVERT(COALESCE(\n'
                     "                NULLIF(TRIM(l.biz_name), ''),\n"
                     "                CASE WHEN l.biz_type = 'COURSE_VIEW' THEN COALESCE(c.name, kt.name)\n"
                     "                     WHEN l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW') THEN "
                     'COALESCE(a.name, ka.activity_name)\n'
                     '                     ELSE NULL END,\n'
                     "                CONCAT('课程#', l.biz_id)\n"
                     '            ) USING utf8) AS courseName,\n'
                     '            CONVERT(GROUP_CONCAT(DISTINCT CASE\n'
                     "                WHEN l.biz_type = 'COURSE_VIEW' THEN '课程'\n"
                     "                WHEN l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW') THEN '活动'\n"
                     "                WHEN l.biz_type = 'THEME_VIEW' THEN '主题'\n"
                     "                ELSE l.biz_type END SEPARATOR '/') USING utf8) AS bizTypeLabel,\n"
                     '            DATE_FORMAT(l.behavior_date, #{dateFormat}) AS statPeriod,\n'
                     '            COUNT(*) AS clickCount,\n'
                     '            COUNT(DISTINCT l.user_id) AS activeTeachers\n'
                     '        FROM sys_user_behavior_log l\n'
                     '        LEFT JOIN edu_course c ON c.del_flag = 0 AND c.id = l.biz_id AND l.biz_type = '
                     '\'COURSE_VIEW\' AND (l.extra_json IS NULL OR l.extra_json NOT LIKE \'%"source":"KC%\')\n'
                     '        LEFT JOIN edu_activity a ON a.del_flag = 0 AND a.id = l.biz_id AND l.biz_type IN '
                     "('ACTIVITY_VIEW', 'COURSEWARE_VIEW') AND (l.extra_json IS NULL OR l.extra_json NOT LIKE "
                     '\'%"source":"KC%\')\n'
                     '        LEFT JOIN kc_textbook kt ON kt.del_flag = 0 AND kt.textbook_id = l.biz_id AND l.biz_type '
                     '= \'COURSE_VIEW\' AND l.extra_json LIKE \'%"source":"KC%\'\n'
                     '        LEFT JOIN kc_activity ka ON ka.del_flag = 0 AND ka.activity_id = l.biz_id AND l.biz_type '
                     'IN (\'ACTIVITY_VIEW\', \'COURSEWARE_VIEW\') AND l.extra_json LIKE \'%"source":"KC%\'\n'
                     '        WHERE l.app_code = 10005\n'
                     '          AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                     '        ',
                     ('if', 'q.organId != null', ['\n            AND l.organ_id = #{q.organId}\n        ']),
                     '\n        ',
                     ('if', 'q.gardenId != null', ['\n            AND l.garden_id = #{q.gardenId}\n        ']),
                     '\n        ',
                     ('if',
                      "q.startDate != null and q.startDate != ''",
                      ['\n            AND l.behavior_date >= #{q.startDate}\n        ']),
                     '\n        ',
                     ('if',
                      "q.endDate != null and q.endDate != ''",
                      ['\n            AND l.behavior_date <= #{q.endDate}\n        ']),
                     '\n'
                     "        GROUP BY COALESCE(NULLIF(TRIM(l.biz_name), ''),\n"
                     "            CASE WHEN l.biz_type = 'COURSE_VIEW' THEN COALESCE(c.name, kt.name)\n"
                     "                 WHEN l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW') THEN COALESCE(a.name, "
                     'ka.activity_name)\n'
                     '                 ELSE NULL END,\n'
                     "            CONCAT('课程#', l.biz_id)), DATE_FORMAT(l.behavior_date, #{dateFormat})\n"
                     '        ORDER BY statPeriod DESC, clickCount DESC\n'
                     '        \n'
                     '        ',
                     ('choose',
                      [('when',
                        'q.pageSize != null and q.pageSize > 0',
                        ['\n                ',
                         ('bind', 'zhjxLimit', 'q.pageSize > 2000 ? 2000 : q.pageSize'),
                         '\n                ',
                         ('bind',
                          'zhjxOffset',
                          '(q.pageNum != null and q.pageNum > 0 ? q.pageNum - 1 : 0) * zhjxLimit'),
                         '\n                LIMIT #{zhjxOffset}, #{zhjxLimit}\n            ']),
                       ('otherwise', None, ['\n                LIMIT 5000\n            '])]),
                     '\n    '],
 'selectZhjxUsageRecords': ['\n'
                            '        SELECT\n'
                            '            l.id AS id,\n'
                            "            DATE_FORMAT(l.create_time, '%Y-%m-%d %H:%i:%s') AS behaviorTime,\n"
                            '            COALESCE(l.organ_id, 0) AS organId,\n'
                            "            CONVERT(COALESCE(NULLIF(TRIM(so.organ_name), ''), CONCAT('机构#', "
                            'COALESCE(l.organ_id, 0))) USING utf8) AS organName,\n'
                            '            COALESCE(l.garden_id, 0) AS gardenId,\n'
                            "            CONVERT(COALESCE(NULLIF(TRIM(sg.garden_name), ''), CONCAT('园所#', "
                            'COALESCE(l.garden_id, 0))) USING utf8) AS gardenName,\n'
                            '            l.user_id AS userId,\n'
                            '            (SELECT MAX(stu.teacher_id) FROM sys_teacher_user stu WHERE stu.user_id = '
                            'l.user_id) AS teacherId,\n'
                            "            CONVERT(COALESCE(NULLIF(TRIM(su.nick_name), ''), su.user_name, CONCAT('教师#', "
                            'l.user_id)) USING utf8) AS teacherName,\n'
                            '            CASE WHEN c.id IS NOT NULL THEN c.id WHEN kt.textbook_id IS NOT NULL THEN '
                            '-kt.textbook_id ELSE NULL END AS courseId,\n'
                            "            CONVERT(COALESCE(NULLIF(TRIM(c.name), ''), NULLIF(TRIM(kt.name), ''), '') "
                            'USING utf8) AS courseName,\n'
                            '            COALESCE(t.id, ktt.theme_id) AS themeId,\n'
                            "            CONVERT(COALESCE(NULLIF(TRIM(t.name), ''), NULLIF(TRIM(ktt.name), ''), '') "
                            'USING utf8) AS themeName,\n'
                            '            COALESCE(ktg.grade_code, a.grade_code, t.grade, -1) AS gradeCode,\n'
                            '            COALESCE(ktg.semester, 0) AS semester,\n'
                            '            l.biz_id AS bizId,\n'
                            '            l.biz_type AS bizType,\n'
                            "            CONVERT(COALESCE(NULLIF(TRIM(l.biz_name), ''), a.name, ka.activity_name, "
                            "c.name, kt.name, t.name, ktt.name, '') USING utf8) AS bizName,\n"
                            '            COALESCE(l.duration_seconds, 0) AS durationSeconds\n'
                            '        FROM (\n'
                            '            SELECT l.id\n'
                            '            FROM sys_user_behavior_log l\n'
                            '            ',
                            ('include', 'zhjxDetailFilterJoins', {}),
                            '\n            ',
                            ('include', 'zhjxDetailCommonWhere', {}),
                            '\n'
                            '            ORDER BY l.create_time DESC, l.id DESC\n'
                            '            LIMIT #{offset}, #{limit}\n'
                            '        ) p\n'
                            '        INNER JOIN sys_user_behavior_log l ON l.id = p.id\n'
                            '        ',
                            ('include', 'zhjxDetailCourseJoins', {}),
                            '\n'
                            '        LEFT JOIN sys_user su ON su.user_id = l.user_id AND su.del_flag = 0\n'
                            '        ORDER BY l.create_time DESC, l.id DESC\n'
                            '    '],
 'syncGcjlDailyStat': ['\n'
                       '        INSERT INTO sys_organ_module_daily_stat (stat_date, organ_id, garden_id, app_code, '
                       'active_teachers, active_classes, covered_students, record_count, photo_count, video_count, '
                       'ai_use_count)\n'
                       '        SELECT\n'
                       '            #{statDate},\n'
                       '            sg.organ_id,\n'
                       '            gr.garden_id,\n'
                       '            10010,\n'
                       '            COUNT(DISTINCT grd.create_by),\n'
                       '            COUNT(DISTINCT gr.class_id),\n'
                       '            ',
                       ('include', 'rosterStudentCount', {'studentAlias': 'grs'}),
                       ',\n'
                       '            COUNT(DISTINCT grd.record_detail_id),\n'
                       '            0,\n'
                       '            0,\n'
                       '            COUNT(DISTINCT CASE WHEN grd.text_ai_status = 2 THEN grd.record_detail_id END)\n'
                       '                + COUNT(DISTINCT CASE WHEN grd.teacher_support_strategy_ai_status = 2 THEN '
                       'grd.record_detail_id END)\n'
                       '                + COUNT(DISTINCT CASE WHEN grd.parent_support_strategy_ai_status = 2 THEN '
                       'grd.record_detail_id END)\n'
                       '        FROM gcjl_record_detail grd\n'
                       '        INNER JOIN gcjl_record gr ON gr.record_id = grd.record_id AND gr.del_flag = 0\n'
                       '        INNER JOIN sys_garden sg ON sg.garden_id = gr.garden_id AND sg.del_flag = 0\n'
                       '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                       'so.organ_id != 1\n'
                       '        LEFT JOIN gcjl_record_student grs ON grs.record_detail_id = grd.record_detail_id\n'
                       '        ',
                       ('include', 'rosterStudentJoin', {'classAlias': 'gr.class_id', 'studentAlias': 'grs'}),
                       '\n'
                       '        WHERE grd.del_flag = 0\n'
                       "          AND grd.create_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                       "          AND grd.create_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                       '        GROUP BY sg.organ_id, gr.garden_id\n'
                       '        ON DUPLICATE KEY UPDATE\n'
                       '            active_teachers = VALUES(active_teachers),\n'
                       '            active_classes = VALUES(active_classes),\n'
                       '            covered_students = VALUES(covered_students),\n'
                       '            record_count = VALUES(record_count),\n'
                       '            photo_count = VALUES(photo_count),\n'
                       '            video_count = VALUES(video_count),\n'
                       '            ai_use_count = VALUES(ai_use_count)\n'
                       '    '],
 'syncJncDailyStat': ['\n'
                      '        INSERT INTO sys_organ_module_daily_stat (stat_date, organ_id, garden_id, app_code, '
                      'active_teachers, active_classes, covered_students, record_count, photo_count, video_count, '
                      'ai_use_count)\n'
                      '        SELECT\n'
                      '            #{statDate},\n'
                      '            sg.organ_id,\n'
                      '            jr.garden_id,\n'
                      '            10003,\n'
                      '            COUNT(DISTINCT jrdp.create_by),\n'
                      '            COUNT(DISTINCT jr.class_id),\n'
                      '            ',
                      ('include', 'rosterStudentCount', {'studentAlias': 'jrd'}),
                      ',\n'
                      '            COUNT(DISTINCT CASE WHEN jrdp.compile_status = 1\n'
                      "                OR (jrdp.edit_data IS NOT NULL AND TRIM(jrdp.edit_data) != '' AND "
                      "jrdp.edit_data != '{}')\n"
                      '                THEN jrdp.record_detail_page_id END),\n'
                      '            0,\n'
                      '            0,\n'
                      '            COUNT(DISTINCT CASE WHEN jrdp.text_ai_status = 2 THEN jrdp.record_detail_page_id '
                      'END)\n'
                      '                + COUNT(DISTINCT CASE WHEN jrdp.observation_analysis_ai_status = 2 THEN '
                      'jrdp.record_detail_page_id END)\n'
                      '                + COUNT(DISTINCT CASE WHEN jrdp.teacher_comment_ai_status = 2 THEN '
                      'jrdp.record_detail_page_id END)\n'
                      '        FROM jnc_record_detail_page jrdp\n'
                      '        INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = jrdp.record_detail_id AND '
                      'jrd.del_flag = 0\n'
                      '        INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND jr.del_flag = 0\n'
                      '        ',
                      ('include', 'rosterStudentJoin', {'classAlias': 'jr.class_id', 'studentAlias': 'jrd'}),
                      '\n'
                      '        INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND sg.del_flag = 0\n'
                      '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                      'so.organ_id != 1\n'
                      '        WHERE jrdp.del_flag = 0\n'
                      '          AND COALESCE(jrdp.page_type, 0) = 0\n'
                      "          AND jrdp.create_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                      "          AND jrdp.create_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                      '        GROUP BY sg.organ_id, jr.garden_id\n'
                      '        ON DUPLICATE KEY UPDATE\n'
                      '            active_teachers = VALUES(active_teachers),\n'
                      '            active_classes = VALUES(active_classes),\n'
                      '            covered_students = VALUES(covered_students),\n'
                      '            record_count = VALUES(record_count),\n'
                      '            photo_count = VALUES(photo_count),\n'
                      '            video_count = VALUES(video_count),\n'
                      '            ai_use_count = VALUES(ai_use_count)\n'
                      '    '],
 'syncLoginDailyStat': ['\n'
                        '        INSERT INTO sys_organ_module_daily_stat (stat_date, organ_id, garden_id, app_code, '
                        'active_teachers, login_count)\n'
                        '        SELECT\n'
                        '            #{statDate},\n'
                        '            t_u.organ_id,\n'
                        '            t_u.garden_id,\n'
                        '            0,\n'
                        '            COUNT(DISTINCT t_u.teacher_id),\n'
                        '            COUNT(DISTINCT sl.info_id)\n'
                        '        FROM (\n'
                        '            SELECT sg.organ_id, sg.garden_id, sgt.teacher_id, su.user_name AS login_account\n'
                        '            FROM sys_user su\n'
                        '            INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                        '            INNER JOIN sys_teacher st ON st.teacher_id = stu.teacher_id AND st.del_flag = 0\n'
                        '            INNER JOIN sys_garden_teacher sgt ON sgt.teacher_id = stu.teacher_id AND '
                        'sgt.teacher_status = 0\n'
                        '            INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag = 0\n'
                        '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                        'so.organ_id != 1\n'
                        "            WHERE su.del_flag = 0 AND su.user_name IS NOT NULL AND su.user_name != ''\n"
                        '            UNION ALL\n'
                        '            SELECT sg.organ_id, sg.garden_id, sgt.teacher_id, su.user_phone AS login_account\n'
                        '            FROM sys_user su\n'
                        '            INNER JOIN sys_teacher_user stu ON stu.user_id = su.user_id\n'
                        '            INNER JOIN sys_teacher st ON st.teacher_id = stu.teacher_id AND st.del_flag = 0\n'
                        '            INNER JOIN sys_garden_teacher sgt ON sgt.teacher_id = stu.teacher_id AND '
                        'sgt.teacher_status = 0\n'
                        '            INNER JOIN sys_garden sg ON sg.garden_id = sgt.garden_id AND sg.del_flag = 0\n'
                        '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                        'so.organ_id != 1\n'
                        "            WHERE su.del_flag = 0 AND su.user_phone IS NOT NULL AND su.user_phone != ''\n"
                        '        ) t_u\n'
                        '        INNER JOIN sys_logininfor sl ON sl.user_name = t_u.login_account\n'
                        "        WHERE sl.status = '0'\n"
                        "          AND sl.login_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                        "          AND sl.login_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                        '        GROUP BY t_u.organ_id, t_u.garden_id\n'
                        '        ON DUPLICATE KEY UPDATE\n'
                        '            active_teachers = VALUES(active_teachers),\n'
                        '            login_count = VALUES(login_count)\n'
                        '    '],
 'syncParentEngagementDailyStat': ['\n'
                                   '        INSERT INTO stats_parent_engagement_daily (\n'
                                   '            stat_date, organ_id, garden_id,\n'
                                   '            parent_visible_record_count, published_page_count, home_share_count, '
                                   'content_view_count\n'
                                   '        )\n'
                                   '        SELECT\n'
                                   '            #{statDate} AS stat_date,\n'
                                   '            t.organ_id,\n'
                                   '            t.garden_id,\n'
                                   '            SUM(t.parent_visible_record_count) AS parent_visible_record_count,\n'
                                   '            SUM(t.published_page_count) AS published_page_count,\n'
                                   '            SUM(t.home_share_count) AS home_share_count,\n'
                                   '            SUM(t.content_view_count) AS content_view_count\n'
                                   '        FROM (\n'
                                   '            SELECT\n'
                                   '                sg.organ_id,\n'
                                   '                sg.garden_id,\n'
                                   '                COUNT(DISTINCT gr.record_id) AS parent_visible_record_count,\n'
                                   '                0 AS published_page_count,\n'
                                   '                0 AS home_share_count,\n'
                                   '                0 AS content_view_count\n'
                                   '            FROM gcjl_record gr\n'
                                   '            INNER JOIN sys_garden sg ON sg.garden_id = gr.garden_id AND '
                                   'sg.del_flag = 0\n'
                                   '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = '
                                   '0 AND so.organ_id != 1\n'
                                   '            WHERE gr.del_flag = 0 AND (gr.parent_visible = 1 OR gr.parent_visible '
                                   'IS NULL)\n'
                                   "              AND gr.create_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                                   "              AND gr.create_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                                   '            GROUP BY sg.organ_id, sg.garden_id\n'
                                   '            UNION ALL\n'
                                   '            SELECT\n'
                                   '                sg.organ_id,\n'
                                   '                sg.garden_id,\n'
                                   '                0 AS parent_visible_record_count,\n'
                                   '                COUNT(DISTINCT jrdp.record_detail_page_id) AS '
                                   'published_page_count,\n'
                                   '                0 AS home_share_count,\n'
                                   '                0 AS content_view_count\n'
                                   '            FROM jnc_record_detail_page jrdp\n'
                                   '            INNER JOIN jnc_record_detail jrd ON jrd.record_detail_id = '
                                   'jrdp.record_detail_id AND jrd.del_flag = 0\n'
                                   '            INNER JOIN jnc_record jr ON jr.record_id = jrd.record_id AND '
                                   'jr.del_flag = 0\n'
                                   '            INNER JOIN sys_garden sg ON sg.garden_id = jr.garden_id AND '
                                   'sg.del_flag = 0\n'
                                   '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = '
                                   '0 AND so.organ_id != 1\n'
                                   '            WHERE jrdp.del_flag = 0 AND COALESCE(jrdp.page_type, 0) = 0 AND '
                                   'jrdp.release_time IS NOT NULL\n'
                                   "              AND jrdp.release_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                                   "              AND jrdp.release_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                                   '            GROUP BY sg.organ_id, sg.garden_id\n'
                                   '            UNION ALL\n'
                                   '            SELECT\n'
                                   '                sg.organ_id,\n'
                                   '                sg.garden_id,\n'
                                   '                0 AS parent_visible_record_count,\n'
                                   '                0 AS published_page_count,\n'
                                   '                COUNT(DISTINCT tr.record_id) AS home_share_count,\n'
                                   '                0 AS content_view_count\n'
                                   '            FROM tysg_record tr\n'
                                   '            INNER JOIN sys_garden sg ON sg.garden_id = tr.garden_id AND '
                                   'sg.del_flag = 0\n'
                                   '            INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = '
                                   '0 AND so.organ_id != 1\n'
                                   '            WHERE tr.del_flag = 0 AND tr.share_type = 2\n'
                                   "              AND tr.create_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                                   "              AND tr.create_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                                   '            GROUP BY sg.organ_id, sg.garden_id\n'
                                   '            UNION ALL\n'
                                   '            SELECT\n'
                                   '                COALESCE(l.organ_id, 0) AS organ_id,\n'
                                   '                COALESCE(l.garden_id, 0) AS garden_id,\n'
                                   '                0 AS parent_visible_record_count,\n'
                                   '                0 AS published_page_count,\n'
                                   '                0 AS home_share_count,\n'
                                   '                COUNT(*) AS content_view_count\n'
                                   '            FROM sys_user_behavior_log l\n'
                                   '            WHERE l.app_code = 20001\n'
                                   "              AND l.biz_type = 'PARENT_CONTENT_VIEW'\n"
                                   '              AND l.behavior_date = #{statDate}\n'
                                   '              AND (l.organ_id IS NULL OR l.organ_id != 1)\n'
                                   '            GROUP BY COALESCE(l.organ_id, 0), COALESCE(l.garden_id, 0)\n'
                                   '        ) t\n'
                                   '        GROUP BY t.organ_id, t.garden_id\n'
                                   '        ON DUPLICATE KEY UPDATE\n'
                                   '            parent_visible_record_count = VALUES(parent_visible_record_count),\n'
                                   '            published_page_count = VALUES(published_page_count),\n'
                                   '            home_share_count = VALUES(home_share_count),\n'
                                   '            content_view_count = VALUES(content_view_count)\n'
                                   '    '],
 'syncTysgDailyStat': ['\n'
                       '        INSERT INTO sys_organ_module_daily_stat (stat_date, organ_id, garden_id, app_code, '
                       'active_teachers, active_classes, record_count, photo_count, video_count, extra_size_kb)\n'
                       '        SELECT\n'
                       '            #{statDate},\n'
                       '            sg.organ_id,\n'
                       '            tr.garden_id,\n'
                       '            10012,\n'
                       '            COUNT(DISTINCT tr.create_by),\n'
                       '            COUNT(DISTINCT tr.class_id),\n'
                       '            COUNT(DISTINCT tr.record_id),\n'
                       '            COUNT(DISTINCT CASE WHEN trm.record_media_id IS NOT NULL AND NOT (\n'
                       '                ',
                       ('include', 'isVideoMediaUrl', {}),
                       '\n'
                       '            ) THEN trm.record_media_id END),\n'
                       '            COUNT(DISTINCT CASE WHEN trm.record_media_id IS NOT NULL AND (\n'
                       '                ',
                       ('include', 'isVideoMediaUrl', {}),
                       '\n'
                       '            ) THEN trm.record_media_id END),\n'
                       '            COALESCE(ROUND(SUM(COALESCE(trm.file_size, 0)) / 1024), 0)\n'
                       '        FROM tysg_record tr\n'
                       '        INNER JOIN sys_garden sg ON sg.garden_id = tr.garden_id AND sg.del_flag = 0\n'
                       '        INNER JOIN sys_organ so ON so.organ_id = sg.organ_id AND so.del_flag = 0 AND '
                       'so.organ_id != 1\n'
                       '        LEFT JOIN tysg_record_media trm ON trm.record_id = tr.record_id AND trm.del_flag = 0\n'
                       '        WHERE tr.del_flag = 0\n'
                       "          AND tr.create_time >= CONCAT(#{statDate}, ' 00:00:00')\n"
                       "          AND tr.create_time <= CONCAT(#{statDate}, ' 23:59:59')\n"
                       '        GROUP BY sg.organ_id, tr.garden_id\n'
                       '        ON DUPLICATE KEY UPDATE\n'
                       '            active_teachers = VALUES(active_teachers),\n'
                       '            active_classes = VALUES(active_classes),\n'
                       '            record_count = VALUES(record_count),\n'
                       '            photo_count = VALUES(photo_count),\n'
                       '            video_count = VALUES(video_count),\n'
                       '            extra_size_kb = VALUES(extra_size_kb)\n'
                       '    '],
 'syncZhjxDailyStat': ['\n'
                       '        INSERT INTO sys_organ_module_daily_stat (stat_date, organ_id, garden_id, app_code, '
                       'active_teachers, record_count)\n'
                       '        SELECT\n'
                       '            #{statDate},\n'
                       '            COALESCE(l.organ_id, 0),\n'
                       '            COALESCE(l.garden_id, 0),\n'
                       '            10005,\n'
                       '            COUNT(DISTINCT l.user_id),\n'
                       '            COUNT(*)\n'
                       '        FROM sys_user_behavior_log l\n'
                       '        INNER JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0 AND '
                       'so.organ_id != 1\n'
                       '        LEFT JOIN sys_garden sg ON sg.garden_id = l.garden_id\n'
                       '        WHERE l.behavior_date = #{statDate} AND l.app_code = 10005 AND l.organ_id IS NOT NULL\n'
                       '          AND (l.garden_id IS NULL OR sg.del_flag = 0)\n'
                       '        GROUP BY l.organ_id, COALESCE(l.garden_id, 0)\n'
                       '        ON DUPLICATE KEY UPDATE\n'
                       '            active_teachers = VALUES(active_teachers),\n'
                       '            record_count = VALUES(record_count)\n'
                       '    '],
 'syncZhjxUsageDailyStat': ['\n'
                            '        INSERT INTO sys_zhjx_usage_daily_stat (\n'
                            '            stat_date, organ_id, garden_id, user_id, course_id, theme_id, activity_id, '
                            'biz_type,\n'
                            '            click_count, duration_seconds, first_use_time, last_use_time\n'
                            '        )\n'
                            '        SELECT\n'
                            '            #{statDate},\n'
                            '            COALESCE(l.organ_id, 0),\n'
                            '            COALESCE(l.garden_id, 0),\n'
                            '            l.user_id,\n'
                            '            COALESCE(CASE\n'
                            '                WHEN l.extra_json LIKE \'%"source":"KC%\' AND (l.biz_type = '
                            "'COURSE_VIEW' OR (l.biz_type = 'THEME_VIEW' AND l.extra_json NOT LIKE "
                            '\'%"themeId":%\')) THEN -l.biz_id\n'
                            '                WHEN l.extra_json LIKE \'%"source":"KC%\' AND COALESCE(kta.textbook_id, '
                            'ktt.textbook_id) IS NOT NULL THEN -COALESCE(kta.textbook_id, ktt.textbook_id)\n'
                            "                WHEN l.biz_type = 'COURSE_VIEW' THEN l.biz_id\n"
                            '                ELSE COALESCE(a.course_id, t.course_id)\n'
                            '            END, 0),\n'
                            '            COALESCE(CASE\n'
                            '                WHEN l.extra_json LIKE \'%"source":"KC%\' AND l.biz_type = \'THEME_VIEW\' '
                            'AND l.extra_json LIKE \'%"themeId":%\' THEN l.biz_id\n'
                            '                WHEN l.extra_json LIKE \'%"source":"KC%\' THEN kta.theme_id\n'
                            "                WHEN l.biz_type = 'THEME_VIEW' THEN l.biz_id\n"
                            '                ELSE m.theme_id\n'
                            '            END, 0),\n'
                            "            COALESCE(CASE WHEN l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW', "
                            '\'ZHJX_DURATION\') THEN (CASE WHEN l.extra_json LIKE \'%"source":"KC%\' THEN -l.biz_id '
                            'ELSE l.biz_id END) ELSE 0 END, 0),\n'
                            '            l.biz_type,\n'
                            "            SUM(CASE WHEN l.biz_type != 'ZHJX_DURATION' THEN 1 WHEN l.duration_seconds > 0 THEN 1 ELSE 0 END),\n"
                            '            COALESCE(SUM(l.duration_seconds), 0),\n'
                            '            MIN(l.create_time),\n'
                            '            MAX(l.create_time)\n'
                            '        FROM sys_user_behavior_log l\n'
                            '        INNER JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0 AND '
                            'so.organ_id != 1\n'
                            '        LEFT JOIN edu_activity a ON a.del_flag = 0 AND a.id = l.biz_id AND l.biz_type IN '
                            "('ACTIVITY_VIEW', 'COURSEWARE_VIEW', 'ZHJX_DURATION') AND (l.extra_json IS NULL OR "
                            'l.extra_json NOT LIKE \'%"source":"KC%\')\n'
                            '        LEFT JOIN edu_module m ON m.del_flag = 0 AND m.id = a.module_id\n'
                            '        LEFT JOIN edu_theme t ON t.del_flag = 0 AND (l.extra_json IS NULL OR l.extra_json '
                            'NOT LIKE \'%"source":"KC%\') AND t.id = CASE WHEN l.biz_type = \'THEME_VIEW\' THEN '
                            'l.biz_id ELSE m.theme_id END\n'
                            '        LEFT JOIN (\n'
                            '            SELECT activity_id, MIN(theme_id) AS theme_id, MIN(textbook_id) AS '
                            'textbook_id\n'
                            '            FROM kc_textbook_activity\n'
                            '            WHERE del_flag = 0\n'
                            '            GROUP BY activity_id\n'
                            "        ) kta ON kta.activity_id = l.biz_id AND l.biz_type IN ('ACTIVITY_VIEW', "
                            '\'COURSEWARE_VIEW\', \'ZHJX_DURATION\') AND l.extra_json LIKE \'%"source":"KC%\'\n'
                            '        LEFT JOIN kc_textbook_theme ktt ON ktt.del_flag = 0 AND l.extra_json LIKE '
                            '\'%"source":"KC%\' AND ktt.theme_id = CASE WHEN l.biz_type = \'THEME_VIEW\' AND '
                            'l.extra_json LIKE \'%"themeId":%\' THEN l.biz_id ELSE kta.theme_id END\n'
                            '        WHERE l.behavior_date = #{statDate}\n'
                            '          AND l.app_code = 10005\n'
                            '          AND l.user_id IS NOT NULL\n'
                            '        GROUP BY\n'
                            '            COALESCE(l.organ_id, 0),\n'
                            '            COALESCE(l.garden_id, 0),\n'
                            '            l.user_id,\n'
                            '            COALESCE(CASE\n'
                            '                WHEN l.extra_json LIKE \'%"source":"KC%\' AND (l.biz_type = '
                            "'COURSE_VIEW' OR (l.biz_type = 'THEME_VIEW' AND l.extra_json NOT LIKE "
                            '\'%"themeId":%\')) THEN -l.biz_id\n'
                            '                WHEN l.extra_json LIKE \'%"source":"KC%\' AND COALESCE(kta.textbook_id, '
                            'ktt.textbook_id) IS NOT NULL THEN -COALESCE(kta.textbook_id, ktt.textbook_id)\n'
                            "                WHEN l.biz_type = 'COURSE_VIEW' THEN l.biz_id\n"
                            '                ELSE COALESCE(a.course_id, t.course_id)\n'
                            '            END, 0),\n'
                            '            COALESCE(CASE\n'
                            '                WHEN l.extra_json LIKE \'%"source":"KC%\' AND l.biz_type = \'THEME_VIEW\' '
                            'AND l.extra_json LIKE \'%"themeId":%\' THEN l.biz_id\n'
                            '                WHEN l.extra_json LIKE \'%"source":"KC%\' THEN kta.theme_id\n'
                            "                WHEN l.biz_type = 'THEME_VIEW' THEN l.biz_id\n"
                            '                ELSE m.theme_id\n'
                            '            END, 0),\n'
                            "            COALESCE(CASE WHEN l.biz_type IN ('ACTIVITY_VIEW', 'COURSEWARE_VIEW', "
                            '\'ZHJX_DURATION\') THEN (CASE WHEN l.extra_json LIKE \'%"source":"KC%\' THEN -l.biz_id '
                            'ELSE l.biz_id END) ELSE 0 END, 0),\n'
                            '            l.biz_type\n'
                            '        ON DUPLICATE KEY UPDATE\n'
                            '            click_count = VALUES(click_count),\n'
                            '            duration_seconds = VALUES(duration_seconds),\n'
                            '            first_use_time = VALUES(first_use_time),\n'
                            '            last_use_time = VALUES(last_use_time)\n'
                            '    '],
 'syncZhjxUsageHourlyStat': ['\n'
                             '        INSERT INTO sys_zhjx_usage_hourly_stat (\n'
                             '            stat_date, hour_of_day, weekday, organ_id, garden_id, course_id,\n'
                             '            click_count, courseware_count, active_teacher_count, duration_seconds\n'
                             '        )\n'
                             '        SELECT\n'
                             '            #{statDate},\n'
                             '            HOUR(l.create_time),\n'
                             '            CASE DAYOFWEEK(#{statDate}) WHEN 1 THEN 7 ELSE DAYOFWEEK(#{statDate}) - 1 '
                             'END,\n'
                             '            COALESCE(l.organ_id, 0),\n'
                             '            COALESCE(l.garden_id, 0),\n'
                             '            COALESCE(CASE\n'
                             '                WHEN l.extra_json LIKE \'%"source":"KC%\' AND (l.biz_type = '
                             "'COURSE_VIEW' OR (l.biz_type = 'THEME_VIEW' AND l.extra_json NOT LIKE "
                             '\'%"themeId":%\')) THEN -l.biz_id\n'
                             '                WHEN l.extra_json LIKE \'%"source":"KC%\' AND COALESCE(kta.textbook_id, '
                             'ktt.textbook_id) IS NOT NULL THEN -COALESCE(kta.textbook_id, ktt.textbook_id)\n'
                             "                WHEN l.biz_type = 'COURSE_VIEW' THEN l.biz_id\n"
                             '                ELSE COALESCE(a.course_id, t.course_id)\n'
                             "            END, 0),\n"
                             "            SUM(CASE WHEN l.biz_type != 'ZHJX_DURATION' THEN 1 ELSE 0 END),\n"
                             "            SUM(CASE WHEN l.biz_type = 'COURSEWARE_VIEW' THEN 1 ELSE 0 END),\n"
                             '            COUNT(DISTINCT l.user_id),\n'
                             '            COALESCE(SUM(l.duration_seconds), 0)\n'
                             '        FROM sys_user_behavior_log l\n'
                             '        INNER JOIN sys_organ so ON so.organ_id = l.organ_id AND so.del_flag = 0 AND '
                             'so.organ_id != 1\n'
                             '        LEFT JOIN edu_activity a ON a.del_flag = 0 AND a.id = l.biz_id AND l.biz_type IN '
                             "('ACTIVITY_VIEW', 'COURSEWARE_VIEW', 'ZHJX_DURATION') AND (l.extra_json IS NULL OR "
                             'l.extra_json NOT LIKE \'%"source":"KC%\')\n'
                             '        LEFT JOIN edu_module m ON m.del_flag = 0 AND m.id = a.module_id\n'
                             '        LEFT JOIN edu_theme t ON t.del_flag = 0 AND (l.extra_json IS NULL OR '
                             'l.extra_json NOT LIKE \'%"source":"KC%\') AND t.id = CASE WHEN l.biz_type = '
                             "'THEME_VIEW' THEN l.biz_id ELSE m.theme_id END\n"
                             '        LEFT JOIN (\n'
                             '            SELECT activity_id, MIN(theme_id) AS theme_id, MIN(textbook_id) AS '
                             'textbook_id\n'
                             '            FROM kc_textbook_activity\n'
                             '            WHERE del_flag = 0\n'
                             '            GROUP BY activity_id\n'
                             "        ) kta ON kta.activity_id = l.biz_id AND l.biz_type IN ('ACTIVITY_VIEW', "
                             '\'COURSEWARE_VIEW\', \'ZHJX_DURATION\') AND l.extra_json LIKE \'%"source":"KC%\'\n'
                             '        LEFT JOIN kc_textbook_theme ktt ON ktt.del_flag = 0 AND l.extra_json LIKE '
                             '\'%"source":"KC%\' AND ktt.theme_id = CASE WHEN l.biz_type = \'THEME_VIEW\' AND '
                             'l.extra_json LIKE \'%"themeId":%\' THEN l.biz_id ELSE kta.theme_id END\n'
                             '        WHERE l.behavior_date = #{statDate}\n'
                             '          AND l.app_code = 10005\n'
                             '          AND l.user_id IS NOT NULL\n'
                             '        GROUP BY\n'
                             '            HOUR(l.create_time),\n'
                             '            COALESCE(l.organ_id, 0),\n'
                             '            COALESCE(l.garden_id, 0),\n'
                             '            COALESCE(CASE\n'
                             '                WHEN l.extra_json LIKE \'%"source":"KC%\' AND (l.biz_type = '
                             "'COURSE_VIEW' OR (l.biz_type = 'THEME_VIEW' AND l.extra_json NOT LIKE "
                             '\'%"themeId":%\')) THEN -l.biz_id\n'
                             '                WHEN l.extra_json LIKE \'%"source":"KC%\' AND COALESCE(kta.textbook_id, '
                             'ktt.textbook_id) IS NOT NULL THEN -COALESCE(kta.textbook_id, ktt.textbook_id)\n'
                             "                WHEN l.biz_type = 'COURSE_VIEW' THEN l.biz_id\n"
                             '                ELSE COALESCE(a.course_id, t.course_id)\n'
                             '            END, 0)\n'
                             '        ON DUPLICATE KEY UPDATE\n'
                             '            click_count = VALUES(click_count),\n'
                             '            courseware_count = VALUES(courseware_count),\n'
                             '            active_teacher_count = VALUES(active_teacher_count),\n'
                             '            duration_seconds = VALUES(duration_seconds)\n'
                             '    ']}
