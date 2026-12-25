"""分级滑动/固定窗口 API 限流（优先 Redis，故障时自动降级有界内存 LRU）。"""
from __future__ import annotations

import threading
import time
from collections import OrderedDict

from .auth import extract_token, get_redis, map_redis_key
from .config import settings

_WINDOW_SECONDS = 60
_MAX_MEMORY_KEYS = 5000
_mem_lock = threading.Lock()
_mem_buckets: OrderedDict[str, tuple[int, int]] = OrderedDict()


def _client_ip(headers, client_host: str | None) -> str:
    """提取真实客户端 IP，优先读取 X-Real-IP 与 X-Forwarded-For 首项。"""
    real_ip = (headers.get("x-real-ip") or "").strip()
    if real_ip:
        return real_ip
    xff = (headers.get("x-forwarded-for") or "").strip()
    if xff:
        return xff.split(",")[0].strip()
    return (client_host or "unknown").strip()


def resolve_rate_limit_rule(path: str) -> tuple[str, int]:
    """按归一化路由路径匹配限流桶名与每分钟上限。"""
    if path.startswith("/organ/statistics/export"):
        return "export", settings.rate_limit_export_per_min
    if path in ("/organ/statistics/syncDailyStat", "/organ/statistics/triggerDigestPreview"):
        return "admin", settings.rate_limit_admin_per_min
    if path.endswith("/open"):
        return "open", settings.rate_limit_open_per_min
    return "default", settings.rate_limit_default_per_min


def _check_memory_bucket(bucket_key: str, window_id: int, limit: int) -> tuple[bool, int]:
    """Redis 不可用时的有界内存限流降级实现。"""
    with _mem_lock:
        entry = _mem_buckets.get(bucket_key)
        if entry is None or entry[0] != window_id:
            count = 1
        else:
            count = entry[1] + 1
        _mem_buckets[bucket_key] = (window_id, count)
        _mem_buckets.move_to_end(bucket_key)
        while len(_mem_buckets) > _MAX_MEMORY_KEYS:
            _mem_buckets.popitem(last=False)
        retry_after = max(1, _WINDOW_SECONDS - (int(time.time()) % _WINDOW_SECONDS))
        return count <= limit, retry_after


def check_rate_limit(path: str, headers, client_host: str | None) -> tuple[bool, int, str]:
    """校验当前请求是否允许通过，返回 (是否放行, Retry-After秒数, 命中的规则名)。"""
    if not settings.rate_limit_enabled:
        return True, 0, "disabled"
    if path in ("/health", "/health/open", "/ready", "/internal/metrics"):
        return True, 0, "bypass"
    rule_name, limit = resolve_rate_limit_rule(path)
    ip = _client_ip(headers, client_host)
    if rule_name == "open":
        subject = f"ip:{ip}"
    else:
        token = extract_token(headers)
        subject = f"tok:{token[:16]}" if token else f"ip:{ip}"
    now = int(time.time())
    window_id = now // _WINDOW_SECONDS
    retry_after = max(1, _WINDOW_SECONDS - (now % _WINDOW_SECONDS))
    key = map_redis_key(f"rl:{rule_name}:{window_id}:{subject}")
    try:
        r = get_redis()
        count = int(r.incr(key))
        if count == 1:
            r.expire(key, _WINDOW_SECONDS + 5)
        return count <= limit, retry_after, rule_name
    except Exception:
        allowed, mem_retry = _check_memory_bucket(f"{rule_name}:{subject}", window_id, limit)
        return allowed, mem_retry, rule_name
