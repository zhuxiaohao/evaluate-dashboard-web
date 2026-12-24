#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""兼容入口：npm run deploy 现统一走两段式发布 scripts/pipeline_deploy.py（前端+后端同目录）。"""
import runpy
import sys
from pathlib import Path

root = Path(__file__).resolve().parents[2] / "scripts" / "pipeline_deploy.py"
sys.argv[0] = str(root)
runpy.run_path(str(root), run_name="__main__")
