"""全模块双期数据对比与园所异动对比明细。"""
from __future__ import annotations

import json
from datetime import date, timedelta

from ..auth import apply_data_scope
from ..cache import cache
from .common import compare_cache_ttl, page_params, resolve_date_format, run_parallel, skip_scope_cache
from .organ_content import cockpit_insights, slim_cockpit_insights
from .organ_core import salesperson_summary
from .common import cached


def _parse_date(raw: str | None, fallback: date) -> date:
    if not raw:
        return fallback
    try:
        return date.fromisoformat(str(raw).strip()[:10])
    except ValueError:
        return fallback


_COMPARE_STRIP_KEYS = (
    "currStartDate", "currEndDate", "prevStartDate", "prevEndDate",
    "sortBy", "pageNum", "pageSize", "keyword",
)


def build_period_compare_pair(scoped: dict, raw: dict) -> tuple[dict, dict]:
    today = date.today()
    curr_end = _parse_date(raw.get("currEndDate") or scoped.get("endDate"), today - timedelta(days=1))
    curr_start = _parse_date(raw.get("currStartDate") or scoped.get("startDate"), curr_end - timedelta(days=29))
    if curr_start > curr_end:
        curr_start, curr_end = curr_end, curr_start
    days = max(1, (curr_end - curr_start).days + 1)
    default_prev_end = curr_start - timedelta(days=1)
    default_prev_start = default_prev_end - timedelta(days=days - 1)
    prev_end = _parse_date(raw.get("prevEndDate"), default_prev_end)
    prev_start = _parse_date(raw.get("prevStartDate"), default_prev_start)
    if prev_start > prev_end:
        prev_start, prev_end = prev_end, prev_start
    base = {k: v for k, v in scoped.items() if k not in _COMPARE_STRIP_KEYS}
    curr = dict(base, startDate=curr_start.isoformat(), endDate=curr_end.isoformat())
    prev = dict(base, startDate=prev_start.isoformat(), endDate=prev_end.isoformat())
    return curr, prev


def period_compare_response_key(query: dict, user: dict | None) -> tuple[str | None, int]:
    """生成 periodCompare 预序列化响应缓存键与 TTL；模糊文本筛选时返回 (None, 0)。"""
    scoped = apply_data_scope(query, user)
    curr, prev = build_period_compare_pair(scoped, query)
    if skip_scope_cache(curr):
        return None, 0
    date_format = resolve_date_format(curr.get("timeUnit"))
    key = "resp:periodCompare:" + json.dumps([curr, prev, date_format], sort_keys=True, ensure_ascii=False, default=str)
    return key, compare_cache_ttl(curr, 300)


def period_compare(query: dict, user: dict | None) -> dict:
    from .organ_core import funnel, health_delta  # noqa: F401
    from .organ_content import parent_engagement
    from .organ_core import module_trend
    from .activity import activity_summary, activity_trend, retention

    scoped = apply_data_scope(query, user)
    curr, prev = build_period_compare_pair(scoped, query)
    date_format = resolve_date_format(curr.get("timeUnit"))
    key = "organ:periodCompare:" + json.dumps([curr, prev, date_format], sort_keys=True, ensure_ascii=False, default=str)
    def load():
        tasks = {
            "currFunnel": lambda: funnel(curr, user),
            "prevFunnel": lambda: funnel(prev, user),
            "currInsights": lambda: slim_cockpit_insights(cockpit_insights(curr, user)),
            "prevInsights": lambda: slim_cockpit_insights(cockpit_insights(prev, user)),
            "currParent": lambda: parent_engagement(curr, user),
            "prevParent": lambda: parent_engagement(prev, user),
            "currSalespersons": lambda: salesperson_summary(curr, user),
            "prevSalespersons": lambda: salesperson_summary(prev, user),
            "currTrend": lambda: module_trend(curr, user),
            "prevTrend": lambda: module_trend(prev, user),
            "currActTrend": lambda: activity_trend(curr, user),
            "prevActTrend": lambda: activity_trend(prev, user),
            "currActSummary": lambda: activity_summary(curr.get("endDate"), curr, user),
            "prevActSummary": lambda: activity_summary(prev.get("endDate"), prev, user),
            "currRetention": lambda: retention(curr.get("endDate"), curr, None, user),
            "prevRetention": lambda: retention(prev.get("endDate"), prev, None, user),
        }
        keys = list(tasks.keys())
        vals = run_parallel([tasks[k] for k in keys])
        return dict(zip(keys, vals, strict=False))
    return cached(key, load, ttl=compare_cache_ttl(curr, 300) if not skip_scope_cache(curr) else 0)


