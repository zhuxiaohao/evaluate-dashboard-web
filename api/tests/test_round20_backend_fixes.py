"""Round 20 后端修复回归测试（覆盖 T02/T05/T06/T08/T09/T10/T11/T12/T21/T22）。"""
from __future__ import annotations

import io
import json
import sys
import zipfile
from pathlib import Path
from unittest.mock import patch

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app import cache as cache_mod  # noqa: E402
from app import db  # noqa: E402
from app import scheduler  # noqa: E402
from app.main import app  # noqa: E402
from app.routers import auth_users, export as export_router  # noqa: E402
from app.services import common, dashboard_auth, organ_compare, organ_core, principal  # noqa: E402


# ---------- T02: organComparePage 扁平分页响应契约 ----------
def test_t02_organ_compare_page_flat_table_contract(monkeypatch):
    monkeypatch.setattr("app.rate_limit.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    monkeypatch.setattr(
        "app.routers.organ._um",
        lambda req: ({"id": 1, "role": "SUPER_ADMIN", "currentUseRole": {"roleId": 1}}, False),
    )
    sample_row = {"organId": 1, "organName": "示范机构", "deltaProd": 10}
    monkeypatch.setattr(organ_compare, "organ_compare_page", lambda *a, **k: {"total": 1, "rows": [sample_row]})

    resp = TestClient(app).get("/organ/statistics/organComparePage?pageNum=1&pageSize=20")
    assert resp.status_code == 200
    body = resp.json()
    assert body["code"] == 200
    assert body["total"] == 1
    assert body["rows"] == [sample_row]
    assert "data" not in body


# ---------- T05: 后端 app 目录零禁用词「纪念册」 ----------
def test_t05_no_legacy_jnc_term_in_api_app():
    app_dir = ROOT / "app"
    hits: list[str] = []
    for p in sorted(app_dir.rglob("*.py")):
        text = p.read_text(encoding="utf-8", errors="ignore")
        if "纪念册" in text:
            hits.append(str(p.relative_to(ROOT)))
    assert hits == [], f"发现禁用旧术语「纪念册」: {hits}"


# ---------- T06: principalScope 角色白名单与 401 状态码 ----------
def test_t06_principal_scope_rejects_viewer_and_returns_401_on_missing_auth():
    with pytest.raises(HTTPException) as exc_none:
        principal.principal_scope(None)
    assert exc_none.value.status_code == 401

    with pytest.raises(HTTPException) as exc_no_role:
        principal.principal_scope({"id": 1, "currentUseRole": {"roleId": 2}})
    assert exc_no_role.value.status_code == 401

    with pytest.raises(HTTPException) as exc_viewer:
        principal.principal_scope({"id": 2, "role": "VIEWER", "currentUseRole": {"roleId": 3}})
    assert exc_viewer.value.status_code == 403

    scope = principal.principal_scope({
        "id": 3,
        "role": "PRINCIPAL",
        "currentUseRole": {"roleId": 2},
        "organInfo": {"organId": 100},
        "gardenInfoList": [{"gardenId": 200, "gardenName": "第一园"}],
    })
    assert scope["organId"] == 100
    assert scope["defaultGardenId"] == 200


