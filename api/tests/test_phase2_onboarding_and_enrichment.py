"""Phase 2 单元测试：BE-01 新园 30 天冷启动 + BE-02 停留时长/PV 环比/7 日回暖率。"""
from __future__ import annotations

import json
import sys
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import MagicMock, patch

API_ROOT = Path(__file__).resolve().parents[1]
if str(API_ROOT) not in sys.path:
    sys.path.insert(0, str(API_ROOT))

from app.services.activity_parts.hot_stats import _enrich_hot_metrics, _prev_period_bounds
from app.services.onboarding import _build_scope_filters, assemble_onboarding_payload, classify_stage
from app.services import organ_core


def test_onboarding_scope_sql_percent_escaping():
    clauses, args = _build_scope_filters({"province": "浙江省", "organName": "测试"})
    sql = "SELECT * FROM sys_organ so LEFT JOIN sys_garden sg ON sg.organ_id = so.organ_id WHERE " + " AND ".join(
        clauses
    ) + " AND DATE(COALESCE(sg.create_time, so.create_time)) >= %s"
    formatted = sql % tuple(repr(a) for a in args + ["2026-11-27"])
    assert "NOT LIKE '%测试%'" in formatted
    assert "NOT LIKE '%演示%'" in formatted


def test_classify_stage_boundaries():
    assert classify_stage(10, True, True, True, True) == "ACTIVATED"
    assert classify_stage(7, False, False, False, False) == "STALLED"
    assert classify_stage(14, True, True, False, False) == "STALLED"
    assert classify_stage(7, True, False, False, False) == "LAGGING"
    assert classify_stage(21, True, True, True, False) == "LAGGING"
    assert classify_stage(3, True, False, False, False) == "IN_PROGRESS"


def test_assemble_onboarding_payload_empty_and_normal():
    today = date(2026, 12, 27)
    empty = assemble_onboarding_payload([], set(), {}, {}, {}, 100, {1: 80, 7: 70}, today)
    assert empty["totalNewOrgans"] == 0
    assert empty["day7ActivatedRate"] == 0.0
    assert empty["retentionCompare"][0]["matureOrganRetention"] == 80.0
    assert len(empty["milestones"]) == 5

    rows = [
        {
            "organId": 10,
            "gardenId": 101,
            "gardenName": "新开A园",
            "province": "浙江省",
            "city": "杭州市",
            "salesperson": "张三",
            "openedAt": today - timedelta(days=10),
        },
        {
            "organId": 20,
            "gardenId": 202,
            "gardenName": "新开B园",
            "province": "江苏省",
            "city": "苏州市",
            "salesperson": "李四",
            "openedAt": today - timedelta(days=15),
        },
    ]
    payload = assemble_onboarding_payload(
        garden_rows=rows,
        class_gids={101, 202},
        student_counts={101: (100, 70), 202: (100, 20)},
        module_flags={
            (10, 101): {"loginDone": True, "contentDone": True, "zhjxDone": True},
            (20, 202): {"loginDone": True, "contentDone": False, "zhjxDone": False},
        },
        new_active_dates={
            (10, 101): {today - timedelta(days=9), today - timedelta(days=3)},
            (20, 202): set(),
        },
        mature_total=50,
        mature_offset_active={1: 40, 3: 35, 7: 30, 14: 25, 21: 20, 30: 15},
        today=today,
    )
    assert payload["totalNewOrgans"] == 2
    assert payload["day7ActivatedRate"] == 100.0
    assert payload["day30FullModuleRate"] == 50.0
    assert payload["stalledOrganCount"] == 1
    assert payload["gardens"][0]["stageStatus"] == "ACTIVATED"
    assert payload["gardens"][1]["stageStatus"] == "STALLED"
    d1 = next(x for x in payload["retentionCompare"] if x["dayOffset"] == 1)
    assert d1["newOrganRetention"] == 50.0
    assert d1["matureOrganRetention"] == 80.0


def test_hot_metrics_enrichment_and_prev_bounds():
    assert _prev_period_bounds({"startDate": "2026-12-11", "endDate": "2026-12-20"}) == (
        "2026-12-01",
        "2026-12-10",
    )
    assert _prev_period_bounds({}) is None
    curr = [
        {"appCode": 10012, "bizType": "TYSG", "pv": 150, "uv": 30, "totalDurationSeconds": 900},
        {"appCode": 10005, "bizType": "ZHJX", "pv": 10, "uv": 0, "totalDurationSeconds": 0},
    ]
    prev = [{"appCode": 10012, "bizType": "TYSG", "pv": 100, "uv": 20}]
    enriched = _enrich_hot_metrics(curr, prev, "bizType")
    assert enriched[0]["avgStaySeconds"] == 30.0
    assert enriched[0]["wowDeltaPct"] == 50.0
    assert enriched[1]["avgStaySeconds"] is None
    assert enriched[1]["wowDeltaPct"] is None


def test_compute_rebound_and_follow_stats_real_snapshot():
    today = date.today()
    fd = (today - timedelta(days=10)).isoformat()
    after_d = (today - timedelta(days=1)).isoformat()
    fake_redis = MagicMock()
    fake_redis.hgetall.return_value = {
        b"100-200": json.dumps({"createTime": f"{fd} 10:00:00", "status": "ACTIVATED"}),
    }

    def fake_query(sql, args=(), pool="ro"):
        if "FROM sys_organ" in sql:
            return [{"organ_id": 100, "salesperson": "张三"}]
        if "MAX(snapshot_date)" in sql:
            return [{"organ_id": 100, "health_tier": "D"}]
        if "stats_organ_period_snapshot" in sql:
            return [
                {"organ_id": 100, "garden_id": 200, "snapshot_date": fd, "health_score": 20},
                {"organ_id": 100, "garden_id": 200, "snapshot_date": after_d, "health_score": 45},
            ]
        return []

    rows = [{"salesperson": "张三", "tierD": 2}, {"salesperson": "李四", "tierD": 1}]
    with patch.object(organ_core, "_redis", return_value=fake_redis), patch.object(
        organ_core.db, "query", side_effect=fake_query
    ):
        res = organ_core._compute_rebound_and_follow_stats(rows, {})
    assert res[0]["followedDCount"] == 1
    assert res[0]["unfollowedDCount"] == 1
    assert res[0]["reboundRate7d"] == 100.0
    assert res[1]["followedDCount"] == 0
    assert res[1]["unfollowedDCount"] == 1
    assert res[1]["reboundRate7d"] is None
