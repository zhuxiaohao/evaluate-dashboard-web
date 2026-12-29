"""园所全模块统计路由（对齐 SysOrganStatisticsController 全部路径）。"""
from __future__ import annotations

import json

from fastapi import HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from .base import DualPathRouter as APIRouter

from ..auth import (
    ROLE_ADMIN,
    require_login,
    require_menu_permission,
    require_write_auth,
    resolve_request_user,
    role_id,
)
from ..responses import cached_ok_response, ok, table
from ..services import onboarding, organ_compare, organ_content, organ_core, principal

router = APIRouter()


def _q(request: Request) -> dict:
    return dict(request.query_params)


def _u(request: Request) -> dict | None:
    user, _ = resolve_request_user(request)
    return user


def _um(request: Request) -> tuple[dict | None, bool]:
    return resolve_request_user(request)


async def _json_dict(request: Request, *, allow_empty: bool = False) -> dict:
    raw = await request.body()
    if not raw:
        if allow_empty:
            return {}
        raise HTTPException(status_code=400, detail="请求体不能为空")
    try:
        parsed = json.loads(raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="请求体不是合法的 JSON 格式") from exc
    if not isinstance(parsed, dict):
        raise HTTPException(status_code=400, detail="请求体必须为 JSON 对象")
    return parsed


# ---------- 园所核心统计 ----------
@router.get(["/organ/statistics/salespersonSummary", "/organ/statistics/salespersonSummary/open"])
def salesperson_summary(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "overview", "detail", "risk", "screen", "ownerBoard")
    return ok(organ_core.salesperson_summary(_q(request), user))


@router.get(["/organ/statistics/organMatrix", "/organ/statistics/organMatrix/open"])
def organ_matrix(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "overview", "content", "detail", "risk", "screen",
            "zhjx", "onboarding", "crossModule", "compare",
        )
    return table(**organ_core.organ_matrix(_q(request), user))


@router.get(["/organ/statistics/organMatrixRow", "/organ/statistics/organMatrixRow/open"])
def organ_matrix_row(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "overview", "content", "detail", "risk", "screen",
            "zhjx", "onboarding", "crossModule", "compare", allow_principal=True,
        )
    return ok(organ_core.organ_matrix_row(_q(request), user))


@router.get(["/organ/statistics/funnel", "/organ/statistics/funnel/open"])
def funnel(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "overview", "screen")
    return ok(organ_core.funnel(_q(request), user))


@router.get(["/organ/statistics/trend", "/organ/statistics/trend/open"])
def trend(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "overview", "detail", "risk", "screen", allow_principal=True)
    return ok(organ_core.module_trend(_q(request), user))


@router.get(["/organ/statistics/loginTrend", "/organ/statistics/loginTrend/open"])
def login_trend(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "overview", allow_principal=True)
    return ok(organ_core.login_trend(_q(request), user))


@router.get(["/organ/statistics/healthDelta", "/organ/statistics/healthDelta/open"])
def health_delta(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "risk")
    return ok(organ_core.health_delta(_q(request), user))


@router.get(["/organ/statistics/organBenchmark", "/organ/statistics/organBenchmark/open"])
def organ_benchmark(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "detail", "risk", "content", "zhjx",
            "crossModule", "onboarding", "compare", "screen",
        )
    return ok(organ_core.organ_benchmark(_q(request), user))


@router.get(["/organ/statistics/riskDigest", "/organ/statistics/riskDigest/open"])
def risk_digest(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "risk")
    return ok(organ_core.risk_digest(_q(request), user))


@router.get(["/organ/statistics/onboarding", "/organ/statistics/onboarding/open",
             "/stats/organ/onboarding", "/stats/organ/onboarding/open"])
def organ_onboarding(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "onboarding")
    return ok(onboarding.organ_onboarding(_q(request), user))


