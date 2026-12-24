# -*- coding: utf-8 -*-
"""Single-Flight + 有界 LRU 缓存 + 深拷贝防污染（对齐 qrzdapi P5）。"""
from __future__ import annotations

import copy
import threading
import time
from collections import OrderedDict
from typing import Any, Callable

from .config import settings


_MISSING = object()


class _InflightSlot:
    __slots__ = ("event", "has_value", "value", "error")

    def __init__(self) -> None:
        self.event = threading.Event()
        self.has_value = False
        self.value: Any = None
        self.error: BaseException | None = None


class SingleFlightCache:
    def __init__(self, maxsize: int = 256, ttl: int = 60):
        self.maxsize = maxsize
        self.ttl = ttl
        self._data: OrderedDict[str, tuple[float, Any]] = OrderedDict()
        self._lock = threading.RLock()
        self._inflight: dict[str, _InflightSlot] = {}

    def get(self, key: str) -> Any:
        with self._lock:
            val = self._get_unlocked(key)
            return None if val is _MISSING else val

    def set(self, key: str, value: Any, ttl: int | None = None) -> Any:
        effective_ttl = self.ttl if ttl is None else ttl
        if effective_ttl <= 0:
            return value
        with self._lock:
            expires = time.monotonic() + effective_ttl
            self._data[key] = (expires, copy.deepcopy(value))
            self._data.move_to_end(key)
            while len(self._data) > self.maxsize:
                self._data.popitem(last=False)
        return value

    def get_or_load(self, key: str, loader: Callable[[], Any], ttl: int | None = None) -> Any:
        effective_ttl = self.ttl if ttl is None else ttl
        if effective_ttl <= 0:
            return loader()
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
                if slot.has_value:
                    return copy.deepcopy(slot.value)
            cached = self.get(key)
            if cached is not None:
                return cached
            return loader()

        try:
            value = loader()
            self.set(key, value, ttl=effective_ttl)
            slot.value = value
            slot.has_value = True
            return value
        except BaseException as exc:
            slot.error = exc
            raise
        finally:
            with self._lock:
                self._inflight.pop(key, None)
                slot.event.set()

    def _get_unlocked(self, key: str) -> Any:
        item = self._data.get(key)
        if item is None:
            return _MISSING
        expires, value = item
        if expires < time.monotonic():
            del self._data[key]
            return _MISSING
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
