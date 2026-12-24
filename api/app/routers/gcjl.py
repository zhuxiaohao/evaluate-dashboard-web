# -*- coding: utf-8 -*-
"""观察记录统计路由（原 evaluate-gcjl 的两个查询接口）。"""
from __future__ import annotations

from fastapi import Request
from .base import DualPathRouter as APIRouter

from ..auth import current_user
from ..responses import ok
from ..services import gcjl

router = APIRouter()


@router.get("/statistics/studentList")
def student_list(request: Request):
    return ok(gcjl.student_list(dict(request.query_params), current_user(request.headers)))


@router.get("/statistics/teacherList")
def teacher_list(request: Request):
    return ok(gcjl.teacher_list(dict(request.query_params), current_user(request.headers)))
