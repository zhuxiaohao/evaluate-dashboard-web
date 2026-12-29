"""统计服务公共工具：查询归一化、脱敏、分页、日期格式等。"""
from __future__ import annotations

import contextvars
import json
import re
import threading
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from typing import Any
from collections.abc import Callable

from fastapi import HTTPException

from ..cache import cache

_EXECUTOR_LOCK = threading.Lock()
_QUERY_EXECUTOR: ThreadPoolExecutor | None = None
_IN_PARALLEL_FANOUT: contextvars.ContextVar[bool] = contextvars.ContextVar("in_parallel_fanout", default=False)


def get_query_executor() -> ThreadPoolExecutor:
    """懒初始化全局有界查询执行器，支持 shutdown 后自动重建。"""
    global _QUERY_EXECUTOR
    with _EXECUTOR_LOCK:
        if _QUERY_EXECUTOR is None or _QUERY_EXECUTOR._shutdown:
            _QUERY_EXECUTOR = ThreadPoolExecutor(max_workers=8, thread_name_prefix="sql-q")
        return _QUERY_EXECUTOR


def shutdown_query_executor() -> None:
    """关闭全局有界查询执行器并置空引用。"""
    global _QUERY_EXECUTOR
    with _EXECUTOR_LOCK:
        if _QUERY_EXECUTOR is not None:
            _QUERY_EXECUTOR.shutdown(wait=False)
            _QUERY_EXECUTOR = None


def run_parallel(tasks: list[Callable[[], Any]]) -> list[Any]:
    """在全局有界执行器中并发执行子任务；透传 ContextVar 并在嵌套扇出时退化为顺序执行。"""
    if len(tasks) <= 1 or _IN_PARALLEL_FANOUT.get():
        return [fn() for fn in tasks]

    executor = get_query_executor()

    def _submit_one(fn: Callable[[], Any]):
        ctx = contextvars.copy_context()

        def _runner() -> Any:
            tok = _IN_PARALLEL_FANOUT.set(True)
            try:
                return fn()
            finally:
                _IN_PARALLEL_FANOUT.reset(tok)

        return executor.submit(ctx.run, _runner)

    futs = [_submit_one(fn) for fn in tasks]
    return [f.result() for f in futs]

QUERY_KEYS = (
    "salesperson", "organId", "gardenId", "classId", "organName", "gardenName",
    "cityName", "provinceName", "timeUnit", "startDate", "endDate", "appCode",
    "teacherId", "teacherName", "sortBy", "healthTier", "unfollowedOnly",
    "coverageStatus", "includeScatter", "onlyMultiGarden", "organGardenKeys",
    "excludeOrganGardenKeys", "pageNum", "pageSize", "archiveVersion",
    "studentPageCountGt", "courseId", "activityId", "bizType", "depthLabel",
    "onlyValidDuration", "weekdayType", "gradeCode", "semester",
    "currStartDate", "currEndDate", "prevStartDate", "prevEndDate", "keyword",
)

TRIM_KEYS = (
    "salesperson", "organName", "gardenName", "cityName", "provinceName",
    "startDate", "endDate", "teacherName", "sortBy", "healthTier", "bizType",
    "depthLabel", "weekdayType", "keyword",
)


_INT_QUERY_KEYS = frozenset({"organId", "gardenId", "classId", "teacherId", "courseId", "activityId"})
_DATE_RE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
_TRAILING_LIMIT_RE = re.compile(r"\bLIMIT\s+\d+(?:\s*(?:,|OFFSET)\s*\d+)?\s*$", re.IGNORECASE)


def parse_bool_param(value: object, default: bool = False) -> bool:
    """安全解析布尔参数，正确识别字符串 'false'/'0'/'no'/'off'。"""
    if value is None:
        return default
    if isinstance(value, bool):
        return value
    if isinstance(value, (int, float)):
        return value != 0
    if isinstance(value, str):
        low = value.strip().lower()
        if low in ("false", "0", "no", "off"):
            return False
        if low in ("true", "1", "yes", "on"):
            return True
    return default


def parse_int_param(raw: Any, name: str = "参数", *, default: int | None = None) -> int | None:
    """校验并解析整数参数，非法格式抛出 HTTP 400。"""
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        return default
    if isinstance(raw, (bool, float)):
        raise HTTPException(status_code=400, detail=f"{name} 必须是整数")
    try:
        return int(raw)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"{name} 必须是整数") from exc


def parse_date_param(raw: Any, name: str = "日期", *, default: date | None = None) -> date | None:
    """校验并解析 YYYY-MM-DD 日期参数，非法格式抛出 HTTP 400。"""
    if raw is None or (isinstance(raw, str) and raw.strip() == ""):
        return default
    if isinstance(raw, date):
        return raw
    s = str(raw).strip()
    candidate = s[:10] if (len(s) > 10 and s[10] in ("T", " ")) else s
    if not _DATE_RE.match(candidate):
        raise HTTPException(status_code=400, detail=f"{name} 格式不正确，应为 YYYY-MM-DD")
    try:
        return date.fromisoformat(candidate)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=f"{name} 不是有效日期") from exc


