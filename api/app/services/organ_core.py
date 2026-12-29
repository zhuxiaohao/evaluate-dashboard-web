"""园所核心统计服务：运营负责人汇总、矩阵、漏斗、趋势、教师明细、健康度、跟进与运维。"""
from __future__ import annotations

import json
import uuid
from datetime import date, datetime, timedelta
from typing import Any

from .. import db
from ..auth import apply_data_scope, mask_webhook_url, validate_webhook_url
from ..repositories import q, q1
from .common import (
    cached, compare_cache_ttl, mask_person_name,
    page_params, paged_query, parse_date_param, parse_int_param,
    resolve_date_format, round1, run_parallel, scope_cache_dict,
    skip_scope_cache, today_str,
)

WEBHOOK_KEY = "stats:risk:webhook:config"
FOLLOWUP_LATEST_HASH = "stats:followUp:latest"
SYNC_HISTORY_KEY = "stats:sync:history"
FOLLOWUP_MAX_ROWS = 50
FOLLOWUP_STATUS_WHITELIST = frozenset({"PENDING_TRAIN", "HOLIDAY", "NO_ACCOUNT", "ACTIVATED", "OTHER"})


def _redis():
    from ..auth import get_redis
    return get_redis()


def _rk(key: str) -> str:
    from ..auth import map_redis_key
    return map_redis_key(key)


def _redis_json_get(key: str):
    try:
        raw = _redis().get(_rk(key))
        if not raw:
            return None
        val = json.loads(raw)
        # 兼容 Java 二次序列化（Redis Value 中存放的是 JSON 字符串而非对象）
        if isinstance(val, str) and val.strip()[:1] in ("[", "{"):
            val = json.loads(val)
        return val
    except Exception:
        return None


def _redis_json_set(key: str, value: Any, ttl: int = 86400) -> None:
    try:
        _redis().setex(_rk(key), ttl, json.dumps(value, ensure_ascii=False, default=str))
    except Exception:
        import logging
        logging.getLogger("eval_dashboard.organ_core").debug("redis json set failed", exc_info=True)


def _followup_key(organ_id: Any, garden_id: Any = None) -> str:
    return f"stats:organ:followup:{organ_id}:{garden_id or 0}"


def _followup_field(organ_id: Any, garden_id: Any = None) -> str:
    return f"{organ_id}-{garden_id or 0}"


def _parse_date(raw: str | None, fallback: date) -> date:
    if not raw:
        return fallback
    try:
        return date.fromisoformat(str(raw).strip()[:10])
    except ValueError:
        return fallback


_SALESPERSON_NULL_FIELDS = ("followedDCount", "unfollowedDCount", "reboundRate7d")


