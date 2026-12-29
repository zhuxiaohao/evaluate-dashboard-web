"""Round 21 后端安全、缓存隔离、调度与参数校验回归测试（T01–T09）。"""
from __future__ import annotations

import json
import sys
import types
from datetime import date, timedelta

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

from app.cache import SingleFlightCache
from app.main import app
from app.repositories.sql_engine import SqlRegistry
from app.routers import auth_users, export
from app.services import common, digest_builder, notifier, onboarding, organ_compare, organ_core
from app.services.activity_parts import hot_stats, login_reports, online_users, summary_retention
from app.services.content import parent_engagement, zhjx_service
import app.scheduler as scheduler_mod


class _FakeResponse:
    def __init__(self, status_code: int, body=None, text: str = ""):
        self.status_code = status_code
        self._body = body
        self.text = text

    def json(self):
        if isinstance(self._body, Exception):
            raise self._body
        return self._body


class _FakeRedis:
    def __init__(self):
        self.store: dict[str, str] = {}

    def set(self, key: str, value: str, nx: bool = False, ex: int | None = None):
        if nx and key in self.store:
            return False
        self.store[key] = value
        return True

    def delete(self, key: str):
        return int(self.store.pop(key, None) is not None)


def test_t01_onboarding_and_parent_bind_cache_key_isolation(monkeypatch):
    seen_keys: list[str] = []

    monkeypatch.setattr(onboarding, "apply_data_scope", lambda q, _u: dict(q))
    monkeypatch.setattr(onboarding, "_load_onboarding", lambda scoped, _days: {"scoped": scoped})
    monkeypatch.setattr(onboarding, "cached", lambda key, fn, ttl=600: (seen_keys.append(key), fn())[1])

    onboarding.organ_onboarding({"province": "浙江省", "city": "杭州市"}, None)
    onboarding.organ_onboarding({"province": "江苏省", "city": "南京市"}, None)
    assert len(seen_keys) == 2
    assert seen_keys[0] != seen_keys[1]
    assert "浙江省" in seen_keys[0]
    assert "南京市" in seen_keys[1]

    parent_keys: list[str] = []
    monkeypatch.setattr(parent_engagement, "cached", lambda key, fn, ttl=1800: (parent_keys.append(key), {})[1])
    parent_engagement._student_bind_snapshot({"provinceName": "浙江省", "classId": 11})
    parent_engagement._student_bind_snapshot({"provinceName": "江苏省", "classId": 11})
    parent_engagement._student_bind_snapshot({"provinceName": "浙江省", "classId": 22})
    assert len(set(parent_keys)) == 3


def test_t02_webhook_empty_url_redirect_non_json_and_dedup_release(monkeypatch):
    monkeypatch.setattr(organ_core, "_redis_json_get", lambda _k: {"enabled": True, "webhookUrl": ""})
    monkeypatch.setattr(organ_core, "get_risk_webhook_config", lambda: {"enabled": True, "webhookUrl": ""})
    res_empty = organ_core.push_risk_webhook_digest({}, None)
    assert res_empty["lastPushMsg"] == "未配置 Webhook 地址"

    saved: dict = {}
    url = "https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=abc"
    monkeypatch.setattr(organ_core, "_redis_json_get", lambda _k: {"enabled": True, "webhookUrl": url})
    monkeypatch.setattr(organ_core, "_redis_json_set", lambda _k, v, ttl=0: saved.update(v))
    monkeypatch.setattr(organ_core, "risk_digest", lambda _q, _u: [])

    fake_requests = types.SimpleNamespace()
    called_kwargs: list[dict] = []

    def post_302(_u, **kwargs):
        called_kwargs.append(kwargs)
        return _FakeResponse(302, {"errcode": 0})

    fake_requests.post = post_302
    monkeypatch.setitem(sys.modules, "requests", fake_requests)
    res_302 = organ_core.push_risk_webhook_digest({}, None)
    assert res_302["lastPushStatus"] == "FAIL"
    assert called_kwargs[0].get("allow_redirects") is False

    fake_requests.post = lambda _u, **kwargs: _FakeResponse(200, ValueError("not json"), "<html>ok</html>")
    res_html = organ_core.push_risk_webhook_digest({}, None)
    assert res_html["lastPushStatus"] == "FAIL"
    assert "非 JSON" in res_html["lastPushMsg"]

    fake_redis = _FakeRedis()
    monkeypatch.setattr(notifier, "get_redis", lambda: fake_redis)
    monkeypatch.setattr(notifier, "map_redis_key", lambda k: k)
    monkeypatch.setattr(notifier.time, "sleep", lambda _s: None)
    calls = {"n": 0}

    def post_fail_then_ok(_u, **kwargs):
        calls["n"] += 1
        assert kwargs.get("allow_redirects") is False
        if calls["n"] <= 2:
            return _FakeResponse(500, {})
        return _FakeResponse(200, {"errcode": 0})

    monkeypatch.setattr(notifier.requests, "post", post_fail_then_ok)
    assert notifier.send_markdown_digest("t", "b", dedup_key="k1", webhook_url=url, webhook_secret="") is False
    assert "notify:dedup:k1" not in fake_redis.store
    assert notifier.send_markdown_digest("t", "b", dedup_key="k1", webhook_url=url, webhook_secret="") is True
    assert "notify:dedup:k1" in fake_redis.store
    assert notifier.send_markdown_digest("t", "b", dedup_key="k1", webhook_url=url, webhook_secret="") is False
    assert calls["n"] == 3