def enforce_max_date_span(start: Any, end: Any, max_days: int = 366) -> None:
    """校验起止日期合法性及最大允许跨度（默认 366 天），超限抛出 HTTP 400。"""
    s = parse_date_param(start, "startDate")
    e = parse_date_param(end, "endDate")
    if s is not None and e is not None and abs((e - s).days) > max_days:
        raise HTTPException(status_code=400, detail=f"查询日期跨度不能超过 {max_days} 天")


def normalize_query(raw: dict[str, Any] | None, keys: tuple[str, ...] = QUERY_KEYS) -> dict[str, Any]:
    """提取并按 Java @ModelAttribute 的字段集合归一化查询参数。"""
    src = raw or {}
    out = {}
    for k in keys:
        v = src.get(k)
        if v is not None and v != "":
            if k in _INT_QUERY_KEYS:
                out[k] = parse_int_param(v, k)
            else:
                out[k] = v
    enforce_max_date_span(out.get("startDate"), out.get("endDate"))
    enforce_max_date_span(out.get("currStartDate"), out.get("currEndDate"))
    enforce_max_date_span(out.get("prevStartDate"), out.get("prevEndDate"))
    return out


def trim_to_null(value: Any) -> str | None:
    if value is None:
        return None
    s = str(value).strip()
    return s or None


def normalize_zhjx_query(raw: dict[str, Any] | None, paged: bool = False) -> dict[str, Any]:
    q = normalize_query(raw)
    for k in TRIM_KEYS:
        if k in q:
            q[k] = trim_to_null(q[k])
    q.pop("timeUnit", None)
    if paged:
        try:
            page_num = int(q.get("pageNum") or 1)
        except (TypeError, ValueError):
            page_num = 1
        try:
            page_size = int(q.get("pageSize") or 20)
        except (TypeError, ValueError):
            page_size = 20
        q["pageNum"] = max(page_num, 1)
        q["pageSize"] = min(max(page_size, 1), 200)
    return q


def ignore_date_range(raw: dict[str, Any] | None) -> dict[str, Any]:
    q = normalize_query(raw)
    q.pop("startDate", None)
    q.pop("endDate", None)
    q.pop("timeUnit", None)
    return q


def resolve_date_format(time_unit: str | None) -> str:
    if time_unit and time_unit.upper() == "MONTH":
        return "%Y-%m"
    if time_unit and time_unit.upper() == "YEAR":
        return "%Y"
    return "%Y-%m-%d"


def page_params(raw: dict[str, Any] | None) -> tuple[int, int]:
    """对齐 PageQuery.build：pageNum 默认 1，pageSize 默认 1000，超 5000 截断。"""
    src = raw or {}
    try:
        num = int(src.get("pageNum") or 1)
    except (TypeError, ValueError):
        num = 1
    try:
        size = int(src.get("pageSize") or 1000)
    except (TypeError, ValueError):
        size = 1000
    num = max(num, 1)
    if size <= 0:
        size = 1000
    elif size > 5000:
        size = 5000
    return num, size


def mask_person_name(name: str | None) -> str | None:
    if not name or not str(name).strip():
        return name
    s = str(name).strip()
    n = len(s)
    if n == 1:
        return s + "*"
    if n == 2:
        return s[0] + "*"
    return s[0] + "*" * (n - 2) + s[-1]


def mask_comma_names(names: str | None) -> str | None:
    if not names or not str(names).strip():
        return names
    return "、".join(mask_person_name(p) for p in re.split(r"[,，、]", str(names)) if p.strip())


def mask_phone(phone: str | None) -> str | None:
    if not phone or len(str(phone)) < 7:
        return phone
    s = str(phone)
    return s[:3] + "****" + s[-4:]


def nz(v: Any) -> int:
    try:
        return int(v or 0)
    except (TypeError, ValueError):
        return 0


def to_long(v: Any) -> int:
    try:
        return int(float(v))
    except (TypeError, ValueError):
        return 0


def avg1(total: Any, count: Any) -> float:
    c = nz(count)
    return round(nz(total) / c, 1) if c else 0.0


def percent(part: Any, base: Any) -> float | None:
    b = nz(base)
    return round(nz(part) * 100.0 / b, 1) if b else None


def round1(v: float) -> float:
    """对齐 Java Math.round(v * 10) / 10.0（正数 half-up，而非 Python 银行家舍入）。"""
    import math
    return math.floor(float(v) * 10 + 0.5) / 10.0


def delta_pct(curr: Any, prev: Any) -> float | None:
    """对齐 Java computeDeltaPct：上期为 0 时本期>0 返回 100.0，否则 0.0。"""
    c, p = nz(curr), nz(prev)
    if p <= 0:
        return 100.0 if c > 0 else 0.0
    return round((c - p) * 100.0 / p, 1)


