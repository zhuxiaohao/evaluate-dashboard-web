"""独立账号系统与用户菜单权限管理单元测试（内存 Fake DB + Fake Redis）。"""
from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.main import app  # noqa: E402
from app.services import dashboard_auth  # noqa: E402


class FakeRedis:
    def __init__(self):
        self.kv: dict[str, str] = {}
        self.sets: dict[str, set[str]] = {}

    def get(self, key: str):
        return self.kv.get(key)

    def setex(self, key: str, _ttl: int, value: str):
        self.kv[key] = value

    def delete(self, key: str):
        self.kv.pop(key, None)
        self.sets.pop(key, None)

    def exists(self, key: str) -> int:
        return 1 if key in self.kv else 0

    def incr(self, key: str) -> int:
        val = int(self.kv.get(key) or 0) + 1
        self.kv[key] = str(val)
        return val

    def expire(self, _key: str, _ttl: int):
        return True

    def ttl(self, key: str) -> int:
        return 3600 if key in self.kv else -2

    def sadd(self, key: str, member: str):
        self.sets.setdefault(key, set()).add(member)

    def srem(self, key: str, member: str):
        if key in self.sets:
            self.sets[key].discard(member)

    def smembers(self, key: str) -> set[str]:
        return set(self.sets.get(key, set()))


class FakeUserDB:
    def __init__(self):
        self.rows: list[dict] = []
        self.next_id = 1

    def execute(self, sql: str, args=None, pool: str = "rw") -> int:
        del pool
        s = " ".join(sql.split())
        if s.startswith("CREATE TABLE"):
            return 0
        if "INSERT IGNORE INTO stats_dashboard_user" in s:
            username, pw_hash, display_name, perms_json, must_change = args
            if any(r["username"] == username for r in self.rows):
                return 0
            self.rows.append({
                "id": self.next_id,
                "username": username,
                "password_hash": pw_hash,
                "display_name": display_name,
                "role": "SUPER_ADMIN",
                "status": 1,
                "menu_permissions": perms_json,
                "organ_id": None,
                "garden_id": None,
                "remark": "init",
                "must_change_password": must_change,
                "last_login_at": None,
                "last_login_ip": None,
                "created_by": "system",
                "created_at": "2026-12-28 00:00:00",
                "updated_at": "2026-12-28 00:00:00",
            })
            self.next_id += 1
            return 1
        if "INSERT INTO stats_dashboard_user" in s:
            username, pw_hash, display_name, role, perms_json, organ_id, garden_id, remark, must_change, created_by = args
            self.rows.append({
                "id": self.next_id,
                "username": username,
                "password_hash": pw_hash,
                "display_name": display_name,
                "role": role,
                "status": 1,
                "menu_permissions": perms_json,
                "organ_id": organ_id,
                "garden_id": garden_id,
                "remark": remark,
                "must_change_password": must_change,
                "last_login_at": None,
                "last_login_ip": None,
                "created_by": created_by,
                "created_at": "2026-12-28 00:00:00",
                "updated_at": "2026-12-28 00:00:00",
            })
            self.next_id += 1
            return 1
        if "UPDATE stats_dashboard_user SET last_login_at" in s:
            now_str, ip, uid = args
            for r in self.rows:
                if r["id"] == uid:
                    r["last_login_at"] = now_str
                    r["last_login_ip"] = ip
                    return 1
            return 0
        if "UPDATE stats_dashboard_user SET menu_permissions" in s:
            perms_json, uid = args
            for r in self.rows:
                if r["id"] == uid:
                    r["menu_permissions"] = perms_json
                    return 1
            return 0
        if "UPDATE stats_dashboard_user SET status" in s:
            status, uid = args
            for r in self.rows:
                if r["id"] == uid:
                    r["status"] = status
                    return 1
            return 0
        if "UPDATE stats_dashboard_user SET password_hash" in s and "must_change_password = 0" in s:
            pw_hash, uid = args
            for r in self.rows:
                if r["id"] == uid:
                    r["password_hash"] = pw_hash
                    r["must_change_password"] = 0
                    return 1
            return 0
        if "UPDATE stats_dashboard_user SET password_hash" in s:
            pw_hash, must_change, uid = args
            for r in self.rows:
                if r["id"] == uid:
                    r["password_hash"] = pw_hash
                    r["must_change_password"] = must_change
                    return 1
            return 0
        if "DELETE FROM stats_dashboard_user WHERE id" in s:
            uid = args[0]
            before = len(self.rows)
            self.rows = [r for r in self.rows if r["id"] != uid]
            return before - len(self.rows)
        return 0

    def query_one(self, sql: str, args=None, pool: str = "rw"):
        del pool
        s = " ".join(sql.split())
        if "totalCount" in s:
            return {
                "totalCount": len(self.rows),
                "enabledCount": sum(1 for r in self.rows if r["status"] == 1),
                "disabledCount": sum(1 for r in self.rows if r["status"] == 0),
                "adminCount": sum(1 for r in self.rows if r["role"] in ("SUPER_ADMIN", "ADMIN")),
            }
        if "WHERE id = %s" in s:
            uid = args[0]
            return next((dict(r) for r in self.rows if r["id"] == uid), None)
        if "WHERE username = %s" in s:
            uname = args[0]
            return next((dict(r) for r in self.rows if r["username"] == uname), None)
        return None

    def scalar(self, sql: str, args=None, pool: str = "rw", default=0):
        del pool
        s = " ".join(sql.split())
        if "role = 'SUPER_ADMIN' AND status = 1 AND id <> %s" in s:
            exclude = args[0]
            return sum(1 for r in self.rows if r["role"] == "SUPER_ADMIN" and r["status"] == 1 and r["id"] != exclude)
        if "role = 'SUPER_ADMIN' AND status = 1" in s:
            return sum(1 for r in self.rows if r["role"] == "SUPER_ADMIN" and r["status"] == 1)
        if "SELECT COUNT(*) FROM stats_dashboard_user" in s:
            return len(self.rows)
        return default

    def query(self, sql: str, args=None, pool: str = "rw"):
        del sql, args, pool
        return [dict(r) for r in reversed(self.rows)]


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


