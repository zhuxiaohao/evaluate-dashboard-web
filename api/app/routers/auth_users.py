"""独立账号认证与用户菜单权限管理路由。"""
from __future__ import annotations

from typing import Any

from fastapi import Body, HTTPException, Path, Query, Request

from ..auth import extract_token, require_login, require_user_manage_auth
from ..rate_limit import _client_ip as resolve_client_ip
from ..responses import ok
from ..services import dashboard_auth
from ..services.common import parse_bool_param
from .base import DualPathRouter

router = DualPathRouter(tags=["dashboard-auth-users"])


def _client_ip(request: Request) -> str:
    return resolve_client_ip(request.headers, request.client.host if request.client else None)


def _require_int_user_id(user: dict[str, Any]) -> int:
    raw = user.get("id")
    if isinstance(raw, bool) or raw is None:
        raise HTTPException(status_code=401, detail="登录态无效，请重新登录")
    try:
        uid = int(raw)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=401, detail="登录态无效，请重新登录") from exc
    if uid <= 0:
        raise HTTPException(status_code=401, detail="登录态无效，请重新登录")
    return uid


def _session_differs(session_user: dict[str, Any], user_vo: dict[str, Any]) -> bool:
    for field in ("role", "menuPermissions", "mustChangePassword", "displayName", "organId", "gardenId"):
        if session_user.get(field) != user_vo.get(field):
            return True
    return False


def _parse_status_param(raw_status: Any) -> int:
    if isinstance(raw_status, bool):
        raise HTTPException(status_code=400, detail="状态参数仅支持 0（禁用）或 1（启用）")
    if raw_status in (0, 1):
        return int(raw_status)
    if isinstance(raw_status, str) and raw_status.strip() in ("0", "1"):
        return int(raw_status.strip())
    raise HTTPException(status_code=400, detail="状态参数仅支持 0（禁用）或 1（启用）")


@router.post("/auth/login")
def auth_login(request: Request, body: dict[str, Any] = Body(...)):
    """独立账号密码登录。"""
    result = dashboard_auth.login_with_password(
        str(body.get("username") or ""),
        str(body.get("password") or ""),
        _client_ip(request),
    )
    return ok(result, msg="登录成功")


@router.post("/auth/logout")
def auth_logout(request: Request):
    """注销当前会话。"""
    token = extract_token(request.headers)
    if token:
        dashboard_auth.revoke_token(token)
    return ok(True, msg="已退出登录")


@router.post("/auth/refreshToken")
def auth_refresh_token(request: Request):
    """校验当前令牌有效后签发新令牌。"""
    user = require_login(request.headers, allow_guest=False)
    old_token = extract_token(request.headers)
    uid = _require_int_user_id(user)
    row = dashboard_auth.get_user_row_by_id(uid)
    if not row or int(row.get("status") or 0) != 1:
        raise HTTPException(status_code=401, detail="登录状态已失效，请重新登录")
    user_vo = dashboard_auth.format_user_row(row)
    new_token, _ = dashboard_auth.issue_session(user_vo)
    if old_token:
        dashboard_auth.revoke_token(old_token, grace_seconds=30)
    return ok({"token": new_token, "expiresIn": dashboard_auth.TOKEN_TTL_SECONDS, "user": user_vo})


@router.get("/auth/me")
def auth_me(request: Request):
    """返回当前登录用户的最新资料与实时菜单权限。"""
    user = require_login(request.headers, allow_guest=False)
    uid = _require_int_user_id(user)
    row = dashboard_auth.get_user_row_by_id(uid)
    if not row or int(row.get("status") or 0) != 1:
        raise HTTPException(status_code=401, detail="账号已禁用或不存在，请重新登录")
    user_vo = dashboard_auth.format_user_row(row)
    if _session_differs(user, user_vo):
        dashboard_auth.refresh_user_sessions(user_vo)
    return ok(user_vo)


@router.post("/auth/changePassword")
def auth_change_password(request: Request, body: dict[str, Any] = Body(...)):
    """当前登录用户修改密码。"""
    user = require_login(request.headers, allow_guest=False)
    token = extract_token(request.headers)
    user_vo = dashboard_auth.change_own_password(
        _require_int_user_id(user),
        str(body.get("oldPassword") or ""),
        str(body.get("newPassword") or ""),
        token,
    )
    return ok(user_vo, msg="密码修改成功")


