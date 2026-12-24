# -*- coding: utf-8 -*-
"""Excel 导出路由：xlsxwriter(constant_memory=True) 流式输出，对齐 ExcelUtil 响应头。"""
from __future__ import annotations

import io
import threading
import uuid
from urllib.parse import quote

from fastapi import Request
from fastapi.concurrency import run_in_threadpool
from .base import DualPathRouter as APIRouter
from fastapi.responses import Response

from ..auth import require_login
from ..services import organ_core
from ..services.common import normalize_query

router = APIRouter()
_EXPORT_SEM = threading.Semaphore(2)


def _excel_response(rows: list[dict], sheet_name: str, columns: list[tuple[str, str]] | None = None) -> Response:
    import xlsxwriter

    buf = io.BytesIO()
    wb = xlsxwriter.Workbook(buf, {"constant_memory": True, "in_memory": True})
    ws = wb.add_worksheet(sheet_name[:31])
    if not rows:
        cols = columns or []
        for c, (_, label) in enumerate(cols):
            ws.write(0, c, label)
    else:
        cols = columns or [(k, k) for k in rows[0].keys()]
        header = wb.add_format({"bold": True, "bg_color": "#F2F6FC", "border": 1})
        for c, (_, label) in enumerate(cols):
            ws.write(0, c, label, header)
        for r, row in enumerate(rows, 1):
            for c, (key, _) in enumerate(cols):
                v = row.get(key)
                if v is None:
                    continue
                if isinstance(v, (int, float)):
                    ws.write_number(r, c, v)
                else:
                    ws.write_string(r, c, str(v))
    wb.close()
    filename = f"{uuid.uuid4().hex}_{sheet_name}.xlsx"
    encoded = quote(filename, safe=".-_~")
    return Response(
        content=buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8",
        headers={
            "Content-Disposition": f"attachment; filename={encoded};filename*=utf-8''{encoded}",
            "download-filename": encoded,
            "Access-Control-Expose-Headers": "Content-Disposition,download-filename",
        },
    )


def _run_export(fn, body: dict, user: dict, sheet_name: str) -> Response:
    with _EXPORT_SEM:
        rows = fn(body or {}, user)
        return _excel_response(rows, sheet_name)


@router.post("/organ/statistics/exportSummary")
async def export_summary(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    body = await request.json() if await request.body() else {}
    return await run_in_threadpool(_run_export, organ_core.salesperson_summary, body, user, "负责人管辖汇总")


@router.post("/organ/statistics/exportMatrix")
async def export_matrix(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    body = await request.json() if await request.body() else {}
    return await run_in_threadpool(_run_export, organ_core.export_organ_matrix, body, user, "园所全模块使用矩阵")


@router.post("/organ/statistics/exportTeachers")
async def export_teachers(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    body = await request.json() if await request.body() else {}
    return await run_in_threadpool(_run_export, organ_core.export_teacher_daily_stats, body, user, "教师活跃与行为明细")
