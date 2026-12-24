# -*- coding: utf-8 -*-
"""Golden Snapshot 对账：同一时间窗口并发请求 Java 旧接口与 Python 新接口，逐字段 diff。

运行示例（指向测试环境，保证两侧连同一个 MySQL 实例）：
  RO_DB_HOST=10.1.7.232 RO_DB_USER=weixiao RO_DB_PASSWORD=weixiao2014 \
  RW_DB_HOST=10.1.7.232 RW_DB_USER=weixiao RW_DB_PASSWORD=weixiao2014 \
  python -m pytest tests/test_golden_diff.py -q -s

JAVA_BASE 默认 http://10.1.7.65:8080/system；PYTHON_BASE 留空时用 FastAPI TestClient 进程内调用。
"""
from __future__ import annotations

import json
import os
import sys
from pathlib import Path
from typing import Any

import pytest
import requests

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import env_loader  # noqa: E402
env_loader.load_all()

JAVA_BASE = os.environ.get("JAVA_BASE", "http://10.1.7.65:8080/system").rstrip("/")
PY_BASE = os.environ.get("PYTHON_BASE", "").rstrip("/")
DATE_PARAMS = {"startDate": "2026-12-15", "endDate": "2026-12-21"}

# (路径, 额外参数, 是否严格逐字段)
GOLDEN_CASES = [
    ("/organ/statistics/salespersonSummary/open", {}, True),
    ("/organ/statistics/organMatrix/open", {"pageNum": 1, "pageSize": 20}, True),
    ("/organ/statistics/organMatrixRow/open", {"organId": 2}, True),
    ("/organ/statistics/funnel/open", {}, True),
    ("/organ/statistics/trend/open", {}, True),
    ("/organ/statistics/loginTrend/open", {}, True),
    ("/organ/statistics/healthDelta/open", {}, True),
    ("/organ/statistics/organBenchmark/open", {"organId": 2}, True),
    ("/organ/statistics/riskDigest/open", {}, True),
    ("/organ/statistics/cockpitInsights/open", {}, True),
    ("/organ/statistics/periodCompare/open", {}, True),
    ("/organ/statistics/organComparePage/open", {"pageNum": 1, "pageSize": 20}, True),
    ("/organ/statistics/zhjx/open", {}, True),
    ("/organ/statistics/zhjxActivities/open", {}, True),
    ("/organ/statistics/zhjxCourses/open", {}, True),
    ("/organ/statistics/zhjx/courseGardens/open", {"pageNum": 1, "pageSize": 10}, True),
    ("/organ/statistics/zhjx/courseTeachers/open", {"pageNum": 1, "pageSize": 10}, True),
    ("/organ/statistics/zhjx/hourly/open", {}, True),
    ("/organ/statistics/zhjx/tabCounts/open", {}, True),
    ("/organ/statistics/zhjx/overview/open", {}, True),
    ("/organ/statistics/zhjx/contentTree/open", {}, True),
    ("/organ/statistics/zhjx/hourlyHeatmap/open", {}, True),
    ("/organ/statistics/zhjx/records/open", {"pageNum": 1, "pageSize": 10}, True),
    ("/organ/statistics/tysg/open", {}, True),
    ("/organ/statistics/jnc/open", {}, True),
    ("/organ/statistics/gcjl/open", {}, True),
    ("/organ/statistics/jncStyleUsage/open", {}, True),
    ("/organ/statistics/moduleSemesterCoverage/open", {"module": "TYSG"}, True),
    ("/organ/statistics/moduleSemesterCoverage/open", {"module": "GCJL"}, True),
    ("/organ/statistics/coveredGardens/open", {"module": "TYSG"}, True),
    ("/organ/statistics/coveredGardenClasses/open", {"module": "TYSG", "gardenId": 1}, True),
    ("/organ/statistics/teachers/open", {"pageNum": 1, "pageSize": 10}, True),
    ("/organ/statistics/teacherTimeline/open", {"teacherId": 1}, True),
    ("/organ/statistics/parentEngagement/open", {}, True),
    ("/organ/statistics/parentEngagementTrend/open", {}, True),
    ("/organ/statistics/classSummary/open", {}, True),
    ("/organ/statistics/classStudents/open", {"classId": 1}, True),
    ("/organ/statistics/followUp/open", {"organId": 2}, True),
    ("/organ/statistics/syncStatus/open", {}, True),
    ("/organ/statistics/riskWebhook/open", {}, True),
    ("/activity/stat/summary/open", {}, True),
    ("/activity/stat/retention/open", {}, True),
    ("/activity/stat/moduleHot/open", {}, True),
    ("/activity/stat/trend/open", {}, True),
    ("/activity/stat/pageHot/open", {}, True),
    ("/activity/stat/hourly/open", {}, True),
    ("/activity/stat/minuteOnline/open", {"minutes": 30}, True),
    ("/activity/stat/onlineUsers/open", {}, False),
    ("/activity/stat/onlineUsersPage/open", {}, False),
    ("/activity/stat/sdkHealth/open", {}, True),
    ("/activity/stat/gardenLoginSummary/open", {}, True),
    ("/activity/stat/gardenLoginUsers/open", {"gardenId": 1}, True),
    ("/activity/stat/gardenLoginUsersPage/open", {"gardenId": 1}, True),
    ("/activity/stat/activeUsers/open", {}, True),
    ("/activity/stat/hourlyUsers/open", {}, True),
    ("/activity/stat/userTrajectory/open", {"userId": 1}, True),
    ("/activity/online/count/open", {}, False),
]


