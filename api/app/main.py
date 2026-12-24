# -*- coding: utf-8 -*-
"""evaluate-dashboard FastAPI 入口：统一 R{code,msg,data} / TableDataInfo 契约。"""
from __future__ import annotations

import traceback
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from .config import settings

app = FastAPI(title="智慧教育运营数据中心 API", version="1.0.0", docs_url="/docs", openapi_url="/openapi.json")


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