def _compute_rebound_and_follow_stats(rows: list[dict], scoped: dict) -> list[dict]:
    """基于 Redis 跟进记录与 stats_organ_period_snapshot 计算负责人 D 级已跟进与 7 日回升率。"""
    for r in rows:
        for k in _SALESPERSON_NULL_FIELDS:
            r.setdefault(k, None)
    if not rows:
        return rows
    try:
        raw_hash = _redis().hgetall(_rk(FOLLOWUP_LATEST_HASH)) or {}
    except Exception:
        raw_hash = {}
    if not raw_hash:
        for r in rows:
            tier_d = int(r.get("tierD") or 0)
            r["followedDCount"] = 0
            r["unfollowedDCount"] = tier_d
        return rows

    followed_entries: dict[tuple[int, int], date] = {}
    for field, raw_val in raw_hash.items():
        try:
            f_str = field.decode() if isinstance(field, (bytes, bytearray)) else str(field)
            oid_s, gid_s = f_str.split("-", 1)
            v_obj = json.loads(raw_val) if raw_val else {}
            if isinstance(v_obj, str) and v_obj.strip()[:1] == "{":
                v_obj = json.loads(v_obj)
            ctime = str(v_obj.get("createTime") or "")[:10]
            fdate = _parse_date(ctime, date.today())
            followed_entries[(int(oid_s), int(gid_s))] = fdate
        except Exception:
            continue

    if not followed_entries:
        return rows

    followed_oids = sorted({oid for oid, _ in followed_entries.keys()})
    owner_map: dict[int, str] = {}
    for i in range(0, len(followed_oids), 500):
        batch = followed_oids[i : i + 500]
        ph = ",".join(["%s"] * len(batch))
        try:
            for r in db.query(
                f"SELECT organ_id, COALESCE(NULLIF(TRIM(salesperson), ''), '未分配') AS salesperson "
                f"FROM sys_organ WHERE del_flag = 0 AND organ_id IN ({ph})",
                tuple(batch),
                pool="ro",
            ):
                owner_map[int(r["organ_id"])] = str(r["salesperson"])
        except Exception:
            return rows

    today = date.today()
    evaluable = {
        k: fd for k, fd in followed_entries.items() if 7 <= (today - fd).days <= 60
    }
    snap_by_key: dict[tuple[int, int], list[tuple[date, int]]] = {}
    if evaluable:
        ev_oids = sorted({oid for oid, _ in evaluable.keys()})
        min_date = min(evaluable.values()) - timedelta(days=7)
        for i in range(0, len(ev_oids), 500):
            batch = ev_oids[i : i + 500]
            ph = ",".join(["%s"] * len(batch))
            try:
                for sr in db.query(
                    f"SELECT organ_id, garden_id, snapshot_date, health_score "
                    f"FROM stats_organ_period_snapshot "
                    f"WHERE period_key = '7D' AND snapshot_date >= %s AND organ_id IN ({ph}) "
                    f"ORDER BY snapshot_date ASC",
                    tuple([min_date.isoformat()] + batch),
                    pool="ro",
                ):
                    sd = _parse_date(str(sr.get("snapshot_date") or ""), today)
                    snap_by_key.setdefault(
                        (int(sr["organ_id"]), int(sr.get("garden_id") or 0)), []
                    ).append((sd, int(sr.get("health_score") or 0)))
            except Exception:
                snap_by_key = {}

    followed_by_owner: dict[str, set[int]] = {}
    latest_d_oids: set[int] = set()
    has_latest_snap = False
    for i in range(0, len(followed_oids), 500):
        batch = followed_oids[i : i + 500]
        ph = ",".join(["%s"] * len(batch))
        try:
            latest_rows = db.query(
                f"SELECT DISTINCT organ_id, health_tier FROM stats_organ_period_snapshot "
                f"WHERE period_key = '7D' AND snapshot_date = ("
                f"  SELECT MAX(snapshot_date) FROM stats_organ_period_snapshot WHERE period_key = '7D'"
                f") AND organ_id IN ({ph})",
                tuple(batch),
                pool="ro",
            )
            if latest_rows:
                has_latest_snap = True
                for lr in latest_rows:
                    if str(lr.get("health_tier") or "").upper() == "D":
                        latest_d_oids.add(int(lr["organ_id"]))
        except Exception:
            has_latest_snap = False
            break
    if has_latest_snap:
        for oid in followed_oids:
            if oid not in latest_d_oids:
                continue
            sp = owner_map.get(oid)
            if sp:
                followed_by_owner.setdefault(sp, set()).add(oid)

    rebound_eval: dict[str, list[int]] = {}
    for (oid, gid), fd in evaluable.items():
        sp = owner_map.get(oid)
        series = snap_by_key.get((oid, gid)) or snap_by_key.get((oid, 0)) or []
        if not sp or len(series) < 2:
            continue
        before = [score for d, score in series if d <= fd]
        after = [score for d, score in series if d >= fd + timedelta(days=7)]
        if not before or not after:
            continue
        bucket = rebound_eval.setdefault(sp, [0, 0])
        bucket[1] += 1
        if after[-1] > before[-1]:
            bucket[0] += 1

    for r in rows:
        sp = str(r.get("salesperson") or "未分配")
        tier_d = int(r.get("tierD") or 0)
        if has_latest_snap:
            f_cnt = min(tier_d, len(followed_by_owner.get(sp, set())))
            r["followedDCount"] = f_cnt
            r["unfollowedDCount"] = max(0, tier_d - f_cnt)
        else:
            r["followedDCount"] = None
            r["unfollowedDCount"] = None
        if sp in rebound_eval and rebound_eval[sp][1] > 0:
            rebounded, total_eval = rebound_eval[sp]
            r["reboundRate7d"] = round1(rebounded * 100.0 / total_eval)
        else:
            r["reboundRate7d"] = None
    return rows


