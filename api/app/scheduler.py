# -*- coding: utf-8 -*-
"""独立 Worker：每日 02:00 滚动 T-7 刷新、每 30 分钟当日补刷、每日 DQ 对账。

Web 进程 RUN_SCHEDULER=0 时不加载调度；仅 dashboard-worker 容器执行本模块。
"""
from __future__ import annotations

import time
import traceback
from datetime import date, datetime, timedelta
from typing import Callable

from . import db
from .auth import get_redis
from .repositories import mappers

SYNC_STATEMENTS = (
    "syncLoginDailyStat",
    "syncZhjxDailyStat",
    "syncZhjxUsageDailyStat",
    "syncTysgDailyStat",
    "syncJncDailyStat",
    "syncGcjlDailyStat",
)

CACHE_PREFIXES = (
    "stats:cockpit:insights:*", "stats:organ:healthDelta:*", "stats:organ:periodCompare:*",
    "stats:organ:organCompareList:*", "stats:parent:engagement:*", "stats:organ:funnel:*",
    "stats:organ:salesperson:*", "stats:organ:moduleTrend:*", "stats:organ:riskDigest:*",
    "stats:jnc:styleUsage:*", "stats:module:coverage:*", "stats:organ:matrix:*",
    "stats:organ:zhjx*", "stats:zhjx:*", "stats:activity:loginTrend:*",
    "stats:parent:trend:*", "stats:covered:gardens:*",
)


def _wide_table(name: str) -> str:
    return db.rewrite_wide_tables(name)


def _evict_cache() -> None:
    try:
        r = get_redis()
        for pat in CACHE_PREFIXES:
            keys = list(r.scan_iter(match=pat, count=200))
            if keys:
                r.delete(*keys)
    except Exception:
        pass


def _sync_dynamic_daily_media(stat_date: str, app_code: int, stmt: str) -> None:
    try:
        rows = mappers.query(stmt, {"statDate": stat_date})
    except Exception:
        return
    if not rows:
        return
    from .services.organ_content import _count_media_from_edit_data

    counter: dict[tuple, list[int]] = {}
    for row in rows:
        oid, gid = row.get("organId"), row.get("gardenId")
        if oid is None or gid is None:
            continue
        p, v = _count_media_from_edit_data(row.get("editData"))
        acc = counter.setdefault((int(oid), int(gid)), [0, 0])
        acc[0] += p
        acc[1] += v
    items = [{"organId": oid, "gardenId": gid, "photoCount": acc[0], "videoCount": acc[1]}
             for (oid, gid), acc in counter.items()]
    for i in range(0, len(items), 200):
        try:
            mappers.execute("batchUpdateDailyMediaCounts",
                            {"statDate": stat_date, "appCode": app_code, "items": items[i : i + 200]},
                            pool="rw")
        except Exception:
            # 若当日该 (organ,garden,app) 尚无宽表行，逐条更新会失效，忽略即可
            pass


def refresh_daily_stats(stat_date: str | date) -> None:
    """复刻 SysOrganModuleDailyStatServiceImpl.syncDailyStatForDate，写入 RW_DB。"""
    d = stat_date.isoformat() if isinstance(stat_date, date) else str(stat_date)[:10]
    # 先清理当日旧宽表行，避免 UNIQUE KEY 冲突；分批小事务
    db.execute(
        f"DELETE FROM {_wide_table('sys_organ_module_daily_stat')} WHERE stat_date = %s AND app_code IN (0,10005,10012,10003,10010)",
        (d,),
        pool="rw",
    )
    for sid in SYNC_STATEMENTS:
        mappers.execute(sid, {"statDate": d}, pool="rw")
    try:
        mappers.execute("syncZhjxUsageHourlyStat", {"statDate": d}, pool="rw")
    except Exception:
        pass
    _sync_dynamic_daily_media(d, 10003, "selectJncDailyEditData")
    _sync_dynamic_daily_media(d, 10010, "selectGcjlDailyEditData")
    try:
        mappers.execute("syncParentEngagementDailyStat", {"statDate": d}, pool="rw")
    except Exception:
        # 表不存在或未建时降级实时 SQL
        pass
    _evict_cache()


