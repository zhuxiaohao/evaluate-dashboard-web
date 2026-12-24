# -*- coding: utf-8 -*-
"""从 .env 加载环境变量（不覆盖已有系统环境变量）。"""
from __future__ import annotations

import os
from pathlib import Path


def load_env_file(path: Path) -> None:
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        k, v = k.strip(), v.strip()
        if len(v) >= 2 and v[0] == v[-1] and v[0] in ("'", '"'):
            v = v[1:-1]
        os.environ.setdefault(k, v)


def load_all() -> None:
    api_dir = Path(__file__).resolve().parent
    for p in (api_dir / ".env", api_dir.parent / ".env"):
        load_env_file(p)
