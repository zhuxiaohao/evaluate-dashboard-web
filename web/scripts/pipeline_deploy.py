#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""兼容入口：部署逻辑已统一迁移到项目根 scripts/pipeline_deploy.py（web + api 同目录发布）。"""
import runpy
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2] / "scripts" / "pipeline_deploy.py"
sys.argv[0] = str(root)
runpy.run_path(str(root), run_name="__main__")
