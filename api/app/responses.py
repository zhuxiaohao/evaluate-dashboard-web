"""统一响应包装：R{code,msg,data}、TableDataInfo{code,msg,total,rows} 与预序列化/预压缩响应缓存。"""
from __future__ import annotations

import gzip
import json
from collections.abc import Callable
from typing import Any

from fastapi import Request
from fastapi.responses import Response

from .cache import cache


def ok(data: Any = None, msg: str = "操作成功") -> dict:
    return {"code": 200, "msg": msg, "data": data}


def table(rows: list[dict], total: int) -> dict:
    return {"code": 200, "msg": "查询成功", "total": int(total or 0), "rows": rows if total else []}


def _pack_ok_bytes(data: Any, msg: str = "操作成功") -> tuple[bytes, bytes]:
    raw = json.dumps(ok(data, msg), ensure_ascii=False, separators=(",", ":"), default=str).encode("utf-8")
    gz = gzip.compress(raw, compresslevel=5) if len(raw) >= 1024 else raw
    return raw, gz


def cached_ok_response(request: Request, key: str, loader: Callable[[], Any],
                       ttl: int, msg: str = "操作成功") -> Response:
    """缓存预序列化 JSON 与 gzip 字节流，跳过热点大包的重复序列化与压缩。"""
    if ttl <= 0:
        raw, gz = _pack_ok_bytes(loader(), msg)
    else:
        raw, gz = cache.get_or_load(key, lambda: _pack_ok_bytes(loader(), msg), ttl=ttl)
    accept_enc = (request.headers.get("accept-encoding") or "").lower()
    if len(raw) >= 1024 and "gzip" in accept_enc:
        return Response(
            content=gz,
            media_type="application/json",
            headers={"Content-Encoding": "gzip", "Vary": "Accept-Encoding"},
        )
    return Response(content=raw, media_type="application/json", headers={"Vary": "Accept-Encoding"})
