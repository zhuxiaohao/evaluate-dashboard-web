from scripts.backfill_user_client_flags import (
    classify_behavior_client,
    sync_user_client_flags_for_date,
)
from app.services.activity_parts import login_reports, summary_retention


def test_classify_behavior_client_covers_pc_miniapp_and_dirty_json():
    assert classify_behavior_client(10001, '{"clientType":"PC","pagePath":"/a"}') == (1, 0, False)
    assert classify_behavior_client(10001, '{"clientType":"MINIAPP","sessionId":"vs_mp_123"}') == (0, 1, False)
    assert classify_behavior_client(10005, '{"sessionId":"vs_abc_123"}') == (1, 0, False)
    assert classify_behavior_client(10005, '{"sessionId":"vs_mp_abc"}') == (0, 1, False)
    assert classify_behavior_client(20001, '{"foo":"bar"}') == (0, 1, False)
    assert classify_behavior_client(20001, '{bad-json') == (0, 1, True)
    assert classify_behavior_client(10005, '{bad-json') == (0, 0, True)
    assert classify_behavior_client(10005, '{"courseName":"topic_vs_check"}') == (0, 0, False)


def test_assemble_activity_summary_client_split_identity():
    act = {
        "dau": 100,
        "wau": 200,
        "mau": 300,
        "activeTeachers": 60,
        "activeParents": 40,
        "pcDau": 55,
        "mpDau": 45,
        "dualDau": 15,
        "unknownDau": 15,
        "pcWau": 110,
        "mpWau": 95,
        "pcMau": 180,
        "mpMau": 160,
    }
    res = summary_retention._assemble_activity_summary("2026-12-30", act, 100, 100, {}, {})
    assert res["pcOnlyDau"] == 40
    assert res["mpOnlyDau"] == 30
    assert res["dualDau"] == 15
    assert res["unknownDau"] == 15
    assert res["pcOnlyDau"] + res["mpOnlyDau"] + res["dualDau"] + res["unknownDau"] == res["dau"]
    assert res["pcWau"] == 110
    assert res["mpMau"] == 160


def test_cache_keys_upgraded_to_v3_and_v2(monkeypatch):
    seen_keys = []
    monkeypatch.setattr(summary_retention, "apply_data_scope", lambda q, u: {})
    monkeypatch.setattr(
        summary_retention,
        "cached",
        lambda key, fn, ttl=0: (seen_keys.append(key), {"statDate": "2026-12-20"})[1],
    )
    summary_retention.activity_summary("2026-12-20", {}, None)
    assert any(k.startswith("activity:summary:v3:") for k in seen_keys)

    monkeypatch.setattr(login_reports, "apply_data_scope", lambda q, u: {})
    monkeypatch.setattr(login_reports, "skip_scope_cache", lambda s: False)
    rk, _ = login_reports.garden_login_summary_response_key({}, None)
    assert rk is not None and rk.startswith("resp:gardenLoginSummary:v2:")

    seen_login = []
    monkeypatch.setattr(login_reports, "cached", lambda key, fn, ttl=0: (seen_login.append(key), [])[1])
    login_reports.garden_login_summary({}, None)
    assert any(k.startswith("activity:gardenLoginSummary:v2:") for k in seen_login)


class _FakeCursor:
    def __init__(self, batches):
        self._batches = list(batches)

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def execute(self, sql, params):
        self.last_sql = sql
        self.last_params = params

    def fetchmany(self, size):
        if not self._batches:
            return []
        return self._batches.pop(0)


class _FakeConn:
    def __init__(self, batches):
        self._batches = batches

    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False

    def cursor(self):
        return _FakeCursor(self._batches)


def test_sync_user_client_flags_skips_when_column_missing():
    class _FakeDb:
        def connection(self, pool="ro"):
            return _FakeConn([[
                {"user_id": 1, "app_code": 10001, "extra_json": '{"clientType":"PC"}'},
                {"user_id": 1, "app_code": 10001, "extra_json": '{"clientType":"MINIAPP"}'},
                {"user_id": 2, "app_code": 20001, "extra_json": ""},
            ]])

        def rewrite_wide_tables(self, name):
            return name

        def executemany(self, sql, seq, pool="rw"):
            raise RuntimeError("(1054, \"Unknown column 'pc_active' in 'field list'\")")

    stat = sync_user_client_flags_for_date(_FakeDb(), "2026-12-30", apply=True)
    assert stat["skipped"] is True
    assert stat["dual"] == 1
    assert stat["mp_only"] == 1
    assert stat["pc_only"] == 0
