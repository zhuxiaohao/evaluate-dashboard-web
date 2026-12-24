# -*- coding: utf-8 -*-
"""evaluate-dashboard FastAPI 入口：统一 R{code,msg,data} / TableDataInfo 契约。"""
from __future__ import annotations

import traceback
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from .config import settings

app = FastAPI(title="智慧教育运营数据中心 API", version="1.0.0", docs_url="/docs", openapi_url="/openapi.json")
app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.middleware("http")
async def normalize_gateway_prefix(request: Request, call_next):
    """兼容网关/同源代理前缀：/evaluate、/api、/system 可任意顺序叠加，内部路由保持无前缀。"""
    path = request.scope.get("path", "")
    normalized = path
    changed = True
    while changed:
        changed = False
        for prefix in ("/evaluate", "/api", "/system"):
            if normalized == prefix or normalized.startswith(prefix + "/"):
                normalized = normalized[len(prefix):] or "/"
                changed = True
    if normalized != path:
        request.scope["path"] = normalized
        request.scope["raw_path"] = normalized.encode("utf-8")
    return await call_next(request)


if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition", "download-filename"],
        max_age=86400,
    )
else:
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"^https?://(?:[a-zA-Z0-9-]+\.)*21weixiao\.com(?::\d+)?$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition", "download-filename"],
        max_age=86400,
    )


from .responses import ok, table  # noqa: E402


@app.exception_handler(HTTPException)
async def http_exc_handler(request: Request, exc: HTTPException):
    return JSONResponse(status_code=exc.status_code, content={"code": exc.status_code, "msg": str(exc.detail), "data": None})


@app.exception_handler(Exception)
async def global_exc_handler(request: Request, exc: Exception):
    traceback.print_exc()
    return JSONResponse(status_code=500, content={"code": 500, "msg": "未知异常，请稍后再试。", "data": None})


@app.get("/health", include_in_schema=False)
def health():
    return {"status": "UP"}


@app.get("/health/open", include_in_schema=False)
def health_open():
    return {"status": "UP"}


from .routers import organ, activity, gcjl, export  # noqa: E402

app.include_router(organ.router)
app.include_router(activity.router)
app.include_router(gcjl.router)
app.include_router(export.router)


if settings.run_scheduler:
    from .scheduler import start_scheduler

    start_scheduler()


def _warm_up_api_cache() -> None:
    """API 启动预热 + 每 4 分钟后台原子保活刷新，确保全站真实默认视图 24 小时零冷启动。"""
    import threading
    import time as _time
    from concurrent.futures import ThreadPoolExecutor
    from datetime import date, timedelta

    def _run_once(refresh: bool = False):
        try:
            from .cache import cache
            from .repositories import zhjx_wide_repo
            from .services import activity, organ_compare, organ_content, organ_core
            zhjx_wide_repo._load_dims()
            today = date.today()
            today_s = today.isoformat()
            s30 = (today - timedelta(days=29)).isoformat()
            prev30_s = (today - timedelta(days=59)).isoformat()
            prev30_e = (today - timedelta(days=30)).isoformat()
            s7 = (today - timedelta(days=6)).isoformat()
            q30 = {"startDate": s30, "endDate": today_s, "timeUnit": "DAY"}
            q30_nod = {"startDate": s30, "endDate": today_s}
            q30_mat = {"startDate": s30, "endDate": today_s, "timeUnit": "DAY", "pageNum": "1", "pageSize": "20", "sortBy": "activeDesc"}
            q30_p10 = {"startDate": s30, "endDate": today_s, "timeUnit": "DAY", "pageNum": "1", "pageSize": "10"}
            q30_p200 = {"startDate": s30, "endDate": today_s, "timeUnit": "DAY", "pageNum": "1", "pageSize": "200"}
            q_cmp = {"currStartDate": s30, "currEndDate": today_s, "prevStartDate": prev30_s, "prevEndDate": prev30_e, "timeUnit": "DAY"}
            q_cmp_pg = {"currStartDate": s30, "currEndDate": today_s, "prevStartDate": prev30_s, "prevEndDate": prev30_e, "sortBy": "deltaProdDesc", "pageNum": "1", "pageSize": "10"}
            q7 = {"startDate": s7, "endDate": today_s, "timeUnit": "DAY"}

            # 第一阶段：基础共享数据（先落缓存，供 compare/records 复用）
            stage1 = [
                lambda: organ_core.funnel(q30, None),
                lambda: organ_core.module_trend(q30, None),
                lambda: organ_core.salesperson_summary(q30, None),
                lambda: organ_core.organ_matrix(q30_mat, None),
                lambda: organ_content.cockpit_insights(q30, None),
                lambda: activity.activity_trend(q30, None),
                lambda: activity.activity_summary(today_s, {}, None),
                lambda: activity.hourly_activity(today_s, {}, None),
                lambda: activity.sdk_health(today_s),
                lambda: activity.retention((today - timedelta(days=30)).isoformat(), {}, None, None),
                lambda: organ_content.parent_engagement(q30, None),
                lambda: organ_content.parent_engagement_trend(q30, None),
                lambda: organ_content.zhjx_tab_counts(q30, None),
            ]
            # 第二阶段：模块内容、双期对比、智慧教学、活跃度明细
            stage2 = [
                lambda: organ_compare.period_compare(q_cmp, None),
                lambda: organ_compare.organ_compare_page(q_cmp_pg, None, q_cmp_pg),
                lambda: organ_content.jnc_style_usage({"studentPageCountGt": "6"}, None),
                lambda: organ_content.jnc_style_usage({}, None),
                lambda: organ_content.module_semester_coverage({}, None, "GCJL"),
                lambda: organ_content.module_semester_coverage({}, None, "TYSG"),
                lambda: organ_content.zhjx_overview(q30, None),
                lambda: organ_content.zhjx_course_stats(q30, None),
                lambda: organ_content.zhjx_activity_stats(q30_p200, None),
                lambda: organ_content.zhjx_course_gardens(q30_p10, None),
                lambda: organ_content.zhjx_course_teachers(q30_p10, None, masked=False),
                lambda: organ_content.zhjx_course_teachers(q30_p10, None, masked=True),
                lambda: organ_content.zhjx_usage_records(q30_p10, None, masked=False),
                lambda: organ_content.zhjx_content_tree(q30, None),
                lambda: organ_content.zhjx_hourly(q30, None),
                lambda: organ_content.zhjx_hourly_heatmap(q30, None),
                lambda: activity.module_hot(q30_nod, None),
                lambda: activity.page_hot(q30_nod, None),
                lambda: activity.garden_login_summary(q30, None),
                lambda: organ_core.health_delta(q30, None),
                lambda: organ_core.risk_digest(q30, None),
                lambda: organ_core.funnel(q7, None),
                lambda: organ_core.module_trend(q7, None),
                lambda: organ_content.cockpit_insights(q7, None),
            ]

            def _exec(fn):
                if refresh:
                    with cache.refresh_mode():
                        return fn()
                return fn()

            for batch in (stage1, stage2):
                with ThreadPoolExecutor(max_workers=4) as pool:
                    for f in [pool.submit(_exec, fn) for fn in batch]:
                        try:
                            f.result()
                        except Exception:
                            pass
        except Exception:
            pass

    def _loop():
        _run_once(refresh=False)
        while True:
            _time.sleep(240)
            _run_once(refresh=True)

    threading.Thread(target=_loop, name="api-cache-warmup", daemon=True).start()


@app.on_event("startup")
def on_startup():
    _warm_up_api_cache()