def test_t03_auth_users_bool_uid_and_validation(monkeypatch):
    assert common.parse_bool_param("false") is False
    assert common.parse_bool_param("0") is False
    assert common.parse_bool_param("true") is True
    assert auth_users._require_int_user_id({"id": "42"}) == 42
    for bad in ({}, {"id": "abc"}, {"id": 0}, {"id": True}):
        with pytest.raises(HTTPException) as exc_info:
            auth_users._require_int_user_id(bad)
        assert exc_info.value.status_code == 401

    captured: dict = {}
    monkeypatch.setattr(auth_users, "require_login", lambda _h, allow_guest=False: {"id": 1, "role": "SUPER_ADMIN"})
    monkeypatch.setattr(auth_users, "require_user_manage_auth", lambda _u: None)
    monkeypatch.setattr(
        auth_users.dashboard_auth,
        "reset_user_password",
        lambda uid, pwd, must_change, actor_role="": (captured.update({"mustChangePassword": must_change}), {"id": uid, "mustChangePassword": must_change})[1],
    )
    client = TestClient(app)
    r_reset = client.post("/users/5/resetPassword", json={"newPassword": "Password123", "mustChangePassword": "false"})
    assert r_reset.status_code == 200
    assert captured["mustChangePassword"] is False
    assert client.put("/users/0/status", json={"status": 1}).status_code == 422
    assert client.get("/users?status=9").status_code == 422


def test_t04_scheduler_state_manual_sync_fail_and_single_evict(monkeypatch):
    exec_args: list[tuple] = []
    monkeypatch.setattr(scheduler_mod.db, "execute", lambda sql, args=None, pool="rw": (exec_args.append((sql, args)), 1)[1])
    scheduler_mod.record_job_state("job_a", "FAIL", 10, "boom")
    assert exec_args[-1][1][3] is None
    scheduler_mod.record_job_state("job_a", "SUCCESS", 10, "")
    assert exec_args[-1][1][3] is not None

    monkeypatch.setattr(scheduler_mod, "_recover_stale_manual_sync_lock", lambda: None)
    monkeypatch.setattr(scheduler_mod.db, "query_one", lambda *_a, **_k: {"status": "PENDING", "message": "{bad json"})
    recorded: list[tuple] = []
    monkeypatch.setattr(scheduler_mod, "record_job_state", lambda name, status, ms, msg="": recorded.append((name, status, msg)))
    scheduler_mod.job_poll_manual_sync()
    assert recorded and recorded[0][0] == "manual_sync_request" and recorded[0][1] == "FAIL"

    evicts = {"n": 0}
    monkeypatch.setattr(scheduler_mod, "refresh_daily_stats", lambda d, evict_cache=True: evicts.__setitem__("n", evicts["n"] + int(evict_cache)))
    monkeypatch.setattr(scheduler_mod, "_evict_cache", lambda: evicts.__setitem__("n", evicts["n"] + 1))
    monkeypatch.setattr(scheduler_mod, "_refresh_daily_new_tables", lambda _d: [])
    monkeypatch.setattr(scheduler_mod, "_refresh_period_new_tables", lambda _d, full=False: [])
    scheduler_mod.job_rolling_7_days()
    assert evicts["n"] == 1


def test_t05_activity_and_zhjx_param_validation(monkeypatch):
    with pytest.raises(HTTPException) as exc1:
        online_users.online_users("abc", None, 10, {}, None)
    assert exc1.value.status_code == 400
    with pytest.raises(HTTPException) as exc2:
        online_users.online_users(None, None, "abc", {}, None)
    assert exc2.value.status_code == 400
    with pytest.raises(HTTPException) as exc3:
        login_reports.garden_login_users("abc", None, None, None, 10, {}, None)
    assert exc3.value.status_code == 400
    with pytest.raises(HTTPException) as exc4:
        hot_stats.hourly_activity("invalid-date", {}, None)
    assert exc4.value.status_code == 400
    with pytest.raises(HTTPException) as exc5:
        hot_stats.sdk_health("2026-99-99")
    assert exc5.value.status_code == 400
    with pytest.raises(HTTPException) as exc6:
        summary_retention.retention("not-a-date", {}, None, None)
    assert exc6.value.status_code == 400
    with pytest.raises(HTTPException) as exc7:
        zhjx_service.zhjx_activity_stats({"pageSize": "abc"}, None)
    assert exc7.value.status_code == 400

    seen_limits: list[int] = []
    monkeypatch.setattr(zhjx_service, "apply_data_scope", lambda q, _u: dict(q))
    monkeypatch.setattr(zhjx_service, "_zhjx_cache", lambda _k, fn, ttl=1800: fn())
    monkeypatch.setattr(
        zhjx_service.zhjx_wide_repo,
        "select_activity_top_stats",
        lambda _s, limit=50: (seen_limits.append(limit), [])[1],
    )
    zhjx_service.zhjx_activity_stats({"pageSize": "999999"}, None)
    assert seen_limits == [200]

    prev = zhjx_service._prev_period_query({"startDate": "2026-12-10", "endDate": "2026-12-01"})
    assert prev is not None and prev["startDate"] <= prev["endDate"]


