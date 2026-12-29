"""evaluate-dashboard FastAPI 入口：统一 R{code,msg,data} / TableDataInfo 契约。"""
from __future__ import annotations

import logging
import random
import threading
import time
import traceback
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

import redis

from .config import settings
from .observability import get_request_id, log_json, metrics, new_request_id, request_id_var
from .rate_limit import check_rate_limit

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
        from .responses import _pack_ok_bytes
        from .services import activity, organ_compare, organ_content, organ_core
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
        s7 = (today - timedelta(days=6)).isoformat()
        q30 = normalize_query({"startDate": s30, "endDate": today_s, "timeUnit": "DAY"})
        q7 = normalize_query({"startDate": s7, "endDate": today_s, "timeUnit": "DAY"})
        q30_mat = normalize_query({"startDate": s30, "endDate": today_s, "timeUnit": "DAY", "pageNum": 1, "pageSize": 20, "sortBy": "activeDesc"})
        q30_zhjx_g = normalize_query({"startDate": s30, "endDate": today_s, "pageNum": 1, "pageSize": 10})

        def _warm_resp_cockpit() -> None:
            rk_full, ttl = organ_content.cockpit_insights_response_key(q30, None, include_scatter=True)
            rk_slim, _ = organ_content.cockpit_insights_response_key(q30, None, include_scatter=False)
            if not rk_full or ttl <= 0:
                return
            full = organ_content.cockpit_insights(q30, None, include_scatter=True)
            cache.set(rk_full, _pack_ok_bytes(full), ttl=ttl)
            if rk_slim:
                slim = {k: v for k, v in full.items() if k not in ("riskOrgans", "benchmarkOrgans", "scatterPoints")}
                slim["riskOrgans"], slim["benchmarkOrgans"], slim["scatterPoints"] = [], [], []
                cache.set(rk_slim, _pack_ok_bytes(slim), ttl=ttl)

        def _warm_resp_garden_login() -> None:
            rk, ttl = activity.garden_login_summary_response_key(q30, None)
            if rk and ttl > 0:
                cache.get_or_load(rk, lambda: _pack_ok_bytes(activity.garden_login_summary(q30, None)), ttl=ttl)

        def _warm_resp_period_compare(qdict: dict) -> None:
            rk, ttl = organ_compare.period_compare_response_key(qdict, None)
            if rk and ttl > 0:
                cache.get_or_load(rk, lambda: _pack_ok_bytes(organ_compare.period_compare(qdict, None)), ttl=ttl)

        tasks = [
            ("funnel_30d", lambda: organ_core.funnel(q30, None)),
            ("module_trend_30d", lambda: organ_core.module_trend(q30, None)),
            ("salesperson_summary_30d", lambda: organ_core.salesperson_summary(q30, None)),
            ("organ_matrix_30d", lambda: organ_core.organ_matrix(q30_mat, None)),
            ("cockpit_insights_30d", _warm_resp_cockpit),
            ("period_compare_30d", lambda: _warm_resp_period_compare(q30)),
            ("organ_compare_page_30d", lambda: organ_compare.organ_compare_page(q30, None, {"pageNum": 1, "pageSize": 20})),
            ("jnc_style_usage", lambda: organ_content.jnc_style_usage({}, None)),
            ("coverage_tysg", lambda: organ_content.module_semester_coverage({}, None, "TYSG")),
            ("coverage_gcjl", lambda: organ_content.module_semester_coverage({}, None, "GCJL")),
            ("parent_engagement_30d", lambda: organ_content.parent_engagement(q30, None)),
            ("parent_engagement_trend_30d", lambda: organ_content.parent_engagement_trend(q30, None)),
            ("zhjx_overview_30d", lambda: organ_content.zhjx_overview(q30, None)),
            ("zhjx_tab_counts_30d", lambda: organ_content.zhjx_tab_counts(q30, None)),
            ("zhjx_courses_30d", lambda: organ_content.zhjx_course_stats(q30, None)),
            ("zhjx_activities_30d", lambda: organ_content.zhjx_activity_stats(q30, None)),
            ("zhjx_course_gardens_30d", lambda: organ_content.zhjx_course_gardens(q30_zhjx_g, None)),
            ("zhjx_hourly_30d", lambda: organ_content.zhjx_hourly(q30, None)),
            ("activity_summary_today", lambda: activity.activity_summary(today_s, {}, None)),
            ("activity_trend_30d", lambda: activity.activity_trend(q30, None)),
            ("activity_hourly_today", lambda: activity.hourly_activity(today_s, {}, None)),
            ("activity_module_hot_30d", lambda: activity.module_hot(q30, None)),
            ("activity_page_hot_30d", lambda: activity.page_hot(q30, None)),
            ("activity_garden_login_30d", _warm_resp_garden_login),
            ("funnel_7d", lambda: organ_core.funnel(q7, None)),
            ("module_trend_7d", lambda: organ_core.module_trend(q7, None)),
            ("salesperson_summary_7d", lambda: organ_core.salesperson_summary(q7, None)),
            ("period_compare_7d", lambda: _warm_resp_period_compare(q7)),
            ("zhjx_overview_7d", lambda: organ_content.zhjx_overview(q7, None)),
            ("zhjx_courses_7d", lambda: organ_content.zhjx_course_stats(q7, None)),
            ("zhjx_activities_7d", lambda: organ_content.zhjx_activity_stats(q7, None)),
            ("activity_trend_7d", lambda: activity.activity_trend(q7, None)),
            ("activity_module_hot_7d", lambda: activity.module_hot(q7, None)),
            ("activity_page_hot_7d", lambda: activity.page_hot(q7, None)),
        ]

        def _exec(name: str, fn):
            with open_scope():
                if refresh:
                    with cache.refresh_mode():
                        return name, fn()
                return name, fn()

        with ThreadPoolExecutor(max_workers=3, thread_name_prefix="cache-warm") as pool:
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
        while not _warmup_stop_event.wait(interval + random.randint(0, 60)):  # noqa: S311
            _run_once(refresh=True)

    t = threading.Thread(target=_loop, name="api-cache-warmup", daemon=True)
    t.start()
    return t


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        from .services.dashboard_auth import init_user_table_and_seed

        init_user_table_and_seed()
    except Exception as exc:
        logger.warning("init_user_table_and_seed failed during startup: %s", exc)
    if settings.run_scheduler:
        from .scheduler import start_scheduler
        start_scheduler()
    _start_cache_warmup()
    yield
    _warmup_stop_event.set()
    try:
        from .cache import cache
        cache.shutdown()
    except Exception as exc:
        logger.debug("cache shutdown failed: %s", exc)
    try:
        from .services.common import shutdown_query_executor
        shutdown_query_executor()
    except Exception as exc:
        logger.debug("shutdown_query_executor failed: %s", exc)


