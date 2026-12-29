"""分级固定窗口 API 限流（受信任代理校验 + Lua 原子 TTL + Token 脱敏 + 双桶防绕过）。"""
from __future__ import annotations

import hashlib
import threading
import time
from collections import OrderedDict

from .auth import extract_token, get_redis, map_redis_key
from .config import settings

_WINDOW_SECONDS = 60
_MAX_MEMORY_KEYS = 5000
_mem_lock = threading.Lock()
_mem_buckets: OrderedDict[str, tuple[int, int]] = OrderedDict()

# 原子自增并保证首次写入必带过期时间，彻底杜绝孤儿 Key
_LUA_INCR_EXPIRE = """
local current = redis.call('INCR', KEYS[1])
if current == 1 then
    redis.call('EXPIRE', KEYS[1], tonumber(ARGV[1]))
end
return current
"""


def _client_ip(headers, client_host: str | None) -> str:
    """仅当直连来源属于受信任反代时才信任 X-Real-IP / X-Forwarded-For。"""
    peer = (client_host or "unknown").strip()
    trusted = set(getattr(settings, "trusted_proxies", ("127.0.0.1", "::1")))
    if peer in trusted:
        real_ip = (headers.get("x-real-ip") or "").strip()
        if real_ip:
            return real_ip
        xff = (headers.get("x-forwarded-for") or "").strip()
        if xff:
            parts = [p.strip() for p in xff.split(",") if p.strip()]
            for candidate in reversed(parts):
                if candidate not in trusted:
                    return candidate
            if parts:
                return parts[0]
    return peer


_HEAVY_QUERY_PATHS = frozenset({
    "/organ/statistics/cockpitInsights",
    "/organ/statistics/periodCompare",
    "/organ/statistics/organComparePage",
    "/organ/statistics/organMatrix",
    "/organ/statistics/healthDelta",
    "/organ/statistics/principalGardenCompare",
    "/organ/statistics/zhjx/contentTree",
    "/organ/statistics/zhjx/records",
    "/activity/stat/activeUsers",
})


def resolve_rate_limit_rule(path: str, method: str | None = None) -> tuple[str, int]:
    """按归一化路由路径匹配限流桶名与每分钟上限。"""
    if path in ("/auth/login", "/system/auth/login"):
        return "auth_login", 30
    if (
        path in ("/auth/changePassword", "/system/auth/changePassword", "/auth/refreshToken", "/system/auth/refreshToken")
        or ((path.startswith("/users/") or path.startswith("/system/users/")) and path.endswith("/resetPassword"))
    ):
        return "auth_sensitive", 10
    if (
        (path == "/users" or path.startswith("/users/") or path == "/system/users" or path.startswith("/system/users/"))
        and (method is None or method.upper() in ("POST", "PUT", "PATCH", "DELETE"))
    ):
        return "users_admin", 30
    if path.startswith("/organ/statistics/export"):
        return "export", settings.rate_limit_export_per_min
    if (
        path in ("/organ/statistics/syncDailyStat", "/organ/statistics/triggerDigestPreview", "/organ/statistics/riskWebhook/test")
        or (path == "/organ/statistics/riskWebhook" and (method is None or method.upper() == "POST"))
    ):
        return "admin", settings.rate_limit_admin_per_min
    if path.endswith("/open"):
        return "open", settings.rate_limit_open_per_min
    if path in _HEAVY_QUERY_PATHS:
        return "heavy_query", 30
    return "default", settings.rate_limit_default_per_min


def _check_memory_bucket(bucket_key: str, window_id: int, limit: int) -> bool:
    """Redis 不可用时的有界内存限流降级实现。"""
    with _mem_lock:
        entry = _mem_buckets.get(bucket_key)
        count = 1 if (entry is None or entry[0] != window_id) else entry[1] + 1
        _mem_buckets[bucket_key] = (window_id, count)
        _mem_buckets.move_to_end(bucket_key)
        while len(_mem_buckets) > _MAX_MEMORY_KEYS:
            _mem_buckets.popitem(last=False)
        return count <= limit


def _hit_bucket(rule_name: str, subject: str, window_id: int, limit: int) -> bool:
    key = map_redis_key(f"rl:{rule_name}:{window_id}:{subject}")
    try:
        r = get_redis()
        count = int(r.eval(_LUA_INCR_EXPIRE, 1, key, _WINDOW_SECONDS + 5))
        return count <= limit
    except Exception:
        return _check_memory_bucket(f"{rule_name}:{subject}", window_id, limit)


def check_rate_limit(
    path: str,
    headers,
    client_host: str | None,
    method: str | None = None,
) -> tuple[bool, int, str]:
    """校验当前请求是否允许通过，返回 (是否放行, Retry-After秒数, 命中的规则名)。"""
    if not settings.rate_limit_enabled:
        return True, 0, "disabled"
    if path in ("/health", "/health/open", "/ready", "/internal/metrics"):
        return True, 0, "bypass"

    rule_name, limit = resolve_rate_limit_rule(path, method=method)
    now = int(time.time())
    window_id = now // _WINDOW_SECONDS
    retry_after = max(1, _WINDOW_SECONDS - (now % _WINDOW_SECONDS))
    ip = _client_ip(headers, client_host)

    # 1. /open 与登录接口仅按 IP 严格限流
    if rule_name in ("open", "auth_login"):
        return _hit_bucket(rule_name, f"ip:{ip}", window_id, limit), retry_after, rule_name

    # 2. 鉴权接口：IP 兜底桶（2x 宽限避免办公室 NAT 误杀）+ Token 哈希桶双检，防随机 Token 绕过
    if not _hit_bucket(f"{rule_name}_ip", f"ip:{ip}", window_id, limit * 2):
        return False, retry_after, f"{rule_name}_ip"

    token = extract_token(headers)
    if token:
        tok_hash = hashlib.sha256(token.encode("utf-8")).hexdigest()[:16]
        if not _hit_bucket(rule_name, f"tok:{tok_hash}", window_id, limit):
            return False, retry_after, rule_name
    elif not _hit_bucket(rule_name, f"ip:{ip}", window_id, limit):
        return False, retry_after, rule_name

    return True, retry_after, rule_name
