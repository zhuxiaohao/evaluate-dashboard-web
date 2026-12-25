"""纯 Python SQL 定义：按业务域下沉至 sql_parts/，此处保留原导出名零改动。"""
from __future__ import annotations

from .sql_parts import FRAGMENTS, STATEMENTS

__all__ = ["FRAGMENTS", "STATEMENTS"]
