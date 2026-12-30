"""可观测性中间件、/ready 就绪探针、/internal/metrics 与分级限流回归测试。"""
from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import MagicMock, patch

from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import cache as cache_mod  # noqa: E402
from app import db as db_mod  # noqa: E402
from app import main as main_mod  # noqa: E402
from app import rate_limit  # noqa: E402
from app.config import settings  # noqa: E402


def test_observability_headers_and_swagger_disabled():
    client = TestClient(main_mod.app)
    resp = client.get("/health", headers={"X-Request-ID": "req-abc-123"})
    assert resp.status_code == 200
    assert resp.headers.get("X-Request-ID") == "req-abc-123"
    assert resp.headers.get("X-Response-Time-Ms") is not None
    assert client.get("/docs").status_code == 404
    assert client.get("/openapi.json").status_code == 404


def test_ready_probe_ok_and_503_on_failure():
    from contextlib import contextmanager

    client = TestClient(main_mod.app)
    fake_redis = MagicMock()
    fake_redis.ping.return_value = True
    fake_conn = MagicMock()
    base_redis = MagicMock()

    @contextmanager
    def _fake_connection(pool="ro", timeout=30.0):
        assert pool in ("ro", "rw") and timeout == 2.0
        yield fake_conn

    with (
        patch.object(db_mod, "connection", _fake_connection),
        patch("app.auth.get_redis", return_value=base_redis),
        patch("app.main.redis.Redis", return_value=fake_redis),
    ):
        resp = client.get("/ready")
        assert resp.status_code == 200
        assert resp.json()["status"] == "READY"

    @contextmanager
    def _broken_connection(pool="ro", timeout=30.0):
        raise RuntimeError("db down")
        yield  # pragma: no cover

    with (
        patch.object(db_mod, "connection", _broken_connection),
        patch("app.auth.get_redis", return_value=base_redis),
        patch("app.main.redis.Redis", return_value=fake_redis),
    ):
        resp = client.get("/ready")
        assert resp.status_code == 503
        assert resp.json()["status"] == "NOT_READY"
        assert resp.json()["checks"]["mysqlRo"]["ok"] is False


def test_http_exception_handler_includes_request_id():
    client = TestClient(main_mod.app)
    resp = client.get("/__not_exist_for_test__", headers={"X-Request-ID": "req-404-xyz"})
    assert resp.status_code == 404
    assert resp.headers.get("X-Request-ID") == "req-404-xyz"
    assert resp.json()["requestId"] == "req-404-xyz"


def test_cache_and_pool_stats_and_metrics_auth():
    c = cache_mod.SingleFlightCache(maxsize=2, ttl=60)
    assert c.get("k1") is None
    c.set("k1", {"v": 1})
    assert c.get("k1") == {"v": 1}
    c.set("k2", {"v": 2})
    c.set("k3", {"v": 3})
    st = c.stats()
    assert st["hits"] == 1
    assert st["misses"] == 1
    assert st["evictions"] == 1
    assert st["size"] == 2

    pool_st = db_mod.RO_POOL.stats()
    assert {"poolSize", "created", "idle", "inUse"}.issubset(pool_st.keys())

    client = TestClient(main_mod.app)
    # 携带公网转发头时拒绝未认证访问
    denied = client.get("/internal/metrics", headers={"X-Forwarded-For": "1.2.3.4"})
    assert denied.status_code == 403


def test_rate_limit_blocks_excess_requests_with_retry_after():
    rate_limit._mem_buckets.clear()
    orig_admin = settings.rate_limit_admin_per_min
    orig_enabled = settings.rate_limit_enabled
    object.__setattr__(settings, "rate_limit_enabled", True)
    object.__setattr__(settings, "rate_limit_admin_per_min", 2)
    try:
        with patch.object(rate_limit, "get_redis", side_effect=RuntimeError("redis offline")):
            ok1, _, rule = rate_limit.check_rate_limit("/organ/statistics/syncDailyStat", {}, "10.0.0.1")
            ok2, _, _ = rate_limit.check_rate_limit("/organ/statistics/syncDailyStat", {}, "10.0.0.1")
            ok3, retry_after, _ = rate_limit.check_rate_limit("/organ/statistics/syncDailyStat", {}, "10.0.0.1")
            assert rule == "admin"
            assert ok1 is True and ok2 is True and ok3 is False
            assert retry_after >= 1
    finally:
        object.__setattr__(settings, "rate_limit_admin_per_min", orig_admin)
        object.__setattr__(settings, "rate_limit_enabled", orig_enabled)
        rate_limit._mem_buckets.clear()


