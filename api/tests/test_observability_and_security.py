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
    client = TestClient(main_mod.app)
    fake_redis = MagicMock()
    fake_redis.ping.return_value = True
    with (
        patch.object(db_mod, "query_one", return_value={"ok": 1}),
        patch("app.auth.get_redis", return_value=fake_redis),
    ):
        resp = client.get("/ready")
        assert resp.status_code == 200
        assert resp.json()["status"] == "READY"

    with (
        patch.object(db_mod, "query_one", side_effect=RuntimeError("db down")),
        patch("app.auth.get_redis", return_value=fake_redis),
    ):
        resp = client.get("/ready")
        assert resp.status_code == 503
        assert resp.json()["status"] == "NOT_READY"
        assert resp.json()["checks"]["mysqlRo"]["ok"] is False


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
