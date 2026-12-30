"""独立 Worker：每日 02:00 滚动 T-7 刷新、每 30 分钟当日补刷、每日 DQ 对账。

Web 进程 RUN_SCHEDULER=0 时不加载调度；仅 dashboard-worker 容器执行本模块。
"""
from __future__ import annotations

import json
import logging
import threading
import time
import traceback
from datetime import date, datetime, timedelta
from collections.abc import Callable

from . import db
from .auth import get_redis, map_redis_key
from .cache import CACHE_VERSION_KEY, cache
from .repositories import mappers

logger = logging.getLogger("eval_dashboard.scheduler")
_refresh_lock = threading.Lock()

SYNC_STATEMENTS = (
    "syncLoginDailyStat",
    "syncZhjxDailyStat",
    "syncZhjxUsageDailyStat",
    "syncTysgDailyStat",
    "syncJncDailyStat",
    "syncGcjlDailyStat",
)


def _wide_table(name: str) -> str:
    return db.rewrite_wide_tables(name)


def _evict_cache() -> None:
    """回刷完成后递增 Redis 缓存版本号并清理本进程内缓存。"""
    cache.clear()
    try:
        r = get_redis()
        r.incr(map_redis_key(CACHE_VERSION_KEY))
    except Exception:
        logger.warning("bump stats cache version failed", exc_info=True)


def _send_alert_webhook(title: str, content: str) -> None:
    """可选运维告警 Webhook（企业微信/钉钉/飞书兼容），3s 超时失败仅记日志。"""
    from .config import settings

    url = (settings.alert_webhook_url or "").strip()
    if not url:
        return
    try:
        from .auth import validate_webhook_url

        validate_webhook_url(url)
        import requests

        text = f"【{title}】\n{content}"
        if "feishu" in url or "larksuite" in url:
            payload = {"msg_type": "text", "content": {"text": text}}
        else:
            payload = {"msgtype": "text", "text": {"content": text}}
        requests.post(url, json=payload, timeout=3)
    except Exception:
        traceback.print_exc()


def _sync_dynamic_daily_media(stat_date: str, app_code: int, stmt: str, cursor=None) -> None:
    try:
        rows = mappers.query(stmt, {"statDate": stat_date})
    except Exception:
        logger.warning("load dynamic daily media failed for date=%s app=%s", stat_date, app_code, exc_info=True)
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
            sql, bound = mappers.build(
                "batchUpdateDailyMediaCounts",
                {"statDate": stat_date, "appCode": app_code, "items": items[i : i + 200]},
            )
            sql = db.rewrite_wide_tables(sql)
            sql = db._escape_percent_for_pymysql(sql, bound)
            if cursor is not None:
                cursor.execute(sql, bound)
            else:
                db.execute(sql, bound, pool="rw")
        except Exception:
            import logging
            logging.getLogger("eval_dashboard.scheduler").warning("batch media count update failed", exc_info=True)


def refresh_daily_stats(stat_date: str | date, *, evict_cache: bool = True) -> None:
    """复刻 SysOrganModuleDailyStatServiceImpl.syncDailyStatForDate，使用单事务原子替换避免数据归零闪断。"""
    d = stat_date.isoformat() if isinstance(stat_date, date) else str(stat_date)[:10]
    wide = _wide_table("sys_organ_module_daily_stat")
    with db.transaction("rw") as conn:
        with conn.cursor() as cur:
            cur.execute(
                f"DELETE FROM {wide} WHERE stat_date = %s AND app_code IN (0,10005,10012,10003,10010)",
                (d,),
            )
            for sid in SYNC_STATEMENTS:
                sql, bound = mappers.build(sid, {"statDate": d})
                sql = db.rewrite_wide_tables(sql)
                sql = db._escape_percent_for_pymysql(sql, bound)
                cur.execute(sql, bound)
            _sync_dynamic_daily_media(d, 10003, "selectJncDailyEditData", cursor=cur)
            _sync_dynamic_daily_media(d, 10010, "selectGcjlDailyEditData", cursor=cur)
    try:
        mappers.execute("syncZhjxUsageHourlyStat", {"statDate": d}, pool="rw")
    except Exception:
        logger.warning("syncZhjxUsageHourlyStat failed for date=%s", d, exc_info=True)
    try:
        mappers.execute("syncParentEngagementDailyStat", {"statDate": d}, pool="rw")
    except Exception:
        logger.warning("syncParentEngagementDailyStat failed for date=%s", d, exc_info=True)
    try:
        from scripts.backfill_user_client_flags import sync_user_client_flags_for_date

        sync_user_client_flags_for_date(db, d, apply=True)
    except Exception:
        logger.warning("sync_user_client_flags_for_date failed for date=%s", d, exc_info=True)
    if evict_cache:
        _evict_cache()


