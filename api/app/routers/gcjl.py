# -*- coding: utf-8 -*-
"""观察记录统计路由（原 evaluate-gcjl 的两个查询接口）。"""
from __future__ import annotations

from fastapi import Request
from .base import DualPathRouter as APIRouter

from ..auth import require_login
from ..responses import ok
from ..services import gcjl

router = APIRouter()


@router.get("/statistics/studentList")
def student_list(request: Request):
    return ok(gcjl.student_list(dict(request.query_params), require_login(request.headers, allow_guest=True)))


@router.get("/statistics/teacherList")
def teacher_list(request: Request):
    return ok(gcjl.teacher_list(dict(request.query_params), require_login(request.headers, allow_guest=True)))