# ---------- T08: 参数解析与日期跨度上限 ----------
def test_t08_parse_params_and_enforce_max_date_span(monkeypatch):
    assert common.parse_int_param("42", "limit") == 42
    assert common.parse_int_param(None, "limit", default=20) == 20
    for bad_int in ("abc", True, 1.5):
        with pytest.raises(HTTPException) as exc:
            common.parse_int_param(bad_int, "limit")
        assert exc.value.status_code == 400

    with pytest.raises(HTTPException) as exc_date:
        common.parse_date_param("2026-99-99", "statDate")
    assert exc_date.value.status_code == 400

    common.enforce_max_date_span("2026-01-01", "2026-12-31", max_days=366)
    with pytest.raises(HTTPException) as exc_span:
        common.enforce_max_date_span("2025-01-01", "2026-12-31", max_days=366)
    assert exc_span.value.status_code == 400

    monkeypatch.setattr("app.rate_limit.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    monkeypatch.setattr(
        "app.routers.organ._um",
        lambda req: ({"id": 1, "role": "SUPER_ADMIN", "currentUseRole": {"roleId": 1}}, False),
    )
    monkeypatch.setattr(
        "app.routers.activity._um",
        lambda req: ({"id": 1, "role": "SUPER_ADMIN", "currentUseRole": {"roleId": 1}}, False),
    )
    client = TestClient(app)
    assert client.get("/organ/statistics/organMatrix?organId=foo").status_code == 400
    assert client.get("/organ/statistics/organMatrix?startDate=2025-01-01&endDate=2026-12-31").status_code == 400
    assert client.get("/activity/stat/minuteOnline?minutes=abc").status_code == 400
    assert client.get("/activity/stat/gardenLoginUsers?gardenId=1&limit=abc").status_code == 400
    assert client.get("/activity/stat/activeUsers?statDate=2026-99-99").status_code == 400


# ---------- T09: Redis 版本号驱动 SingleFlightCache 失效与 shutdown ----------
def test_t09_version_driven_cache_invalidation_and_shutdown(monkeypatch, caplog):
    ver_store = {"stats:cache:version": "1"}

    class FakeVerRedis:
        def get(self, key: str):
            return ver_store.get(key)

        def incr(self, key: str):
            nxt = int(ver_store.get(key) or 0) + 1
            ver_store[key] = str(nxt)
            return nxt

        def scan_iter(self, *a, **k):
            raise AssertionError("scan_iter must not be called")

    fake_r = FakeVerRedis()
    c = cache_mod.SingleFlightCache(maxsize=16, ttl=120)
    monkeypatch.setattr("app.auth.get_redis", lambda: fake_r)
    monkeypatch.setattr("app.auth.map_redis_key", lambda k: k)
    monkeypatch.setattr(scheduler, "get_redis", lambda: fake_r)
    monkeypatch.setattr(scheduler, "map_redis_key", lambda k: k)

    calls = 0

    def loader():
        nonlocal calls
        calls += 1
        return {"seq": calls}

    c.sync_remote_version(force=True)
    assert c.get_or_load("k", loader) == {"seq": 1}
    assert c.get_or_load("k", loader) == {"seq": 1}
    assert calls == 1

    # 模拟 worker 回刷完成后递增版本号
    scheduler._evict_cache()
    assert ver_store["stats:cache:version"] == "2"

    # 到达校验窗口后缓存自动失效并回源
    c._last_version_check = 0.0
    assert c.get_or_load("k", loader) == {"seq": 2}
    assert calls == 2

    # record_job_state 异常应输出 WARNING 而非 copy-paste debug
    with patch.object(db, "execute", side_effect=RuntimeError("rw down")):
        with caplog.at_level("WARNING", logger="eval_dashboard.scheduler"):
            scheduler.record_job_state("j", "FAIL", 1, "err")
        assert any("record_job_state failed" in r.message for r in caplog.records)

    c.shutdown()
    assert c._bg_executor._shutdown is True


# ---------- T10: principal_garden_compare 消除 N+1 ----------
def test_t10_principal_garden_compare_batch_queries(monkeypatch):
    gardens = [{"gardenId": 100 + i, "gardenName": f"园所{i}", "cityName": "杭州"} for i in range(30)]
    user = {
        "id": 9,
        "role": "PRINCIPAL",
        "currentUseRole": {"roleId": 2},
        "organInfo": {"organId": 10},
        "gardenInfoList": gardens,
    }
    query_calls: list[str] = []

    def fake_query(sql: str, args=None, pool: str = "ro"):
        del args, pool
        query_calls.append(sql)
        if "FROM sys_garden sg" in sql:
            return [
                {"gardenId": 100 + i, "teacherCount": 20, "studentCount": 200, "boundStudentCount": 150, "classCount": 6}
                for i in range(30)
            ]
        return [
            {
                "gardenId": 100 + i,
                "currActiveTeachers": 16,
                "currTysg": 30 + i,
                "currGcjl": 10,
                "currJnc": 5,
                "currZhjx": 20,
                "currAi": 2,
                "currModules": 4,
                "prevActiveTeachers": 12,
                "prevTysg": 20,
                "prevGcjl": 8,
                "prevJnc": 4,
                "prevZhjx": 15,
                "prevAi": 1,
                "prevModules": 4,
            }
            for i in range(30)
        ]

    monkeypatch.setattr(db, "query", fake_query)
    rows = principal.principal_garden_compare({"startDate": "2026-12-01", "endDate": "2026-12-10"}, user)
    assert len(rows) == 30
    assert len(query_calls) <= 3
    assert rows[0]["totalOutput"] >= rows[-1]["totalOutput"] or rows[0]["healthScore"] >= rows[-1]["healthScore"]
    assert all(r["classCount"] == 6 and r["bindRate"] == 75.0 for r in rows)


