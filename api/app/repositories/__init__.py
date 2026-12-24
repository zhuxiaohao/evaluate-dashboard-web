# -*- coding: utf-8 -*-
"""纯 Python SQL 仓储注册中心（零 XML 文件依赖）。"""
from __future__ import annotations

from . import activity_sql, organ_sql
from .sql_engine import SqlRegistry


def _build_registry() -> SqlRegistry:
    reg = SqlRegistry()
    # 大统计 SQL 后注册，保证同名短 statement id 优先命中统计口径
    reg.register(activity_sql.FRAGMENTS, activity_sql.STATEMENTS)
    reg.register(organ_sql.FRAGMENTS, organ_sql.STATEMENTS)
    return reg


mappers = _build_registry()


def q(statement_id: str, params: dict | None = None, pool: str = "ro") -> list[dict]:
    return mappers.query(statement_id, params, pool=pool)


def q1(statement_id: str, params: dict | None = None, pool: str = "ro") -> dict | None:
    return mappers.query_one(statement_id, params, pool=pool)


def scalar(statement_id: str, params: dict | None = None, default=0, pool: str = "ro"):
    return mappers.scalar(statement_id, params, default=default, pool=pool)


def exec_stmt(statement_id: str, params: dict | None = None, pool: str = "rw") -> int:
    return mappers.execute(statement_id, params, pool=pool)
