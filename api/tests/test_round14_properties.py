"""Round 14 历史 Bug 属性测试与并发/管道不变量验证（纯 pytest，零新增依赖）。"""
from __future__ import annotations

import contextvars
import io
import random
import sys
import threading
import zipfile
from pathlib import Path
from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.cache import SingleFlightCache  # noqa: E402
from app.main import app  # noqa: E402
from app.routers import export as export_router  # noqa: E402
from app.services import notifier  # noqa: E402
from app.services.activity_parts import online_users  # noqa: E402
from app.services.common import page_params  # noqa: E402

_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def test_r10_4_safe_excel_text_property():
    """R10-4 属性：任意公式危险前缀必被单引号转义，普通文本原样保留。"""
    rng = random.Random(20261229)
    alphabet = "abcXYZ0123 ()_/\u56ed\u6240"
    for _ in range(120):
        tail = "".join(rng.choice(alphabet) for _ in range(rng.randint(0, 18)))
        prefix = rng.choice(_FORMULA_PREFIXES)
        dangerous = prefix + tail
        escaped = export_router._safe_excel_text(dangerous)
        assert escaped == f"'{dangerous}"
        safe_body = "A" + tail
        assert export_router._safe_excel_text(safe_body) == safe_body
    assert export_router._safe_excel_text("") == ""


def test_r10_4_excel_response_writes_bool_as_string():
    """R10-4 属性：布尔字段不得以数字 1/0 写入 xlsx，公式前缀单元格保持文本型。"""
    resp = export_router._excel_response(
        [{"flag": True, "formula": "=SUM(A1:A2)", "count": 42}],
        "bool_guard",
    )
    assert resp.status_code == 200
    with zipfile.ZipFile(io.BytesIO(resp.body)) as zf:
        sheet_xml = zf.read("xl/worksheets/sheet1.xml").decode("utf-8", "ignore")
        shared = zf.read("xl/sharedStrings.xml").decode("utf-8", "ignore") if "xl/sharedStrings.xml" in zf.namelist() else ""
    combined = sheet_xml + shared
    assert "'=SUM(A1:A2)" in combined
    assert "True" in combined


@pytest.mark.parametrize(
    "status,payload,expected",
    [
        (200, {"errcode": 0, "errmsg": "ok"}, True),
        (200, {"errcode": 40001, "errmsg": "invalid"}, False),
        (200, {"code": 0}, True),
        (200, {"code": 19001}, False),
        (200, {"StatusCode": 0}, True),
        (200, {"StatusCode": 11232}, False),
        (200, {"errcode": "bad"}, False),
        (200, ["non-dict"], True),
        (500, {"errcode": 0}, False),
        (302, {}, False),
    ],
)
def test_r10_3_webhook_ack_property(status, payload, expected):
    """R10-3 属性：HTTP 2xx 且业务错误码为 0 或缺失时才判成功。"""
    resp = SimpleNamespace(status_code=status, json=lambda: payload)
    assert notifier._is_webhook_ack_ok(resp) is expected


def test_r10_3_send_markdown_disables_redirects(monkeypatch):
    """R10-3 属性：Webhook 推送必须显式设置 allow_redirects=False 防 SSRF 跳转绕过。"""
    captured = {}

    def fake_post(url, json=None, timeout=None, allow_redirects=None):
        captured["url"] = url
        captured["timeout"] = timeout
        captured["allow_redirects"] = allow_redirects
        return SimpleNamespace(status_code=200, json=lambda: {"errcode": 0})

    monkeypatch.setattr(notifier, "validate_webhook_url", lambda _url: None)
    monkeypatch.setattr(notifier.requests, "post", fake_post)
    ok = notifier.send_markdown_digest("t", "body", webhook_url="https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=x")
    assert ok is True
    assert captured["allow_redirects"] is False
    assert captured["timeout"] == 5