def test_seed_idempotent_and_password_hash(env):
    fake_db, _ = env
    assert len(fake_db.rows) == 1
    assert fake_db.rows[0]["username"] == "admin"
    assert fake_db.rows[0]["password_hash"].startswith("scrypt$")
    assert "AdminPass2026" not in fake_db.rows[0]["password_hash"]
    dashboard_auth.init_user_table_and_seed()
    assert len(fake_db.rows) == 1


def test_login_lockout_after_five_failures(env):
    client = TestClient(app)
    for _ in range(5):
        resp = client.post("/auth/login", json={"username": "admin", "password": "WrongPassword1"})
        assert resp.status_code == 401
    locked = client.post("/auth/login", json={"username": "admin", "password": "AdminPass2026"})
    assert locked.status_code == 429


def test_create_user_permissions_hot_refresh_and_kickout(env):
    client = TestClient(app)
    login_resp = client.post("/auth/login", json={"username": "admin", "password": "AdminPass2026"})
    assert login_resp.status_code == 200
    admin_data = login_resp.json()["data"]
    assert "password_hash" not in json.dumps(admin_data)
    admin_headers = {"Authorization": f"Bearer {admin_data['token']}"}

    create_resp = client.post(
        "/users",
        headers=admin_headers,
        json={
            "username": "op_user",
            "password": "OpPassword123",
            "displayName": "运营同事",
            "role": "OPERATOR",
            "menuPermissions": ["overview", "risk"],
            "mustChangePassword": False,
        },
    )
    assert create_resp.status_code == 200
    op_id = create_resp.json()["data"]["id"]

    op_login = client.post("/auth/login", json={"username": "op_user", "password": "OpPassword123"})
    assert op_login.status_code == 200
    op_headers = {"Authorization": f"Bearer {op_login.json()['data']['token']}"}

    me_before = client.get("/auth/me", headers=op_headers)
    assert me_before.status_code == 200
    assert me_before.json()["data"]["menuPermissions"] == ["overview", "risk"]

    # 非管理角色越权拦截
    forbidden = client.get("/users", headers=op_headers)
    assert forbidden.status_code == 403

    # 权限热更新
    upd_perm = client.put(
        f"/users/{op_id}/permissions",
        headers=admin_headers,
        json={"menuPermissions": ["overview", "risk", "zhjx"]},
    )
    assert upd_perm.status_code == 200
    me_after = client.get("/auth/me", headers=op_headers)
    assert "zhjx" in me_after.json()["data"]["menuPermissions"]

    # 禁用即踢下线
    disable = client.put(f"/users/{op_id}/status", headers=admin_headers, json={"status": 0})
    assert disable.status_code == 200
    kicked = client.get("/auth/me", headers=op_headers)
    assert kicked.status_code == 401

    # 防自锁与最后一个超管保护
    self_disable = client.put(f"/users/{admin_data['user']['id']}/status", headers=admin_headers, json={"status": 0})
    assert self_disable.status_code == 400
    self_delete = client.delete(f"/users/{admin_data['user']['id']}", headers=admin_headers)
    assert self_delete.status_code == 400


