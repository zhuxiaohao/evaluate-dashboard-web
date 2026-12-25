"""按业务域合并 organ_sql 的 FRAGMENTS/STATEMENTS，导入期断言零重名、零遗漏。"""
from __future__ import annotations

from . import core_funnel, gcjl_jnc_queries, risk_compare, sync_wide_tables, zhjx_queries

_ALL_PARTS = (core_funnel, gcjl_jnc_queries, risk_compare, sync_wide_tables, zhjx_queries)
FRAGMENTS: dict[str, list] = {}
STATEMENTS: dict[str, list] = {}

for _part in _ALL_PARTS:
    for _name, _mapping in (("FRAGMENTS", FRAGMENTS), ("STATEMENTS", STATEMENTS)):
        for _key, _val in getattr(_part, _name).items():
            if _key in _mapping:
                raise ValueError(f"重复 statement_id: {_name}.{_key}（来自 {_part.__name__}）")
            _mapping[_key] = _val

assert len(FRAGMENTS) == 27, f"FRAGMENTS 数量异常: {len(FRAGMENTS)}"
assert len(STATEMENTS) == 93, f"STATEMENTS 数量异常: {len(STATEMENTS)}"