# ---------- T11: heartbeat/leave、Excel 加固、跟进记录 LPUSH+LTRIM ----------
def test_t11_activity_heartbeat_and_leave(monkeypatch):
    monkeypatch.setattr("app.rate_limit.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    client = TestClient(app)

    with patch("app.routers.activity.require_login", side_effect=HTTPException(status_code=401, detail="未登录")):
        assert client.post("/activity/heartbeat", json={}).status_code == 401
        assert client.post("/activity/leave", json={}).status_code == 401

    with patch("app.routers.activity.require_login", return_value={"id": 1, "role": "VIEWER"}):
        r1 = client.post("/activity/heartbeat", json={"pagePath": "/overview"})
        r2 = client.post("/activity/leave", json={"durationSeconds": 10})
        assert r1.status_code == 200 and r1.json()["code"] == 200
        assert r2.status_code == 200 and r2.json()["code"] == 200


def test_t11_excel_multisheet_nan_and_formula_escape():
    assert export_router._safe_excel_text("\n=SUM(1,2)") == "'\n=SUM(1,2)"
    assert export_router._safe_excel_text(" =1+1") == "' =1+1"
    assert export_router._safe_excel_text("   ") == "   "

    resp = export_router._multi_sheet_excel_response(
        [
            {
                "name": "s1",
                "columns": [("val", "数值", "float", 12), ("txt", "文本", "text", 20)],
                "rows": [
                    {"val": float("nan"), "txt": " =1+1"},
                    {"val": float("inf"), "txt": "\n=CMD()"},
                    {"val": 12.34, "txt": "正常文本"},
                ],
            }
        ],
        "nan_guard",
    )
    assert resp.status_code == 200
    with zipfile.ZipFile(io.BytesIO(resp.body)) as zf:
        shared = zf.read("xl/sharedStrings.xml").decode("utf-8", "ignore") if "xl/sharedStrings.xml" in zf.namelist() else ""
        assert "' =1+1" in shared
        assert "'\n=CMD()" in shared


def test_t11_follow_up_validation_and_redis_list(monkeypatch):
    class ListFakeRedis:
        def __init__(self):
            self.lists: dict[str, list[str]] = {}
            self.hashes: dict[str, dict[str, str]] = {}

        def type(self, key: str):
            return "list" if key in self.lists else "none"

        def lpush(self, key: str, val: str):
            self.lists.setdefault(key, []).insert(0, val)

        def ltrim(self, key: str, start: int, end: int):
            if key in self.lists:
                self.lists[key] = self.lists[key][start : end + 1]

        def lrange(self, key: str, start: int, end: int):
            lst = self.lists.get(key, [])
            return lst[start : end + 1]

        def expire(self, _k: str, _t: int):
            return True

        def hset(self, hkey: str, field: str, val: str):
            self.hashes.setdefault(hkey, {})[field] = val

        def get(self, _k: str):
            return None

    fake_r = ListFakeRedis()
    monkeypatch.setattr(organ_core, "_redis", lambda: fake_r)
    monkeypatch.setattr(organ_core, "_rk", lambda k: k)
    user = {"currentUseRole": {"roleId": 1}, "userInfo": {"userId": 1, "nickName": "张运营"}}

    with pytest.raises(HTTPException) as bad_status:
        organ_core.add_follow_up({"organId": 10, "status": "INVALID_STATUS"}, user)
    assert bad_status.value.status_code == 400

    with pytest.raises(HTTPException) as bad_remark:
        organ_core.add_follow_up({"organId": 10, "status": "ACTIVATED", "remark": "x" * 1001}, user)
    assert bad_remark.value.status_code == 400

    with pytest.raises(HTTPException) as bad_tags:
        organ_core.add_follow_up({"organId": 10, "status": "ACTIVATED", "reasonTags": [str(i) for i in range(11)]}, user)
    assert bad_tags.value.status_code == 400

    with pytest.raises(HTTPException) as bad_date:
        organ_core.add_follow_up({"organId": 10, "status": "ACTIVATED", "nextVisitDate": "2026-99-99"}, user)
    assert bad_date.value.status_code == 400

    created = organ_core.add_follow_up(
        {
            "organId": 10,
            "gardenId": 20,
            "status": "PENDING_TRAIN",
            "remark": "已约培训",
            "reasonTags": ["未培训", "缺账号"],
            "nextVisitDate": "2026-12-31",
        },
        user,
    )
    assert created["status"] == "PENDING_TRAIN"
    assert created["nextVisitDate"] == "2026-12-31"
    rows = organ_core.get_follow_ups(10, 20, False, {}, user)
    assert len(rows) == 1
    assert rows[0]["remark"] == "已约培训"
    assert json.loads(fake_r.lists["stats:organ:followup:10:20"][0])["id"] == created["id"]


# ---------- T12: login_trend 缓存规范化 ----------
def test_t12_login_trend_skips_fuzzy_cache_and_uses_scope_cache_dict(monkeypatch):
    seen_keys: list[str] = []
    monkeypatch.setattr(organ_core, "q", lambda *a, **k: [{"date": "2026-12-01", "loginCount": 5}])

    def fake_cached(key: str, loader, ttl=None):
        del ttl
        seen_keys.append(key)
        return loader()

    monkeypatch.setattr(organ_core, "cached", fake_cached)
    admin = {"currentUseRole": {"roleId": 1}}

    # 模糊查询直接查库，不写入内存缓存
    res_fuzzy = organ_core.login_trend({"organName": "测试关键字", "startDate": "2026-12-01"}, admin)
    assert len(res_fuzzy) == 1
    assert seen_keys == []

    # 精确范围查询裁剪无关参数（如 timeUnit/keyword）
    organ_core.login_trend({"organId": 10, "timeUnit": "DAY", "keyword": "ignored", "startDate": "2026-12-01"}, admin)
    assert len(seen_keys) == 1
    assert "ignored" not in seen_keys[0]
    assert "timeUnit" not in seen_keys[0]


# ---------- T21: MENU_CATALOG 描述同步 ----------
def test_t21_menu_catalog_descriptions_synced():
    items = {it["key"]: it["description"] for grp in dashboard_auth.MENU_CATALOG for it in grp["items"]}
    assert items["content"] == "童影拾光/观察记录/成长档案学期覆盖与分园四模块产出对比（智慧教学已独立下钻）"
    assert items["featureHot"] == "模块与页面访问热度排行及低频功能诊断"
    assert items["activity"] == "日活/月活 (DAU/MAU)、留存率、分时活跃与实时在线"


# ---------- T22: auth_users.py 无重复 /system 前缀且中间件兼容 /system 请求 ----------
def test_t22_auth_users_router_has_no_system_prefix_and_middleware_handles_it(monkeypatch):
    paths = [getattr(r, "path", "") for r in auth_users.router.routes]
    assert paths and not any(p.startswith("/system/") for p in paths)

    monkeypatch.setattr("app.rate_limit.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    monkeypatch.setattr(dashboard_auth, "login_with_password", lambda u, p, ip: {"token": "t", "user": {"username": u}})
    resp = TestClient(app).post("/system/auth/login", json={"username": "admin", "password": "x"})
    assert resp.status_code == 200