def test_t06_digest_and_export_pagination_and_no_organ_fallback(monkeypatch):
    def fake_matrix(query, _user, page_num, page_size, skip_cache=True):
        all_rows = [{"organId": i, "gardenId": i, "organName": f"O{i}", "healthScore": 20} for i in range(1, 251)]
        start = (page_num - 1) * page_size
        return {"total": len(all_rows), "rows": all_rows[start : start + page_size]}

    monkeypatch.setattr(digest_builder.organ_core, "_matrix_query", fake_matrix)
    monkeypatch.setattr(digest_builder.organ_core, "funnel", lambda _q, _u: {"l4ActiveOrgans": 100})
    _title, body = digest_builder.build_daily_risk_markdown(date(2026, 12, 28))
    assert "250 所" in body

    monkeypatch.setattr(
        digest_builder.organ_compare,
        "period_compare",
        lambda _q, _u: {
            "currFunnel": {"l4ActiveOrgans": 10, "l3LoginOrgans": 80},
            "prevFunnel": {"l4ActiveOrgans": 10, "l3LoginOrgans": 80},
            "currActSummary": {"teacherDau": 0, "activeTeachers": 0},
            "prevActSummary": {"teacherDau": 0, "activeTeachers": 0},
        },
    )
    monkeypatch.setattr(digest_builder.organ_content, "cockpit_insights", lambda *_a, **_k: {"scatterPoints": [], "cities": []})
    _wtitle, wbody = digest_builder.build_weekly_executive_markdown(date(2026, 12, 28))
    assert "**教师活跃指标**：0" in wbody

    monkeypatch.setattr(export.organ_core, "_matrix_query", fake_matrix)
    sheets = export._risk_sheets({}, {"id": 1})
    assert sheets[0]["rows"][0]["count"] == 250


def test_t07_cache_swr_expiry_version_race_and_single_miss(monkeypatch):
    fake_now = {"t": 100.0}
    monkeypatch.setattr("app.cache.time.monotonic", lambda: fake_now["t"])
    c = SingleFlightCache(maxsize=16, ttl=10, swr_factor=3)
    c._version_interval = 9999.0
    c.set("k", "v", ttl=10)
    fake_now["t"] = 131.0
    assert c.get_or_load("k", lambda: "fresh", ttl=10) == "fresh"

    c2 = SingleFlightCache(maxsize=16, ttl=60, swr_factor=0)
    c2._version_interval = 9999.0

    def loader_with_clear():
        c2.clear()
        return "stale-val"

    assert c2.get_or_load("race", loader_with_clear, ttl=60) == "stale-val"
    assert c2.get("race") is None

    c3 = SingleFlightCache(maxsize=16, ttl=60, swr_factor=0)
    c3._version_interval = 9999.0
    c3.get_or_load("m1", lambda: 123, ttl=60)
    assert c3.stats()["misses"] == 1


def test_t08_cors_and_client_ip():
    client = TestClient(app)
    r = client.options(
        "/health",
        headers={"Origin": "http://evil.21weixiao.com:8080", "Access-Control-Request-Method": "GET"},
    )
    assert "access-control-allow-origin" not in {k.lower() for k in r.headers.keys()}

    from app.rate_limit import _client_ip
    assert _client_ip({"x-real-ip": "9.9.9.9"}, "203.0.113.5") == "203.0.113.5"
    assert _client_ip({"x-real-ip": "9.9.9.9"}, "127.0.0.1") == "9.9.9.9"


def test_t09_sql_engine_dollar_whitelist_and_organ_compare_date():
    reg = SqlRegistry()
    reg.register({}, {"safe": "SELECT ${alias}.id FROM t", "bad": "SELECT ${alias}.id FROM t"})
    sql, _ = reg.build("safe", {"alias": "grs"})
    assert "grs.id" in sql
    with pytest.raises(ValueError):
        reg.build("bad", {"alias": "x; DROP TABLE y"})
    with pytest.raises(ValueError):
        reg.build("bad", {"alias": "a b"})
    with pytest.raises(HTTPException) as exc:
        organ_compare._parse_date("bad-date", date.today() - timedelta(days=1))
    assert exc.value.status_code == 400
    assert json.loads(json.dumps(common.scope_cache_dict({"provinceName": "浙江省", "timeUnit": "DAY"}))) == {"provinceName": "浙江省"}
