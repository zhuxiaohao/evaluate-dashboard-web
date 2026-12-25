"""驾驶舱全盘诊断、城市聚合与标杆/高危排行。"""
from __future__ import annotations

import json
from collections import defaultdict

from ...auth import apply_data_scope
from ...repositories import q
from ..common import avg1, cached, compare_cache_ttl, round1, scope_cache_dict, skip_scope_cache

def _to_matrix_row(p: dict) -> dict:
    """与 OrganMatrixRowVO 字段集合严格一致（含 null 字段，避免响应契约差异）。"""
    return {
        "organId": p.get("organId"), "organName": p.get("organName"),
        "gardenId": p.get("gardenId"), "gardenName": p.get("gardenName"),
        "gardenNames": p.get("gardenName"), "provinceName": p.get("provinceName"),
        "cityName": p.get("cityName"), "areaName": p.get("areaName"),
        "createByName": None, "salesperson": p.get("salesperson"),
        "branchGardenQuantity": None, "teacherCount": int(p.get("teacherCount") or 0),
        "studentCount": None, "boundStudentCount": None,
        "healthScore": round(float(p.get("healthScore") or 0)),
        "healthTier": p.get("healthTier"),
        "activeTeachers": None, "aiUseCount": int(p.get("aiUseCount") or 0),
        "loginCount": int(p.get("loginCount") or 0),
        "zhjxCount": int(p.get("zhjxCount") or 0),
        "tysgRecordCount": int(p.get("tysgRecordCount") or 0),
        "tysgPhotoCount": int(p.get("tysgPhotoCount") or 0),
        "tysgVideoCount": int(p.get("tysgVideoCount") or 0),
        "jncPageCount": int(p.get("jncPageCount") or 0),
        "jncAiCount": None, "gcjlCount": int(p.get("gcjlCount") or 0),
        "latestFollowUpStatus": None, "latestFollowUpTime": None, "latestFollowUpOperator": None,
    }


def _java_string_hash(s: str) -> int:
    h = 0
    for ch in s:
        for unit in (ord(ch),):
            h = (31 * h + unit) & 0xFFFFFFFF
    return h if h < 0x80000000 else h - 0x100000000


def _java_hashmap_order(keys: list, hash_fn=None) -> list:
    """复刻 Java HashMap iteration order（默认容量 16、负载因子 0.75），保证稳定排序同分顺序一致。"""
    hfn = hash_fn or (lambda k: _java_string_hash(str(k)))
    cap = 16
    buckets: list[list] = [[] for _ in range(cap)]
    for idx, key in enumerate(keys):
        if idx + 1 > int(cap * 0.75):
            cap *= 2
            old = buckets
            buckets = [[] for _ in range(cap)]
            for b in old:
                for k in b:
                    h = hfn(k) & 0xFFFFFFFF
                    buckets[(h ^ (h >> 16)) & (cap - 1)].append(k)
        h = hfn(key) & 0xFFFFFFFF
        buckets[(h ^ (h >> 16)) & (cap - 1)].append(key)
    return [k for b in buckets for k in b]


