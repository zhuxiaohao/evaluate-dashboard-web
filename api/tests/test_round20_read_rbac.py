"""Round 20 非 /open 读接口菜单权限 RBAC 回归测试。"""
from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.main import app  # noqa: E402
from app.services import activity as activity_svc  # noqa: E402
from app.services import dashboard_auth, gcjl as gcjl_svc, organ_content, organ_core, principal as principal_svc  # noqa: E402
from test_dashboard_auth_users import FakeRedis, FakeUserDB  # noqa: E402


@pytest.fixture()
def rbac_env(monkeypatch):
    fake_redis = FakeRedis()
    fake_db = FakeUserDB()
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_USER", "admin")
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_PASS", "AdminPass2026")
    monkeypatch.setattr(dashboard_auth, "_get_redis", lambda: fake_redis)
    monkeypatch.setattr(dashboard_auth, "db", fake_db)
    monkeypatch.setattr("app.auth.get_redis", lambda: fake_redis)
    monkeypatch.setattr("app.rate_limit.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    dashboard_auth.init_user_table_and_seed()

    # Stub all read services so tests validate RBAC cleanly without external DB
    monkeypatch.setattr(organ_core, "salesperson_summary", lambda *a, **k: [])
    monkeypatch.setattr(organ_core, "organ_matrix", lambda *a, **k: {"total": 0, "rows": []})
    monkeypatch.setattr(organ_core, "organ_matrix_row", lambda *a, **k: {"organId": 10})
    monkeypatch.setattr(organ_core, "funnel", lambda *a, **k: {"l1TotalOrgans": 0})
    monkeypatch.setattr(organ_core, "module_trend", lambda *a, **k: [])
    monkeypatch.setattr(organ_core, "login_trend", lambda *a, **k: [])
    monkeypatch.setattr(organ_core, "health_delta", lambda *a, **k: [])
    monkeypatch.setattr(organ_core, "organ_benchmark", lambda *a, **k: {})
    monkeypatch.setattr(organ_core, "risk_digest", lambda *a, **k: [])
    monkeypatch.setattr(organ_core, "teacher_daily_stats", lambda *a, **k: {"total": 0, "rows": []})
    monkeypatch.setattr(organ_core, "teacher_timeline", lambda *a, **k: [])
    monkeypatch.setattr(organ_core, "get_follow_ups", lambda *a, **k: [])
    monkeypatch.setattr(organ_core, "sync_history", lambda *a, **k: [])
    monkeypatch.setattr(organ_content, "cockpit_insights_response_key", lambda *a, **k: (None, 0))
    monkeypatch.setattr(organ_content, "cockpit_insights", lambda *a, **k: {"sampleCount": 0})
    monkeypatch.setattr(organ_content, "jnc_style_usage", lambda *a, **k: {})
    monkeypatch.setattr(organ_content, "module_semester_coverage", lambda *a, **k: {})
    monkeypatch.setattr(organ_content, "covered_gardens", lambda *a, **k: {"total": 0, "rows": []})
    monkeypatch.setattr(organ_content, "covered_garden_classes", lambda *a, **k: [])
    monkeypatch.setattr(organ_content, "parent_engagement", lambda *a, **k: {})
    monkeypatch.setattr(organ_content, "parent_engagement_trend", lambda *a, **k: [])
    monkeypatch.setattr(organ_content, "zhjx_stats", lambda *a, **k: [])
    monkeypatch.setattr(organ_content, "zhjx_overview", lambda *a, **k: {})
    monkeypatch.setattr(activity_svc, "activity_summary", lambda *a, **k: {"dau": 0})
    monkeypatch.setattr(activity_svc, "activity_trend", lambda *a, **k: [])
    monkeypatch.setattr(activity_svc, "retention", lambda *a, **k: {})
    monkeypatch.setattr(activity_svc, "hourly_activity", lambda *a, **k: [])
    monkeypatch.setattr(activity_svc, "active_users", lambda *a, **k: {"total": 0, "rows": []})
    monkeypatch.setattr(activity_svc, "garden_login_summary_response_key", lambda *a, **k: (None, 0))
    monkeypatch.setattr(activity_svc, "garden_login_summary", lambda *a, **k: [])
    monkeypatch.setattr(activity_svc, "sdk_health", lambda *a, **k: [])
    monkeypatch.setattr(activity_svc, "count_online_users", lambda *a, **k: 0)
    monkeypatch.setattr(activity_svc, "count_online_users_for_organ", lambda *a, **k: 0)
    monkeypatch.setattr(gcjl_svc, "student_list", lambda *a, **k: [])
    monkeypatch.setattr(gcjl_svc, "teacher_list", lambda *a, **k: [])
    monkeypatch.setattr(principal_svc, "principal_scope", lambda u: {"organId": 10, "gardens": [{"gardenId": 20}]})
    monkeypatch.setattr(principal_svc, "class_summary", lambda *a, **k: [])
    monkeypatch.setattr(principal_svc, "principal_module_board", lambda *a, **k: {})
    monkeypatch.setattr(principal_svc, "class_students", lambda *a, **k: [])
    monkeypatch.setattr(principal_svc, "principal_garden_compare", lambda *a, **k: [])
    return fake_db, fake_redis


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    resp = client.post("/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200
    return {"Authorization": f"Bearer {resp.json()['data']['token']}"}


def test_viewer_only_overview_read_rbac(rbac_env):
    client = TestClient(app)
    sa_headers = _login(client, "admin", "AdminPass2026")
    create_resp = client.post(
        "/users",
        headers=sa_headers,
        json={
            "username": "viewer_ov_only",
            "password": "ViewerPass2026",
            "displayName": "总览只读",
            "role": "VIEWER",
            "menuPermissions": ["overview"],
        },
    )
    assert create_resp.status_code == 200
    v_headers = _login(client, "viewer_ov_only", "ViewerPass2026")

    # overview 首页所需读接口全部返回 200
    overview_paths = (
        "/organ/statistics/salespersonSummary",
        "/organ/statistics/organMatrix",
        "/organ/statistics/funnel",
        "/organ/statistics/trend",
        "/organ/statistics/loginTrend",
        "/organ/statistics/cockpitInsights",
        "/organ/statistics/jncStyleUsage",
        "/organ/statistics/moduleSemesterCoverage?module=TYSG",
        "/organ/statistics/coveredGardens?module=TYSG",
        "/organ/statistics/coveredGardenClasses?module=TYSG&gardenId=1",
        "/activity/stat/summary",
        "/activity/stat/trend",
    )
    for path in overview_paths:
        assert client.get(path, headers=v_headers).status_code == 200, path

    # 未授权模块的读接口全部返回 403
    forbidden_paths = (
        "/organ/statistics/teachers",
        "/organ/statistics/teacherTimeline?teacherId=1",
        "/organ/statistics/followUp?organId=1",
        "/organ/statistics/syncStatus",
        "/organ/statistics/healthDelta",
        "/organ/statistics/riskDigest",
        "/organ/statistics/onboarding",
        "/organ/statistics/periodCompare",
        "/organ/statistics/organComparePage",
        "/organ/statistics/zhjx",
        "/organ/statistics/zhjx/overview",
        "/organ/statistics/parentEngagement",
        "/activity/stat/activeUsers",
        "/activity/stat/hourlyUsers",
        "/activity/stat/onlineUsers",
        "/activity/stat/gardenLoginSummary",
        "/activity/stat/retention",
        "/activity/stat/sdkHealth",
        "/statistics/studentList?recordId=1",
        "/statistics/teacherList?recordId=1",
    )
    for path in forbidden_paths:
        assert client.get(path, headers=v_headers).status_code == 403, path

    # /open 路径不受菜单拦截，仍返回 200
    assert client.get("/organ/statistics/teachers/open").status_code == 200
    assert client.get("/activity/stat/activeUsers/open").status_code == 200


def test_principal_role_allowed_on_principal_portal_endpoints(rbac_env):
    client = TestClient(app)
    sa_headers = _login(client, "admin", "AdminPass2026")
    create_resp = client.post(
        "/users",
        headers=sa_headers,
        json={
            "username": "principal_1",
            "password": "PrincipalPass2026",
            "displayName": "张园长",
            "role": "PRINCIPAL",
            "organId": 10,
            "gardenId": 20,
            "menuPermissions": [],
        },
    )
    assert create_resp.status_code == 200
    p_headers = _login(client, "principal_1", "PrincipalPass2026")

    for path in (
        "/organ/statistics/principalScope",
        "/organ/statistics/principalModuleBoard",
        "/organ/statistics/principalGardenCompare",
        "/organ/statistics/organMatrixRow?organId=10&gardenId=20",
        "/organ/statistics/trend",
        "/organ/statistics/teachers",
        "/organ/statistics/classSummary",
        "/organ/statistics/classStudents?classId=1",
        "/organ/statistics/parentEngagement",
        "/activity/stat/summary",
        "/activity/stat/retention",
        "/activity/stat/trend",
        "/activity/stat/hourly",
        "/activity/online/count",
    ):
        assert client.get(path, headers=p_headers).status_code == 200, path

    # 平台专属接口仍拒绝 PRINCIPAL
    for path in (
        "/organ/statistics/organMatrix",
        "/organ/statistics/syncStatus",
        "/organ/statistics/followUp?organId=10",
        "/activity/stat/activeUsers",
    ):
        assert client.get(path, headers=p_headers).status_code == 403, path
