"""Round 18 导出接口菜单权限闭环与风险 Webhook 匿名入口收口测试。"""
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
    monkeypatch.setattr(organ_core, "get_risk_webhook_config", lambda: {"enabled": False, "webhookUrl": ""})
    monkeypatch.setattr(organ_core, "funnel", lambda *a, **k: {})
    monkeypatch.setattr(organ_core, "salesperson_summary", lambda *a, **k: [])
    monkeypatch.setattr(organ_core, "export_organ_matrix", lambda *a, **k: [])
    monkeypatch.setattr(organ_core, "_matrix_query", lambda *a, **k: {"rows": [], "total": 0})
    dashboard_auth.init_user_table_and_seed()
    return fake_db, fake_redis


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    resp = client.post("/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['data']['token']}"}


def test_risk_webhook_open_removed_and_requires_risk_permission(env):
    client = TestClient(app)
    sa_headers = _login(client, "admin", "AdminPass2026")

    # /open 匿名路径已彻底移除
    assert client.get("/organ/statistics/riskWebhook/open").status_code == 404
    # 未登录访问返回 401
    assert client.get("/organ/statistics/riskWebhook").status_code == 401

    # 创建仅含 overview 权限的 VIEWER
    create_viewer = client.post(
        "/users",
        headers=sa_headers,
        json={
            "username": "viewer_overview",
            "password": "ViewerPass2026",
            "displayName": "只读观察员",
            "role": "VIEWER",
            "menuPermissions": ["overview"],
        },
    )
    assert create_viewer.status_code == 200
    viewer_headers = _login(client, "viewer_overview", "ViewerPass2026")

    # 无 risk 权限调用 riskWebhook 与 exportRiskDigest 均返回 403
    assert client.get("/organ/statistics/riskWebhook", headers=viewer_headers).status_code == 403
    assert client.post("/organ/statistics/exportRiskDigest", headers=viewer_headers, json={}).status_code == 403

    # SUPER_ADMIN 正常放行
    assert client.get("/organ/statistics/riskWebhook", headers=sa_headers).status_code == 200


def test_export_endpoints_enforce_menu_permissions(env):
    client = TestClient(app)
    sa_headers = _login(client, "admin", "AdminPass2026")

    create_viewer = client.post(
        "/users",
        headers=sa_headers,
        json={
            "username": "viewer_only_ov",
            "password": "ViewerPass2026",
            "displayName": "总览观察员",
            "role": "VIEWER",
            "menuPermissions": ["overview"],
        },
    )
    assert create_viewer.status_code == 200
    viewer_headers = _login(client, "viewer_only_ov", "ViewerPass2026")

    # 仅含 overview 时，无权限的导出接口返回 403
    assert client.post("/organ/statistics/exportTeachers", headers=viewer_headers, json={}).status_code == 403
    assert client.post("/organ/statistics/exportMatrix", headers=viewer_headers, json={}).status_code == 403
    assert client.post("/organ/statistics/exportPeriodCompare", headers=viewer_headers, json={}).status_code == 403
    assert client.post("/organ/statistics/exportSummary", headers=viewer_headers, json={}).status_code == 403
    assert client.post("/organ/statistics/exportRiskDigest", headers=viewer_headers, json={}).status_code == 403

    # exportExecutivePack 允许 overview 放行并输出合法 xlsx
    pack_resp = client.post("/organ/statistics/exportExecutivePack", headers=viewer_headers, json={})
    assert pack_resp.status_code == 200
    assert pack_resp.content[:4] == b"PK\x03\x04"


def test_trigger_digest_preview_enforces_menu_permissions(env, monkeypatch):
    from app.services import digest_builder

    monkeypatch.setattr(digest_builder, "build_daily_risk_markdown", lambda: ("日报", "内容"))
    client = TestClient(app)
    sa_headers = _login(client, "admin", "AdminPass2026")

    # 未登录返回 401
    assert client.post("/organ/statistics/triggerDigestPreview", json={"type": "daily_risk", "dryRun": True}).status_code == 401

    # 无 risk/ops 权限的 ADMIN 被拒绝（403）
    assert client.post(
        "/users",
        headers=sa_headers,
        json={
            "username": "admin_no_ops",
            "password": "AdminPass2026",
            "displayName": "无运维管理员",
            "role": "ADMIN",
            "menuPermissions": ["overview"],
        },
    ).status_code == 200
    no_ops_headers = _login(client, "admin_no_ops", "AdminPass2026")
    assert client.post("/organ/statistics/triggerDigestPreview", headers=no_ops_headers, json={"type": "daily_risk", "dryRun": True}).status_code == 403

    # 含 risk 权限的 ADMIN 放行预览
    assert client.post(
        "/users",
        headers=sa_headers,
        json={
            "username": "admin_risk",
            "password": "AdminPass2026",
            "displayName": "风险管理员",
            "role": "ADMIN",
            "menuPermissions": ["risk"],
        },
    ).status_code == 200
    risk_headers = _login(client, "admin_risk", "AdminPass2026")
    ok_resp = client.post("/organ/statistics/triggerDigestPreview", headers=risk_headers, json={"type": "daily_risk", "dryRun": True})
    assert ok_resp.status_code == 200
    assert ok_resp.json()["data"]["dryRun"] is True

    # SUPER_ADMIN 自动放行
    assert client.post("/organ/statistics/triggerDigestPreview", headers=sa_headers, json={"type": "daily_risk", "dryRun": True}).status_code == 200
