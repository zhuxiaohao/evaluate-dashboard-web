"""只读 Redis 校验 Sa-Token + Jackson DefaultTyping 解包 + applyDataScope + 游客/写接口拦截。"""
from __future__ import annotations

import contextlib
import contextvars
import hashlib
import logging
import json
import threading
import time
from collections import OrderedDict
from typing import Any
from collections.abc import Iterator
from urllib.parse import urlparse

import redis

from .config import settings

logger = logging.getLogger("eval_dashboard.auth")

# 角色 ID 与 RoleEnum 保持一致
ROLE_ADMIN = 1
ROLE_ORGANIZATION = 2
ROLE_PLATFORM_OPERATION = 10
WRITE_ALLOWED_ROLES = {ROLE_ADMIN, ROLE_PLATFORM_OPERATION}
WEBHOOK_ALLOWED_HOSTS = {
    "qyapi.weixin.qq.com",
    "oapi.dingtalk.com",
    "open.feishu.cn",
    "open.larksuite.com",
}

_redis_client: redis.Redis | None = None
_redis_lock = threading.Lock()
_session_cache: OrderedDict[str, tuple[float, dict | None]] = OrderedDict()
_session_lock = threading.Lock()
_neg_callback_cache: OrderedDict[str, float] = OrderedDict()
_neg_callback_lock = threading.Lock()
SESSION_CACHE_TTL = 60
SESSION_CACHE_MAXSIZE = 2048
NEG_CALLBACK_TTL = 15
_request_is_open: contextvars.ContextVar[bool] = contextvars.ContextVar("auth_request_is_open", default=False)


@contextlib.contextmanager
def open_scope() -> Iterator[None]:
    """显式进入匿名公开/系统预热作用域，使 apply_data_scope(q, None) 允许放行。"""
    token = _request_is_open.set(True)
    try:
        yield
    finally:
        _request_is_open.reset(token)


def get_redis() -> redis.Redis:
    global _redis_client
    if _redis_client is None:
        with _redis_lock:
            if _redis_client is None:
                _redis_client = redis.Redis(
                    host=settings.redis_host,
                    port=settings.redis_port,
                    password=settings.redis_password or None,
                    db=settings.redis_db,
                    decode_responses=True,
                    protocol=2,
                    socket_timeout=5,
                    socket_connect_timeout=5,
                )
    return _redis_client


def map_redis_key(name: str) -> str:
    """复刻 Redisson KeyPrefixHandler.map：空前缀直通，规整 :: 与开头冒号。"""
    if not name:
        return ""
    prefix = settings.redis_key_prefix
    if not prefix:
        return name
    prefix = prefix + ":"
    if name.startswith(prefix):
        return name
    if name.startswith(":"):
        trimmed = name[1:]
        return trimmed if trimmed.startswith(prefix) else prefix + trimmed
    if "::" in name:
        fixed = name.replace("::", ":")
        return fixed if fixed.startswith(prefix) else prefix + fixed
    return prefix + name


def unwrap_jackson_typing(obj: Any) -> Any:
    """递归解包 Jackson DefaultTyping 的两种形态：
    1) {"@class": "com.weixiao...", "field": ...}（SaSession 实测形态）
    2) ["java.lang.Long", 4] / ["java.util.ArrayList", [...]]（二元数组包装）
    """
    if isinstance(obj, dict):
        if "@class" in obj:
            obj = {k: v for k, v in obj.items() if k != "@class"}
        return {k: unwrap_jackson_typing(v) for k, v in obj.items()}
    if isinstance(obj, list):
        if (
            len(obj) == 2
            and isinstance(obj[0], str)
            and ("." in obj[0] or obj[0].startswith("java"))
        ):
            return unwrap_jackson_typing(obj[1])
        return [unwrap_jackson_typing(v) for v in obj]
    return obj


def extract_token(headers: Any) -> str | None:
    """与网关 GuestReadOnlyGlobalFilter.extractToken 完全一致的提取顺序。"""
    token = headers.get("satoken")
    if token and token.strip():
        return token.strip()
    auth = headers.get("authorization")
    if not auth or not auth.strip():
        return None
    auth = auth.strip()
    for prefix in ("Bearer ", "Token ", "Satoken "):
        if auth[: len(prefix)].lower() == prefix.lower():
            return auth[len(prefix) :].strip()
    return auth


