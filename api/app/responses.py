# -*- coding: utf-8 -*-
"""统一响应包装：R{code,msg,data} 与 TableDataInfo{code,msg,total,rows}。"""
from __future__ import annotations

from typing import Any


def ok(data: Any = None, msg: str = "操作成功") -> dict:
    return {"code": 200, "msg": msg, "data": data}


def table(rows: list[dict], total: int) -> dict:
    return {"code": 200, "msg": "查询成功", "total": int(total or 0), "rows": rows if total else []}
