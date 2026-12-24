# -*- coding: utf-8 -*-
"""属性测试：MyBatis 动态 SQL、缓存单飞、脱敏幂等、SQL 百分号转义。"""
from __future__ import annotations

import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import env_loader  # noqa: E402
env_loader.load_all()

from app import db  # noqa: E402
from app.cache import SingleFlightCache  # noqa: E402
from app.repositories import mappers  # noqa: E402
from app.services.common import mask_comma_names, mask_person_name, normalize_zhjx_query, page_params  # noqa: E402


def test_mybatis_if_and_foreach():
    sql, bound = mappers.build("selectModuleTrend", {"q": {"startDate": "2026-12-01", "endDate": "2026-12-24"},
                                                     "dateFormat": "%Y-%m-%d"})
    assert "d.stat_date >= %(" in sql and "d.stat_date <= %(" in sql
    assert bound["__p0"] == "%Y-%m-%d"
    sql2, bound2 = mappers.build("selectGardenLoginUsers", {"gardenId": 1, "limit": 200})
    assert "= %(" in sql2 and "LIMIT" in sql2.upper()


def test_percent_escaping():
    assert db._escape_percent_for_pymysql("SELECT '%' AS x, a=%(p)s", {"p": 1}) == "SELECT '%%' AS x, a=%(p)s"
    assert db._escape_percent_for_pymysql("DATE_FORMAT(d, '%Y-%m') = %(p)s", {"p": "%Y"}) == \
           "DATE_FORMAT(d, '%%Y-%%m') = %(p)s"


def test_single_flight():
    c = SingleFlightCache(maxsize=4, ttl=2)
    calls = []
    barrier = threading.Barrier(8)

    def loader():
        calls.append(1)
        time.sleep(0.05)
        return {"v": 1}

    def worker():
        barrier.wait()
        return c.get_or_load("k", loader)

    with ThreadPoolExecutor(max_workers=8) as ex:
        results = list(ex.map(lambda _: worker(), range(8)))
    assert all(r == {"v": 1} for r in results)
    assert len(calls) == 1
    results[0]["v"] = 999
    assert c.get("k") == {"v": 1}, "缓存返回值必须深拷贝防污染"


def test_mask_idempotent():
    assert mask_person_name("张三") == "张*"
    assert mask_person_name("欧阳娜娜") == "欧**娜"
    assert mask_person_name("王") == "王*"
    assert mask_person_name(None) is None
    assert mask_comma_names("张三,李四、王五") == "张*、李*、王*"


def test_page_params_bounds():
    assert page_params({}) == (1, 1000)
    assert page_params({"pageNum": 0, "pageSize": 99999}) == (1, 5000)
    assert page_params({"pageNum": 3, "pageSize": -1}) == (3, 5000)


def test_normalize_zhjx_query():
    q = normalize_zhjx_query({"startDate": " 2026-12-01 ", "pageSize": 999, "pageNum": 0, "timeUnit": "DAY"}, True)
    assert q["startDate"] == "2026-12-01"
    assert q["pageSize"] == 200
    assert q["pageNum"] == 1
    assert "timeUnit" not in q


def test_cors_regex_anchored():
    import re
    pat = re.compile(r"^https?://(?:[a-zA-Z0-9-]+\.)*21weixiao\.com(?::\d+)?$")
    assert pat.match("https://data.21weixiao.com")
    assert pat.match("https://api.21weixiao.com:8443")
    assert not pat.match("https://21weixiao.com.evil.com")
    assert not pat.match("https://evil21weixiao.com")


def test_single_flight_none_and_error():
    c = SingleFlightCache(maxsize=4, ttl=2)
    calls = []
    barrier = threading.Barrier(6)

    def load_none():
        calls.append(1)
        time.sleep(0.05)
        return None

    with ThreadPoolExecutor(max_workers=6) as ex:
        res = list(ex.map(lambda _: (barrier.wait(), c.get_or_load("k_none", load_none))[1], range(6)))
    assert all(r is None for r in res)
    assert len(calls) == 1

    calls.clear()
    barrier2 = threading.Barrier(6)

    def load_err():
        calls.append(1)
        time.sleep(0.05)
        raise RuntimeError("boom")

    def call_err(_):
        barrier2.wait()
        try:
            c.get_or_load("k_err", load_err)
            return "ok"
        except RuntimeError:
            return "err"

    with ThreadPoolExecutor(max_workers=6) as ex:
        res2 = list(ex.map(call_err, range(6)))
    assert all(r == "err" for r in res2)
    assert len(calls) == 1