def _read_cached_session(token: str) -> dict | None:
    now = time.monotonic()
    with _session_lock:
        item = _session_cache.get(token)
        if item and item[0] > now:
            _session_cache.move_to_end(token)
            return item[1]
    key = map_redis_key(f"Authorization:login:token-session:{token}")
    raw = get_redis().get(key)
    user: dict | None = None
    if raw:
        try:
            unwrapped = unwrap_jackson_typing(json.loads(raw))
            data_map = unwrapped.get("dataMap") if isinstance(unwrapped, dict) else None
            candidate = data_map.get("loginUser") if isinstance(data_map, dict) else None
            if isinstance(candidate, dict) and isinstance(candidate.get("userInfo"), dict):
                user = candidate
        except (ValueError, TypeError, AttributeError) as exc:
            logger.warning("Failed to parse SaSession payload: %s", exc)
            user = None
    with _session_lock:
        _session_cache[token] = (now + SESSION_CACHE_TTL, user)
        _session_cache.move_to_end(token)
        while len(_session_cache) > SESSION_CACHE_MAXSIZE:
            _session_cache.popitem(last=False)
    return user


def resolve_login_user(token: str | None, *, allow_fallback: bool = True) -> dict | None:
    """校验独立账号 Redis 会话令牌有效性（已彻底移除旧 Sa-Token 回退）。"""
    del allow_fallback
    if not token:
        return None
    from .services import dashboard_auth

    return dashboard_auth.read_session(token)


def fallback_auth_callback(token: str) -> dict | None:
    """Redis 不可用时兜底回调 evaluate-auth，并带短期负缓存防 DoS 放大。"""
    if not settings.auth_callback_url or not token:
        return None
    th = hashlib.sha256(token.encode("utf-8", errors="ignore")).hexdigest()[:24]
    now = time.monotonic()
    with _neg_callback_lock:
        exp = _neg_callback_cache.get(th)
        if exp and exp > now:
            return None
    try:
        import requests

        resp = requests.get(
            settings.auth_callback_url.rstrip("/") + "/auth/resolveToken",
            headers={"satoken": token},
            timeout=3,
        )
        if resp.status_code == 200:
            data = resp.json()
            user = data.get("data") if isinstance(data, dict) else None
            if user is not None:
                return user
    except Exception as exc:
        logger.debug("auth fallback callback failed: %s", exc)
    with _neg_callback_lock:
        _neg_callback_cache[th] = now + NEG_CALLBACK_TTL
        _neg_callback_cache.move_to_end(th)
        while len(_neg_callback_cache) > SESSION_CACHE_MAXSIZE:
            _neg_callback_cache.popitem(last=False)
    return None


def current_user(headers: Any, *, allow_fallback: bool = True) -> dict | None:
    token = extract_token(headers)
    if not token:
        return None
    return resolve_login_user(token, allow_fallback=allow_fallback)


def role_id(user: dict | None) -> int | None:
    if not user:
        return None
    role = user.get("currentUseRole") or {}
    rid = role.get("roleId")
    try:
        return int(rid) if rid is not None else None
    except (TypeError, ValueError):
        return None


def is_guest(user: dict | None) -> bool:
    return bool(user and user.get("guest") is True)


def apply_data_scope(query: dict, user: dict | None, *, is_open: bool | None = None) -> dict:
    """严格复刻 SysOrganStatisticsFacadeImpl.applyDataScope，并执行 Fail-Closed 收口。

    仅显式 is_open=True 或处于 /open/open_scope() 上下文时允许 user=None 放行；
    其余任何缺失用户或角色的情况一律强制 organId=-1 拒绝越权。
    """
    q = dict(query or {})
    effective_open = _request_is_open.get() if is_open is None else is_open
    if user is None:
        if not effective_open:
            q["organId"] = -1
        return q
    rid = role_id(user)
    if rid is None:
        if not effective_open:
            q["organId"] = -1
        return q
    if rid in (ROLE_ADMIN, ROLE_PLATFORM_OPERATION):
        return q
    if rid == ROLE_ORGANIZATION:
        organ_info = (user or {}).get("organInfo") or {}
        try:
            organ_id = int(organ_info.get("organId") or -1)
        except (TypeError, ValueError):
            organ_id = -1
        q["organId"] = organ_id
        if organ_id <= 0:
            q["gardenId"] = -1
            return q
        if q.get("gardenId") is not None:
            # 机构管理员请求指定园所时，校验园所归属；无法确认归属时收口为 -1
            from .db import query as db_query

            rows = db_query(
                "SELECT garden_id FROM sys_garden WHERE organ_id = %s AND del_flag = 0",
                (organ_id,),
            )
            owned = {str(r.get("garden_id")) for r in rows}
            if str(q["gardenId"]) not in owned:
                q["gardenId"] = -1
        return q
    gardens = (user or {}).get("gardenInfoList") or []
    organ_info = (user or {}).get("organInfo") or {}
    if gardens:
        requested = q.get("gardenId")
        allowed = requested is not None and any(
            str(g.get("gardenId")) == str(requested) for g in gardens
        )
        q["gardenId"] = requested if allowed else gardens[0].get("gardenId")
        if organ_info.get("organId") is not None:
            q["organId"] = organ_info.get("organId")
        return q
    if organ_info.get("organId") is not None:
        q["organId"] = organ_info.get("organId")
        return q
    # 无绑定机构与园所的非管理角色一律 Fail-Closed，防止传入任意 gardenId 越权
    q["organId"] = -1
    q["gardenId"] = -1
    return q


