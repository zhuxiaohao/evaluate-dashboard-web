"""模块热度、活跃趋势、页面热度、小时活跃与 SDK 健康度（含人均停留时长与 PV 环比增强）。"""
from __future__ import annotations

import json
from datetime import date, timedelta

from ...auth import apply_data_scope
from ...repositories import q, stats_wide_repo
from ..common import cached, parse_date_param, resolve_date_format, run_parallel, scope_cache_dict, skip_scope_cache, today_str
from ._shared import fill_hot_fields


def _prev_period_bounds(scoped: dict) -> tuple[str, str] | None:
    raw_start = scoped.get("startDate")
    raw_end = scoped.get("endDate")
    if not raw_start or not raw_end:
        return None
    try:
        start = date.fromisoformat(str(raw_start)[:10])
        end = date.fromisoformat(str(raw_end)[:10])
    except ValueError:
        return None
    if start > end:
        start, end = end, start
    span_days = max(1, (end - start).days + 1)
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=span_days - 1)
    return prev_start.isoformat(), prev_end.isoformat()


def _enrich_hot_metrics(rows: list[dict], prev_rows: list[dict] | None, key_field: str) -> list[dict]:
    """补全可选字段 avgStaySeconds 与 wowDeltaPct（仅在源值有效时填充）。"""
    prev_pv_map: dict[tuple[int, str], int] = {}
    if prev_rows:
        for item in prev_rows:
            code = int(item.get("appCode") or 0)
            kval = str(item.get(key_field) or "")
            prev_pv_map[(code, kval)] = prev_pv_map.get((code, kval), 0) + int(item.get("pv") or 0)
    out: list[dict] = []
    for row in rows:
        item = dict(row)
        uv = int(item.get("uv") or 0)
        pv = int(item.get("pv") or 0)
        total_dur = float(item.get("totalDurationSeconds") or 0)
        item["avgStaySeconds"] = round(total_dur / uv, 1) if uv > 0 and total_dur > 0 else None
        key = (int(item.get("appCode") or 0), str(item.get(key_field) or ""))
        prev_pv = prev_pv_map.get(key, 0)
        item["wowDeltaPct"] = round((pv - prev_pv) * 100.0 / prev_pv, 1) if prev_pv > 0 else None
        out.append(item)
    return out


