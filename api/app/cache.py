# -*- coding: utf-8 -*-
"""Single-Flight + 有界 LRU 缓存 + 深拷贝防污染（对齐 qrzdapi P5）。"""
from __future__ import annotations

import copy
import threading
import time
from collections import OrderedDict
from typing import Any, Callable

from .config import settings


class SingleFlightCache:
    def __init__(self, maxsize: int = 256, ttl: int = 60):
        self.maxsize = maxsize
        self.ttl = ttl
        self._data: OrderedDict[str, tuple[float, Any]] = OrderedDict()
        self._lock = threading.RLock()
        self._inflight: dict[str, threading.Event] = {}
        self._inflight_result: dict[str, Any] = {}

    def get(self, key: str) -> Any:
        with self._lock:
            return self._get_unlocked(key)

    def set(self, key: str, value: Any, ttl: int | None = None) -> Any:
        with self._lock:
            expires = time.monotonic() + (self.ttl if ttl is None else ttl)
            self._data[key] = (expires, copy.deepcopy(value))
            self._data.move_to_end(key)
            while len(self._data) > self.maxsize:
                self._data.popitem(last=False)
        return value

    def get_or_load(self, key: str, loader: Callable[[], Any], ttl: int | None = None) -> Any:
        with self._lock:
            cached = self._get_unlocked(key)
            if cached is not None:
                return cached
            event = self._inflight.get(key)
            is_leader = event is None
            if is_leader:
                event = threading.Event()
                self._inflight[key] = event

        if not is_leader:
            # 只允许有限等待，避免 leader 异常导致死锁
            for _ in range(20):
                if event.wait(timeout=1.0):
                    with self._lock:
                        if key in self._inflight_result:
                            return copy.deepcopy(self._inflight_result.pop(key))
                    cached = self.get(key)
                    if cached is not None:
                        return cached
                    break
            return loader()

        try:
            value = loader()
            self.set(key, value, ttl=ttl)
            with self._lock:
                self._inflight_result[key] = value
            return value
        finally:
            with self._lock:
                ev = self._inflight.pop(key, None)
                if ev:
                    ev.set()
                self._inflight_result.pop(key, None)

    def _get_unlocked(self, key: str) -> Any:
        item = self._data.get(key)
        if item is None:
            return None
        expires, value = item
        if expires < time.monotonic():
            del self._data[key]
            return None
        self._data.move_to_end(key)
        return copy.deepcopy(value)

    def clear_prefix(self, prefix: str) -> None:
        with self._lock:
            for k in [k for k in self._data if k.startswith(prefix)]:
                del self._data[k]

    def clear(self) -> None:
        with self._lock:
            self._data.clear()


cache = SingleFlightCache(settings.cache_maxsize, settings.cache_ttl_seconds)