@pytest.mark.parametrize("bad_days", ["-10", "-1", "91", "999"])
def test_r10_2_sync_daily_stat_rejects_out_of_range_days(monkeypatch, bad_days):
    """R10-2 属性：syncDailyStat 对越界 days 一律返回 400。"""
    monkeypatch.setattr("app.main.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    monkeypatch.setattr("app.routers.organ.require_login", lambda *a, **k: {"id": 1, "roleId": 1, "role": "SUPER_ADMIN"})
    monkeypatch.setattr("app.routers.organ.require_write_auth", lambda *a, **k: None)
    client = TestClient(app)
    resp = client.post(f"/organ/statistics/syncDailyStat?days={bad_days}")
    assert resp.status_code == 400


def test_inv_be_01_swr_bg_refresh_propagates_contextvar():
    """INV-BE-01 属性：SWR 后台刷新线程必须继承调用方 ContextVar，防止 /open 缓存投毒。"""
    flag: contextvars.ContextVar[bool] = contextvars.ContextVar("is_open_test", default=False)
    cache = SingleFlightCache(maxsize=16, ttl=1, swr_factor=10)
    cache.set("k1", {"ok": True}, ttl=1)
    # 人工推进到 stale 窗口
    with cache._lock:
        _, hard, frozen = cache._data["k1"]
        cache._data["k1"] = (0.0, hard, frozen)

    seen_in_bg: list[bool] = []
    done = threading.Event()

    def loader():
        seen_in_bg.append(flag.get())
        done.set()
        return {"ok": True, "fresh": flag.get()}

    token = flag.set(True)
    try:
        val = cache.get_or_load("k1", loader, ttl=10)
    finally:
        flag.reset(token)

    assert val == {"ok": True}
    assert done.wait(timeout=3.0)
    assert seen_in_bg == [True]


def test_page_params_bounds_property():
    """INV-BE-08 属性：任意畸形 pageNum/pageSize 输入下返回必满足 pageNum>=1 且 1<=pageSize<=5000。"""
    rng = random.Random(42)
    samples = [None, "", "abc", -999, -1, 0, 1, 20, 5000, 5001, 999999]
    for _ in range(80):
        pn = rng.choice(samples)
        ps = rng.choice(samples)
        num, size = page_params({"pageNum": pn, "pageSize": ps})
        assert isinstance(num, int) and num >= 1
        assert isinstance(size, int) and 1 <= size <= 5000


def test_online_breakdown_uses_single_pipeline(monkeypatch):
    """性能属性：count_online_breakdown 必须在 1 次 pipeline.execute 内完成 3 类在线统计，异常降级为 (0,0,0)。"""
    calls = {"pipe_created": 0, "zcount": 0, "execute": 0}

    class FakePipe:
        def zcount(self, key, min_s, max_s):
            calls["zcount"] += 1
            return self

        def execute(self):
            calls["execute"] += 1
            return [12, 8, 4]

    class FakeRedis:
        def pipeline(self, transaction=False):
            calls["pipe_created"] += 1
            return FakePipe()

    monkeypatch.setattr(online_users, "get_redis", lambda: FakeRedis())
    assert online_users.count_online_breakdown(5661) == (12, 8, 4)
    assert calls == {"pipe_created": 1, "zcount": 3, "execute": 1}

    def broken():
        raise RuntimeError("redis down")

    monkeypatch.setattr(online_users, "get_redis", broken)
    assert online_users.count_online_breakdown(5661) == (0, 0, 0)


def test_inv_be_08_days_zero_and_dry_run_string_false(monkeypatch):
    """INV-BE-08: days=0 必须返回 400（不得静默变 7）；dryRun='false' 解析为 False。"""
    monkeypatch.setattr("app.main.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    monkeypatch.setattr("app.routers.organ.require_login", lambda *a, **k: {"id": 1, "roleId": 1, "role": "SUPER_ADMIN"})
    monkeypatch.setattr("app.routers.organ.require_write_auth", lambda *a, **k: None)
    client = TestClient(app)
    assert client.post("/organ/statistics/syncDailyStat?days=0").status_code == 400
    assert client.post("/organ/statistics/syncDailyStat?days=abc").status_code == 400

    from app.routers import organ as organ_router
    assert organ_router._parse_bool("false", default=True) is False
    assert organ_router._parse_bool("0", default=True) is False
    assert organ_router._parse_bool("true", default=False) is True
    assert organ_router._parse_bool(False, default=True) is False


def test_inv_be_08_export_rejects_bad_json_and_handles_nan(monkeypatch):
    """INV-BE-08: export 接口拦截非法 JSON/非对象返回 400，且 NaN/Inf 不触发 write_number 崩溃。"""
    monkeypatch.setattr("app.rate_limit.check_rate_limit", lambda *a, **k: (True, 0, "test"))
    monkeypatch.setattr("app.routers.export.require_login", lambda *a, **k: {"id": 1, "roleId": 1, "role": "SUPER_ADMIN"})
    client = TestClient(app)
    assert client.post("/organ/statistics/exportSummary", content=b"{bad", headers={"Content-Type": "application/json"}).status_code == 400
    assert client.post("/organ/statistics/exportSummary", content=b"[1,2]", headers={"Content-Type": "application/json"}).status_code == 400
    resp = export_router._excel_response(
        [{"a": float("nan"), "b": float("inf"), "c": float("-inf"), "d": 12.5}],
        "finite_guard",
    )
    assert resp.status_code == 200
    assert resp.body[:4] == b"PK\x03\x04"


def test_inv_be_02_unbound_viewer_and_invalid_org_fail_closed():
    """INV-BE-02: 未绑机构的 VIEWER 传任意 gardenId 或机构管理员 organId<=0 均 Fail-Closed。"""
    from app import auth
    assert auth.apply_data_scope({"gardenId": 5661}, {"currentUseRole": {"roleId": 3}}) == {"organId": -1, "gardenId": -1}
    assert auth.apply_data_scope({"gardenId": 5661}, {"currentUseRole": {"roleId": 2}, "organInfo": {}}) == {"organId": -1, "gardenId": -1}
    assert auth.apply_data_scope({"gardenId": 5661}, {"currentUseRole": {"roleId": 4}, "organInfo": {"organId": 4677}, "gardenInfoList": [{"gardenId": 100}]}) == {"organId": 4677, "gardenId": 100}


def test_inv_be_06_parse_optional_int_rejects_bool_and_non_int():
    """INV-BE-08: _parse_optional_int 拒绝 bool 与非整数字符串，防止 True->1 或 500。"""
    from fastapi import HTTPException
    from app.services import dashboard_auth
    assert dashboard_auth._parse_optional_int(None, "机构 ID") is None
    assert dashboard_auth._parse_optional_int("", "机构 ID") is None
    assert dashboard_auth._parse_optional_int("42", "机构 ID") == 42
    for bad in (True, False, "abc", 3.14 if False else "1.5"):
        with pytest.raises(HTTPException) as exc:
            dashboard_auth._parse_optional_int(bad, "机构 ID")
        assert exc.value.status_code == 400


def test_inv_be_07_executemany_does_not_drop_first_generator_item(monkeypatch):
    """INV-BE-07: db.executemany 传生成器时不得吞掉首条数据。"""
    from contextlib import contextmanager
    from app import db as db_mod
    captured = {}

    class FakeCur:
        def executemany(self, sql, items):
            captured["items"] = list(items)
            return len(captured["items"])
        def __enter__(self): return self
        def __exit__(self, *a): return False

    class FakeConn:
        def cursor(self): return FakeCur()
        def commit(self): pass

    @contextmanager
    def fake_conn(pool="rw"):
        yield FakeConn()

    monkeypatch.setattr(db_mod, "connection", fake_conn)
    monkeypatch.setattr(db_mod, "rewrite_wide_tables", lambda s: s)
    gen = ({"x": i} for i in range(3))
    affected = db_mod.executemany("INSERT INTO t (x) VALUES (%(x)s)", gen)
    assert affected == 3
    assert captured["items"] == [{"x": 0}, {"x": 1}, {"x": 2}]