@router.get("/users/menuCatalog")
def users_menu_catalog(request: Request):
    """返回权威菜单目录与角色默认菜单模板。"""
    user = require_login(request.headers, allow_guest=False)
    require_user_manage_auth(user)
    return ok(
        {
            "groups": dashboard_auth.MENU_CATALOG,
            "allMenuKeys": dashboard_auth.ALL_MENU_KEYS,
            "roleDefaults": dashboard_auth.ROLE_DEFAULT_MENUS,
        }
    )


@router.get("/users")
def users_list(
    request: Request,
    keyword: str = Query(default=""),
    role: str = Query(default=""),
    status: int | None = Query(default=None, ge=0, le=1),
    pageNum: int = Query(default=1, ge=1),
    pageSize: int = Query(default=20, ge=1, le=100),
):
    """分页查询独立账号列表。"""
    user = require_login(request.headers, allow_guest=False)
    require_user_manage_auth(user)
    return ok(
        dashboard_auth.list_users(
            keyword=keyword,
            role=role,
            status=status,
            page_num=pageNum,
            page_size=pageSize,
        )
    )


@router.post("/users")
def users_create(request: Request, body: dict[str, Any] = Body(...)):
    """开通新账号。"""
    user = require_login(request.headers, allow_guest=False)
    require_user_manage_auth(user)
    created = dashboard_auth.create_user(
        body,
        str(user.get("username") or ""),
        actor_role=str(user.get("role") or ""),
    )
    return ok(created, msg="账号开通成功")


@router.put("/users/{user_id}")
def users_update(request: Request, user_id: int = Path(..., ge=1), body: dict[str, Any] = Body(...)):
    """编辑账号基础资料与角色。"""
    user = require_login(request.headers, allow_guest=False)
    require_user_manage_auth(user)
    updated = dashboard_auth.update_user_profile(
        user_id,
        body,
        _require_int_user_id(user),
        actor_role=str(user.get("role") or ""),
    )
    return ok(updated, msg="账号信息已更新")


@router.put("/users/{user_id}/permissions")
def users_update_permissions(request: Request, user_id: int = Path(..., ge=1), body: dict[str, Any] = Body(...)):
    """更新账号菜单权限并热刷新在线会话。"""
    user = require_login(request.headers, allow_guest=False)
    require_user_manage_auth(user)
    updated = dashboard_auth.update_user_permissions(
        user_id,
        body.get("menuPermissions"),
        actor_role=str(user.get("role") or ""),
    )
    return ok(updated, msg="菜单权限已更新")


@router.put("/users/{user_id}/status")
def users_update_status(request: Request, user_id: int = Path(..., ge=1), body: dict[str, Any] = Body(...)):
    """启用/禁用账号，禁用后立即踢下线。"""
    user = require_login(request.headers, allow_guest=False)
    require_user_manage_auth(user)
    status = _parse_status_param(body.get("status"))
    updated = dashboard_auth.update_user_status(
        user_id,
        status,
        _require_int_user_id(user),
        actor_role=str(user.get("role") or ""),
    )
    return ok(updated, msg="账号状态已更新")


@router.post("/users/{user_id}/resetPassword")
def users_reset_password(request: Request, user_id: int = Path(..., ge=1), body: dict[str, Any] = Body(...)):
    """管理员重置指定账号密码并踢出所有在线终端。"""
    user = require_login(request.headers, allow_guest=False)
    require_user_manage_auth(user)
    updated = dashboard_auth.reset_user_password(
        user_id,
        str(body.get("newPassword") or ""),
        parse_bool_param(body.get("mustChangePassword", False), default=False),
        actor_role=str(user.get("role") or ""),
    )
    return ok(updated, msg="密码已重置")


@router.delete("/users/{user_id}")
def users_delete(request: Request, user_id: int = Path(..., ge=1)):
    """删除账号并清理在线会话。"""
    user = require_login(request.headers, allow_guest=False)
    require_user_manage_auth(user)
    dashboard_auth.delete_user(
        user_id,
        _require_int_user_id(user),
        actor_role=str(user.get("role") or ""),
    )
    return ok(True, msg="账号已删除")
