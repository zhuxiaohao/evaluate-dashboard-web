"""Round 11 独立账号安全加固单元测试。"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.main import app  # noqa: E402
from app.services import dashboard_auth  # noqa: E402
from test_dashboard_auth_users import FakeRedis, FakeUserDB  # noqa: E402


@pytest.fixture()
def env(monkeypatch):
    fake_redis = FakeRedis()
    fake_db = FakeUserDB()
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_USER", "admin")
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_PASS", "AdminPass2026")
    monkeypatch.setattr(dashboard_auth, "_get_redis", lambda: fake_redis)
    monkeypatch.setattr(dashboard_auth, "db", fake_db)
    monkeypatch.setattr("app.auth.get_redis", lambda: fake_redis)
    monkeypatch.setattr("app.rate_limit.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    dashboard_auth.init_user_table_and_seed()
    return fake_db, fake_redis


def test_forged_xff_cannot_bypass_lockout(env):
    client = TestClient(app)
    for i in range(5):
        resp = client.post(
            "/auth/login",
            headers={"X-Forwarded-For": f"10.0.0.{i + 1}"},
            json={"username": "admin", "password": "WrongPassword1"},
        )
        assert resp.status_code == 401
    locked = client.post(
        "/auth/login",
        headers={"X-Forwarded-For": "10.0.0.99"},
        json={"username": "admin", "password": "AdminPass2026"},
    )
    assert locked.status_code == 429


def test_admin_cannot_manage_or_create_super_admin(env):
    client = TestClient(app)
    admin_login = client.post("/auth/login", json={"username": "admin", "password": "AdminPass2026"})
    sa_data = admin_login.json()["data"]
    sa_id = sa_data["user"]["id"]
    sa_headers = {"Authorization": f"Bearer {sa_data['token']}"}

    create_sub = client.post(
        "/users",
        headers=sa_headers,
        json={
            "username": "sub_admin",
            "password": "SubAdmin2026",
            "displayName": "普通管理员",
            "role": "ADMIN",
            "menuPermissions": ["overview", "userManage"],
        },
    )
    assert create_sub.status_code == 200
    sub_login = client.post("/auth/login", json={"username": "sub_admin", "password": "SubAdmin2026"})
    sub_headers = {"Authorization": f"Bearer {sub_login.json()['data']['token']}"}

    # 普通 ADMIN 不能创建 SUPER_ADMIN
    r1 = client.post(
        "/users",
        headers=sub_headers,
        json={
            "username": "evil_sa",
            "password": "EvilPassword1",
            "displayName": "越权超管",
            "role": "SUPER_ADMIN",
        },
    )
    assert r1.status_code == 403

    # 普通 ADMIN 不能重置/编辑/禁用/删除 SUPER_ADMIN
    assert client.post(f"/users/{sa_id}/resetPassword", headers=sub_headers, json={"newPassword": "NewPassword1"}).status_code == 403
    assert client.put(f"/users/{sa_id}", headers=sub_headers, json={"displayName": "hacked"}).status_code == 403
    assert client.put(f"/users/{sa_id}/status", headers=sub_headers, json={"status": 0}).status_code == 403
    assert client.delete(f"/users/{sa_id}", headers=sub_headers).status_code == 403


def test_update_status_invalid_type_returns_400(env):
    client = TestClient(app)
    sa_login = client.post("/auth/login", json={"username": "admin", "password": "AdminPass2026"})
    sa_id = sa_login.json()["data"]["user"]["id"]
    sa_headers = {"Authorization": f"Bearer {sa_login.json()['data']['token']}"}

    assert client.put(f"/users/{sa_id}/status", headers=sa_headers, json={"status": "abc"}).status_code == 400
    assert client.put(f"/users/{sa_id}/status", headers=sa_headers, json={"status": True}).status_code == 400


def test_auth_me_skips_redis_refresh_when_unchanged(env, monkeypatch):
    client = TestClient(app)
    sa_login = client.post("/auth/login", json={"username": "admin", "password": "AdminPass2026"})
    sa_headers = {"Authorization": f"Bearer {sa_login.json()['data']['token']}"}

    calls = {"count": 0}
    orig = dashboard_auth.refresh_user_sessions

    def spy(user_vo):
        calls["count"] += 1
        return orig(user_vo)

    monkeypatch.setattr(dashboard_auth, "refresh_user_sessions", spy)
    me = client.get("/auth/me", headers=sa_headers)
    assert me.status_code == 200
    assert calls["count"] == 0