@router.get(["/organ/statistics/cockpitInsights", "/organ/statistics/cockpitInsights/open"])
def cockpit_insights(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "overview", "content", "zhjx", "region", "risk", "screen")
    q = _q(request)
    include_scatter = None
    if "includeScatter" in q:
        include_scatter = str(q["includeScatter"]).lower() not in ("false", "0")
    resp_key, ttl = organ_content.cockpit_insights_response_key(q, user, include_scatter=include_scatter)
    if not resp_key:
        return ok(organ_content.cockpit_insights(q, user, include_scatter=include_scatter))
    return cached_ok_response(
        request,
        resp_key,
        lambda: organ_content.cockpit_insights(q, user, include_scatter=include_scatter),
        ttl=ttl,
    )


@router.get(["/organ/statistics/periodCompare", "/organ/statistics/periodCompare/open"])
def period_compare(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "compare")
    q = _q(request)
    resp_key, ttl = organ_compare.period_compare_response_key(q, user)
    if not resp_key:
        return ok(organ_compare.period_compare(q, user))
    return cached_ok_response(request, resp_key, lambda: organ_compare.period_compare(q, user), ttl=ttl)


@router.get(["/organ/statistics/organComparePage", "/organ/statistics/organComparePage/open"])
def organ_compare_page(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "compare")
    inner = organ_compare.organ_compare_page(_q(request), user, _q(request))
    return table(**inner)


# ---------- 四大模块统计 ----------
@router.get(["/organ/statistics/zhjx", "/organ/statistics/zhjx/open"])
def zhjx(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "zhjx", "content", "detail", "risk",
            "crossModule", "onboarding", "compare", "screen",
        )
    return ok(organ_content.zhjx_stats(_q(request), user))


@router.get(["/organ/statistics/zhjxActivities", "/organ/statistics/zhjxActivities/open"])
def zhjx_activities(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "zhjx", "content", "detail", "risk",
            "crossModule", "onboarding", "compare", "screen",
        )
    return ok(organ_content.zhjx_activity_stats(_q(request), user))


@router.get(["/organ/statistics/zhjxCourses", "/organ/statistics/zhjxCourses/open"])
def zhjx_courses(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "zhjx", "content")
    return ok(organ_content.zhjx_course_stats(_q(request), user))


@router.get(["/organ/statistics/zhjx/courseGardens", "/organ/statistics/zhjx/courseGardens/open"])
def zhjx_course_gardens(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "zhjx", "content")
    return table(**organ_content.zhjx_course_gardens(_q(request), user))


@router.get(["/organ/statistics/zhjx/courseTeachers", "/organ/statistics/zhjx/courseTeachers/open"])
def zhjx_course_teachers(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "zhjx", "content")
    return table(**organ_content.zhjx_course_teachers(_q(request), user, masked=is_open))


@router.get(["/organ/statistics/zhjx/hourly", "/organ/statistics/zhjx/hourly/open"])
def zhjx_hourly(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "zhjx", "content")
    return ok(organ_content.zhjx_hourly(_q(request), user))


@router.get(["/organ/statistics/zhjx/tabCounts", "/organ/statistics/zhjx/tabCounts/open"])
def zhjx_tab_counts(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "zhjx", "content")
    return ok(organ_content.zhjx_tab_counts(_q(request), user))


@router.get(["/organ/statistics/zhjx/overview", "/organ/statistics/zhjx/overview/open"])
def zhjx_overview(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "zhjx", "content")
    return ok(organ_content.zhjx_overview(_q(request), user))


@router.get(["/organ/statistics/zhjx/contentTree", "/organ/statistics/zhjx/contentTree/open"])
def zhjx_content_tree(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "zhjx", "content")
    return ok(organ_content.zhjx_content_tree(_q(request), user))


@router.get(["/organ/statistics/zhjx/hourlyHeatmap", "/organ/statistics/zhjx/hourlyHeatmap/open"])
def zhjx_hourly_heatmap(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "zhjx", "content")
    return ok(organ_content.zhjx_hourly_heatmap(_q(request), user))


@router.get(["/organ/statistics/zhjx/records", "/organ/statistics/zhjx/records/open"])
def zhjx_records(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "zhjx", "content")
    return table(**organ_content.zhjx_usage_records(_q(request), user, masked=is_open))


@router.get(["/organ/statistics/tysg", "/organ/statistics/tysg/open"])
def tysg(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "zhjx", "content", "detail", "risk",
            "crossModule", "onboarding", "compare", "screen",
        )
    return ok(organ_content.tysg_stats(_q(request), user))


