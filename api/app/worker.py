"""Worker 独立进程入口：启动 APScheduler 并持续刷新心跳文件供容器健康检查。"""
from __future__ import annotations

import logging
import time
from pathlib import Path

import env_loader

env_loader.load_all()

from app.scheduler import start_scheduler  # noqa: E402

logger = logging.getLogger("eval_dashboard.worker")
HEARTBEAT_FILE = Path("/tmp/eval-dashboard-worker.heartbeat")  # noqa: S108


def main() -> None:
    start_scheduler()
    while True:
        try:
            HEARTBEAT_FILE.write_text(str(int(time.time())), encoding="utf-8")
        except OSError as exc:
            logger.warning("worker heartbeat write failed: %s", exc)
        time.sleep(30)


if __name__ == "__main__":
    main()