app = FastAPI(
    title="智慧教育运营数据中心 API",
    version="1.0.0",
    docs_url="/docs" if settings.enable_api_docs else None,
    redoc_url="/redoc" if settings.enable_api_docs else None,
    openapi_url="/openapi.json" if settings.enable_api_docs else None,
    lifespan=lifespan,
)
app.add_middleware(GZipMiddleware, minimum_size=1024)


def _normalize_path(path: str) -> str:
    """剥离 /evaluate、/api、/system 前缀，供路由匹配与限流规则共用。"""
    normalized = path
    changed = True
    while changed:
        changed = False
        for prefix in ("/evaluate", "/api", "/system"):
            if normalized == prefix or normalized.startswith(prefix + "/"):
                normalized = normalized[len(prefix):] or "/"
                changed = True
    return normalized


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
    normalized = _normalize_path(path)
    if normalized != path:
        request.scope["path"] = normalized
        request.scope["raw_path"] = normalized.encode("utf-8")
    return await call_next(request)


@app.middleware("http")
async def rate_limit_middleware(request: Request, call_next):
    """按用户/IP 对不同风险等级路由执行分级限流（线程池执行，不阻塞事件循环）。"""
    if request.method == "OPTIONS":
        return await call_next(request)
    path = _normalize_path(request.scope.get("path", ""))
    client_host = request.client.host if request.client else None
    allowed, retry_after, rule = await run_in_threadpool(
        check_rate_limit, path, request.headers, client_host, request.method
    )
    if not allowed:
        req_id = get_request_id()
        log_json(logging.WARNING, "rate_limited", path=path, rule=rule)
        return JSONResponse(
            status_code=429,
            content={"code": 429, "msg": "请求过于频繁，请稍后再试", "data": None, "requestId": req_id},
            headers={"Retry-After": str(retry_after), "X-Request-ID": req_id},
        )
    return await call_next(request)