def record_job_state(job_name: str, status: str, duration_ms: int, message: str = "") -> None:
    try:
        db.execute(
            "INSERT INTO stats_job_state (job_name, status, duration_ms, last_success_time, message, updated_at) "
            "VALUES (%s, %s, %s, %s, %s, NOW()) "
            "ON DUPLICATE KEY UPDATE status=VALUES(status), duration_ms=VALUES(duration_ms), "
            "last_success_time=IF(VALUES(status)='SUCCESS', NOW(), last_success_time), "
            "message=VALUES(message), updated_at=NOW()",
            (job_name, status, duration_ms, datetime.now().strftime("%Y-%m-%d %H:%M:%S"), message[:1000]),
            pool="rw",
        )
    except Exception:
        pass


def run_job(job_name: str, fn: Callable[[], None]) -> None:
    started = time.time()
    status, msg = "SUCCESS", ""
    try:
        fn()
    except Exception as exc:
        status, msg = "FAIL", f"{type(exc).__name__}: {exc}"
        traceback.print_exc()
    finally:
        record_job_state(job_name, status, int((time.time() - started) * 1000), msg)


def _refresh_new_stats_tables(stat_date: date) -> None:
    """增量刷新新建规范 stats_* 宽表（全部幂等写入，异常仅记录不阻塞主流程）。"""
    try:
        from scripts import init_and_backfill_stats as backfill

        backfill.backfill_month_active(db, stat_date, stat_date, apply=True, sleep_ms=0)
        backfill.backfill_retention(db, stat_date, stat_date, apply=True, sleep_ms=0)
        backfill.backfill_organ_period(db, stat_date, apply=True, sleep_ms=0)
        backfill.backfill_hourly_active(db, stat_date, stat_date, apply=True, sleep_ms=0)
        backfill.backfill_behavior_daily(db, stat_date, stat_date, apply=True, sleep_ms=0)
        backfill.backfill_teacher_module_daily(db, stat_date, stat_date, apply=True, sleep_ms=0)
        backfill.backfill_class_daily(db, stat_date, stat_date, apply=True, sleep_ms=0)
        backfill.backfill_content_daily(db, stat_date, stat_date, apply=True, sleep_ms=0)
        backfill.backfill_parent_engagement_daily(db, stat_date, stat_date, apply=True, sleep_ms=0)
    except Exception:
        traceback.print_exc()


def job_rolling_7_days() -> None:
    today = date.today()
    for i in range(7, -1, -1):
        d = today - timedelta(days=i)
        refresh_daily_stats(d)
        _refresh_new_stats_tables(d)
    try:
        from scripts import init_and_backfill_stats as backfill

        backfill.backfill_gcjl_monthly(db, apply=True, sleep_ms=50)
        backfill.backfill_module_semester_snapshot(db, apply=True, sleep_ms=50)
        backfill.backfill_student_semester_stat(db, apply=True, sleep_ms=50)
    except Exception:
        traceback.print_exc()


def job_refresh_today() -> None:
    today = date.today()
    refresh_daily_stats(today)
    _refresh_new_stats_tables(today)


def job_dq_check() -> None:
    from .dq import run_checks
    run_checks(date.today() - timedelta(days=1))


def start_scheduler() -> None:
    from apscheduler.schedulers.background import BackgroundScheduler

    scheduler = BackgroundScheduler(timezone="Asia/Shanghai")
    scheduler.add_job(lambda: run_job("rolling_7_days", job_rolling_7_days), "cron", hour=2, minute=0, id="rolling_7_days")
    scheduler.add_job(lambda: run_job("refresh_today", job_refresh_today), "interval", minutes=30, id="refresh_today")
    scheduler.add_job(lambda: run_job("dq_check", job_dq_check), "cron", hour=2, minute=45, id="dq_check")
    scheduler.start()