def test_auth_fail_closed_and_guest_marker():
    from fastapi import HTTPException
    from app.auth import apply_data_scope, require_write_auth

    # 非 /open 路径但缺失角色 → Fail-Closed
    assert apply_data_scope({}, {"userInfo": {"userId": 1}}, is_open=False).get("organId") == -1
    # 游客写入必须 403 且包含 '体验模式'
    try:
        require_write_auth({"guest": True, "currentUseRole": {"roleId": 1}, "userInfo": {"userId": 1}})
        raise AssertionError("guest should be blocked")
    except HTTPException as exc:
        assert exc.status_code == 403 and "体验模式" in str(exc.detail)


def test_strip_trailing_order_by():
    from app.services.common import _strip_trailing_order_by
    assert _strip_trailing_order_by("SELECT a FROM t ORDER BY a DESC") == "SELECT a FROM t"
    assert "ORDER BY" in _strip_trailing_order_by("SELECT a FROM t ORDER BY a DESC LIMIT 10")


def test_cache_refresh_mode():
    c = SingleFlightCache(maxsize=4, ttl=60)
    assert c.get_or_load("k", lambda: {"n": 1}) == {"n": 1}
    assert c.get_or_load("k", lambda: {"n": 2}) == {"n": 1}
    with c.refresh_mode():
        assert c.get_or_load("k", lambda: {"n": 2}) == {"n": 2}
    assert c.get("k") == {"n": 2}


def test_scope_cache_dict_canonical():
    from app.services.common import scope_cache_dict
    assert scope_cache_dict({"statDate": "2026-12-24", "organId": 10}, keep_dates=False) == {"organId": 10}
    assert scope_cache_dict({"startDate": "2026-11-25", "endDate": "2026-12-24", "timeUnit": "DAY"},
                            keep_dates=True, strip_keys=("timeUnit",)) == {"startDate": "2026-11-25", "endDate": "2026-12-24"}


def test_zhjx_wide_can_use_and_resolve():
    from app.repositories import zhjx_wide_repo
    assert zhjx_wide_repo.can_use_wide({"startDate": "2026-11-25", "endDate": "2026-12-24"})
    assert not zhjx_wide_repo.can_use_wide({"startDate": "2026-11-25", "courseId": 64})
    dims = {
        "edu_courses": {64: "科学探索"},
        "kc_textbooks": {12: "绘本课程"},
        "edu_themes": {100: {"name": "水世界", "course_id": 64, "grade": 2}},
        "kc_themes": {200: {"name": "春天来了", "textbook_id": 12}},
        "edu_acts": {300: {"name": "沉与浮", "course_id": 64, "theme_id": 100, "grade_code": 2}},
        "kc_acts": {400: "小雨滴"},
        "kc_act_link": {400: (12, 200)},
        "kc_grades": {12: (1, 2)},
    }
    r1 = zhjx_wide_repo._resolve_course_theme_act(dims, 0, 0, 300)
    assert r1[:6] == (64, "科学探索", "STANDARD", 100, "水世界", 300)
    r2 = zhjx_wide_repo._resolve_course_theme_act(dims, 0, 0, -400)
    assert r2 == (-12, "绘本课程", "KC", 200, "春天来了", -400, "小雨滴", 1, 2)


def test_rewritten_sql_build():
    q30 = {"startDate": "2026-11-25", "endDate": "2026-12-24", "sortBy": "activeDesc"}
    for sid, params in (
        ("countOrganMatrixFast", {"q": q30}),
        ("selectOrganMatrixPage", {"q": q30}),
        ("selectOrganMatrixPage", {"q": {**q30, "healthTier": "D", "sortBy": "healthAsc"}}),
        ("selectGcjlCoverageTotal", {"q": {}}),
        ("selectGcjlCoverageBySemester", {"q": {}}),
        ("selectGcjlCoveredGardenPage", {"q": {}, "schoolYearId": None, "semesterType": None, "keyword": None, "offset": 0, "limit": 20, "sortBy": None, "sortDir": "DESC"}),
        ("countGcjlCoveredGardens", {"q": {}, "schoolYearId": None, "semesterType": None, "keyword": None}),
        ("selectGcjlGardenSemesters", {"q": {}}),
        ("selectGcjlWeeklyBySemester", {"q": {}}),
        ("selectParentEngagementTrendFromWide", {"q": q30, "dateFormat": "%Y-%m-%d"}),
        ("selectParentActiveTrend", {"q": q30, "dateFormat": "%Y-%m-%d"}),
        ("selectGardenLoginSummary", {"q": q30}),
        ("selectActivitySummary", {"statDate": "2026-12-24", "q": {}}),
        ("selectPageBehaviorHot", {"q": q30}),
        ("selectTeacherDailyStatPage", {"q": q30}),
    ):
        sql, _ = mappers.build(sid, params)
        assert sql and "SELECT" in sql.upper(), f"{sid} build failed"