@router.get(["/organ/statistics/jnc", "/organ/statistics/jnc/open"])
def jnc(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "zhjx", "content", "detail", "risk",
            "crossModule", "onboarding", "compare", "screen",
        )
    return ok(organ_content.jnc_stats(_q(request), user))


@router.get(["/organ/statistics/gcjl", "/organ/statistics/gcjl/open"])
def gcjl(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "zhjx", "content", "detail", "risk",
            "crossModule", "onboarding", "compare", "screen",
        )
    return ok(organ_content.gcjl_stats(_q(request), user))


# ---------- 内容生产与覆盖 ----------
@router.get(["/organ/statistics/jncStyleUsage", "/organ/statistics/jncStyleUsage/open"])
def jnc_style_usage(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "overview", "content", "compare")
    return ok(organ_content.jnc_style_usage(_q(request), user))


@router.get(["/organ/statistics/moduleSemesterCoverage", "/organ/statistics/moduleSemesterCoverage/open"])
def module_semester_coverage(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "overview", "content", "compare")
    q = _q(request)
    return ok(organ_content.module_semester_coverage(q, user, q.get("module") or "GCJL"))


@router.get(["/organ/statistics/coveredGardens", "/organ/statistics/coveredGardens/open"])
def covered_gardens(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "overview", "content", "compare")
    q = _q(request)
    return table(**organ_content.covered_gardens(
        q, user, q.get("module") or "TYSG", q.get("schoolYearId"), q.get("semesterType"),
        q.get("keyword"), q))


@router.get(["/organ/statistics/coveredGardenClasses", "/organ/statistics/coveredGardenClasses/open"])
def covered_garden_classes(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "overview", "content", "compare")
    q = _q(request)
    return ok(organ_content.covered_garden_classes(
        q, user, q.get("module") or "TYSG", q.get("gardenId"),
        q.get("schoolYearId"), q.get("semesterType")))


# ---------- 教师与家长 ----------
@router.get(["/organ/statistics/teachers", "/organ/statistics/teachers/open"])
def teachers(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "detail", "ownerBoard", "risk", "content", "zhjx",
            "crossModule", "onboarding", "compare", "screen", allow_principal=True,
        )
    return table(**organ_core.teacher_daily_stats(_q(request), user, is_open))


@router.get(["/organ/statistics/teacherTimeline", "/organ/statistics/teacherTimeline/open"])
def teacher_timeline(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "detail", "ownerBoard", "risk", "content", "zhjx",
            "crossModule", "onboarding", "compare", "screen", allow_principal=True,
        )
    q = _q(request)
    return ok(organ_core.teacher_timeline(
        q.get("teacherId"), q.get("statDate"), q.get("startDate"), q.get("endDate"),
        q, user, is_open))


@router.get(["/organ/statistics/parentEngagement", "/organ/statistics/parentEngagement/open"])
def parent_engagement(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "parent", "detail", "risk", "content", "zhjx",
            "crossModule", "onboarding", "compare", "screen", allow_principal=True,
        )
    return ok(organ_content.parent_engagement(_q(request), user))