def _aggregate_cockpit(points: list[dict]) -> dict:
    sample_count = len(points)
    active_organs = 0
    global_health_sum = active_health_sum = 0.0
    active_health_cnt = total_photo = total_video = 0
    healthy_cnt = risk_cnt = 0
    h = defaultdict(int)
    r = defaultdict(int)
    city_acc: dict[tuple[str, str], dict] = {}
    risk_list, bench_list = [], []
    for p in points:
        login, zhjx, tysg, jnc, gcjl, ai = (int(p.get(k) or 0) for k in
            ("loginCount", "zhjxCount", "tysgRecordCount", "jncPageCount", "gcjlCount", "aiUseCount"))
        prod = zhjx + tysg + jnc + gcjl
        photo, video = int(p.get("tysgPhotoCount") or 0), int(p.get("tysgVideoCount") or 0)
        score = float(p.get("healthScore") or 0.0)
        tier = p.get("healthTier")
        teachers = int(p.get("teacherCount") or 0)
        if prod > 0:
            active_organs += 1
        global_health_sum += score
        if prod > 0 or login > 0:
            active_health_sum += score
            active_health_cnt += 1
        total_photo += photo
        total_video += video
        is_healthy, is_risk = tier in ("A", "B"), tier in ("C", "D")
        if is_healthy:
            healthy_cnt += 1
            for k, v in (("login", login), ("zhjx", zhjx), ("tysg", tysg), ("jnc", jnc), ("gcjl", gcjl), ("ai", ai)):
                h[k] += v
        elif is_risk:
            risk_cnt += 1
            for k, v in (("login", login), ("zhjx", zhjx), ("tysg", tysg), ("jnc", jnc), ("gcjl", gcjl), ("ai", ai)):
                r[k] += v
        prov = (p.get("provinceName") or "").strip() or "其他"
        city = (p.get("cityName") or "").strip() or "未标注城市"
        acc = city_acc.setdefault((prov, city), {"province": prov, "city": city, "total": 0,
                                                 "healthyCount": 0, "riskCount": 0, "activeCount": 0,
                                                 "totalDeliverables": 0, "healthSum": 0.0})
        acc["total"] += 1
        acc["healthyCount"] += int(is_healthy)
        acc["riskCount"] += int(is_risk)
        acc["activeCount"] += int(prod > 0)
        acc["totalDeliverables"] += prod
        acc["healthSum"] += score
        if is_risk and teachers > 0:
            mod_types = sum(1 for v in (zhjx, tysg, jnc, gcjl) if v > 0)
            if login > 0 and prod == 0:
                priority = 120 + min(teachers, 50) + min(login, 30)
            elif teachers >= 10 and score < 30.0:
                priority = 90 + min(teachers, 40)
            elif login == 0 and prod == 0:
                priority = 60 + min(25, teachers)
            elif prod > 0 and mod_types <= 1:
                priority = 50 + min(teachers, 20)
            else:
                priority = 40 + min(teachers, 20)
            risk_list.append((priority, score, teachers, int(p.get("organId") or 0), p))
        if prod > 0:
            bench_list.append((score, prod, int(p.get("organId") or 0), p))
    cities = []
    java_key_map = {f"{p}|{c}": (p, c) for p, c in city_acc.keys()}
    for jkey in _java_hashmap_order(list(java_key_map.keys())):
        acc = city_acc[java_key_map[jkey]]
        cities.append({**{k: acc[k] for k in ("province", "city", "total", "healthyCount", "riskCount", "activeCount", "totalDeliverables")},
                       "avgHealth": round1(acc["healthSum"] / acc["total"]) if acc["total"] else 0.0})
    cities.sort(key=lambda c: (int(c["total"]), int(c["activeCount"])), reverse=True)
    risk_list.sort(key=lambda x: (x[0], x[1], x[2], x[3]), reverse=True)
    bench_list.sort(key=lambda x: (x[0], x[1], x[2]), reverse=True)
    return {
        "sampleCount": sample_count, "activeOrgans": active_organs,
        "globalHealthAvg": round1(global_health_sum / sample_count) if sample_count else 0.0,
        "activeHealthAvg": round1(active_health_sum / active_health_cnt) if active_health_cnt else 0.0,
        "totalTysgPhoto": total_photo, "totalTysgVideo": total_video,
        "healthySampleSize": healthy_cnt, "riskSampleSize": risk_cnt,
        "healthyLoginAvg": avg1(h["login"], healthy_cnt), "riskLoginAvg": avg1(r["login"], risk_cnt),
        "healthyZhjxAvg": avg1(h["zhjx"], healthy_cnt), "riskZhjxAvg": avg1(r["zhjx"], risk_cnt),
        "healthyTysgAvg": avg1(h["tysg"], healthy_cnt), "riskTysgAvg": avg1(r["tysg"], risk_cnt),
        "healthyJncAvg": avg1(h["jnc"], healthy_cnt), "riskJncAvg": avg1(r["jnc"], risk_cnt),
        "healthyGcjlAvg": avg1(h["gcjl"], healthy_cnt), "riskGcjlAvg": avg1(r["gcjl"], risk_cnt),
        "healthyAiAvg": avg1(h["ai"], healthy_cnt), "riskAiAvg": avg1(r["ai"], risk_cnt),
        "cities": cities,
        "riskOrgans": [_to_matrix_row(x[4]) for x in risk_list[:20]],
        "benchmarkOrgans": [_to_matrix_row(x[3]) for x in bench_list[:20]],
        "scatterPoints": points,
    }


def cockpit_insights_response_key(query: dict | None, user: dict | None,
                                  include_scatter: bool | None = None) -> tuple[str | None, int]:
    """生成 cockpitInsights 预序列化响应缓存键与 TTL；模糊文本筛选时返回 (None, 0)。"""
    scoped = apply_data_scope(query or {}, user)
    if skip_scope_cache(scoped):
        return None, 0
    flag = include_scatter if include_scatter is not None else scoped.get("includeScatter")
    slim_tag = "slim" if flag is False else "full"
    cache_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("includeScatter", "timeUnit"))
    key = f"resp:cockpitInsights:{slim_tag}:" + json.dumps(cache_q, sort_keys=True, ensure_ascii=False, default=str)
    return key, compare_cache_ttl(scoped, 600)


def cockpit_insights(query: dict | None, user: dict | None, include_scatter: bool | None = None) -> dict:
    scoped = apply_data_scope(query or {}, user)
    cache_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("includeScatter", "timeUnit"))
    key = "cockpit:insights:" + json.dumps(cache_q, sort_keys=True, ensure_ascii=False, default=str)
    def load():
        points = q("selectCockpitScatterPoints", {"q": scoped})
        return _aggregate_cockpit(points or [])
    result = cached(key, load, ttl=compare_cache_ttl(scoped, 600) if not skip_scope_cache(scoped) else 0)
    flag = include_scatter if include_scatter is not None else scoped.get("includeScatter")
    if flag is False:
        slim = {k: v for k, v in result.items() if k not in ("riskOrgans", "benchmarkOrgans", "scatterPoints")}
        slim["riskOrgans"], slim["benchmarkOrgans"], slim["scatterPoints"] = [], [], []
        return slim
    return result


def slim_cockpit_insights(src: dict | None, keep_top_lists: bool = False) -> dict | None:
    if src is None:
        return None
    scalar_keys = (
        "sampleCount", "activeOrgans", "globalHealthAvg", "activeHealthAvg",
        "totalTysgPhoto", "totalTysgVideo", "healthySampleSize", "riskSampleSize",
        "healthyLoginAvg", "riskLoginAvg", "healthyZhjxAvg", "riskZhjxAvg",
        "healthyTysgAvg", "riskTysgAvg", "healthyJncAvg", "riskJncAvg",
        "healthyGcjlAvg", "riskGcjlAvg", "healthyAiAvg", "riskAiAvg", "cities",
    )
    out = {k: src.get(k) for k in scalar_keys}
    out["riskOrgans"] = src.get("riskOrgans", []) if keep_top_lists else []
    out["benchmarkOrgans"] = src.get("benchmarkOrgans", []) if keep_top_lists else []
    out["scatterPoints"] = []
    return out
