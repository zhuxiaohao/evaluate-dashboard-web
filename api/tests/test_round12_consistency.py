"""Round 12 前后端一致性与安全限流回归测试。"""
from __future__ import annotations

import re
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.main import app  # noqa: E402
from app.rate_limit import resolve_rate_limit_rule  # noqa: E402
from app.services import dashboard_auth  # noqa: E402
from test_dashboard_auth_users import FakeRedis, FakeUserDB  # noqa: E402


def _parse_frontend_nav(nav_path: Path) -> list[tuple[str, str, list[tuple[str, str]]]]:
    text = nav_path.read_text(encoding="utf-8")
    m = re.search(r"export const NAV_GROUPS: NavGroupConfig\[\] = \[(.*?)\n\]\n\nconst VALID_VIEW_SET", text, re.S)
    assert m, "NAV_GROUPS block not found in nav.tsx"
    block = m.group(1)
    # 按顶层 group 拆分（行首 2 空格的 "{"）
    group_chunks = re.split(r"(?m)^  \{\n", block)
    groups: list[tuple[str, str, list[tuple[str, str]]]] = []
    for chunk in group_chunks[1:]:
        gm = re.search(r"key:\s*'([^']+)'\s*,\s*\n\s*title:\s*'([^']+)'", chunk)
        assert gm, f"group header not found in chunk: {chunk[:120]}"
        gkey, gtitle = gm.group(1), gm.group(2)
        items = re.findall(
            r"key:\s*'([^']+)'(?:\s+as const)?\s*,\s*\n\s*label:\s*'([^']+)'",
            chunk,
        )
        groups.append((gkey, gtitle, items))
    return groups


def test_menu_catalog_matches_frontend_nav():
    nav_path = ROOT.parent / "web" / "src" / "constants" / "nav.tsx"
    assert nav_path.exists(), f"missing {nav_path}"
    fe_groups = _parse_frontend_nav(nav_path)
    be_groups = [
        (g["key"], g["title"], [(it["key"], it["label"]) for it in g["items"]])
        for g in dashboard_auth.MENU_CATALOG
    ]
    assert fe_groups == be_groups


def test_rate_limit_rules_for_auth_and_users():
    assert resolve_rate_limit_rule("/auth/login", "POST") == ("auth_login", 30)
    assert resolve_rate_limit_rule("/system/auth/login", "POST") == ("auth_login", 30)
    assert resolve_rate_limit_rule("/users", "POST") == ("users_admin", 30)
    assert resolve_rate_limit_rule("/users/1/permissions", "PUT") == ("users_admin", 30)
    assert resolve_rate_limit_rule("/users/1", "DELETE") == ("users_admin", 30)
    assert resolve_rate_limit_rule("/users", "GET")[0] == "default"


class PagedFakeUserDB(FakeUserDB):
    def query(self, sql: str, args=None, pool: str = "rw"):
        rows = super().query(sql, args, pool)
        if args and "LIMIT %s OFFSET %s" in sql and len(args) >= 2:
            limit, offset = int(args[-2]), int(args[-1])
            return rows[offset : offset + limit]
        return rows


@pytest.fixture()
def auth_env(monkeypatch):
    fake_redis = FakeRedis()
    fake_db = PagedFakeUserDB()
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_USER", "admin")
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_PASS", "AdminPass2026")
    monkeypatch.setattr(dashboard_auth, "_get_redis", lambda: fake_redis)
    monkeypatch.setattr(dashboard_auth, "db", fake_db)
    monkeypatch.setattr("app.auth.get_redis", lambda: fake_redis)
    monkeypatch.setattr("app.rate_limit.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    dashboard_auth.init_user_table_and_seed()
    return fake_db


def test_list_users_returns_full_stats_ignoring_page_size(auth_env):
    client = TestClient(app)
    login = client.post("/auth/login", json={"username": "admin", "password": "AdminPass2026"})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['data']['token']}"}

    r1 = client.post(
        "/users",
        headers=headers,
        json={"username": "op_user1", "password": "UserPass2026", "displayName": "运营一", "role": "OPERATOR"},
    )
    assert r1.status_code == 200
    r2 = client.post(
        "/users",
        headers=headers,
        json={"username": "viewer1", "password": "UserPass2026", "displayName": "只读一", "role": "VIEWER"},
    )
    assert r2.status_code == 200
    viewer_id = r2.json()["data"]["id"]
    assert client.put(f"/users/{viewer_id}/status", headers=headers, json={"status": 0}).status_code == 200

    res = client.get("/users?pageNum=1&pageSize=1", headers=headers)
    assert res.status_code == 200
    data = res.json()["data"]
    assert len(data["rows"]) == 1
    assert data["stats"] == {
        "total": 3,
        "activeCount": 2,
        "disabledCount": 1,
        "adminCount": 1,
    }
    assert data["summary"]["totalCount"] == 3