def _build_compare_rows(curr: dict, prev: dict, user: dict | None) -> list[dict]:
    c_ins, p_ins = run_parallel([
        lambda: cockpit_insights(curr, user),
        lambda: cockpit_insights(prev, user),
    ])
    c_points = (c_ins or {}).get("scatterPoints") or []
    p_points = (p_ins or {}).get("scatterPoints") or []
    p_map = {f"{p.get('organId')}-{p.get('gardenId') or 0}": p for p in p_points if p.get("organId") is not None}
    rows = []
    for c in c_points:
        if c.get("organId") is None:
            continue
        p = p_map.get(f"{c.get('organId')}-{c.get('gardenId') or 0}")
        c_health = round(float(c.get("healthScore") or 0))
        p_health = round(float((p or {}).get("healthScore") or 0))
        c_z, p_z = int(c.get("zhjxCount") or 0), int((p or {}).get("zhjxCount") or 0)
        c_t, p_t = int(c.get("tysgRecordCount") or 0), int((p or {}).get("tysgRecordCount") or 0)
        c_j, p_j = int(c.get("jncPageCount") or 0), int((p or {}).get("jncPageCount") or 0)
        c_g, p_g = int(c.get("gcjlCount") or 0), int((p or {}).get("gcjlCount") or 0)
        c_prod, p_prod = c_z + c_t + c_j + c_g, p_z + p_t + p_j + p_g
        rows.append({
            "organId": c.get("organId"), "gardenId": c.get("gardenId"),
            "organName": c.get("organName"), "gardenName": c.get("gardenName"),
            "provinceName": c.get("provinceName"), "cityName": c.get("cityName"),
            "salesperson": c.get("salesperson"),
            "teacherCount": int(c.get("teacherCount") or 0) if c.get("teacherCount") is not None else None,
            "currHealthScore": c_health, "prevHealthScore": p_health, "deltaHealth": c_health - p_health,
            "currHealthTier": c.get("healthTier"), "prevHealthTier": (p or {}).get("healthTier") or "D",
            "currZhjxCount": c_z, "prevZhjxCount": p_z,
            "currTysgRecordCount": c_t, "prevTysgRecordCount": p_t,
            "currJncPageCount": c_j, "prevJncPageCount": p_j,
            "currGcjlCount": c_g, "prevGcjlCount": p_g,
            "currProdTotal": c_prod, "prevProdTotal": p_prod,
            "deltaProd": c_prod - p_prod,
            "prodDeltaPct": round((c_prod - p_prod) * 1000.0 / p_prod) / 10.0 if p_prod else None,
            "currLoginCount": int(c.get("loginCount") or 0),
            "prevLoginCount": int((p or {}).get("loginCount") or 0),
            "currAiUseCount": int(c.get("aiUseCount") or 0),
            "prevAiUseCount": int((p or {}).get("aiUseCount") or 0),
        })
    return rows


def _matches_keyword(row: dict, keyword: str) -> bool:
    return any(isinstance(row.get(k), str) and keyword in row[k].lower()
               for k in ("organName", "gardenName", "cityName", "salesperson"))


def organ_compare_page(query: dict, user: dict | None, page_query: dict | None) -> dict:
    scoped = apply_data_scope(query, user)
    curr, prev = build_period_compare_pair(scoped, query)
    key = "organ:organCompareList:" + json.dumps([curr, prev], sort_keys=True, ensure_ascii=False, default=str)
    def load():
        return _build_compare_rows(curr, prev, user)
    rows = cache.get_or_load(key, load, ttl=compare_cache_ttl(curr, 300) if not skip_scope_cache(curr) else 0)
    kw = (query.get("keyword") or "").strip().lower() if query else ""
    if kw:
        rows = [r for r in rows if _matches_keyword(r, kw)]
    sort_by = (query or {}).get("sortBy")
    if sort_by == "deltaHealthAsc":
        rows.sort(key=lambda r: int(r.get("deltaHealth") or 0))
    elif sort_by == "deltaHealthDesc":
        rows.sort(key=lambda r: int(r.get("deltaHealth") or 0), reverse=True)
    elif sort_by == "deltaProdAsc":
        rows.sort(key=lambda r: int(r.get("deltaProd") or 0))
    elif sort_by == "deltaLoginDesc":
        rows.sort(key=lambda r: int(r.get("currLoginCount") or 0) - int(r.get("prevLoginCount") or 0), reverse=True)
    elif sort_by == "deltaLoginAsc":
        rows.sort(key=lambda r: int(r.get("currLoginCount") or 0) - int(r.get("prevLoginCount") or 0))
    else:
        rows.sort(key=lambda r: int(r.get("deltaProd") or 0), reverse=True)
    num, size = page_params({"pageNum": (page_query or {}).get("pageNum") or 1,
                             "pageSize": (page_query or {}).get("pageSize") or 20})
    total = len(rows)
    start = min((num - 1) * size, total)
    return {"total": total, "rows": rows[start : start + size]}
