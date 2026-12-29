"""后端 Excel 导出路由鉴权与多 Sheet .xlsx 合法性回归测试。"""
from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import patch

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.routers import export as export_router  # noqa: E402


def _build_client() -> TestClient:
    app = FastAPI()
    app.include_router(export_router.router)
    return TestClient(app)


def _sample_matrix_row() -> dict:
    return {
        "organId": 1001,
        "gardenId": 2001,
        "organName": "示范教育集团",
        "gardenName": "示范第一幼儿园",
        "cityName": "杭州市",
        "salesperson": "张运营",
        "teacherCount": 28,
        "studentCount": 320,
        "healthScore": 25.5,
        "healthTier": "D",
        "loginCount": 12,
        "zhjxCount": 18,
        "tysgRecordCount": 5,
        "jncPageCount": 2,
        "gcjlCount": 1,
        "aiUseCount": 3,
        "latestFollowUpStatus": None,
        "latestFollowUpTime": None,
    }


def _assert_valid_xlsx_response(resp) -> None:
    assert resp.status_code == 200
    assert "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" in resp.headers.get("content-type", "")
    assert resp.headers.get("content-disposition")
    assert resp.headers.get("download-filename")
    assert resp.content[:4] == b"PK\x03\x04"


def test_exports_reject_unauthenticated():
    client = _build_client()
    paths = (
        "/organ/statistics/exportSummary",
        "/organ/statistics/exportMatrix",
        "/organ/statistics/exportTeachers",
        "/organ/statistics/exportRiskDigest",
        "/organ/statistics/exportPeriodCompare",
        "/organ/statistics/exportExecutivePack",
    )
    with patch.object(
        export_router,
        "require_login",
        side_effect=HTTPException(status_code=401, detail="登录状态已失效"),
    ):
        for path in paths:
            resp = client.post(path, json={})
            assert resp.status_code == 401, path


def test_exports_return_valid_xlsx_with_data_and_empty():
    client = _build_client()
    admin = {
        "role": "SUPER_ADMIN",
        "currentUseRole": {"roleId": 1},
        "userInfo": {"userId": 1, "nickName": "测试管理员"},
    }
    sample_row = _sample_matrix_row()
    sample_sales = [
        {
            "salesperson": "张运营",
            "totalOrgans": 5,
            "activeOrgans": 4,
            "tierA": 1,
            "tierB": 2,
            "tierC": 1,
            "tierD": 1,
            "loginCount": 100,
            "zhjxCount": 40,
            "tysgCount": 20,
            "jncCount": 10,
            "gcjlCount": 8,
            "aiUseCount": 6,
        }
    ]
    sample_compare = {
        "currFunnel": {"l1TotalOrgans": 10, "l2AuthorizedOrgans": 8, "l3LoginOrgans": 7, "l4ActiveOrgans": 6, "l5DeepOrgans": 3},
        "prevFunnel": {"l1TotalOrgans": 10, "l2AuthorizedOrgans": 8, "l3LoginOrgans": 6, "l4ActiveOrgans": 5, "l5DeepOrgans": 2},
        "currInsights": {"globalHealthAvg": 65.2, "activeHealthAvg": 72.1},
        "prevInsights": {"globalHealthAvg": 60.0, "activeHealthAvg": 68.5},
        "currParent": {"viewCount": 500},
        "prevParent": {"viewCount": 400},
        "currTrend": [{"zhjxCount": 10, "tysgRecordCount": 5, "jncPageCount": 3, "gcjlCount": 2, "aiUseCount": 4}],
        "prevTrend": [{"zhjxCount": 8, "tysgRecordCount": 4, "jncPageCount": 2, "gcjlCount": 2, "aiUseCount": 2}],
    }
    with (
        patch.object(export_router, "require_login", return_value=admin),
        patch.object(export_router.organ_core, "salesperson_summary", return_value=sample_sales),
        patch.object(export_router.organ_core, "export_organ_matrix", return_value=[sample_row]),
        patch.object(export_router.organ_core, "export_teacher_daily_stats", return_value=[{"teacherName": "王老师", "loginCount": 3}]),
        patch.object(export_router.organ_core, "_matrix_query", return_value={"rows": [sample_row], "total": 1}),
        patch.object(export_router.organ_core, "funnel", return_value=sample_compare["currFunnel"]),
        patch.object(export_router.organ_compare, "period_compare", return_value=sample_compare),
    ):
        for path in (
            "/organ/statistics/exportSummary",
            "/organ/statistics/exportMatrix",
            "/organ/statistics/exportTeachers",
            "/organ/statistics/exportRiskDigest",
            "/organ/statistics/exportPeriodCompare",
            "/organ/statistics/exportExecutivePack",
        ):
            _assert_valid_xlsx_response(client.post(path, json={"startDate": "2026-12-01", "endDate": "2026-12-24"}))

    with (
        patch.object(export_router, "require_login", return_value=admin),
        patch.object(export_router.organ_core, "salesperson_summary", return_value=[]),
        patch.object(export_router.organ_core, "export_organ_matrix", return_value=[]),
        patch.object(export_router.organ_core, "export_teacher_daily_stats", return_value=[]),
        patch.object(export_router.organ_core, "_matrix_query", return_value={"rows": [], "total": 0}),
        patch.object(export_router.organ_core, "funnel", return_value={}),
        patch.object(export_router.organ_compare, "period_compare", return_value={}),
    ):
        for path in (
            "/organ/statistics/exportSummary",
            "/organ/statistics/exportMatrix",
            "/organ/statistics/exportTeachers",
            "/organ/statistics/exportRiskDigest",
            "/organ/statistics/exportPeriodCompare",
            "/organ/statistics/exportExecutivePack",
        ):
            _assert_valid_xlsx_response(client.post(path, json={}))
