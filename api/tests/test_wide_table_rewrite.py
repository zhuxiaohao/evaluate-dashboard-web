from app import db as db_mod


def _reset(monkeypatch, env="auto"):
    monkeypatch.setenv("USE_NEW_WIDE_TABLE_NAMES", env)
    monkeypatch.setattr(db_mod, "_wide_table_overrides", None)


def test_per_table_auto_detection_partial_cutover(monkeypatch):
    _reset(monkeypatch, "auto")
    fake_tables = [
        {"Tables_in_eval": "stats_organ_module_daily"},
        {"Tables_in_eval": "stats_teacher_daily"},
        {"Tables_in_eval": "sys_user_daily_active"},
        {"Tables_in_eval": "stats_parent_engagement_daily"},
        {"Tables_in_eval": "stats_zhjx_usage_daily"},
        {"Tables_in_eval": "stats_zhjx_usage_hourly"},
    ]
    monkeypatch.setattr(db_mod, "_raw_query", lambda sql, pool="ro": fake_tables)

    sql = (
        "SELECT * FROM sys_organ_module_daily_stat a "
        "JOIN sys_user_daily_active u ON a.organ_id = u.organ_id "
        "JOIN sys_zhjx_usage_daily_stat z ON z.organ_id = a.organ_id "
        "JOIN sys_zhjx_usage_hourly_stat h ON h.organ_id = a.organ_id"
    )
    rewritten = db_mod.rewrite_wide_tables(sql)
    assert "stats_organ_module_daily" in rewritten
    assert "stats_zhjx_usage_daily" in rewritten
    assert "stats_zhjx_usage_hourly" in rewritten
    assert "sys_user_daily_active" in rewritten
    assert "stats_user_daily_active" not in rewritten
    assert db_mod.detect_wide_table_names() is True


def test_auto_detection_skips_when_both_old_and_new_exist(monkeypatch):
    _reset(monkeypatch, "auto")
    fake_tables = [
        {"Tables_in_eval": "sys_user_daily_active"},
        {"Tables_in_eval": "stats_user_daily_active"},
    ]
    monkeypatch.setattr(db_mod, "_raw_query", lambda sql, pool="ro": fake_tables)

    assert db_mod.get_wide_table_overrides() == {}
    assert db_mod.rewrite_wide_tables("SELECT * FROM sys_user_daily_active") == "SELECT * FROM sys_user_daily_active"


def test_env_override_force_true_and_false(monkeypatch):
    _reset(monkeypatch, "1")
    monkeypatch.setattr(db_mod, "_raw_query", lambda *a, **kw: (_ for _ in ()).throw(AssertionError("should not query")))
    assert db_mod.rewrite_wide_tables("FROM sys_user_daily_active JOIN sys_zhjx_usage_hourly_stat") == (
        "FROM stats_user_daily_active JOIN stats_zhjx_usage_hourly"
    )

    _reset(monkeypatch, "0")
    assert db_mod.rewrite_wide_tables("FROM sys_organ_module_daily_stat") == "FROM sys_organ_module_daily_stat"


def test_auto_detection_does_not_cache_on_query_error(monkeypatch):
    _reset(monkeypatch, "auto")

    def boom(sql, pool="ro"):
        raise RuntimeError("db down")

    monkeypatch.setattr(db_mod, "_raw_query", boom)
    assert db_mod.get_wide_table_overrides() == {}
    assert db_mod._wide_table_overrides is None

    monkeypatch.setattr(
        db_mod,
        "_raw_query",
        lambda sql, pool="ro": [{"Tables_in_eval": "stats_zhjx_usage_daily"}],
    )
    assert db_mod.get_wide_table_overrides() == {"sys_zhjx_usage_daily_stat": "stats_zhjx_usage_daily"}
