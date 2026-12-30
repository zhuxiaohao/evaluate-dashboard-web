"""双 MySQL 常驻连接池：RO_DB 查业务/统计，RW_DB 写 stats_* 宽表与低频写接口。"""
from __future__ import annotations

import logging
import os
import queue
import re
import threading
import time as time_mod
from collections.abc import Mapping
from contextlib import contextmanager
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Any
from collections.abc import Iterable

import pymysql
from pymysql.cursors import DictCursor

from .config import DBConfig, settings
from .observability import log_json, metrics


def json_safe(value: Any) -> Any:
    """对齐 Java Jackson 的 JSON 输出：Decimal/datetime/bytes 转基本类型。"""
    if value is None:
        return None
    if isinstance(value, Decimal):
        return int(value) if value == value.to_integral_value() else float(value)
    if isinstance(value, datetime):
        return value.strftime("%Y-%m-%d %H:%M:%S")
    if isinstance(value, date):
        return value.strftime("%Y-%m-%d")
    if isinstance(value, time):
        return value.strftime("%H:%M:%S")
    if isinstance(value, timedelta):
        return int(value.total_seconds())
    if isinstance(value, (bytes, bytearray)):
        return value.decode("utf-8", errors="replace")
    if isinstance(value, dict):
        return {str(k): json_safe(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [json_safe(v) for v in value]
    return value


class ConnectionPool:
    """轻量有界阻塞连接池，避开外部依赖；连接异常自动重建。"""

    def __init__(self, cfg: DBConfig):
        self.cfg = cfg
        self._pool: queue.LifoQueue = queue.LifoQueue(maxsize=cfg.pool_size)
        self._lock = threading.RLock()
        self._created = 0

    def _new(self):
        conn = pymysql.connect(**self.cfg.dsn, cursorclass=DictCursor, autocommit=True)
        try:
            conn.ping(reconnect=False)
        except Exception:
            conn.close()
            raise
        with self._lock:
            self._created += 1
        return conn

    def discard(self, conn):
        try:
            conn.close()
        except Exception:
            logging.getLogger("eval_dashboard.db").debug("close broken connection ignored", exc_info=True)
        with self._lock:
            self._created = max(0, self._created - 1)

    def get(self, timeout: float = 30.0):
        try:
            conn = self._pool.get_nowait()
        except queue.Empty:
            reserved = False
            with self._lock:
                if self._created < self.cfg.pool_size:
                    self._created += 1
                    reserved = True
            if reserved:
                try:
                    conn = self._new()
                except Exception:
                    with self._lock:
                        self._created = max(0, self._created - 1)
                    raise
                with self._lock:
                    self._created = max(0, self._created - 1)
                return conn
            return self._pool.get(timeout=timeout)
        try:
            conn.ping(reconnect=True)
            return conn
        except Exception:
            self.discard(conn)
            return self._new()

    def put(self, conn):
        try:
            self._pool.put_nowait(conn)
        except queue.Full:
            self.discard(conn)

    def closeall(self):
        while True:
            try:
                self._pool.get_nowait().close()
            except queue.Empty:
                break
        with self._lock:
            self._created = 0

    def stats(self) -> dict:
        """返回连接池容量、已建连接、空闲与使用中统计。"""
        with self._lock:
            idle = self._pool.qsize()
            return {
                "poolSize": self.cfg.pool_size,
                "created": self._created,
                "idle": idle,
                "inUse": max(0, self._created - idle),
            }


RW_POOL = ConnectionPool(settings.rw_db)
RO_POOL = ConnectionPool(settings.ro_db)

# 宽表名称重写：SQL 保留旧表名，运行时按实际存在的表名逐表映射到 stats_* 前缀
_RENAME_RE = re.compile(
    r"\b(" + "|".join(re.escape(k) for k in settings.wide_table_map) + r")\b",
    re.IGNORECASE,
)
_wide_mode_lock = threading.RLock()
_wide_table_overrides: dict[str, str] | None = None


def get_wide_table_overrides() -> dict[str, str]:
    """返回当前库生效的旧表名->stats_* 逐表映射；异常时不缓存错误状态。"""
    global _wide_table_overrides
    env_flag = os.environ.get("USE_NEW_WIDE_TABLE_NAMES", "auto").strip().lower()
    if env_flag in ("1", "true", "yes"):
        return dict(settings.wide_table_map)
    if env_flag in ("0", "false", "no"):
        return {}
    if _wide_table_overrides is not None:
        return _wide_table_overrides
    with _wide_mode_lock:
        if _wide_table_overrides is not None:
            return _wide_table_overrides
        try:
            rows = _raw_query("SHOW TABLES", pool="ro")
            names = {next(iter(r.values())) for r in rows}
            _wide_table_overrides = {
                old: new
                for old, new in settings.wide_table_map.items()
                if new in names and old not in names
            }
        except Exception:
            return {}
        return _wide_table_overrides


def detect_wide_table_names() -> bool:
    """兼容旧调用方：存在任一 stats_* 映射时返回 True。"""
    return bool(get_wide_table_overrides())


def rewrite_wide_tables(sql: str) -> str:
    overrides = get_wide_table_overrides()
    if not overrides:
        return sql
    return _RENAME_RE.sub(lambda m: overrides.get(m.group(1).lower(), m.group(0)), sql)


@contextmanager
def connection(pool: str = "ro", timeout: float = 30.0):
    p = RW_POOL if pool == "rw" else RO_POOL
    conn = p.get(timeout=timeout)
    broken = False
    try:
        yield conn
    except pymysql.MySQLError:
        broken = True
        raise
    finally:
        if broken:
            p.discard(conn)
        else:
            p.put(conn)


@contextmanager
def transaction(pool: str = "rw"):
    """单事务上下文：退出时统一 commit，异常时 rollback，退出前恢复 autocommit；异常恢复失败则丢弃连接。"""
    p = RW_POOL if pool == "rw" else RO_POOL
    conn = p.get(timeout=30.0)
    broken = False
    try:
        conn.autocommit(False)
        yield conn
        conn.commit()
    except pymysql.MySQLError:
        broken = True
        try:
            conn.rollback()
        except Exception:
            logging.getLogger("eval_dashboard.db").debug("rollback failed", exc_info=True)
        raise
    except Exception:
        try:
            conn.rollback()
        except Exception:
            broken = True
            logging.getLogger("eval_dashboard.db").debug("rollback failed", exc_info=True)
        raise
    finally:
        if not broken:
            try:
                conn.autocommit(True)
            except Exception:
                broken = True
                logging.getLogger("eval_dashboard.db").debug("restore autocommit failed", exc_info=True)
        if broken:
            p.discard(conn)
        else:
            p.put(conn)


_NAMED_PARAM_RE = re.compile(r"%\(([A-Za-z_][A-Za-z0-9_]*)\)s")


def _escape_percent_for_pymysql(sql: str, args: Any) -> str:
    """PyMySQL 用 % 做格式化，SQL 中的 LIKE '%' / DATE_FORMAT('%Y') 需转义为 %%"""
    if not isinstance(args, Mapping) or "%" not in sql:
        return sql
    out = []
    i = 0
    for m in _NAMED_PARAM_RE.finditer(sql):
        out.append(sql[i : m.start()].replace("%", "%%"))
        out.append(m.group(0))
        i = m.end()
    out.append(sql[i:].replace("%", "%%"))
    return "".join(out)


def _raw_query(sql: str, args: Any = None, pool: str = "ro") -> list[dict]:
    if isinstance(args, Mapping):
        sql = _escape_percent_for_pymysql(sql, args)
    t0 = time_mod.monotonic()
    with connection(pool) as conn:
        with conn.cursor() as cur:
            cur.execute(sql, args)
            rows = cur.fetchall() or []
    elapsed_ms = (time_mod.monotonic() - t0) * 1000.0
    metrics.record_sql(elapsed_ms, settings.slow_sql_ms)
    if elapsed_ms >= settings.slow_sql_ms:
        log_json(
            logging.WARNING,
            "slow_sql",
            pool=pool,
            elapsedMs=round(elapsed_ms, 1),
            rows=len(rows),
            sqlPreview=" ".join(sql.split())[:240],
        )
    out = []
    for r in rows:
        # MySQL 重复列别名会返回 ".alias" 形式；Java MyBatis 以 LinkedHashMap.put 覆盖同名键，取后者
        for k in [k for k in r if isinstance(k, str) and k.startswith(".")]:
            r[k[1:]] = r[k]
            del r[k]
        out.append(json_safe(r))
    return out


def query(sql: str, args: Any = None, pool: str = "ro") -> list[dict]:
    sql = rewrite_wide_tables(sql)
    return _raw_query(sql, args, pool=pool)


def query_one(sql: str, args: Any = None, pool: str = "ro") -> dict | None:
    rows = query(sql, args, pool=pool)
    return rows[0] if rows else None


def scalar(sql: str, args: Any = None, pool: str = "ro", default: Any = 0) -> Any:
    row = query_one(sql, args, pool=pool)
    if not row:
        return default
    v = next(iter(row.values()))
    return default if v is None else v


def execute(sql: str, args: Any = None, pool: str = "rw") -> int:
    sql = rewrite_wide_tables(sql)
    if isinstance(args, Mapping):
        sql = _escape_percent_for_pymysql(sql, args)
    t0 = time_mod.monotonic()
    with connection(pool) as conn:
        with conn.cursor() as cur:
            affected = cur.execute(sql, args)
            conn.commit()
    elapsed_ms = (time_mod.monotonic() - t0) * 1000.0
    metrics.record_sql(elapsed_ms, settings.slow_sql_ms)
    if elapsed_ms >= settings.slow_sql_ms:
        log_json(
            logging.WARNING,
            "slow_sql",
            pool=pool,
            elapsedMs=round(elapsed_ms, 1),
            affected=affected,
            sqlPreview=" ".join(sql.split())[:240],
        )
    return affected


def executemany(sql: str, seq: Iterable[Any], pool: str = "rw") -> int:
    sql = rewrite_wide_tables(sql)
    items = seq if isinstance(seq, (list, tuple)) else list(seq)
    if not items:
        return 0
    if isinstance(items[0], Mapping):
        sql = _escape_percent_for_pymysql(sql, items[0])
    with connection(pool) as conn:
        with conn.cursor() as cur:
            affected = cur.executemany(sql, items)
            conn.commit()
    return affected