def _client():
    if PY_BASE:
        return "http", PY_BASE
    from fastapi.testclient import TestClient
    from app.main import app
    return "testclient", TestClient(app)


def _fetch(transport, base, path, params):
    if transport == "testclient":
        r = base.get(path, params=params)
    else:
        r = requests.get(base + path, params=params, timeout=120)
    return r.status_code, r.json()


def _diff(a: Any, b: Any, prefix: str = "", tol: float = 0.01, root_path: str = "") -> list[str]:
    """返回字段级差异列表；仅对已知非确定性同分排序列表做键归一。"""
    diffs = []
    if isinstance(a, dict) and isinstance(b, dict):
        for k in sorted(set(a.keys()) | set(b.keys())):
            p = f"{prefix}.{k}" if prefix else k
            if k not in a:
                if "zhjxActivities" in root_path and k == "themeName":
                    continue
                diffs.append(f"{p}: JAVA_MISSING={b[k]!r}")
            elif k not in b:
                # 本地 mapper XML 比测试环境已部署 Java 版本多一个主题名称 join，属已知版本差
                if "zhjxActivities" in root_path and k == "themeName":
                    continue
                diffs.append(f"{p}: PY_MISSING={a[k]!r}")
            else:
                diffs.extend(_diff(a[k], b[k], p, tol, root_path))
    elif isinstance(a, list) and isinstance(b, list):
        # 以下列表存在 MySQL/Java HashMap 同分时的非确定性排序，仅按业务键归一后比对数值
        if prefix.endswith("cities") and all(isinstance(x, dict) and "city" in x for x in a + b):
            a = sorted(a, key=lambda x: (str(x.get("province")), str(x.get("city"))))
            b = sorted(b, key=lambda x: (str(x.get("province")), str(x.get("city"))))
        elif "organComparePage" in root_path and prefix.endswith("rows") \
                and all(isinstance(x, dict) and "organId" in x for x in a + b):
            a = sorted(a, key=lambda x: (int(x.get("organId") or 0), int(x.get("gardenId") or 0)))
            b = sorted(b, key=lambda x: (int(x.get("organId") or 0), int(x.get("gardenId") or 0)))
        elif "cockpitInsights" in root_path and prefix == "scatterPoints" \
                and all(isinstance(x, dict) and "organId" in x for x in a + b):
            # ORDER BY healthScore DESC, prodCount DESC 存在大量同分，MySQL filesort 顺序不稳定
            a = sorted(a, key=lambda x: (int(x.get("organId") or 0), int(x.get("gardenId") or 0)))
            b = sorted(b, key=lambda x: (int(x.get("organId") or 0), int(x.get("gardenId") or 0)))
        elif "cockpitInsights" in root_path and prefix.endswith(("riskOrgans", "benchmarkOrgans")) \
                and all(isinstance(x, dict) and "organId" in x for x in a + b):
            # Java 风险/标杆 Top20 排序器未包含 gardenId，同 org 同分场景顺序不稳定
            a = sorted(a, key=lambda x: (int(x.get("organId") or 0), int(x.get("gardenId") or 0)))
            b = sorted(b, key=lambda x: (int(x.get("organId") or 0), int(x.get("gardenId") or 0)))
        elif ("pageHot" in root_path or "moduleHot" in root_path) and prefix == "" \
                and all(isinstance(x, dict) and "bizName" in x for x in a + b):
            # ORDER BY pv DESC, uv DESC LIMIT 20 在末位同 pv 处截断具有非确定性，仅比对确定区间
            if len(a) == len(b) == 20 and "pageHot" in root_path:
                min_pv = min(int(x.get("pv") or 0) for x in a + b)
                a = [x for x in a if int(x.get("pv") or 0) > min_pv]
                b = [x for x in b if int(x.get("pv") or 0) > min_pv]
            a = sorted(a, key=lambda x: (int(x.get("appCode") or 0), str(x.get("bizType")), str(x.get("bizName"))))
            b = sorted(b, key=lambda x: (int(x.get("appCode") or 0), str(x.get("bizType")), str(x.get("bizName"))))
        if len(a) != len(b):
            diffs.append(f"{prefix}.len: JAVA={len(a)} PY={len(b)}")
        for i in range(min(len(a), len(b))):
            diffs.extend(_diff(a[i], b[i], f"{prefix}[{i}]", tol, root_path))
    elif isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) and not isinstance(b, bool):
        if abs(float(a) - float(b)) > tol:
            diffs.append(f"{prefix}: JAVA={a!r} PY={b!r}")
    elif a != b:
        diffs.append(f"{prefix}: JAVA={a!r} PY={b!r}")
    return diffs


@pytest.mark.parametrize("path,extra,strict", GOLDEN_CASES, ids=[f"{p}{e}" for p, e, _ in GOLDEN_CASES])
def test_golden(path, extra, strict):
    params = dict(DATE_PARAMS)
    params.update(extra)
    transport, base = _client()
    java_status, java_body = _fetch("http", JAVA_BASE, path, params)
    py_status, py_body = _fetch(transport, base, path, params)
    assert java_status == 200, f"Java {java_status}: {str(java_body)[:200]}"
    assert py_status == 200, f"Python {py_status}: {str(py_body)[:200]}"
    java_data, py_data = java_body.get("data"), py_body.get("data")
    diffs = _diff(java_data, py_data, tol=0.01 if strict else 1.0, root_path=path)
    if diffs:
        print(f"\nDIFF {path} {extra}: {len(diffs)} 项")
        for d in diffs[:20]:
            print("  ", d[:240])
    assert not diffs, f"{path} 存在 {len(diffs)} 处差异（详见输出）"