@router.get(["/organ/statistics/parentEngagementTrend", "/organ/statistics/parentEngagementTrend/open"])
def parent_engagement_trend(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(
            user, "parent", "detail", "risk", "content", "zhjx",
            "crossModule", "onboarding", "compare", "screen", allow_principal=True,
        )
    return ok(organ_content.parent_engagement_trend(_q(request), user))


# ---------- 园长端 ----------
@router.get("/organ/statistics/principalScope")
def principal_scope(request: Request):
    return ok(principal.principal_scope(_u(request)))


@router.get(["/organ/statistics/classSummary", "/organ/statistics/classSummary/open"])
def class_summary(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "detail", "risk", allow_principal=True)
    return ok(principal.class_summary(_q(request), user, is_open))


@router.get("/organ/statistics/principalModuleBoard")
def principal_module_board(request: Request):
    return ok(principal.principal_module_board(_q(request), _u(request)))


@router.get(["/organ/statistics/classStudents", "/organ/statistics/classStudents/open"])
def class_students(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "detail", "risk", allow_principal=True)
    return ok(principal.class_students(_q(request), user, is_open))


@router.get("/organ/statistics/principalGardenCompare")
def principal_garden_compare(request: Request):
    return ok(principal.principal_garden_compare(_q(request), _u(request)))


# ---------- 运营跟进与运维（写操作拦截游客态） ----------
@router.get(["/organ/statistics/followUp", "/organ/statistics/followUp/open"])
def follow_up(request: Request):
    user, is_open = _um(request)
    if not is_open:
        require_menu_permission(user, "detail", "risk", "ownerBoard")
    q = _q(request)
    return ok(organ_core.get_follow_ups(q.get("organId"), q.get("gardenId"), is_open, q, user))


@router.post("/organ/statistics/followUp")
async def add_follow_up(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    require_write_auth(user)
    require_menu_permission(user, "risk", "ownerBoard", "detail")
    body = await _json_dict(request)
    return ok(await run_in_threadpool(organ_core.add_follow_up, body, user))


@router.get(["/organ/statistics/syncStatus", "/organ/statistics/syncStatus/open"])
def sync_status(request: Request):
    user, masked = _um(request)
    if not masked:
        require_menu_permission(user, "ops")
    return ok(organ_core.sync_history(masked))


@router.get("/organ/statistics/riskWebhook")
def risk_webhook(request: Request):
    user = require_login(request.headers, allow_guest=False)
    require_menu_permission(user, "risk")
    return ok(organ_core.get_risk_webhook_config())


@router.post("/organ/statistics/riskWebhook")
async def save_risk_webhook(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    require_write_auth(user)
    require_menu_permission(user, "risk")
    body = await _json_dict(request)
    return ok(await run_in_threadpool(organ_core.save_risk_webhook_config, body))


@router.post("/organ/statistics/riskWebhook/test")
async def test_risk_webhook(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    require_write_auth(user)
    require_menu_permission(user, "risk")
    body = await _json_dict(request, allow_empty=True)
    return ok(await run_in_threadpool(organ_core.push_risk_webhook_digest, body, user))


@router.post("/organ/statistics/syncDailyStat")
def sync_daily_stat(request: Request):
    user = require_login(request.headers, allow_guest=False)
    require_write_auth(user)
    require_menu_permission(user, "ops")
    raw_days = request.query_params.get("days")
    if raw_days is None or str(raw_days).strip() == "":
        days = 7
    else:
        try:
            days = int(raw_days)
        except ValueError as exc:
            raise HTTPException(status_code=400, detail="补算天数必须是整数") from exc
    if days < 1 or days > 90:
        raise HTTPException(status_code=400, detail="补算天数须在 1 到 90 之间")
    return ok(organ_core.sync_recent_days(days, user))


def _parse_bool(value: object, default: bool = True) -> bool:
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value != 0
    if isinstance(value, str):
        low = value.strip().lower()
        if low in ("false", "0", "no", "off"):
            return False
        if low in ("true", "1", "yes", "on"):
            return True
    return default


@router.post("/organ/statistics/triggerDigestPreview")
async def trigger_digest_preview(request: Request):
    from ..services.digest_builder import build_daily_risk_markdown, build_weekly_executive_markdown
    from ..services.notifier import send_markdown_digest

    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    if role_id(user) != ROLE_ADMIN:
        raise HTTPException(status_code=403, detail="仅管理员可执行播报预览")
    require_menu_permission(user, "risk", "ops")
    body = await _json_dict(request, allow_empty=True)
    digest_type = str(body.get("type") or "daily_risk").strip()
    dry_run = _parse_bool(body.get("dryRun"), default=True)
    if digest_type == "weekly_executive":
        title, markdown = await run_in_threadpool(build_weekly_executive_markdown)
    elif digest_type == "daily_risk":
        title, markdown = await run_in_threadpool(build_daily_risk_markdown)
    else:
        raise HTTPException(status_code=400, detail="不支持的播报类型")
    sent = False
    if not dry_run:
        sent = await run_in_threadpool(lambda: send_markdown_digest(title, markdown, dedup_key=None))
    return ok({"type": digest_type, "dryRun": dry_run, "title": title, "markdown": markdown, "sent": sent})
