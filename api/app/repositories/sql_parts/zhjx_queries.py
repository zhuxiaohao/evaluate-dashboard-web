"""organ_sql 按业务域拆分：zhjx_queries（SQL 原文零改写）。"""
from __future__ import annotations

FRAGMENTS = {
 'isVideoMediaUrl': ['\n'
                     "        LOWER(SUBSTRING_INDEX(trm.media_url, '?', 1)) REGEXP "
                     "'\\\\.(mp4|mov|avi|wmv|flv|mkv|webm|m4v|3gp)$'\n"
                     '    '],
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
                           '\n    ']
}

STATEMENTS = {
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
}