@app.middleware("http")
async def request_tracing_middleware(request: Request, call_next):
    """最外层全链路追踪与结构化慢请求/5xx 告警中间件。"""
    req_id = new_request_id(request.headers.get("x-request-id"))
    request.state.request_id = req_id
    token = request_id_var.set(req_id)
    t0 = time.monotonic()
    status_code = 500
    try:
        response = await call_next(request)
        status_code = response.status_code
        elapsed_ms = (time.monotonic() - t0) * 1000.0
        response.headers["X-Request-ID"] = req_id
        response.headers["X-Response-Time-Ms"] = f"{elapsed_ms:.1f}"
        return response
    finally:
        elapsed_ms = (time.monotonic() - t0) * 1000.0
        metrics.record_http(status_code, elapsed_ms)
        if status_code >= 500 or elapsed_ms >= 1000.0:
            client_ip = (
                (request.headers.get("x-real-ip") or "").strip()
                or (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
                or (request.client.host if request.client else "-")
            )
            log_json(
                logging.ERROR if status_code >= 500 else logging.WARNING,
                "http_alert",
                method=request.method,
                path=request.url.path,
                status=status_code,
                elapsedMs=round(elapsed_ms, 1),
                clientIp=client_ip,
            )
        request_id_var.reset(token)


if settings.cors_origins:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=list(settings.cors_origins),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition", "download-filename", "X-Request-ID"],
        max_age=86400,
    )
else:
    app.add_middleware(
        CORSMiddleware,
        allow_origin_regex=r"^https?://(?:[a-zA-Z0-9-]+\.)*21weixiao\.com(?::\d+)?$",
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Content-Disposition", "download-filename", "X-Request-ID"],
        max_age=86400,
    )




@app.exception_handler(StarletteHTTPException)
async def http_exc_handler(request: Request, exc: StarletteHTTPException):
    req_id = getattr(request.state, "request_id", None) or get_request_id()
    return JSONResponse(
        status_code=exc.status_code,
        content={"code": exc.status_code, "msg": str(exc.detail), "data": None, "requestId": req_id},
        headers={"X-Request-ID": req_id},
    )


@app.exception_handler(Exception)
async def global_exc_handler(request: Request, exc: Exception):
    req_id = getattr(request.state, "request_id", None) or get_request_id()
    tok = request_id_var.set(req_id)
    try:
        log_json(logging.ERROR, "unhandled_exception", path=request.url.path, error=str(exc), traceback=traceback.format_exc())
    finally:
        request_id_var.reset(tok)
    return JSONResponse(
        status_code=500,
        content={"code": 500, "msg": "未知异常，请稍后再试。", "data": None, "requestId": req_id},
        headers={"X-Request-ID": req_id},
    )


@app.get("/health", include_in_schema=False)
def health():
    return {"status": "UP"}


@app.get("/health/open", include_in_schema=False)
def health_open():
    return {"status": "UP"}


