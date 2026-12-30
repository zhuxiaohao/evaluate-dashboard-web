#!/usr/bin/env python3
"""从 sys_user_behavior_log 回刷日活宽表的 pc_active / mp_active 分端标记。

兼容 MySQL 5.6（无 JSON_VALID/JSON_EXTRACT 函数）且适配实库表结构：
- sys_user_behavior_log 无 session_id 列，sessionId 位于 extra_json 内；
- 使用索引列 behavior_date = %s 筛选候选行，再流式拉取并在 Python 侧精确解析 JSON；
- 写入使用 GREATEST 合并，重跑幂等，不会因单次补刷误清已有标记。
"""
from __future__ import annotations

import argparse
import json
import logging
import sys
from datetime import date, timedelta
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

logger = logging.getLogger("eval_dashboard.client_flags")

BATCH_SIZE = 500
FETCH_BATCH_SIZE = 2000


def classify_behavior_client(app_code: Any, extra_json: Any) -> tuple[int, int, bool]:
    """根据 app_code 与 extra_json 解析行为所属端，返回 (pc_active, mp_active, bad_json)。"""
    try:
        code = int(app_code) if app_code is not None else 0
    except (TypeError, ValueError):
        code = 0

    mp = 1 if code == 20001 else 0
    pc = 0
    bad_json = False

    if isinstance(extra_json, str):
        raw = extra_json.strip()
    elif isinstance(extra_json, (bytes, bytearray)):
        raw = extra_json.decode("utf-8", "ignore").strip()
    else:
        raw = ""

    if raw:
        try:
            payload = json.loads(raw)
        except (ValueError, TypeError):
            bad_json = True
            payload = None
        if isinstance(payload, dict):
            ct = str(payload.get("clientType") or "").strip().upper()
            sid = str(payload.get("sessionId") or payload.get("session_id") or "").strip().lower()
            if ct == "MINIAPP" or sid.startswith("vs_mp_"):
                mp = 1
            elif ct == "PC" or (sid.startswith("vs_") and not sid.startswith("vs_mp_")):
                pc = 1

    return pc, mp, bad_json


def _aggregate_user_flags(db_mod: Any, d: str) -> tuple[dict[int, tuple[int, int]], int]:
    """按 behavior_date 走索引流式读取候选行为并聚合每人当天的 (pc, mp) 标记。"""
    sql = (
        "SELECT user_id, app_code, extra_json "
        "FROM sys_user_behavior_log "
        "WHERE behavior_date = %s "
        "  AND user_id IS NOT NULL "
        "  AND (app_code = 20001 OR extra_json LIKE %s OR extra_json LIKE %s)"
    )
    params = (d, "%clientType%", "%vs\\_%")
    flags: dict[int, tuple[int, int]] = {}
    bad_json_count = 0

    with db_mod.connection("ro") as conn:
        with conn.cursor() as cur:
            cur.execute(sql, params)
            while True:
                rows = cur.fetchmany(FETCH_BATCH_SIZE)
                if not rows:
                    break
                for row in rows:
                    if isinstance(row, dict):
                        uid_raw = row.get("user_id")
                        app_code = row.get("app_code")
                        extra = row.get("extra_json")
                    else:
                        uid_raw, app_code, extra = row[0], row[1], row[2]
                    if uid_raw is None:
                        continue
                    try:
                        uid = int(uid_raw)
                    except (TypeError, ValueError):
                        continue
                    pc, mp, bad = classify_behavior_client(app_code, extra)
                    if bad:
                        bad_json_count += 1
                    if pc or mp:
                        prev_pc, prev_mp = flags.get(uid, (0, 0))
                        flags[uid] = (prev_pc | pc, prev_mp | mp)
    return flags, bad_json_count


def _is_unknown_column_error(exc: Exception) -> bool:
    code = exc.args[0] if exc.args else None
    return code == 1054 or "Unknown column" in str(exc)


def sync_user_client_flags_for_date(
    db_mod: Any,
    stat_date: str | date,
    *,
    apply: bool = True,
) -> dict[str, Any]:
    """回刷单日 pc_active / mp_active；目标表尚未加列时告警跳过，不阻断主流程。"""
    d = stat_date.isoformat() if isinstance(stat_date, date) else str(stat_date)[:10]
    flags, bad_json = _aggregate_user_flags(db_mod, d)
    pc_only = sum(1 for pc, mp in flags.values() if pc == 1 and mp == 0)
    mp_only = sum(1 for pc, mp in flags.values() if pc == 0 and mp == 1)
    dual = sum(1 for pc, mp in flags.values() if pc == 1 and mp == 1)
    result: dict[str, Any] = {
        "stat_date": d,
        "users": len(flags),
        "pc_only": pc_only,
        "mp_only": mp_only,
        "dual": dual,
        "bad_json": bad_json,
        "updated_rows": 0,
        "applied": apply,
        "skipped": False,
    }
    if not apply or not flags:
        return result

    target_tbl = db_mod.rewrite_wide_tables("sys_user_daily_active")
    update_sql = (
        f"UPDATE `{target_tbl}` "
        "SET pc_active = GREATEST(COALESCE(pc_active, 0), %s), "
        "    mp_active = GREATEST(COALESCE(mp_active, 0), %s) "
        "WHERE active_date = %s AND user_id = %s"
    )
    items = [(pc, mp, d, uid) for uid, (pc, mp) in sorted(flags.items())]
    updated = 0
    try:
        for i in range(0, len(items), BATCH_SIZE):
            updated += int(db_mod.executemany(update_sql, items[i : i + BATCH_SIZE], pool="rw") or 0)
    except Exception as exc:
        if _is_unknown_column_error(exc):
            logger.warning("skip sync_user_client_flags_for_date(%s): pc_active/mp_active missing on %s", d, target_tbl)
            result["skipped"] = True
            return result
        raise
    result["updated_rows"] = updated
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="回刷日活宽表 pc_active / mp_active 分端标记")
    parser.add_argument("--start", required=True, help="起始日期 YYYY-MM-DD")
    parser.add_argument("--end", required=True, help="结束日期 YYYY-MM-DD")
    parser.add_argument("--apply", action="store_true", help="真正写入数据库（默认仅 dry-run 打印统计）")
    args = parser.parse_args()

    from app import db

    start_d = date.fromisoformat(args.start[:10])
    end_d = date.fromisoformat(args.end[:10])
    if start_d > end_d:
        start_d, end_d = end_d, start_d

    cur = start_d
    totals = {"users": 0, "pc_only": 0, "mp_only": 0, "dual": 0, "bad_json": 0, "updated_rows": 0}
    while cur <= end_d:
        stat = sync_user_client_flags_for_date(db, cur, apply=args.apply)
        print(
            f"[{stat['stat_date']}] mode={'APPLY' if args.apply else 'DRY-RUN'} "
            f"users={stat['users']} pc_only={stat['pc_only']} mp_only={stat['mp_only']} "
            f"dual={stat['dual']} bad_json={stat['bad_json']} updated={stat['updated_rows']} "
            f"skipped={stat['skipped']}"
        )
        for k in totals:
            totals[k] += int(stat[k])
        cur += timedelta(days=1)
    print(f"[TOTAL] {totals}")


if __name__ == "__main__":
    main()
