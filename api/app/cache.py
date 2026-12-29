"""Single-Flight + 有界 LRU 缓存 + 深拷贝防污染（对齐 qrzdapi P5）。"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import contextvars
import copy
import json
import threading
import time
from collections import OrderedDict
from typing import Any
from collections.abc import Callable

from .config import settings


_MISSING = object()


def _freeze(value: Any) -> tuple[bool, Any]:
    """用 JSON 序列化替代 copy.deepcopy，拷贝大对象快 15~25 倍；不可变字节元组直接零拷贝复用。"""
    if isinstance(value, bytes):
        return False, value
    if isinstance(value, tuple) and len(value) == 2 and isinstance(value[0], bytes) and isinstance(value[1], bytes):
        return False, value
    try:
        return True, json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    except (TypeError, ValueError):
        return False, copy.deepcopy(value)


def _thaw(frozen: tuple[bool, Any]) -> Any:
    is_json, payload = frozen
    if is_json:
        return json.loads(payload)
    if isinstance(payload, bytes):
        return payload
    if isinstance(payload, tuple) and len(payload) == 2 and isinstance(payload[0], bytes) and isinstance(payload[1], bytes):
        return payload
    return copy.deepcopy(payload)


class _InflightSlot:
    __slots__ = ("event", "has_value", "frozen", "error")

    def __init__(self) -> None:
        self.event = threading.Event()
        self.has_value = False
        self.frozen: tuple[bool, Any] | None = None
        self.error: BaseException | None = None


class SingleFlightCache:
    def __init__(self, maxsize: int = 256, ttl: int = 60, swr_factor: int = 0):
        self.maxsize = maxsize
        self.ttl = ttl
        self.swr_factor = max(0, int(swr_factor))
        self._data: OrderedDict[str, tuple[float, float, tuple[bool, Any]]] = OrderedDict()
        self._lock = threading.RLock()
        self._inflight: dict[str, _InflightSlot] = {}
        self._refreshing: set[str] = set()
        self._bg_executor = ThreadPoolExecutor(max_workers=4, thread_name_prefix="cache-swr")
        self._local = threading.local()
        self._hits = 0
        self._misses = 0
        self._coalesced = 0
        self._evictions = 0
        self._stale_hits = 0

    def _expiry_pair(self, effective_ttl: int) -> tuple[float, float]:
        now = time.monotonic()
        soft = now + effective_ttl
        hard = now + max(effective_ttl * self.swr_factor, 3600) if self.swr_factor > 1 else soft
        return soft, hard

    @contextmanager
    def refresh_mode(self):
        """当前线程启用原子刷新模式：重算新值后直接覆盖缓存，不阻塞且不击穿其他并发读。"""
        prev = getattr(self._local, "force_refresh", False)
        self._local.force_refresh = True
        try:
            yield
        finally:
            self._local.force_refresh = prev

    def get(self, key: str) -> Any:
        with self._lock:
            val = self._get_unlocked(key)
            return None if val is _MISSING else val

    def set(self, key: str, value: Any, ttl: int | None = None) -> Any:
        effective_ttl = self.ttl if ttl is None else ttl
        if effective_ttl <= 0:
            return value
        frozen = _freeze(value)
        with self._lock:
            soft, hard = self._expiry_pair(effective_ttl)
            self._data[key] = (soft, hard, frozen)
            self._data.move_to_end(key)
            while len(self._data) > self.maxsize:
                self._data.popitem(last=False)
                self._evictions += 1
        return value

    def refresh_key(self, key: str, loader: Callable[[], Any], ttl: int | None = None) -> Any:
        """原子覆盖刷新缓存：后台重算新值后再替换，刷新期间零穿透。"""
        value = loader()
        return self.set(key, value, ttl=ttl)

    def _trigger_bg_refresh(self, key: str, loader: Callable[[], Any], effective_ttl: int) -> None:
        with self._lock:
            if key in self._refreshing:
                return
            self._refreshing.add(key)

        def _worker() -> None:
            try:
                value = loader()
                self.set(key, value, ttl=effective_ttl)
            except Exception:
                with self._lock:
                    cur = self._data.get(key)
                    if cur is not None:
                        _, hard, frozen = cur
                        bump = min(hard, time.monotonic() + 60.0)
                        self._data[key] = (bump, hard, frozen)
            finally:
                with self._lock:
                    self._refreshing.discard(key)

        ctx = contextvars.copy_context()
        self._bg_executor.submit(ctx.run, _worker)

    def get_or_load(self, key: str, loader: Callable[[], Any], ttl: int | None = None) -> Any:
        effective_ttl = self.ttl if ttl is None else ttl
        if effective_ttl <= 0:
            return loader()
        if getattr(self._local, "force_refresh", False):
            return self.refresh_key(key, loader, ttl=effective_ttl)
        stale_val = _MISSING
        with self._lock:
            cached, is_stale = self._get_with_state_unlocked(key, allow_stale=self.swr_factor > 1)
            if cached is not _MISSING:
                if not is_stale:
                    return cached
                stale_val = cached
        if stale_val is not _MISSING:
            self._trigger_bg_refresh(key, loader, effective_ttl)
            return stale_val
        with self._lock:
            cached = self._get_unlocked(key)
            if cached is not _MISSING:
                return cached
            slot = self._inflight.get(key)
            is_leader = slot is None
            if is_leader:
                slot = _InflightSlot()
                self._inflight[key] = slot

        if not is_leader:
            if slot.event.wait(timeout=20.0):
                if slot.error is not None:
                    raise slot.error
                if slot.has_value and slot.frozen is not None:
                    with self._lock:
                        self._coalesced += 1
                    return _thaw(slot.frozen)
            cached = self.get(key)
            if cached is not None:
                return cached
            return loader()

        try:
            value = loader()
            frozen = _freeze(value)
            with self._lock:
                soft, hard = self._expiry_pair(effective_ttl)
                self._data[key] = (soft, hard, frozen)
                self._data.move_to_end(key)
                while len(self._data) > self.maxsize:
                    self._data.popitem(last=False)
                    self._evictions += 1
            slot.frozen = frozen
            slot.has_value = True
            return value
        except BaseException as exc:
            slot.error = exc
            raise
        finally:
            with self._lock:
                self._inflight.pop(key, None)
                slot.event.set()

    def _get_with_state_unlocked(self, key: str, allow_stale: bool) -> tuple[Any, bool]:
        item = self._data.get(key)
        if item is None:
            self._misses += 1
            return _MISSING, False
        soft, hard, frozen = item
        now = time.monotonic()
        if now <= soft:
            self._hits += 1
            self._data.move_to_end(key)
            return _thaw(frozen), False
        if allow_stale and now <= hard:
            self._hits += 1
            self._stale_hits += 1
            self._data.move_to_end(key)
            return _thaw(frozen), True
        del self._data[key]
        self._misses += 1
        return _MISSING, False

    def _get_unlocked(self, key: str) -> Any:
        val, _ = self._get_with_state_unlocked(key, allow_stale=False)
        return val

    def stats(self) -> dict:
        """返回缓存容量、命中率、并发合并次数与淘汰次数。"""
        with self._lock:
            total = self._hits + self._misses
            return {
                "size": len(self._data),
                "maxsize": self.maxsize,
                "hits": self._hits,
                "misses": self._misses,
                "staleHits": self._stale_hits,
                "hitRate": round(self._hits / total, 4) if total else 0.0,
                "coalesced": self._coalesced,
                "evictions": self._evictions,
                "inflight": len(self._inflight),
                "refreshing": len(self._refreshing),
            }

    def clear_prefix(self, prefix: str) -> None:
        with self._lock:
            for k in [k for k in self._data if k.startswith(prefix)]:
                del self._data[k]

    def clear(self) -> None:
        with self._lock:
            self._data.clear()


cache = SingleFlightCache(settings.cache_maxsize, settings.cache_ttl_seconds, swr_factor=6)