def require_login(headers: Any, *, allow_guest: bool = True) -> dict:
    """强制登录校验；allow_guest=False 时拦截游客体验态并返回含 '体验模式' 的 403。"""
    from fastapi import HTTPException

    user = current_user(headers)
    if user is None:
        raise HTTPException(status_code=401, detail="登录状态已失效，请重新登录")
    if not allow_guest and is_guest(user):
        raise HTTPException(status_code=403, detail="当前为体验模式，暂不支持该操作，请登录正式账号")
    return user


def resolve_request_user(request: Any) -> tuple[dict | None, bool]:
    """统一路由鉴权入口：/open 路径允许匿名且免回调；非 /open 路径强制登录。"""
    is_open = request.url.path.endswith("/open")
    _request_is_open.set(is_open)
    if is_open:
        return current_user(request.headers, allow_fallback=False), True
    return require_login(request.headers, allow_guest=True), False


def require_write_auth(user: dict | None) -> None:
    """写接口统一校验：登录 + 非游客（含体验模式关键字）+ 角色白名单。"""
    from fastapi import HTTPException

    if user is None:
        raise HTTPException(status_code=401, detail="请先登录")
    if is_guest(user):
        raise HTTPException(status_code=403, detail="当前为体验模式，暂不支持修改操作，请登录正式账号")
    if role_id(user) not in WRITE_ALLOWED_ROLES:
        raise HTTPException(status_code=403, detail="无权限执行该操作")


def require_user_manage_auth(user: dict | None) -> None:
    """用户与菜单权限管理接口鉴权：仅允许 SUPER_ADMIN 或具备 userManage 权限的 ADMIN。"""
    from fastapi import HTTPException

    if user is None:
        raise HTTPException(status_code=401, detail="请先登录")
    role = str(user.get("role") or "")
    perms = user.get("menuPermissions") or []
    if role == "SUPER_ADMIN" or (role == "ADMIN" and "userManage" in perms):
        return
    raise HTTPException(status_code=403, detail="无权限访问用户管理")


def require_menu_permission(user: dict | None, *allowed_menus: str) -> None:
    """校验独立账号是否具备指定菜单权限（SUPER_ADMIN 自动放行）。"""
    from fastapi import HTTPException

    if user is None:
        raise HTTPException(status_code=401, detail="请先登录")
    role = str(user.get("role") or "")
    if role == "SUPER_ADMIN":
        return
    perms = set(user.get("menuPermissions") or [])
    if any(menu in perms for menu in allowed_menus):
        return
    raise HTTPException(status_code=403, detail="当前账号未开通该功能菜单权限")


def validate_webhook_url(raw_url: str | None) -> None:
    if not raw_url or not raw_url.strip():
        return
    from fastapi import HTTPException

    url = raw_url.strip()
    try:
        p = urlparse(url)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="Webhook 地址格式不正确") from exc
    if (
        p.scheme.lower() != "https"
        or p.username is not None
        or p.password is not None
        or p.fragment
        or (p.port not in (None, 443))
    ):
        raise HTTPException(status_code=400, detail="Webhook 必须是企业微信/钉钉/飞书官方域名的 HTTPS 地址（443 端口）")
    host = (p.hostname or "").lower()
    if not host:
        raise HTTPException(status_code=400, detail="Webhook 地址缺少有效域名")
    allowed = any(host == h or host.endswith("." + h) for h in WEBHOOK_ALLOWED_HOSTS)
    if not allowed:
        raise HTTPException(status_code=400, detail="Webhook 域名不在白名单内，仅支持企业微信/钉钉/飞书官方域名")


def mask_webhook_url(url: str | None) -> str:
    if not url or not url.strip():
        return ""
    try:
        p = urlparse(url.strip())
        path = p.path or ""
        tail = path[-4:] if len(path) >= 4 else ""
        return f"https://{p.hostname or ''}/…{tail}"
    except ValueError:
        return "已配置（地址已脱敏）"
