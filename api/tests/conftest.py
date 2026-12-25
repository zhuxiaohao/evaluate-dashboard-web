"""测试隔离：限流桶默认走有界内存降级，避免单测环境连接真实 Redis 卡在 socket 超时。"""
from __future__ import annotations

import sys
from pathlib import Path
from unittest.mock import patch

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app import rate_limit  # noqa: E402


@pytest.fixture(autouse=True)
def _rate_limit_offline():
    with patch.object(rate_limit, "get_redis", side_effect=RuntimeError("redis offline in unit tests")):
        yield