def _probe_readiness() -> tuple[bool, dict]:
    """真实探测只读库与 Redis 连通性及耗时（2s 快速失败，避免探针拖垮容器）。"""
    from . import db
    from .auth import get_redis

    checks: dict[str, dict] = {}
    all_ok = True
    t0 = time.monotonic()
    try:
        with db.connection("ro", timeout=2.0) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1")
        checks["mysqlRo"] = {"ok": True, "elapsedMs": round((time.monotonic() - t0) * 1000.0, 1)}
    except Exception as exc:
        all_ok = False
        checks["mysqlRo"] = {"ok": False, "error": type(exc).__name__, "elapsedMs": round((time.monotonic() - t0) * 1000.0, 1)}
    t_rw = time.monotonic()
    try:
        with db.connection("rw", timeout=2.0) as conn:
            with conn.cursor() as cur:
                cur.execute("SELECT 1")
        checks["mysqlRw"] = {"ok": True, "elapsedMs": round((time.monotonic() - t_rw) * 1000.0, 1)}
    except Exception as exc:
        all_ok = False
        checks["mysqlRw"] = {"ok": False, "error": type(exc).__name__, "elapsedMs": round((time.monotonic() - t_rw) * 1000.0, 1)}
    t1 = time.monotonic()
    try:
        base = get_redis()
        probe = redis.Redis(
            **{**base.connection_pool.connection_kwargs, "socket_timeout": 2.0, "socket_connect_timeout": 2.0}
        )
        try:
            pong = probe.ping()
        finally:
            probe.close()
        checks["redis"] = {"ok": bool(pong), "elapsedMs": round((time.monotonic() - t1) * 1000.0, 1)}
        if not pong:
            all_ok = False
    except Exception as exc:
        all_ok = False
        checks["redis"] = {"ok": False, "error": type(exc).__name__, "elapsedMs": round((time.monotonic() - t1) * 1000.0, 1)}
    return all_ok, checks


@app.get("/ready", include_in_schema=False)
def ready():
    """真实就绪探针：任一核心依赖不可用时返回 HTTP 503。"""
    all_ok, checks = _probe_readiness()
    return JSONResponse(status_code=200 if all_ok else 503, content={"status": "READY" if all_ok else "NOT_READY", "checks": checks})


def _is_direct_loopback(request: Request) -> bool:
    """判定是否来自本机直连且未经过公网代理转发。"""
    client_host = request.client.host if request.client else ""
    if client_host not in ("127.0.0.1", "::1"):
        return False
    return not (request.headers.get("x-forwarded-for") or "").strip() and not (request.headers.get("x-real-ip") or "").strip()


@app.get("/internal/metrics", include_in_schema=False)
def internal_metrics(request: Request):
    """内部运维指标接口：仅允许本机直连或管理员 Token 访问。"""
    from . import db
    from .auth import ROLE_ADMIN, current_user, role_id
    from .cache import cache

    if not _is_direct_loopback(request):
        user = current_user(request.headers, allow_fallback=False)
        if role_id(user) != ROLE_ADMIN:
            raise HTTPException(status_code=403, detail="仅限内网或管理员访问")
    jobs: list[dict] = []
    try:
        jobs = db.query("SELECT job_name, status, duration_ms, last_success_time, updated_at FROM stats_job_state ORDER BY updated_at DESC LIMIT 20", pool="ro")
    except Exception:
        jobs = []
    return {
        "http": metrics.snapshot(),
        "cache": cache.stats(),
        "pools": {"ro": db.RO_POOL.stats(), "rw": db.RW_POOL.stats()},
        "jobs": jobs,
    }


from .routers import organ, activity, gcjl, export, auth_users  # noqa: E402

app.include_router(auth_users.router)
app.include_router(organ.router)
app.include_router(activity.router)
app.include_router(gcjl.router)
app.include_router(export.router)
