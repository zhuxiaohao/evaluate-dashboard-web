"""用户活跃度统计路由（对齐 SysUserActivityStatController 与 /activity/online/count）。"""
from __future__ import annotations

from fastapi import Request
from .base import DualPathRouter as APIRouter

from ..auth import apply_data_scope, resolve_request_user
from ..responses import cached_ok_response, ok, table
from ..services import activity

router = APIRouter()


def _q(request: Request) -> dict:
    return dict(request.query_params)


def _u(request: Request) -> dict | None:
    user, _ = resolve_request_user(request)
    return user


@router.get(["/activity/stat/summary", "/activity/stat/summary/open",
             "/system/activity/stat/summary", "/system/activity/stat/summary/open"])
def summary(request: Request):
    q = _q(request)
    return ok(activity.activity_summary(q.get("statDate"), q, _u(request)))


@router.get(["/activity/stat/retention", "/activity/stat/retention/open",
             "/system/activity/stat/retention", "/system/activity/stat/retention/open"])
def retention(request: Request):
    q = _q(request)
    return ok(activity.retention(q.get("baseDate"), q, q.get("roleType"), _u(request)))


@router.get(["/activity/stat/moduleHot", "/activity/stat/moduleHot/open",
             "/system/activity/stat/moduleHot", "/system/activity/stat/moduleHot/open"])
def module_hot(request: Request):
    return ok(activity.module_hot(_q(request), _u(request)))


@router.get(["/activity/stat/trend", "/activity/stat/trend/open",
             "/system/activity/stat/trend", "/system/activity/stat/trend/open"])
def trend(request: Request):
    return ok(activity.activity_trend(_q(request), _u(request)))


@router.get(["/activity/stat/pageHot", "/activity/stat/pageHot/open",
             "/system/activity/stat/pageHot", "/system/activity/stat/pageHot/open"])
def page_hot(request: Request):
    return ok(activity.page_hot(_q(request), _u(request)))


@router.get(["/activity/stat/hourly", "/activity/stat/hourly/open",
             "/system/activity/stat/hourly", "/system/activity/stat/hourly/open"])
def hourly(request: Request):
    q = _q(request)
    return ok(activity.hourly_activity(q.get("statDate"), q, _u(request)))


@router.get(["/activity/stat/minuteOnline", "/activity/stat/minuteOnline/open",
             "/system/activity/stat/minuteOnline", "/system/activity/stat/minuteOnline/open"])
def minute_online(request: Request):
    q = _q(request)
    try:
        minutes = int(q.get("minutes") or 60)
    except ValueError:
        minutes = 60
    return ok(activity.minute_online(q.get("gardenId"), minutes, q, _u(request)))


@router.get(["/activity/stat/onlineUsers", "/activity/stat/onlineUsers/open",
             "/system/activity/stat/onlineUsers", "/system/activity/stat/onlineUsers/open"])
def online_users(request: Request):
    q = _q(request)
    return ok(activity.online_users(q.get("gardenId"), q.get("roleType"), q.get("limit"),
                                    q, _u(request), request.url.path.endswith("/open")))


@router.get(["/activity/stat/onlineUsersPage", "/activity/stat/onlineUsersPage/open",
             "/system/activity/stat/onlineUsersPage", "/system/activity/stat/onlineUsersPage/open"])
def online_users_page(request: Request):
    q = _q(request)
    return table(**activity.online_users_page(q.get("gardenId"), q.get("roleType"), q.get("keyword"),
                                              q, _u(request), request.url.path.endswith("/open")))


@router.get(["/activity/stat/sdkHealth", "/activity/stat/sdkHealth/open",
             "/system/activity/stat/sdkHealth", "/system/activity/stat/sdkHealth/open"])
def sdk_health(request: Request):
    _u(request)
    return ok(activity.sdk_health(_q(request).get("statDate")))


@router.get(["/activity/stat/gardenLoginSummary", "/activity/stat/gardenLoginSummary/open",
             "/system/activity/stat/gardenLoginSummary", "/system/activity/stat/gardenLoginSummary/open"])
def garden_login_summary(request: Request):
    q = _q(request)
    user = _u(request)
    resp_key, ttl = activity.garden_login_summary_response_key(q, user)
    if not resp_key:
        return ok(activity.garden_login_summary(q, user))
    return cached_ok_response(
        request,
        resp_key,
        lambda: activity.garden_login_summary(q, user),
        ttl=ttl,
    )


@router.get(["/activity/stat/gardenLoginUsers", "/activity/stat/gardenLoginUsers/open",
             "/system/activity/stat/gardenLoginUsers", "/system/activity/stat/gardenLoginUsers/open"])
def garden_login_users(request: Request):
    q = _q(request)
    return ok(activity.garden_login_users(q.get("gardenId"), q.get("startDate"), q.get("endDate"),
                                          q.get("roleType"), q.get("limit"), q, _u(request),
                                          request.url.path.endswith("/open")))


@router.get(["/activity/stat/gardenLoginUsersPage", "/activity/stat/gardenLoginUsersPage/open",
             "/system/activity/stat/gardenLoginUsersPage", "/system/activity/stat/gardenLoginUsersPage/open"])
def garden_login_users_page(request: Request):
    q = _q(request)
    return table(**activity.garden_login_users_page(q.get("gardenId"), q.get("startDate"), q.get("endDate"),
                                                    q.get("roleType"), q, _u(request),
                                                    request.url.path.endswith("/open")))


@router.get(["/activity/stat/activeUsers", "/activity/stat/activeUsers/open",
             "/system/activity/stat/activeUsers", "/system/activity/stat/activeUsers/open"])
def active_users(request: Request):
    q = _q(request)
    return table(**activity.active_users(q.get("statDate"), q.get("range"), q.get("roleType"),
                                         q.get("keyword"), q, _u(request), request.url.path.endswith("/open")))


@router.get(["/activity/stat/hourlyUsers", "/activity/stat/hourlyUsers/open",
             "/system/activity/stat/hourlyUsers", "/system/activity/stat/hourlyUsers/open"])
def hourly_users(request: Request):
    q = _q(request)
    return table(**activity.hourly_users(q.get("statDate"), q.get("hour"), q.get("roleType"),
                                         q.get("keyword"), q, _u(request), request.url.path.endswith("/open")))


@router.get(["/activity/stat/userTrajectory", "/activity/stat/userTrajectory/open",
             "/system/activity/stat/userTrajectory", "/system/activity/stat/userTrajectory/open"])
def user_trajectory(request: Request):
    q = _q(request)
    return ok(activity.user_trajectory(q.get("userId"), q.get("startDate"), q.get("endDate"),
                                       q, _u(request), request.url.path.endswith("/open")))


@router.get(["/activity/online/count", "/activity/online/count/open",
             "/system/activity/online/count", "/system/activity/online/count/open"])
def online_count(request: Request):
    user = _u(request)
    q = _q(request)
    req_gid = q.get("gardenId")
    scoped = apply_data_scope({"gardenId": req_gid}, user)
    if scoped.get("organId") == -1:
        return ok(0)
    if scoped.get("organId") is not None and scoped.get("gardenId") is None and req_gid in (None, ""):
        return ok(activity.count_online_users_for_organ(scoped["organId"]))
    eff_gid = activity._resolve_scoped_garden_id(scoped, req_gid, user)
    if eff_gid is not None and int(eff_gid) < 0:
        return ok(0)
    return ok(activity.count_online_users(eff_gid))
