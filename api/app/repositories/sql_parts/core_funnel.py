"""organ_sql 按业务域拆分：core_funnel（SQL 原文零改写）。"""
from __future__ import annotations

FRAGMENTS = {
'classScopeFilter': ['\n        ',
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
}

STATEMENTS = {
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
}
