"""限流安全回归：受信任代理、双桶防绕过、Token 脱敏、Lua 原子 TTL 与内存降级。"""
from __future__ import annotations

import hashlib
import sys
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import main as main_mod  # noqa: E402
from app import rate_limit  # noqa: E402
from app.config import settings  # noqa: E402


@pytest.fixture(autouse=True)
def _isolated_rate_limit_settings():
    orig_enabled = settings.rate_limit_enabled
    orig_admin = settings.rate_limit_admin_per_min
    rate_limit._mem_buckets.clear()
    yield
    object.__setattr__(settings, "rate_limit_enabled", orig_enabled)
    object.__setattr__(settings, "rate_limit_admin_per_min", orig_admin)
    rate_limit._mem_buckets.clear()


def _limit(*, admin: int = 2) -> None:
    # settings 是 frozen dataclass，需用 object.__setattr__；恢复由 fixture 负责
    object.__setattr__(settings, "rate_limit_enabled", True)
    object.__setattr__(settings, "rate_limit_admin_per_min", admin)


class FakeRedis:
    """记录 eval 调用与 key 计数的最小 Redis 替身。"""

    def __init__(self) -> None:
        self.keys: dict[str, int] = {}
        self.ttls: dict[str, int] = {}
        self.scripts: list[str] = []

    def eval(self, script: str, numkeys: int, key: str, ttl: int) -> int:
        self.scripts.append(script)
        self.keys[key] = self.keys.get(key, 0) + 1
        if self.keys[key] == 1:
            self.ttls[key] = int(ttl)
        return self.keys[key]


def test_untrusted_client_ignores_spoofed_proxy_headers():
    _limit()
    fake = FakeRedis()
    with patch.object(rate_limit, "get_redis", return_value=fake):
        results = [
            rate_limit.check_rate_limit(
                "/organ/statistics/syncDailyStat",
                {"x-real-ip": "198.51.100.77"},
                "203.0.113.5",
            )[0]
            for _ in range(3)
        ]
    assert results == [True, True, False]
    assert all("ip:203.0.113.5" in k for k in fake.keys)
    assert not any("198.51.100.77" in k for k in fake.keys)


def test_trusted_proxy_uses_rightmost_non_proxy_xff():
    _limit()
    fake = FakeRedis()
    with patch.object(rate_limit, "get_redis", return_value=fake):
        rate_limit.check_rate_limit(
            "/organ/statistics/syncDailyStat",
            {"x-forwarded-for": "198.51.100.9, 10.0.0.5, 127.0.0.1"},
            "127.0.0.1",
        )
    assert any("ip:10.0.0.5" in k for k in fake.keys)
    assert not any("198.51.100.9" in k for k in fake.keys)


def test_random_tokens_cannot_bypass_ip_bucket_and_no_plaintext_token():
    _limit(admin=1)
    fake = FakeRedis()
    token = "SUPERSECRET_TOKEN_1234567890"
    with patch.object(rate_limit, "get_redis", return_value=fake):
        assert rate_limit.check_rate_limit("/organ/statistics/syncDailyStat", {"satoken": token}, "203.0.113.5")[0] is True
        # 更换随机 Token 仍应命中 *_ip 兜底桶（2x 宽限 = 2 次）
        assert rate_limit.check_rate_limit("/organ/statistics/syncDailyStat", {"satoken": "random-2"}, "203.0.113.5")[0] is True
        assert rate_limit.check_rate_limit("/organ/statistics/syncDailyStat", {"satoken": "random-3"}, "203.0.113.5")[0] is False
    assert not any(token[:16] in k or "random-" in k for k in fake.keys)
    expected_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()[:16]
    assert any(f"tok:{expected_hash}" in k for k in fake.keys)


def test_lua_atomic_incr_expire_sets_ttl():
    _limit(admin=5)
    fake = FakeRedis()
    with patch.object(rate_limit, "get_redis", return_value=fake):
        rate_limit.check_rate_limit("/organ/statistics/syncDailyStat", {}, "203.0.113.5")
    assert fake.scripts and "redis.call('INCR'" in fake.scripts[0] and "redis.call('EXPIRE'" in fake.scripts[0]
    assert set(fake.ttls.values()) == {rate_limit._WINDOW_SECONDS + 5}


def test_redis_failure_falls_back_to_bounded_memory_bucket():
    _limit(admin=2)
    with patch.object(rate_limit, "get_redis", side_effect=RuntimeError("redis offline")):
        assert rate_limit.check_rate_limit("/organ/statistics/syncDailyStat", {}, "10.0.0.1")[0] is True
        assert rate_limit.check_rate_limit("/organ/statistics/syncDailyStat", {}, "10.0.0.1")[0] is True
        assert rate_limit.check_rate_limit("/organ/statistics/syncDailyStat", {}, "10.0.0.1")[0] is False


def test_options_preflight_skips_rate_limit():
    """OPTIONS 预检请求不得消耗限流配额。"""
    with patch.object(main_mod, "check_rate_limit", side_effect=AssertionError("should not be called")):
        resp = TestClient(main_mod.app).options("/organ/statistics/syncDailyStat")
    assert resp.status_code in (200, 204, 405)


def test_round20_sensitive_webhook_and_heavy_query_buckets():
    """Round 20 新增限流桶：auth_sensitive / riskWebhook->admin / heavy_query。"""
    assert rate_limit.resolve_rate_limit_rule("/auth/changePassword", "POST") == ("auth_sensitive", 10)
    assert rate_limit.resolve_rate_limit_rule("/auth/refreshToken", "POST") == ("auth_sensitive", 10)
    assert rate_limit.resolve_rate_limit_rule("/users/42/resetPassword", "POST") == ("auth_sensitive", 10)
    assert rate_limit.resolve_rate_limit_rule("/organ/statistics/riskWebhook", "POST") == (
        "admin",
        settings.rate_limit_admin_per_min,
    )
    assert rate_limit.resolve_rate_limit_rule("/organ/statistics/riskWebhook/test", "POST") == (
        "admin",
        settings.rate_limit_admin_per_min,
    )
    assert rate_limit.resolve_rate_limit_rule("/organ/statistics/riskWebhook", "GET")[0] == "default"
    for path in (
        "/organ/statistics/cockpitInsights",
        "/organ/statistics/periodCompare",
        "/organ/statistics/organComparePage",
        "/organ/statistics/organMatrix",
        "/organ/statistics/healthDelta",
        "/organ/statistics/principalGardenCompare",
        "/organ/statistics/zhjx/contentTree",
        "/organ/statistics/zhjx/records",
        "/activity/stat/activeUsers",
    ):
        assert rate_limit.resolve_rate_limit_rule(path, "GET") == ("heavy_query", 30), path
