"""Round 17 后端菜单权限闭环与多标签页续签宽限期测试。"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.main import app  # noqa: E402
from app.services import dashboard_auth, organ_core  # noqa: E402
from test_dashboard_auth_users import FakeRedis, FakeUserDB  # noqa: E402


class GraceTrackingRedis(FakeRedis):
    def __init__(self):
        super().__init__()
        self.expired_ttls: dict[str, int] = {}

    def expire(self, key: str, ttl: int):
        if key in self.kv or key in self.sets:
            self.expired_ttls[key] = ttl
            return True
        return False


@pytest.fixture()
def env(monkeypatch):
    fake_redis = GraceTrackingRedis()
    fake_db = FakeUserDB()
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_USER", "admin")
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_PASS", "AdminPass2026")
    monkeypatch.setattr(dashboard_auth, "_get_redis", lambda: fake_redis)
    monkeypatch.setattr(dashboard_auth, "db", fake_db)
    monkeypatch.setattr("app.auth.get_redis", lambda: fake_redis)
    monkeypatch.setattr("app.rate_limit.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    monkeypatch.setattr(organ_core, "sync_recent_days", lambda days, user: {"days": days, "ok": True})
    monkeypatch.setattr(organ_core, "save_risk_webhook_config", lambda body: {"saved": True})
    dashboard_auth.init_user_table_and_seed()
    return fake_db, fake_redis


def _login(client: TestClient, username: str, password: str) -> tuple[str, dict[str, str]]:
    resp = client.post("/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200
    token = resp.json()["data"]["token"]
    return token, {"Authorization": f"Bearer {token}"}


def test_menu_permissions_guard_write_endpoints(env):
    client = TestClient(app)
    _, sa_headers = _login(client, "admin", "AdminPass2026")

    # 创建无 ops / risk 权限的 ADMIN 账号
    create_limited = client.post(
        "/users",
        headers=sa_headers,
        json={
            "username": "limited_admin",
            "password": "LimitedPass2026",
            "displayName": "受限管理员",
            "role": "ADMIN",
            "menuPermissions": ["overview"],
        },
    )
    assert create_limited.status_code == 200
    _, limited_headers = _login(client, "limited_admin", "LimitedPass2026")

    assert client.post("/organ/statistics/syncDailyStat?days=7", headers=limited_headers).status_code == 403
    assert client.post("/organ/statistics/riskWebhook", headers=limited_headers, json={}).status_code == 403

    # SUPER_ADMIN 自动放行
    sa_sync = client.post("/organ/statistics/syncDailyStat?days=7", headers=sa_headers)
    assert sa_sync.status_code == 200

    # 创建具备 ops 权限的 OPERATOR 账号，应放行 syncDailyStat，拦截 riskWebhook
    create_ops = client.post(
        "/users",
        headers=sa_headers,
        json={
            "username": "ops_only",
            "password": "OpsPass2026",
            "displayName": "运维专员",
            "role": "OPERATOR",
            "menuPermissions": ["ops"],
        },
    )
    assert create_ops.status_code == 200
    _, ops_headers = _login(client, "ops_only", "OpsPass2026")

    assert client.post("/organ/statistics/syncDailyStat?days=7", headers=ops_headers).status_code == 200
    assert client.post("/organ/statistics/riskWebhook", headers=ops_headers, json={}).status_code == 403


def test_refresh_token_grace_period_and_logout_immediate_revoke(env):
    _, fake_redis = env
    client = TestClient(app)
    old_token, old_headers = _login(client, "admin", "AdminPass2026")

    refresh = client.post("/auth/refreshToken", headers=old_headers)
    assert refresh.status_code == 200
    new_token = refresh.json()["data"]["token"]
    new_headers = {"Authorization": f"Bearer {new_token}"}

    # 旧 token 进入 30 秒宽限期，仍可通过 /auth/me；新 token 立即可用
    old_key = dashboard_auth._token_redis_key(old_token)
    assert fake_redis.expired_ttls.get(old_key) == 30
    assert client.get("/auth/me", headers=old_headers).status_code == 200
    assert client.get("/auth/me", headers=new_headers).status_code == 200

    # 调用登出后立即失效返回 401
    assert client.post("/auth/logout", headers=new_headers).status_code == 200
    assert client.get("/auth/me", headers=new_headers).status_code == 401
