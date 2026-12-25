"""全链路 Request-ID、轻量内存指标与慢查询统计。"""
from __future__ import annotations

import contextvars
import json
import logging
import threading
import time
import uuid
from collections import deque

request_id_var: contextvars.ContextVar[str] = contextvars.ContextVar("request_id", default="-")
logger = logging.getLogger("eval_dashboard.obs")


def get_request_id() -> str:
    """获取当前请求上下文中的链路追踪 ID。"""
    return request_id_var.get()


def new_request_id(incoming: str | None = None) -> str:
    """复用上游 X-Request-ID 或生成新的 16 位十六进制请求 ID。"""
    cleaned = (incoming or "").strip()[:64]
    return cleaned if cleaned else uuid.uuid4().hex[:16]


class RuntimeMetrics:
    """进程级轻量指标聚合器（零外部依赖，供 /internal/metrics 导出）。"""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self.http_total = 0
        self.http_5xx = 0
        self.http_slow = 0
        self.sql_total = 0
        self.sql_slow = 0
        self._latencies_ms: deque[float] = deque(maxlen=1000)

    def record_http(self, status: int, elapsed_ms: float, slow_threshold_ms: float = 1000.0) -> None:
        """记录单次 HTTP 请求状态码与耗时。"""
        with self._lock:
            self.http_total += 1
            if status >= 500:
                self.http_5xx += 1
            if elapsed_ms >= slow_threshold_ms:
                self.http_slow += 1
            self._latencies_ms.append(elapsed_ms)

    def record_sql(self, elapsed_ms: float, slow_threshold_ms: float = 500.0) -> None:
        """记录单次 SQL 执行耗时。"""
        with self._lock:
            self.sql_total += 1
            if elapsed_ms >= slow_threshold_ms:
                self.sql_slow += 1

    def snapshot(self) -> dict:
        """返回 HTTP P50/P95/P99 与 SQL 慢查统计快照。"""
        with self._lock:
            samples = sorted(self._latencies_ms)
            n = len(samples)
            p50 = samples[int(n * 0.5)] if n else 0.0
            p95 = samples[min(n - 1, int(n * 0.95))] if n else 0.0
            p99 = samples[min(n - 1, int(n * 0.99))] if n else 0.0
            return {
                "httpTotal": self.http_total,
                "http5xx": self.http_5xx,
                "httpSlow": self.http_slow,
                "httpLatencyMs": {"p50": round(p50, 1), "p95": round(p95, 1), "p99": round(p99, 1)},
                "sqlTotal": self.sql_total,
                "sqlSlow": self.sql_slow,
            }


metrics = RuntimeMetrics()


def log_json(level: int, event: str, **fields) -> None:
    """输出带时间戳与 requestId 的结构化 JSON 日志。"""
    payload = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "event": event, "requestId": get_request_id(), **fields}
    logger.log(level, json.dumps(payload, ensure_ascii=False, default=str))