def record_job_state(job_name: str, status: str, duration_ms: int, message: str = "") -> None:
    try:
        initial_success = datetime.now().strftime("%Y-%m-%d %H:%M:%S") if status == "SUCCESS" else None
        db.execute(
            "INSERT INTO stats_job_state (job_name, status, duration_ms, last_success_time, message, updated_at) "
            "VALUES (%s, %s, %s, %s, %s, NOW()) "
            "ON DUPLICATE KEY UPDATE status=VALUES(status), duration_ms=VALUES(duration_ms), "
            "last_success_time=IF(VALUES(status)='SUCCESS', NOW(), last_success_time), "
            "message=VALUES(message), updated_at=NOW()",
            (job_name, status, duration_ms, initial_success, message[:1000]),
            pool="rw",
        )
    except Exception:
        logger.warning("record_job_state failed for job=%s", job_name, exc_info=True)


def run_job(job_name: str, fn: Callable[[], None]) -> None:
    started = time.time()
    status, msg = "SUCCESS", ""
    try:
        fn()
    except Exception as exc:
        status, msg = "FAIL", f"{type(exc).__name__}: {exc}"
        traceback.print_exc()
        _send_alert_webhook("统计定时任务失败", f"任务: {job_name}\n错误: {msg}")
    finally:
        record_job_state(job_name, status, int((time.time() - started) * 1000), msg)


def _refresh_daily_new_tables(stat_date: date) -> list[str]:
    """仅刷新单日粒度的新宽表，收集子任务错误不静默吞掉。"""
    from scripts import init_and_backfill_stats as backfill

    errs: list[str] = []
    for name, fn in (
        ("hourly_active", lambda: backfill.backfill_hourly_active(db, stat_date, stat_date, apply=True, sleep_ms=0)),
        ("behavior_daily", lambda: backfill.backfill_behavior_daily(db, stat_date, stat_date, apply=True, sleep_ms=0)),
        ("teacher_module_daily", lambda: backfill.backfill_teacher_module_daily(db, stat_date, stat_date, apply=True, sleep_ms=0)),
        ("class_daily", lambda: backfill.backfill_class_daily(db, stat_date, stat_date, apply=True, sleep_ms=0)),
        ("content_daily", lambda: backfill.backfill_content_daily(db, stat_date, stat_date, apply=True, sleep_ms=0)),
        ("parent_engagement_daily", lambda: backfill.backfill_parent_engagement_daily(db, stat_date, stat_date, apply=True, sleep_ms=0)),
    ):
        try:
            fn()
        except Exception as exc:
            errs.append(f"{name}:{type(exc).__name__}:{exc}")
    return errs


