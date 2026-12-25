"""富文本/JSON 媒体计数解析与班级模块统计合并。"""
from __future__ import annotations

import json
import re

from ...auth import apply_data_scope
from ...repositories import q
from ..common import cached, resolve_date_format, scope_cache_dict

_PHOTO_RE = re.compile(r"https?://[^\s\"'<>]+\.(?:jpg|jpeg|png|gif|webp|bmp)(?:\?[^\s\"'<>]*)?", re.I)
_VIDEO_RE = re.compile(r"https?://[^\s\"'<>]+\.(?:mp4|mov|avi|wmv|flv|mkv|webm|m4v|3gp)(?:\?[^\s\"'<>]*)?", re.I)


def _count_media_from_edit_data(edit_data: str | None) -> tuple[int, int]:
    if not edit_data:
        return 0, 0
    return len(_PHOTO_RE.findall(edit_data)), len(_VIDEO_RE.findall(edit_data))


def _merge_dynamic_media_counts(stats_rows: list[dict], edit_rows: list[dict]) -> None:
    """对齐 Java mergeDynamicMediaCounts：按 classId|statPeriod 汇总 edit_data 媒体数并覆盖。"""
    if not stats_rows or not edit_rows:
        return
    counter: dict[str, list[int]] = {}
    for r in edit_rows:
        if r.get("classId") is None or r.get("statPeriod") is None:
            continue
        key = f"{r['classId']}|{r['statPeriod']}"
        p, v = _count_media_from_edit_data(r.get("editData"))
        acc = counter.setdefault(key, [0, 0])
        acc[0] += p
        acc[1] += v
    for row in stats_rows:
        if row.get("classId") is None or row.get("statPeriod") is None:
            continue
        acc = counter.get(f"{row['classId']}|{row['statPeriod']}")
        if acc is not None:
            row["photoCount"] = acc[0]
            row["videoCount"] = acc[1]


def tysg_stats(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit", "pageNum", "pageSize"))
    key = "tysgStats:" + json.dumps([date_format, ck_q], sort_keys=True, ensure_ascii=False, default=str)
    return cached(key, lambda: q("selectTysgClassStats", {"q": scoped, "dateFormat": date_format}), ttl=1800)


def jnc_stats(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit", "pageNum", "pageSize"))
    key = "jncStats:" + json.dumps([date_format, ck_q], sort_keys=True, ensure_ascii=False, default=str)
    def _load():
        rows = q("selectJncClassStats", {"q": scoped, "dateFormat": date_format})
        _merge_dynamic_media_counts(rows, q("selectJncEditDataRows", {"q": scoped, "dateFormat": date_format}))
        return rows
    return cached(key, _load, ttl=1800)


def gcjl_stats(query: dict, user: dict | None) -> list[dict]:
    scoped = apply_data_scope(query, user)
    date_format = resolve_date_format(scoped.get("timeUnit"))
    ck_q = scope_cache_dict(scoped, keep_dates=True, strip_keys=("timeUnit", "pageNum", "pageSize"))
    key = "gcjlStats:" + json.dumps([date_format, ck_q], sort_keys=True, ensure_ascii=False, default=str)
    def _load():
        rows = q("selectGcjlClassStats", {"q": scoped, "dateFormat": date_format})
        _merge_dynamic_media_counts(rows, q("selectGcjlEditDataRows", {"q": scoped, "dateFormat": date_format}))
        return rows
    return cached(key, _load, ttl=1800)


