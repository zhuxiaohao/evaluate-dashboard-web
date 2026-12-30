"""每日宽表 vs 原始明细自动对账（DQ），结果写 stats_dq_log。"""
from __future__ import annotations

from datetime import date, datetime, timedelta
from typing import Any

from . import db


def _q(sql: str, args: Any = None) -> list[dict]:
    return db.query(sql, args, pool="ro")


def _scalar(sql: str, args: Any = None) -> int:
    row = db.query_one(sql, args, pool="ro")
    return int(next(iter(row.values())) or 0) if row else 0


def run_checks(day: date | str | None = None) -> dict:
    d = day or (date.today() - timedelta(days=1))
    if isinstance(d, str):
        d = date.fromisoformat(d[:10])
    ds = d.isoformat()
    nxt = (d + timedelta(days=1)).isoformat()
    wide = db.rewrite_wide_tables("sys_organ_module_daily_stat")
    checks = []

    # 1) 登录次数守恒：app_code=0 的 login_count 之和 vs sys_logininfor 当日成功登录数（半开区间走索引）
    wide_login = _scalar(f"SELECT COALESCE(SUM(login_count),0) FROM {wide} WHERE stat_date=%s AND app_code=0", (ds,))
    live_login = _scalar("SELECT COUNT(*) FROM sys_logininfor WHERE login_time>=%s AND login_time<%s AND status=0", (ds, nxt))
    checks.append(("登录次数-宽表vs日志", wide_login, live_login))

    # 2) 登录活跃教师数守恒：app_code=0 的 active_teachers 之和 vs 当日活跃用户表教师数
    wide_teachers = _scalar(f"SELECT COALESCE(SUM(active_teachers),0) FROM {wide} WHERE stat_date=%s AND app_code=0", (ds,))
    live_teachers = _scalar(
        "SELECT COUNT(DISTINCT user_id) FROM sys_user_daily_active WHERE active_date=%s AND role_type='TEACHER'", (ds,))
    checks.append(("登录教师数-宽表vs日活", wide_teachers, live_teachers))

    # 3) 童影拾光记录数守恒：app_code=10012 的 record_count vs tysg_record 当日新建数
    wide_tysg = _scalar(f"SELECT COALESCE(SUM(record_count),0) FROM {wide} WHERE stat_date=%s AND app_code=10012", (ds,))
    live_tysg = _scalar("SELECT COUNT(*) FROM tysg_record WHERE create_time>=%s AND create_time<%s AND del_flag=0", (ds, nxt))
    checks.append(("童影拾光记录数-宽表vs业务表", wide_tysg, live_tysg))

    # 4) 观察记录条数守恒：app_code=10010 的 record_count vs gcjl_record_detail 当日新建数
    wide_gcjl = _scalar(f"SELECT COALESCE(SUM(record_count),0) FROM {wide} WHERE stat_date=%s AND app_code=10010", (ds,))
    live_gcjl = _scalar("SELECT COUNT(*) FROM gcjl_record_detail WHERE create_time>=%s AND create_time<%s AND del_flag=0", (ds, nxt))
    checks.append(("观察记录条数-宽表vs明细", wide_gcjl, live_gcjl))

    # 5) 宽表主键唯一性：stat_date + organ_id + garden_id + app_code 无重复
    dup = _scalar(f"SELECT COUNT(*) FROM (SELECT 1 FROM {wide} WHERE stat_date=%s "
                  "GROUP BY organ_id,garden_id,app_code HAVING COUNT(*)>1) __d", (ds,))
    checks.append(("宽表主键唯一性-重复组数", dup, 0))

    # 6) 分端覆盖率：已识别 PC/小程序用户数 vs 当日总活跃用户数（>=80% 视为通过）
    coverage_item = None
    try:
        active_tbl = db.rewrite_wide_tables("sys_user_daily_active")
        cov_row = db.query_one(
            f"SELECT COUNT(DISTINCT user_id) AS total_u, "
            f"COUNT(DISTINCT CASE WHEN pc_active=1 OR mp_active=1 THEN user_id END) AS tagged_u "
            f"FROM {active_tbl} WHERE active_date=%s",
            (ds,),
            pool="ro",
        ) or {}
        total_u = int(cov_row.get("total_u") or 0)
        tagged_u = int(cov_row.get("tagged_u") or 0)
        coverage_item = ("user_client_coverage", tagged_u, total_u, total_u == 0 or tagged_u * 100 >= total_u * 80)
    except Exception:
        import logging
        logging.getLogger("eval_dashboard.dq").warning("skip user_client_coverage check", exc_info=True)

    results = []
    now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    all_checks = [(n, w, lv, w == lv) for n, w, lv in checks]
    if coverage_item is not None:
        all_checks.append(coverage_item)
    for name, wide_val, live_val, ok in all_checks:
        diff = wide_val - live_val
        results.append({"check_name": name, "wide_value": wide_val, "live_value": live_val,
                        "diff_value": diff, "ok": ok})
        try:
            db.execute(
                "DELETE FROM stats_dq_log WHERE check_date=%s AND check_name=%s",
                (ds, name), pool="rw",
            )
            db.execute(
                "INSERT INTO stats_dq_log (check_date, check_name, wide_value, live_value, diff_value, ok, checked_at) "
                "VALUES (%s,%s,%s,%s,%s,%s,%s)",
                (ds, name, wide_val, live_val, diff, 1 if ok else 0, now),
                pool="rw",
            )
        except Exception:
            import logging
            logging.getLogger("eval_dashboard.dq").warning("failed to persist dq log", exc_info=True)
    failed = [x for x in results if not x["ok"]]
    if failed:
        from .services.notifier import send_markdown_digest
        lines = [f"**对账日期**：{ds}"]
        for x in failed:
            lines.append(f"- {x['check_name']}：宽表={x['wide_value']}，源表={x['live_value']}，差值={x['diff_value']}")
        send_markdown_digest("统计宽表 DQ 对账异常", "\n".join(lines), dedup_key=f"dq_alert:{ds}")
    return {"check_date": ds, "checked": len(results),
            "passed": sum(1 for x in results if x["ok"]), "checks": results}


def latest():
    try:
        rows = db.query(
            "SELECT check_date, check_name, wide_value, live_value, diff_value, ok, checked_at "
            "FROM stats_dq_log WHERE check_date = (SELECT MAX(check_date) FROM stats_dq_log) ORDER BY check_name",
            pool="ro",
        )
    except Exception:
        return {"check_date": None, "all_ok": None, "checks": []}
    out = []
    for r in rows:
        out.append({**r, "ok": bool(r["ok"]),
                    "checked_at": r["checked_at"].strftime("%Y-%m-%d %H:%M:%S") if hasattr(r["checked_at"], "strftime") else str(r["checked_at"])})
    return {"check_date": str(rows[0]["check_date"]) if rows else None,
            "all_ok": all(x["ok"] for x in out) if out else None, "checks": out}