def _refresh_period_new_tables(today: date, *, full: bool = False) -> list[str]:
    """周期级新宽表每次调度仅执行一次，消除重复重算。"""
    from scripts import init_and_backfill_stats as backfill

    errs: list[str] = []
    yesterday = today - timedelta(days=1)
    tasks = [
        ("month_active", lambda: backfill.backfill_month_active(db, (today - timedelta(days=32)) if full else today, today, apply=True, sleep_ms=0)),
        ("organ_period", lambda: backfill.backfill_organ_period(db, yesterday if full else today, apply=True, sleep_ms=0)),
    ]
    if full:
        tasks.extend([
            ("retention_35d", lambda: backfill.backfill_retention(db, today - timedelta(days=35), yesterday, apply=True, sleep_ms=20)),
            ("gcjl_monthly", lambda: backfill.backfill_gcjl_monthly(db, apply=True, sleep_ms=50)),
            ("module_semester", lambda: backfill.backfill_module_semester_snapshot(db, apply=True, sleep_ms=50)),
            ("student_semester", lambda: backfill.backfill_student_semester_stat(db, apply=True, sleep_ms=50)),
        ])
    else:
        for offset in (1, 7, 30):
            cd = today - timedelta(days=offset)
            tasks.append((f"retention_T-{offset}", lambda d=cd: backfill.backfill_retention(db, d, d, apply=True, sleep_ms=0)))
    for name, fn in tasks:
        try:
            fn()
        except Exception as exc:
            errs.append(f"{name}:{type(exc).__name__}:{exc}")
    return errs


def job_rolling_7_days() -> None:
    if not _refresh_lock.acquire(blocking=False):
        return
    try:
        today = date.today()
        errs: list[str] = []
        for i in range(7, -1, -1):
            d = today - timedelta(days=i)
            refresh_daily_stats(d, evict_cache=False)
            errs.extend(_refresh_daily_new_tables(d))
        _evict_cache()
        errs.extend(_refresh_period_new_tables(today, full=True))
        if errs:
            raise RuntimeError("; ".join(errs[:5]))
    finally:
        _refresh_lock.release()


def job_refresh_today() -> None:
    if not _refresh_lock.acquire(blocking=False):
        return
    try:
        today = date.today()
        refresh_daily_stats(today)
        errs = _refresh_daily_new_tables(today)
        errs.extend(_refresh_period_new_tables(today, full=False))
        if errs:
            raise RuntimeError("; ".join(errs[:5]))
    finally:
        _refresh_lock.release()


def _recover_stale_manual_sync_lock() -> None:
    """回收超过 30 分钟未更新的 RUNNING 超时滞留锁，避免 worker 崩溃后永久卡死手动同步。"""
    try:
        db.execute(
            "UPDATE stats_job_state SET status='FAIL', "
            "message='worker interrupted / stale lock recovered', updated_at=NOW() "
            "WHERE job_name='manual_sync_request' AND status='RUNNING' "
            "AND updated_at < NOW() - INTERVAL 30 MINUTE",
            pool="rw",
        )
    except Exception:
        logger.warning("recover stale manual sync lock failed", exc_info=True)


def job_poll_manual_sync() -> None:
    """轮询 API 写入的 manual_sync_request，由 Worker 接管执行。"""
    _recover_stale_manual_sync_lock()
    row = db.query_one(
        "SELECT status, message FROM stats_job_state WHERE job_name = 'manual_sync_request'",
        pool="rw",
    )
    if not row or row.get("status") != "PENDING":
        return
    if not _refresh_lock.acquire(blocking=False):
        return
    started = time.time()
    try:
        claimed = db.execute(
            "UPDATE stats_job_state SET status='RUNNING', updated_at=NOW() "
            "WHERE job_name='manual_sync_request' AND status='PENDING'",
            pool="rw",
        )
        if not claimed:
            return
        try:
            meta = json.loads(row.get("message") or "{}")
            safe_days = max(1, min(int(meta.get("days") or 7), 90))
            operator = meta.get("operator") or "运营人员"
            today = date.today()
            errs: list[str] = []
            for i in range(safe_days, -1, -1):
                d = today - timedelta(days=i)
                try:
                    refresh_daily_stats(d, evict_cache=False)
                    errs.extend(_refresh_daily_new_tables(d))
                except Exception as exc:
                    errs.append(f"{d}:{type(exc).__name__}:{exc}")
            _evict_cache()
            errs.extend(_refresh_period_new_tables(today, full=False))
            status = "SUCCESS" if not errs else "PARTIAL_FAIL"
            msg = "; ".join(errs[:5]) if errs else ""
            from .services.organ_core import record_sync_history
            record_sync_history({
                "syncTime": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                "days": safe_days,
                "durationMs": int((time.time() - started) * 1000),
                "operator": operator,
                "status": status,
                "errorMessage": msg or None,
            })
            record_job_state("manual_sync_request", status, int((time.time() - started) * 1000), msg)
        except Exception as exc:
            logger.exception("manual sync request failed")
            record_job_state(
                "manual_sync_request",
                "FAIL",
                int((time.time() - started) * 1000),
                f"{type(exc).__name__}: {exc}",
            )
    finally:
        _refresh_lock.release()