def test_global_exception_handler_preserves_request_id():
    from fastapi import APIRouter

    router = APIRouter()

    @router.get("/__test_boom__")
    def _boom():
        raise RuntimeError("boom")

    main_mod.app.include_router(router)
    try:
        client = TestClient(main_mod.app, raise_server_exceptions=False)
        resp = client.get("/__test_boom__", headers={"X-Request-ID": "req-boom-999"})
        assert resp.status_code == 500
        assert resp.headers.get("X-Request-ID") == "req-boom-999"
        assert resp.json()["requestId"] == "req-boom-999"
    finally:
        main_mod.app.router.routes = [r for r in main_mod.app.router.routes if getattr(r, "path", "") != "/__test_boom__"]


def test_swr_serves_stale_and_refreshes_in_background():
    import time

    c = cache_mod.SingleFlightCache(maxsize=8, ttl=1, swr_factor=6)
    calls = []

    def loader():
        calls.append(1)
        return {"v": len(calls)}

    assert c.get_or_load("swr-k", loader, ttl=1) == {"v": 1}
    # 强行将软 TTL 置过期、硬 TTL 仍有效
    with c._lock:
        _, hard, frozen = c._data["swr-k"]
        c._data["swr-k"] = (time.monotonic() - 1.0, hard, frozen)
    # 应立刻返回旧值并触发后台单飞刷新
    assert c.get_or_load("swr-k", loader, ttl=1) == {"v": 1}
    deadline = time.monotonic() + 2.0
    while time.monotonic() < deadline and len(calls) < 2:
        time.sleep(0.02)
    assert len(calls) == 2
    assert c.get_or_load("swr-k", loader, ttl=1) == {"v": 2}
    assert c.stats()["staleHits"] == 1


def test_cached_ok_response_bytes_and_gzip():
    import gzip
    import json
    from starlette.requests import Request
    from app.responses import cached_ok_response

    payload = {"items": ["x" * 200 for _ in range(15)]}
    calls = []

    def loader():
        calls.append(1)
        return payload

    def make_req(accept_enc: str) -> Request:
        headers = [(b"accept-encoding", accept_enc.encode("ascii"))] if accept_enc else []
        return Request({"type": "http", "method": "GET", "path": "/t", "headers": headers})

    cache_mod.cache.clear_prefix("test:resp:")
    r_gz = cached_ok_response(make_req("gzip, deflate"), "test:resp:big", loader, ttl=60)
    assert r_gz.headers.get("content-encoding") == "gzip"
    assert r_gz.headers.get("vary") == "Accept-Encoding"
    assert r_gz.body[:2] == b"\x1f\x8b"
    assert json.loads(gzip.decompress(r_gz.body).decode("utf-8"))["data"] == payload

    r_plain = cached_ok_response(make_req(""), "test:resp:big", loader, ttl=60)
    assert r_plain.headers.get("content-encoding") is None
    assert json.loads(r_plain.body.decode("utf-8"))["data"] == payload
    assert len(calls) == 1
    cache_mod.cache.clear_prefix("test:resp:")


def test_activity_summary_parallel_assembly_and_period_compare_key():
    from app.auth import open_scope
    from app.repositories import mappers
    from app.services import activity, organ_compare

    for sid, params in (
        ("selectActivitySummaryAct", {"statDate": "2026-12-25", "q": {}}),
        ("selectActivitySummaryTeachers", {"q": {"salesperson": "张三"}}),
        ("selectActivitySummaryParents", {"q": {"gardenId": 5722}}),
        ("selectActivitySummaryBehavior", {"statDate": "2026-12-25", "q": {}}),
        ("selectActivitySummaryLogin", {"statDate": "2026-12-25", "q": {"gardenId": 5722}}),
    ):
        sql, _ = mappers.build(sid, params)
        assert "SELECT" in sql.upper(), f"{sid} build failed"

    assembled = activity._assemble_activity_summary(
        "2026-12-25",
        {
            "dau": 10, "wau": 20, "mau": 30,
            "activeTeachers": 8, "activeParents": 2,
            "wauTeachers": 15, "wauParents": 5,
            "mauTeachers": 22, "mauParents": 8,
            "totalDurationSeconds": 633, "teacherDurationSeconds": 453, "parentDurationSeconds": 180,
        },
        total_teachers=4,
        total_parents=10,
        bh={"dailyBehaviorUsers": 9, "dailyParentLoginUsers": 2},
        lg={"dailyLoginUsers": 6},
    )
    assert len(assembled) == 31
    assert assembled["teacherActiveRate"] == 100.0
    assert assembled["parentActiveRate"] == 20.0
    assert assembled["totalDurationMinutes"] == 10.6
    assert assembled["avgDurationMinutes"] == 1.1

    with open_scope():
        rk, ttl = organ_compare.period_compare_response_key({"startDate": "2026-12-19", "endDate": "2026-12-25"}, None)
        assert rk and rk.startswith("resp:periodCompare:") and ttl > 0
        rk_fuzzy, ttl_fuzzy = organ_compare.period_compare_response_key({"organName": "示范"}, None)
        assert rk_fuzzy is None and ttl_fuzzy == 0