def cache_key(prefix: str, *parts: Any) -> str:
    payload = json.dumps(parts, ensure_ascii=False, sort_keys=True, default=str)
    return f"{prefix}{payload}"


_SCOPE_ONLY_KEYS = ("organId", "gardenId", "classId", "salesperson", "cityName", "provinceName", "organName", "gardenName")


def scope_cache_dict(scoped: dict[str, Any] | None, *, keep_dates: bool = False,
                     strip_keys: tuple[str, ...] = ()) -> dict[str, Any]:
    """规整缓存键字典，剥离不影响 SQL 结果的冗余参数（如 timeUnit/statDate/pageNum），避免缓存碎片化。"""
    src = scoped or {}
    if not keep_dates:
        return {k: src[k] for k in _SCOPE_ONLY_KEYS if src.get(k) not in (None, "")}
    drop = set(strip_keys)
    return {k: v for k, v in src.items() if k not in drop and v not in (None, "")}


def cached(key: str, loader, ttl: int | None = None):
    return cache.get_or_load(key, loader, ttl=ttl)


def skip_scope_cache(q: dict) -> bool:
    return bool(q.get("organName") or q.get("gardenName"))


def compare_cache_ttl(q: dict, base: int = 300) -> int:
    end = q.get("endDate")
    if end and str(end) < date.today().isoformat():
        return 7200
    return base


def today_str() -> str:
    return date.today().isoformat()


def pick(obj: dict, *keys: str) -> dict:
    return {k: obj[k] for k in keys if k in obj}


def _strip_trailing_order_by(sql: str) -> str:
    """剥离最外层末尾的 ORDER BY（跳过字符串/注释，仅当括号深度为 0 且其后无顶层 LIMIT）。"""
    s = sql.rstrip().rstrip(";")
    n = len(s)
    upper = s.upper()
    depth = 0
    in_str = False
    last_order = -1
    last_limit = -1
    i = 0
    while i < n:
        ch = s[i]
        if in_str:
            if ch == "'":
                if i + 1 < n and s[i + 1] == "'":
                    i += 2
                    continue
                in_str = False
            i += 1
            continue
        if ch == "'":
            in_str = True
            i += 1
            continue
        if ch == "-" and i + 1 < n and s[i + 1] == "-":
            nl = s.find("\n", i + 2)
            i = n if nl == -1 else nl + 1
            continue
        if ch == "/" and i + 1 < n and s[i + 1] == "*":
            end = s.find("*/", i + 2)
            i = n if end == -1 else end + 2
            continue
        if ch == "(":
            depth += 1
        elif ch == ")" and depth > 0:
            depth -= 1
        elif depth == 0:
            if upper.startswith("ORDER BY", i):
                prev_ok = i == 0 or not (upper[i - 1].isalnum() or upper[i - 1] == "_")
                next_ok = i + 8 >= n or not (upper[i + 8].isalnum() or upper[i + 8] == "_")
                if prev_ok and next_ok:
                    last_order = i
            elif upper.startswith("LIMIT", i):
                prev_ok = i == 0 or not (upper[i - 1].isalnum() or upper[i - 1] == "_")
                next_ok = i + 5 >= n or not (upper[i + 5].isalnum() or upper[i + 5] == "_")
                if prev_ok and next_ok:
                    last_limit = i
        i += 1
    if last_order != -1 and last_limit < last_order:
        return s[:last_order].rstrip()
    return s


def paged_query(statement_id: str, params: dict, page_num: int, page_size: int,
                count_statement: str | None = None) -> dict:
    """复刻 MyBatis-Plus 分页：直接拼接 LIMIT/OFFSET 避免派生表丢失 ORDER BY。"""
    from .. import db
    from ..repositories import mappers

    num, size = page_params({"pageNum": page_num, "pageSize": page_size})
    offset = (num - 1) * size
    if count_statement:
        total = int(mappers.scalar(count_statement, params, default=0) or 0)
    else:
        sql, bound = mappers.build(statement_id, params)
        count_sql = "SELECT COUNT(*) AS __cnt FROM (" + _strip_trailing_order_by(sql) + ") __p"
        total = int(db.scalar(count_sql, bound) or 0)
    if total <= 0:
        return {"total": 0, "rows": []}
    sql, bound = mappers.build(statement_id, params)
    clean_sql = sql.rstrip().rstrip(";")
    has_limit = bool(_TRAILING_LIMIT_RE.search(clean_sql))
    if has_limit:
        limit_sql = f"SELECT * FROM ({clean_sql}) __p LIMIT {size} OFFSET {offset}"
    else:
        limit_sql = f"{clean_sql} LIMIT {size} OFFSET {offset}"
    return {"total": total, "rows": db.query(limit_sql, bound)}