def job_dq_check() -> None:
    from .dq import run_checks
    run_checks(date.today() - timedelta(days=1))


def job_daily_risk_digest() -> None:
    """每日定时推送 D 级风险预警 Markdown 卡片。"""
    from .services.digest_builder import build_daily_risk_markdown
    from .services.notifier import send_markdown_digest

    stat_date = date.today() - timedelta(days=1)
    title, body = build_daily_risk_markdown(stat_date)
    send_markdown_digest(title, body, dedup_key=f"daily_risk:{stat_date.isoformat()}")


def job_weekly_executive_digest() -> None:
    """每周定时推送高管周报 Markdown 卡片。"""
    from .services.digest_builder import build_weekly_executive_markdown
    from .services.notifier import send_markdown_digest

    end_date = date.today() - timedelta(days=1)
    title, body = build_weekly_executive_markdown(end_date)
    send_markdown_digest(title, body, dedup_key=f"weekly_executive:{end_date.isoformat()}")


def _parse_hhmm(raw: str, fallback: tuple[int, int]) -> tuple[int, int]:
    """解析 HH:MM 时间配置，非法格式回退默认值。"""
    try:
        parts = (raw or "").strip().split(":")
        h, m = int(parts[0]), int(parts[1])
        if 0 <= h <= 23 and 0 <= m <= 59:
            return h, m
    except (ValueError, IndexError):
        pass
    return fallback


def start_scheduler() -> None:
    from apscheduler.schedulers.background import BackgroundScheduler
    from .config import settings

    opts = {"max_instances": 1, "coalesce": True, "misfire_grace_time": 300}
    scheduler = BackgroundScheduler(timezone="Asia/Shanghai")
    scheduler.add_job(lambda: run_job("rolling_7_days", job_rolling_7_days), "cron", hour=2, minute=0, id="rolling_7_days", **opts)
    scheduler.add_job(lambda: run_job("refresh_today", job_refresh_today), "interval", minutes=30, id="refresh_today", **opts)
    scheduler.add_job(lambda: run_job("dq_check", job_dq_check), "cron", hour=2, minute=45, id="dq_check", **opts)
    scheduler.add_job(job_poll_manual_sync, "interval", seconds=5, id="manual_sync_poll", max_instances=1, coalesce=True)
    if settings.digest_enabled:
        rh, rm = _parse_hhmm(settings.daily_risk_push_time, (9, 0))
        wh, wm = _parse_hhmm(settings.weekly_digest_time, (9, 30))
        scheduler.add_job(
            lambda: run_job("daily_risk_digest", job_daily_risk_digest),
            "cron", hour=rh, minute=rm, id="daily_risk_digest", **opts,
        )
        scheduler.add_job(
            lambda: run_job("weekly_executive_digest", job_weekly_executive_digest),
            "cron", day_of_week=settings.weekly_digest_day_of_week, hour=wh, minute=wm,
            id="weekly_executive_digest", **opts,
        )
    scheduler.start()
