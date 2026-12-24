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
    )
else:
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"^https?://(?:[a-zA-Z0-9-]+\.)*21weixiao\.com(?::\d+)?$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition", "download-filename"],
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
    """API 启动后后台异步预热默认 30 天高频视图，避免首个用户命中冷查询。"""
    import threading
    from datetime import date, timedelta

    def _run():
        try:
            from .services import activity, organ_content, organ_core
            end = (date.today() - timedelta(days=1)).isoformat()
            start = (date.today() - timedelta(days=30)).isoformat()
            today = date.today().isoformat()
            q30 = {"startDate": start, "endDate": end}
            q30d = {"startDate": start, "endDate": end, "timeUnit": "DAY"}
            q30p = {"startDate": start, "endDate": end, "pageNum": 1, "pageSize": 20}
            jobs = [
                lambda: organ_core.funnel(q30, None),
                lambda: organ_core.salesperson_summary(q30, None),
                lambda: organ_core.organ_matrix(q30p, None),
                lambda: organ_core.risk_digest(q30, None),
                lambda: organ_content.parent_engagement(q30, None),
                lambda: organ_content.jnc_style_usage({}, None),
                lambda: organ_content.covered_gardens({}, None, "GCJL", None, None, None, {"pageNum": 1, "pageSize": 20}),
                lambda: organ_content.zhjx_overview(q30, None),
                lambda: organ_content.zhjx_tab_counts(q30, None),
                lambda: organ_content.zhjx_course_stats(q30, None),
                lambda: organ_content.zhjx_activity_stats(q30, None),
                lambda: organ_content.zhjx_hourly(q30, None),
                lambda: organ_content.zhjx_hourly_heatmap(q30, None),
                lambda: organ_content.zhjx_course_gardens(q30p, None),
                lambda: organ_content.zhjx_course_teachers(q30p, None, masked=True),
                lambda: organ_content.zhjx_usage_records(q30p, None, masked=True),
                lambda: organ_content.tysg_stats(q30d, None),
                lambda: organ_content.gcjl_stats(q30d, None),
                lambda: organ_content.jnc_stats(q30d, None),
                lambda: organ_core.teacher_daily_stats(q30p, None, masked=True),
                lambda: activity.activity_summary(today, {}, None),
                lambda: activity.module_hot(q30, None),
                lambda: activity.page_hot(q30, None),
                lambda: activity.activity_trend(q30d, None),
                lambda: activity.active_users(today, "MONTH", None, None, {"pageNum": 1, "pageSize": 20}, None, masked=True),
                lambda: organ_content.zhjx_content_tree(q30, None),
                lambda: organ_content.zhjx_stats(q30d, None),
            ]
            for fn in jobs:
                try:
                    fn()
                except Exception:
                    pass
        except Exception:
            pass

    threading.Thread(target=_run, name="api-cache-warmup", daemon=True).start()


@app.on_event("startup")
def on_startup():
    _warm_up_api_cache()
