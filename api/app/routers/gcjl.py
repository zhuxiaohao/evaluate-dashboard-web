"""观察记录统计路由（原 evaluate-gcjl 的两个查询接口）。"""
from __future__ import annotations

from fastapi import Request
from .base import DualPathRouter as APIRouter

from ..auth import require_login, require_menu_permission
from ..responses import ok
from ..services import gcjl

router = APIRouter()


@router.get("/statistics/studentList")
def student_list(request: Request):
    user = require_login(request.headers, allow_guest=True)
    require_menu_permission(user, "content", "detail")
    return ok(gcjl.student_list(dict(request.query_params), user))


@router.get("/statistics/teacherList")
def teacher_list(request: Request):
    user = require_login(request.headers, allow_guest=True)
    require_menu_permission(user, "content", "detail")
    return ok(gcjl.teacher_list(dict(request.query_params), user))
