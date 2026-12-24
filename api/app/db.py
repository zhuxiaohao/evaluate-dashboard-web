# -*- coding: utf-8 -*-
"""双 MySQL 常驻连接池：RO_DB 查业务/统计，RW_DB 写 stats_* 宽表与低频写接口。"""
from __future__ import annotations

import queue
import re
import threading
from typing import Mapping
import time
from contextlib import contextmanager
from datetime import date, datetime, time, timedelta
from decimal import Decimal
from typing import Any, Iterable

import pymysql
from pymysql.cursors import DictCursor

from .config import DBConfig, settings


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

    def get(self):
        try:
            conn = self._pool.get_nowait()
        except queue.Empty:
            with self._lock:
                if self._created < self.cfg.pool_size:
                    return self._new()
            return self._pool.get(timeout=30)
        try:
            conn.ping(reconnect=True)
            return conn
        except Exception:
            try:
                conn.close()
            except Exception:
                pass
            return self._new()

    def put(self, conn):
        try:
            self._pool.put_nowait(conn)
        except queue.Full:
            conn.close()

    def closeall(self):
        while True:
            try:
                self._pool.get_nowait().close()
            except queue.Empty:
                break
        with self._lock:
            self._created = 0


RW_POOL = ConnectionPool(settings.rw_db)
RO_POOL = ConnectionPool(settings.ro_db)

# 宽表名称重写：MyBatis XML 保留原表名，运行时按实际存在的表名映射到 stats_* 前缀
_RENAME_RE = re.compile(
    r"\b(" + "|".join(re.escape(k) for k in settings.wide_table_map) + r")\b",
    re.IGNORECASE,
)
_wide_mode_lock = threading.RLock()
_use_new_wide_names: bool | None = None


def detect_wide_table_names() -> bool:
    """检测当前库使用旧宽表名还是 stats_* 新表名，结果进程内缓存。"""
    global _use_new_wide_names
    if _use_new_wide_names is not None:
        return _use_new_wide_names
    with _wide_mode_lock:
        if _use_new_wide_names is not None:
            return _use_new_wide_names
        try:
            rows = _raw_query("SHOW TABLES", pool="rw")
            names = {next(iter(r.values())) for r in rows}
            old = set(settings.wide_table_map.keys())
            new = set(settings.wide_table_map.values())
            if new.issubset(names) and not (old & names):
                _use_new_wide_names = True
            else:
                # 混合状态默认优先旧表，保证切换前可用
                _use_new_wide_names = False
        except Exception:
            _use_new_wide_names = False
        return _use_new_wide_names


def rewrite_wide_tables(sql: str) -> str:
    if detect_wide_table_names():
        return _RENAME_RE.sub(lambda m: settings.wide_table_map[m.group(1).lower()], sql)
    return sql


@contextmanager
def connection(pool: str = "ro"):
    p = RW_POOL if pool == "rw" else RO_POOL
    conn = p.get()
    try:
        yield conn
    finally:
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
    with connection(pool) as conn:
        with conn.cursor() as cur:
            cur.execute(sql, args)
            rows = cur.fetchall() or []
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
    with connection(pool) as conn:
        with conn.cursor() as cur:
            affected = cur.execute(sql, args)
            conn.commit()
    return affected


def executemany(sql: str, seq: Iterable[Any], pool: str = "rw") -> int:
    sql = rewrite_wide_tables(sql)
    first = next(iter(seq), None) if not isinstance(seq, (list, tuple)) else (seq[0] if seq else None)
    if isinstance(first, Mapping):
        sql = _escape_percent_for_pymysql(sql, first)
    with connection(pool) as conn:
        with conn.cursor() as cur:
            affected = cur.executemany(sql, seq)
            conn.commit()
    return affected