def salesperson_summary(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    if not skip_scope_cache(scoped):
        ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
        key = "stats:organ:salesperson:v2:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
        return cached(
            key,
            lambda: _compute_rebound_and_follow_stats(q("selectSalespersonSummary", {"q": scoped}), scoped),
            ttl=compare_cache_ttl(scoped, 600),
        )
    return _compute_rebound_and_follow_stats(q("selectSalespersonSummary", {"q": scoped}), scoped)


def _read_followup_rows(key: str) -> list[dict]:
    """优先按 Redis List 读取跟进记录，兼容历史 JSON String 格式。"""
    r = _redis()
    rkey = _rk(key)
    try:
        if hasattr(r, "type") and r.type(rkey) == "string":
            legacy = _redis_json_get(key)
            return legacy if isinstance(legacy, list) else []
        if hasattr(r, "lrange"):
            raw_items = r.lrange(rkey, 0, FOLLOWUP_MAX_ROWS - 1) or []
            rows: list[dict] = []
            for item in raw_items:
                try:
                    parsed = json.loads(item)
                    if isinstance(parsed, dict):
                        rows.append(parsed)
                except Exception:
                    import logging
                    logging.getLogger("eval_dashboard.organ_core").debug("parse followup item skipped", exc_info=True)
            return rows
    except Exception:
        import logging
        logging.getLogger("eval_dashboard.organ_core").debug("read followup list fallback to legacy", exc_info=True)
    legacy = _redis_json_get(key)
    return legacy if isinstance(legacy, list) else []


def _attach_latest_follow_up(rows: list[dict]) -> None:
    if not rows:
        return
    # Java VO 默认字段为 null，序列化时仍输出三个键，保证响应契约一致
    for r in rows:
        r.setdefault("latestFollowUpStatus", None)
        r.setdefault("latestFollowUpTime", None)
        r.setdefault("latestFollowUpOperator", None)
    fields = [_followup_field(r.get("organId"), r.get("gardenId")) for r in rows if r.get("organId") is not None]
    if not fields:
        return
    try:
        raw_map = _redis().hmget(_rk(FOLLOWUP_LATEST_HASH), *fields)
    except Exception:
        raw_map = [None] * len(fields)
    latest_map = {}
    for f, raw in zip(fields, raw_map, strict=False):
        if raw:
            try:
                latest_map[f] = json.loads(raw)
            except Exception:
                import logging
                logging.getLogger("eval_dashboard.organ_core").debug("parse cached followup skipped", exc_info=True)
                continue
    missing = [r for r in rows if r.get("organId") is not None
               and _followup_field(r.get("organId"), r.get("gardenId")) not in latest_map]
    if missing:
        try:
            r_cli = _redis()
            to_cache = {}
            for row in missing:
                f_rows = _read_followup_rows(_followup_key(row.get("organId"), row.get("gardenId")))
                if f_rows:
                    field = _followup_field(row.get("organId"), row.get("gardenId"))
                    latest_map[field] = f_rows[0]
                    to_cache[field] = json.dumps(f_rows[0], ensure_ascii=False)
            if to_cache and hasattr(r_cli, "hset"):
                r_cli.hset(_rk(FOLLOWUP_LATEST_HASH), mapping=to_cache)
        except Exception:
            import logging
            logging.getLogger("eval_dashboard.organ_core").debug("backfill followup cache skipped", exc_info=True)
    for r in rows:
        if r.get("organId") is None:
            continue
        field = _followup_field(r.get("organId"), r.get("gardenId"))
        latest = latest_map.get(field)
        if latest:
            r["latestFollowUpStatus"] = latest.get("status")
            r["latestFollowUpTime"] = latest.get("createTime")
            r["latestFollowUpOperator"] = latest.get("operator")


def _hydrate_matrix_students(rows: list[dict]) -> None:
    """按当前页园所 ID 批量补全幼儿数与绑定家长幼儿数，避免全表扫描 sys_student。"""
    if not rows:
        return
    gids = sorted({int(r["gardenId"]) for r in rows if r.get("gardenId") is not None})
    if not gids:
        return
    sc_map: dict[int, int] = {}
    bc_map: dict[int, int] = {}
    for i in range(0, len(gids), 500):
        batch = gids[i : i + 500]
        ph = ",".join(["%s"] * len(batch))
        for r in db.query(
            f"SELECT garden_id, COUNT(DISTINCT student_id) AS c FROM sys_student "
            f"WHERE del_flag = 0 AND garden_id IN ({ph}) GROUP BY garden_id",
            tuple(batch), pool="ro",
        ):
            sc_map[int(r["garden_id"])] = int(r["c"] or 0)
        for r in db.query(
            f"SELECT ss.garden_id, COUNT(DISTINCT ssu.student_id) AS c "
            f"FROM sys_student ss INNER JOIN sys_student_user ssu ON ssu.student_id = ss.student_id "
            f"WHERE ss.del_flag = 0 AND ss.garden_id IN ({ph}) GROUP BY ss.garden_id",
            tuple(batch), pool="ro",
        ):
            bc_map[int(r["garden_id"])] = int(r["c"] or 0)
    for r in rows:
        gid = r.get("gardenId")
        if gid is not None:
            ig = int(gid)
            r["studentCount"] = sc_map.get(ig, 0)
            r["boundStudentCount"] = bc_map.get(ig, 0)


def _matrix_query(query: dict, user: dict | None, page_num: int, page_size: int,
                  skip_cache: bool = True) -> dict:
    scoped = apply_data_scope(query, user)
    if scoped.get("unfollowedOnly"):
        try:
            keys = list(_redis().hkeys(_rk(FOLLOWUP_LATEST_HASH)) or [])
        except Exception:
            keys = []
        if keys:
            scoped["excludeOrganGardenKeys"] = keys

    def _load() -> dict:
        count_stmt = None if scoped.get("healthTier") else "countOrganMatrixFast"
        res = paged_query("selectOrganMatrixPage", {"q": scoped}, page_num, page_size, count_statement=count_stmt)
        _hydrate_matrix_students(res["rows"])
        _attach_latest_follow_up(res["rows"])
        return res

    if not skip_cache and not skip_scope_cache(scoped) and not scoped.get("excludeOrganGardenKeys"):
        ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit", "pageNum", "pageSize"))
        key = "stats:organ:matrix:page:" + json.dumps([page_num, page_size, ck_q], sort_keys=True, ensure_ascii=False, default=str)
        return cached(key, _load, ttl=compare_cache_ttl(scoped, 300))
    return _load()


def organ_matrix(query: dict, user: dict | None) -> dict:
    num, size = page_params(query.get("pageQuery") or query)
    return _matrix_query(query, user, num, size, skip_cache=size > 200)


def organ_matrix_row(query: dict, user: dict | None) -> dict | None:
    scoped = apply_data_scope(query, user)
    if scoped.get("organId") is None and scoped.get("gardenId") is None:
        return None
    row = q1("selectOrganMatrixRow", {"q": scoped})
    if row:
        _attach_latest_follow_up([row])
    return row


def export_organ_matrix(query: dict, user: dict | None) -> list[dict]:
    return _matrix_query(query, user, 1, 5000, skip_cache=True)["rows"]


def funnel(query: dict, user: dict | None) -> dict | None:
    scoped = apply_data_scope(query, user)
    if not skip_scope_cache(scoped):
        ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
        key = "stats:organ:funnel:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
        return cached(key, lambda: q1("selectOrganFunnel", {"q": scoped}), ttl=compare_cache_ttl(scoped, 600))
    return q1("selectOrganFunnel", {"q": scoped})


def module_trend(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    if not skip_scope_cache(scoped):
        ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit",))
        key = "stats:organ:moduleTrend:" + json.dumps([date_format, ck_q], sort_keys=True, ensure_ascii=False, default=str)
        return cached(key, lambda: q("selectModuleTrend", {"q": scoped, "dateFormat": date_format}),
                      ttl=compare_cache_ttl(scoped, 600))
    return q("selectModuleTrend", {"q": scoped, "dateFormat": date_format})


def login_trend(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    if skip_scope_cache(scoped):
        return q("selectLoginTrend", {"q": scoped, "dateFormat": date_format})
    ck_q = scope_cache_dict(
        scoped,
        keep_dates=True,
        strip_keys=("timeUnit", "keyword", "pageNum", "pageSize", "sortBy"),
    )
    key = "stats:organ:loginTrend:" + json.dumps([date_format, ck_q], sort_keys=True, ensure_ascii=False, default=str)
    historical = scoped.get("endDate") and str(scoped["endDate"]) < today_str()
    return cached(key, lambda: q("selectLoginTrend", {"q": scoped, "dateFormat": date_format}),
                  ttl=1800 if historical else 180)


def teacher_daily_stats(query: dict, user: dict | None, masked: bool = False) -> dict:
    num, size = page_params(query.get("pageQuery") or query)
    scoped = apply_data_scope(query, user)
    def _load() -> dict:
        res = paged_query("selectTeacherDailyStatPage", {"q": scoped}, num, size,
                          count_statement="selectTeacherDailyStatCount")
        if masked:
            for r in res["rows"]:
                r["teacherName"] = mask_person_name(r.get("teacherName"))
        return res
    if skip_scope_cache(scoped):
        return _load()
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit", "pageNum", "pageSize"))
    key = "stats:teachers:page:" + json.dumps([num, size, masked, ck_q], sort_keys=True, ensure_ascii=False, default=str)
    return cached(key, _load, ttl=600)


def export_teacher_daily_stats(query: dict, user: dict | None) -> list[dict]:
    return teacher_daily_stats(query, user, False)["rows"]


def teacher_timeline(teacher_id: Any, stat_date: str | None, start_date: str | None,
                     end_date: str | None, query: dict, user: dict | None, masked: bool = False) -> list[dict]:
    if teacher_id is None:
        return []
    scoped = apply_data_scope({}, user)
    fallback = stat_date or today_str()
    start = start_date or fallback
    end = end_date or start
    rows = q("selectTeacherTimeline", {
        "teacherId": teacher_id, "startDate": start, "endDate": end,
        "organId": scoped.get("organId"), "gardenId": scoped.get("gardenId"),
    })
    if masked:
        import re
        for r in rows:
            detail = r.get("detail")
            if isinstance(detail, str) and "客户端 IP:" in detail:
                r["detail"] = re.sub(r"，?客户端 IP:.*$", "", detail)
    return rows


def health_delta(query: dict, user: dict | None) -> list[dict]:
    curr = apply_data_scope(query, user)
    today = date.today()
    end = _parse_date(curr.get("endDate"), today - timedelta(days=1))
    start = _parse_date(curr.get("startDate"), end - timedelta(days=29))
    days = max(1, (end - start).days + 1)
    prev_end = start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=days - 1)
    curr["startDate"], curr["endDate"] = start.isoformat(), end.isoformat()
    ck_q = scope_cache_dict(curr, keep_dates=True, strip_keys=("timeUnit",))
    key = "stats:organ:healthDelta:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)

    def _load() -> list[dict]:
        prev = dict(curr, startDate=prev_start.isoformat(), endDate=prev_end.isoformat())
        curr_rows, prev_rows = run_parallel([
            lambda: q("selectGardenHealthScores", {"q": curr}),
            lambda: q("selectGardenHealthScores", {"q": prev}),
        ])
        prev_map = {f"{r.get('organId')}-{r.get('gardenId') or 0}": r for r in prev_rows if r.get("organId") is not None}
        deltas = []
        for c in curr_rows:
            if c.get("organId") is None:
                continue
            p = prev_map.get(f"{c.get('organId')}-{c.get('gardenId') or 0}")
            cs = int(c.get("healthScore") or 0)
            ps = int((p or {}).get("healthScore") or 0)
            diff = cs - ps
            if abs(diff) < 10:
                continue
            deltas.append({
                "organId": c.get("organId"), "gardenId": c.get("gardenId"),
                "organName": c.get("organName"), "gardenName": c.get("gardenName"),
                "cityName": c.get("cityName"), "salesperson": c.get("salesperson"),
                "currentScore": cs, "prevScore": ps, "deltaScore": diff,
                "currentTier": c.get("healthTier"), "prevTier": (p or {}).get("healthTier") or "D",
                "trendType": "SLIDE" if diff < 0 else "ACTIVATE",
            })
        deltas.sort(key=lambda v: abs(v["deltaScore"]), reverse=True)
        return deltas[:60]

    return cached(key, _load, ttl=1800 if end < today else 600)


def organ_benchmark(query: dict, user: dict | None) -> dict:
    scoped = apply_data_scope(query, user)
    target = organ_matrix_row(scoped, user)
    vo = {
        "organId": int(scoped["organId"]) if scoped.get("organId") is not None else None,
        "gardenId": int(scoped["gardenId"]) if scoped.get("gardenId") is not None else None,
        "cityName": None, "cityAvgHealth": None, "cityAvgDeliverables": None,
        "citySampleSize": None, "scaleLabel": None, "scaleAvgHealth": None,
        "scaleAvgDeliverables": None, "scaleSampleSize": None,
    }
    if not target:
        return vo
    vo["cityName"] = target.get("cityName")
    teachers = int(target.get("teacherCount") or 0)
    if teachers < 10:
        min_t, max_t, label = 0, 9, "10人以下"
    elif teachers < 30:
        min_t, max_t, label = 10, 29, "10-29名教师"
    else:
        min_t, max_t, label = 30, 10**9, "30名以上教师"
    vo["scaleLabel"] = label
    from .organ_content import cockpit_insights
    all_query = dict(scoped)
    for k in ("organId", "gardenId", "organName", "gardenName", "cityName"):
        all_query.pop(k, None)
    insights = cockpit_insights(all_query, user)
    if insights and insights.get("cities") and target.get("cityName"):
        for c in insights["cities"]:
            if c.get("city") == target["cityName"]:
                total = int(c.get("total") or 0)
                vo["citySampleSize"] = total
                vo["cityAvgHealth"] = c.get("avgHealth")
                vo["cityAvgDeliverables"] = round1((float(c.get("totalDeliverables") or 0) * 10 / total) / 10) if total else 0.0
                break
    points = (insights or {}).get("scatterPoints") or []
    same_scale = [p for p in points if min_t <= int(p.get("teacherCount") or 0) <= max_t]
    vo["scaleSampleSize"] = len(same_scale)
    if same_scale:
        vo["scaleAvgHealth"] = round1(sum(float(p.get("healthScore") or 0) for p in same_scale) / len(same_scale))
        avg_d = sum(
            int(p.get("tysgRecordCount") or 0) + int(p.get("jncPageCount") or 0) + int(p.get("gcjlCount") or 0)
            for p in same_scale
        ) / len(same_scale)
        vo["scaleAvgDeliverables"] = round1(avg_d)
    return vo


def risk_digest(query: dict, user: dict | None) -> list[dict]:
    risky = dict(apply_data_scope(query, user), healthTier="D", sortBy="healthAsc")
    if not skip_scope_cache(risky):
        ck_q = scope_cache_dict(risky, keep_dates=True, strip_keys=("timeUnit",))
        key = "stats:organ:riskDigest:" + json.dumps(ck_q, sort_keys=True, ensure_ascii=False, default=str)
        return cached(key, lambda: _matrix_query(risky, user, 1, 20, skip_cache=True)["rows"],
                      ttl=compare_cache_ttl(risky, 600))
    return _matrix_query(risky, user, 1, 20, skip_cache=True)["rows"]


def get_follow_ups(organ_id: Any, garden_id: Any = None, masked: bool = False,
                   query: dict | None = None, user: dict | None = None) -> list[dict]:
    scoped = apply_data_scope({"organId": organ_id, "gardenId": garden_id}, user)
    eff_organ = scoped.get("organId") if scoped.get("organId") is not None else organ_id
    eff_garden = scoped.get("gardenId") if scoped.get("gardenId") is not None else garden_id
    eff_organ_int = parse_int_param(eff_organ, "organId")
    if eff_organ_int is not None and eff_organ_int <= 0:
        return []
    rows = _read_followup_rows(_followup_key(eff_organ, eff_garden))
    if masked:
        for r in rows:
            r["remark"] = ""
            r["operator"] = mask_person_name(r.get("operator"))
    return rows


def add_follow_up(dto: dict, user: dict | None) -> dict:
    from fastapi import HTTPException

    organ_id = parse_int_param(dto.get("organId"), "organId")
    if not organ_id or organ_id <= 0:
        raise HTTPException(status_code=400, detail="机构ID不能为空")
    scoped = apply_data_scope({}, user)
    if scoped.get("organId") is not None and str(scoped["organId"]) != str(organ_id):
        raise HTTPException(status_code=403, detail="无权登记该机构的跟进记录")
    raw_garden_id = dto.get("gardenId")
    garden_id = parse_int_param(raw_garden_id, "gardenId", default=0) if raw_garden_id is not None else 0
    if scoped.get("gardenId") is not None and raw_garden_id is not None \
            and str(scoped["gardenId"]) != str(garden_id):
        raise HTTPException(status_code=403, detail="无权登记该园所的跟进记录")
    raw_status = dto.get("status")
    status_str = "OTHER" if raw_status in (None, "") else str(raw_status).strip()
    if status_str not in FOLLOWUP_STATUS_WHITELIST:
        raise HTTPException(status_code=400, detail="不支持的跟进状态")
    raw_remark = dto.get("remark")
    if raw_remark is not None and not isinstance(raw_remark, str):
        raise HTTPException(status_code=400, detail="跟进备注必须是字符串")
    remark = (raw_remark or "").strip()
    if len(remark) > 1000:
        raise HTTPException(status_code=400, detail="跟进备注不能超过 1000 个字符")
    raw_tags = dto.get("reasonTags")
    reason_tags: list[str] | None = None
    if raw_tags is not None:
        if not isinstance(raw_tags, list) or len(raw_tags) > 10 or not all(isinstance(t, str) and t.strip() for t in raw_tags):
            raise HTTPException(status_code=400, detail="原因标签须为不超过 10 项的非空字符串数组")
        reason_tags = [t.strip()[:64] for t in raw_tags]
    raw_next_date = dto.get("nextVisitDate")
    next_visit_dt = parse_date_param(raw_next_date, "nextVisitDate") if raw_next_date not in (None, "") else None
    info = (user or {}).get("userInfo") or {}
    operator = (info.get("nickName") or str(info.get("userId") or "")).strip()
    if not operator:
        raise HTTPException(status_code=400, detail="当前账号缺少姓名信息，无法登记跟进人")
    vo = {
        "id": uuid.uuid4().hex,
        "organId": organ_id,
        "gardenId": garden_id,
        "status": status_str,
        "operator": operator,
        "remark": remark,
        "reasonTags": reason_tags,
        "nextVisitDate": next_visit_dt.isoformat() if next_visit_dt else None,
        "createTime": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    }
    key = _followup_key(organ_id, garden_id)
    r = _redis()
    rkey = _rk(key)
    payload = json.dumps(vo, ensure_ascii=False)
    try:
        if hasattr(r, "type") and r.type(rkey) == "string":
            legacy = _redis_json_get(key) or []
            r.delete(rkey)
            if isinstance(legacy, list) and legacy:
                r.rpush(rkey, *[json.dumps(item, ensure_ascii=False) for item in legacy[: FOLLOWUP_MAX_ROWS - 1]])
        if hasattr(r, "pipeline"):
            pipe = r.pipeline(transaction=False)
            pipe.lpush(rkey, payload)
            pipe.ltrim(rkey, 0, FOLLOWUP_MAX_ROWS - 1)
            pipe.expire(rkey, 365 * 86400)
            pipe.execute()
        else:
            r.lpush(rkey, payload)
            r.ltrim(rkey, 0, FOLLOWUP_MAX_ROWS - 1)
            r.expire(rkey, 365 * 86400)
    except Exception:
        import logging
        logging.getLogger("eval_dashboard.organ_core").debug("redis followup lpush failed", exc_info=True)
    try:
        r.hset(_rk(FOLLOWUP_LATEST_HASH), _followup_field(organ_id, garden_id), payload)
    except Exception:
        import logging
        logging.getLogger("eval_dashboard.organ_core").debug("redis json set failed", exc_info=True)
    return vo


def sync_history(masked: bool = False) -> list[dict]:
    rows = _redis_json_get(SYNC_HISTORY_KEY) or []
    if not isinstance(rows, list):
        return []
    for r in rows:
        r.setdefault("errorMessage", None)
        if masked and r.get("errorMessage"):
            r["errorMessage"] = "同步异常（登录后查看详情）"
    return rows


def record_sync_history(record: dict) -> None:
    rows = _redis_json_get(SYNC_HISTORY_KEY) or []
    rows.insert(0, record)
    _redis_json_set(SYNC_HISTORY_KEY, rows[:20], ttl=90 * 86400)


def get_risk_webhook_config() -> dict:
    raw = _redis_json_get(WEBHOOK_KEY) or {"enabled": False, "webhookUrl": ""}
    configured = bool((raw.get("webhookUrl") or "").strip())
    return {
        "enabled": bool(raw.get("enabled")),
        "webhookUrl": mask_webhook_url(raw.get("webhookUrl")),
        "configured": configured,
        "lastPushTime": raw.get("lastPushTime"),
        "lastPushStatus": raw.get("lastPushStatus"),
        "lastPushMsg": raw.get("lastPushMsg"),
    }


def save_risk_webhook_config(config: dict) -> dict:
    raw = _redis_json_get(WEBHOOK_KEY) or {"enabled": False, "webhookUrl": ""}
    raw["enabled"] = bool(config.get("enabled"))
    incoming_url = (config.get("webhookUrl") or "").strip()
    if incoming_url and "…" not in incoming_url:
        validate_webhook_url(incoming_url)
        raw["webhookUrl"] = incoming_url
    elif not incoming_url and not raw.get("webhookUrl"):
        raw["webhookUrl"] = ""
    _redis_json_set(WEBHOOK_KEY, raw, ttl=365 * 86400)
    return get_risk_webhook_config()


def push_risk_webhook_digest(query: dict, user: dict | None) -> dict:
    """高危预警播报：复用现有配置、白名单校验与防重定向推送到企业微信/钉钉/飞书机器人。"""
    from ..config import settings
    from .notifier import _is_webhook_ack_ok, _sign_dingtalk_url, build_markdown_payload

    raw = _redis_json_get(WEBHOOK_KEY) or {}
    url = (raw.get("webhookUrl") or "").strip()
    config = get_risk_webhook_config()
    if not url:
        return {**config, "lastPushMsg": "未配置 Webhook 地址"}
    validate_webhook_url(url)
    if not raw.get("enabled"):
        return {**config, "lastPushMsg": "自动推送未启用"}
    rows = risk_digest(query, user)
    title = f"高危预警园所 Top{len(rows)}"
    lines = []
    for i, r in enumerate(rows, 1):
        lines.append(f"{i}. {r.get('organName') or ''}-{r.get('gardenName') or ''} 健康分 {r.get('healthScore')} ({r.get('healthTier')})")
    text = "\n".join(lines)
    target_url = _sign_dingtalk_url(url, settings.digest_webhook_secret) if "dingtalk" in url.lower() else url
    payload = build_markdown_payload(url, title, text)
    ok = False
    try:
        import requests
        resp = requests.post(target_url, json=payload, timeout=10, allow_redirects=False)
        if 300 <= resp.status_code < 400:
            msg = f"推送失败（拒绝重定向 HTTP {resp.status_code}）"
        elif 200 <= resp.status_code < 300:
            if _is_webhook_ack_ok(resp):
                ok = True
                msg = "推送成功"
            else:
                try:
                    body = resp.json()
                    code = body.get("errcode", body.get("code", body.get("StatusCode"))) if isinstance(body, dict) else "invalid"
                    msg = f"推送失败（errcode={code}）"
                except Exception:
                    msg = "推送失败（响应非 JSON）"
        else:
            msg = f"推送失败（HTTP {resp.status_code}）"
    except Exception as exc:
        msg = f"推送失败：{type(exc).__name__}"
    status = "SUCCESS" if ok else "FAIL"
    config["lastPushTime"] = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    config["lastPushStatus"] = status
    config["lastPushMsg"] = msg
    raw.update({"lastPushTime": config["lastPushTime"], "lastPushStatus": status, "lastPushMsg": msg})
    _redis_json_set(WEBHOOK_KEY, raw, ttl=365 * 86400)
    return config


def sync_recent_days(days: int, user: dict | None) -> dict:
    """异步委托 Worker 回刷最近 N 天宽表；API 进程立即返回 PENDING。"""
    from fastapi import HTTPException

    safe_days = max(1, min(days, 90))
    info = (user or {}).get("userInfo") or {}
    operator = info.get("nickName") or info.get("userName") or "运营人员"
    db.execute(
        "UPDATE stats_job_state SET status='FAIL', "
        "message='worker interrupted / stale lock recovered', updated_at=NOW() "
        "WHERE job_name='manual_sync_request' AND status='RUNNING' "
        "AND updated_at < NOW() - INTERVAL 30 MINUTE",
        pool="rw",
    )
    existing = db.query_one(
        "SELECT status, message FROM stats_job_state WHERE job_name = 'manual_sync_request'",
        pool="rw",
    )
    if existing and existing.get("status") in ("PENDING", "RUNNING"):
        raise HTTPException(status_code=409, detail="已有回刷任务正在排队或执行中，请稍后再试")
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    payload = json.dumps({"days": safe_days, "operator": operator, "requested_at": now_str}, ensure_ascii=False)
    db.execute(
        "INSERT INTO stats_job_state (job_name, status, duration_ms, last_success_time, message, updated_at) "
        "VALUES ('manual_sync_request', 'PENDING', 0, NULL, %s, NOW()) "
        "ON DUPLICATE KEY UPDATE status='PENDING', message=VALUES(message), updated_at=NOW()",
        (payload,),
        pool="rw",
    )
    return {
        "syncTime": now_str,
        "days": safe_days,
        "durationMs": 0,
        "operator": operator,
        "status": "PENDING",
        "errorMessage": None,
    }