def module_hot(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "activity:modhot:v2:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    historical = scoped.get("endDate") and str(scoped["endDate"]) < today_str()

    def _query_raw(q_dict: dict) -> list[dict]:
        wide = stats_wide_repo.select_module_hot_from_wide(q_dict)
        return wide if wide is not None else q("selectModuleBehaviorHot", {"q": q_dict})

    def load():
        bounds = _prev_period_bounds(scoped)
        if not bounds:
            return _enrich_hot_metrics(_query_raw(scoped), None, "bizType")

        def _load_prev():
            try:
                return _query_raw(dict(scoped, startDate=bounds[0], endDate=bounds[1]))
            except Exception:
                return None

        curr_rows, prev_rows = run_parallel([lambda: _query_raw(scoped), _load_prev])
        return _enrich_hot_metrics(curr_rows, prev_rows, "bizType")

    return fill_hot_fields(
        cached(key, load, ttl=1800 if historical else 600),
        ("bizType", "bizName", "avgStaySeconds", "wowDeltaPct"),
    )


def activity_trend(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "activity:trend:" + json.dumps([date_format, ck_q], sort_keys=True, ensure_ascii=False, default=str)
    historical = scoped.get("endDate") and str(scoped["endDate"]) < today_str()
    return cached(key, lambda: q("selectActivityTrend", {"q": scoped, "dateFormat": date_format}),
                  ttl=7200 if historical else 600) if not skip_scope_cache(scoped) \
        else q("selectActivityTrend", {"q": scoped, "dateFormat": date_format})


def page_hot(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
    key = "activity:pagehot:v2:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
    historical = scoped.get("endDate") and str(scoped["endDate"]) < today_str()

    def _query_raw(q_dict: dict) -> list[dict]:
        wide = stats_wide_repo.select_page_hot_from_wide(q_dict)
        return wide if wide is not None else q("selectPageBehaviorHot", {"q": q_dict})

    def load():
        bounds = _prev_period_bounds(scoped)
        if not bounds:
            return _enrich_hot_metrics(_query_raw(scoped), None, "bizName")

        def _load_prev():
            try:
                return _query_raw(dict(scoped, startDate=bounds[0], endDate=bounds[1]))
            except Exception:
                return None

        curr_rows, prev_rows = run_parallel([lambda: _query_raw(scoped), _load_prev])
        return _enrich_hot_metrics(curr_rows, prev_rows, "bizName")

    return fill_hot_fields(
        cached(key, load, ttl=1800 if historical else 600),
        ("bizType", "bizName", "avgStaySeconds", "wowDeltaPct"),
    )


def hourly_activity(stat_date: str | None, query: dict, user: dict | None) -> list[dict]:
    d = (parse_date_param(stat_date, "statDate", default=date.today()) or date.today()).isoformat()
    scoped = apply_data_scope(query, user)
    ck_scope = scope_cache_dict(scoped, keep_dates=False)
    key = "activity:hourly:" + json.dumps([d, ck_scope], sort_keys=True, ensure_ascii=False, default=str)
    def load():
        behavior = {str(r.get("hour")): r for r in q("selectHourlyBehavior", {"statDate": d, "q": scoped})}
        login = {str(r.get("hour")): r for r in q("selectHourlyLogin", {"statDate": d, "q": scoped})}
        out = []
        for h in range(24):
            hour = f"{h:02d}"
            b, lg = behavior.get(hour) or {}, login.get(hour) or {}
            t_lu, t_lc = int(lg.get("teacherLoginUsers") or 0), int(lg.get("teacherLoginCount") or 0)
            p_lu, p_lc = int(b.get("parentLoginUsers") or 0), int(b.get("parentLoginCount") or 0)
            out.append({
                "hour": hour,
                "activeUsers": int(b.get("activeUsers") or 0),
                "pv": int(b.get("pv") or 0),
                "activeTeachers": int(b.get("activeTeachers") or 0),
                "activeParents": int(b.get("activeParents") or 0),
                "teacherLoginUsers": t_lu, "teacherLoginCount": t_lc,
                "parentLoginUsers": p_lu, "parentLoginCount": p_lc,
                "loginUsers": t_lu + p_lu, "loginCount": t_lc + p_lc,
            })
        return out
    return cached(key, load, ttl=7200 if d < today_str() else 300)


def sdk_health(stat_date: str | None) -> list[dict]:
    d = (parse_date_param(stat_date, "statDate", default=date.today()) or date.today()).isoformat()
    key = "activity:sdkHealth:" + d
    def load():
        merged: dict[int, dict] = {}
        for r in q("selectSdkHealthDaily", {"statDate": d}):
            if r.get("appCode") is not None:
                merged[int(r["appCode"])] = dict(r)
        for p in q("selectSdkHealthPage", {"statDate": d}):
            if p.get("appCode") is None:
                continue
            code = int(p["appCode"])
            target = merged.setdefault(code, {"appCode": code, "activeUsers": 0, "durationMinutes": 0})
            target["pageViewCount"] = p.get("pageViewCount")
            target["pageViewUsers"] = p.get("pageViewUsers")
        for v in merged.values():
            for k in ("activeUsers", "durationMinutes", "pageViewCount", "pageViewUsers"):
                v[k] = int(v.get(k) or 0)
            v.setdefault("lastActiveTime", None)
        from ..organ_content import _java_hashmap_order
        ordered = [merged[k] for k in _java_hashmap_order(list(merged.keys()), hash_fn=lambda k: int(k))]
        return sorted(ordered,
                      key=lambda v: int(v["activeUsers"]) + int(v["pageViewUsers"]), reverse=True)
    return cached(key, load, ttl=7200 if d < today_str() else 300)
