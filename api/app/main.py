# -*- coding: utf-8 -*-
"""evaluate-dashboard FastAPI 入口：统一 R{code,msg,data} / TableDataInfo 契约。"""
from __future__ import annotations

import logging
import random
import threading
import time
import traceback
from contextlib import asynccontextmanager
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse

from .config import settings

logger = logging.getLogger("eval_dashboard.main")
_warmup_stop_event = threading.Event()


def _start_cache_warmup() -> threading.Thread | None:
    """按配置启动精简后台缓存预热线程（默认关闭；支持优雅退出与结构化日志）。"""
    if not settings.enable_cache_warmup:
        return None
    _warmup_stop_event.clear()

    def _run_once(refresh: bool = False) -> None:
        from concurrent.futures import ThreadPoolExecutor
        from datetime import date, timedelta
        from .auth import open_scope
        from .cache import cache
        from .repositories import zhjx_wide_repo
        from .services import activity, organ_content, organ_core
        from .services.common import normalize_query

        t0 = time.monotonic()
        ok_cnt = 0
        fail_cnt = 0
        try:
            zhjx_wide_repo._load_dims()
        except Exception as exc:
            logger.warning("cache warmup dim load failed: %s", exc)
        today = date.today()
        today_s = today.isoformat()
        s30 = (today - timedelta(days=29)).isoformat()
        q30 = normalize_query({"startDate": s30, "endDate": today_s, "timeUnit": "DAY"})
        q30_mat = normalize_query({"startDate": s30, "endDate": today_s, "timeUnit": "DAY", "pageNum": 1, "pageSize": 20, "sortBy": "activeDesc"})
        tasks = [
            ("funnel_30d", lambda: organ_core.funnel(q30, None)),
            ("module_trend_30d", lambda: organ_core.module_trend(q30, None)),
            ("salesperson_summary_30d", lambda: organ_core.salesperson_summary(q30, None)),
            ("organ_matrix_30d", lambda: organ_core.organ_matrix(q30_mat, None)),
            ("cockpit_insights_30d", lambda: organ_content.cockpit_insights(q30, None)),
            ("activity_summary_today", lambda: activity.activity_summary(today_s, {}, None)),
            ("activity_trend_30d", lambda: activity.activity_trend(q30, None)),
            ("zhjx_overview_30d", lambda: organ_content.zhjx_overview(q30, None)),
        ]

        def _exec(name: str, fn):
            with open_scope():
                if refresh:
                    with cache.refresh_mode():
                        return name, fn()
                return name, fn()

        with ThreadPoolExecutor(max_workers=2, thread_name_prefix="cache-warm") as pool:
            futs = [(name, pool.submit(_exec, name, fn)) for name, fn in tasks]
            for name, fut in futs:
                try:
                    fut.result()
                    ok_cnt += 1
                except Exception as exc:
                    fail_cnt += 1
                    logger.warning("cache warmup failed for %s: %s", name, exc)
        logger.info("cache warmup done (refresh=%s): ok=%d fail=%d elapsed=%.2fs", refresh, ok_cnt, fail_cnt, time.monotonic() - t0)

    def _loop() -> None:
        _run_once(refresh=False)
        interval = max(60, int(settings.cache_warmup_interval_seconds))
        while not _warmup_stop_event.wait(interval + random.randint(0, 60)):
            _run_once(refresh=True)

    t = threading.Thread(target=_loop, name="api-cache-warmup", daemon=True)
    t.start()
    return t


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.run_scheduler:
        from .scheduler import start_scheduler
        start_scheduler()
    _start_cache_warmup()
    yield
    _warmup_stop_event.set()
    try:
        from .services.common import shutdown_query_executor
        shutdown_query_executor()
    except Exception:
        pass


app = FastAPI(title="智慧教育运营数据中心 API", version="1.0.0", docs_url="/docs", openapi_url="/openapi.json", lifespan=lifespan)
app.add_middleware(GZipMiddleware, minimum_size=1024)


@app.middleware("http")
async def reset_auth_open_context(request: Request, call_next):
    """按请求路径设置并自动重置 _request_is_open，防止上下文泄漏。"""
    from .auth import _request_is_open
    tok = _request_is_open.set(request.url.path.endswith("/open"))
    try:
        return await call_next(request)
    finally:
        _request_is_open.reset(tok)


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