def test_seed_requires_pass_in_prod_and_generates_random_in_dev(monkeypatch, caplog):
    fake_redis = FakeRedis()
    fake_db = FakeUserDB()
    monkeypatch.setattr(dashboard_auth, "_get_redis", lambda: fake_redis)
    monkeypatch.setattr(dashboard_auth, "db", fake_db)
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_USER", "admin")
    monkeypatch.delenv("DASHBOARD_INIT_ADMIN_PASS", raising=False)
    monkeypatch.delenv("DASHBOARD_INIT_ADMIN_MUST_CHANGE", raising=False)

    # 生产环境缺少 DASHBOARD_INIT_ADMIN_PASS 直接抛 RuntimeError
    for prod_env in ("prod", "production", "PROD"):
        monkeypatch.setenv("APP_ENV", prod_env)
        with pytest.raises(RuntimeError, match="DASHBOARD_INIT_ADMIN_PASS"):
            dashboard_auth.init_user_table_and_seed()
    assert len(fake_db.rows) == 0

    # 非生产环境生成随机强口令且 must_change_password=1，记录一次告警日志
    monkeypatch.setenv("APP_ENV", "dev")
    with caplog.at_level("WARNING", logger="eval_dashboard.dashboard_auth"):
        dashboard_auth.init_user_table_and_seed()
    assert len(fake_db.rows) == 1
    seeded = fake_db.rows[0]
    assert seeded["must_change_password"] == 1
    assert not dashboard_auth.verify_password("admin123", seeded["password_hash"])
    assert any("must_change_password=1" in rec.message for rec in caplog.records)


def test_seed_respects_explicit_pass_and_must_change_env(monkeypatch):
    fake_redis = FakeRedis()
    fake_db = FakeUserDB()
    monkeypatch.setattr(dashboard_auth, "_get_redis", lambda: fake_redis)
    monkeypatch.setattr(dashboard_auth, "db", fake_db)
    monkeypatch.setenv("APP_ENV", "prod")
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_USER", "admin")
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_PASS", "StrongProdPass2026")
    monkeypatch.setenv("DASHBOARD_INIT_ADMIN_MUST_CHANGE", "1")
    dashboard_auth.init_user_table_and_seed()
    assert len(fake_db.rows) == 1
    assert fake_db.rows[0]["must_change_password"] == 1
    assert dashboard_auth.verify_password("StrongProdPass2026", fake_db.rows[0]["password_hash"])
