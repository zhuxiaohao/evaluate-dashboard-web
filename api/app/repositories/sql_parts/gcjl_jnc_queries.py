"""organ_sql 按业务域拆分：gcjl_jnc_queries（SQL 原文零改写）。"""
from __future__ import annotations

FRAGMENTS = {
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
 'rosterStudentCount': ['\n'
                        '        COUNT(DISTINCT CASE WHEN rsct.student_id IS NOT NULL THEN ${studentAlias}.student_id '
                        'END)\n'
                        '    '],
 'rosterStudentJoin': ['\n'
                       '        LEFT JOIN sys_student_class_time rsct\n'
                       '               ON rsct.student_id = ${studentAlias}.student_id\n'
                       '              AND rsct.class_id = ${classAlias}\n'
                       '    '],
}

STATEMENTS = {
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
}
