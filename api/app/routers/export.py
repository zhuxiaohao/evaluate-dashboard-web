"""Excel 导出路由：xlsxwriter(constant_memory=True) 流式输出，对齐 ExcelUtil 响应头。"""
from __future__ import annotations

import io
import json
import math
import threading
from datetime import datetime
from urllib.parse import quote

from fastapi import HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from .base import DualPathRouter as APIRouter
from fastapi.responses import Response

from ..auth import require_login, require_menu_permission
from ..services import organ_compare, organ_core

router = APIRouter()
_EXPORT_SEM = threading.Semaphore(2)


def _safe_excel_text(value: object) -> str:
    """防公式注入：以 = + - @ \\t \\r \\n 或空白后接公式字符开头的文本前加单引号，按纯文本写入。"""
    text = str(value)
    if not text:
        return text
    stripped = text.lstrip()
    if text[0] in ("=", "+", "-", "@", "\t", "\r", "\n") or (
        stripped and stripped[0] in ("=", "+", "-", "@")
    ):
        return f"'{text}"
    return text


def _build_xlsx_response(content: bytes, filename_prefix: str) -> Response:
    """构建带标准附件响应头的 xlsx 响应对象。"""
    timestamp = datetime.now().strftime("%Y%m%d_%H%M%S")
    filename = f"{filename_prefix}_{timestamp}.xlsx"
    encoded = quote(filename, safe=".-_~")
    return Response(
        content=content,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8",
        headers={
            "Content-Disposition": f"attachment; filename={encoded};filename*=utf-8''{encoded}",
            "download-filename": encoded,
            "Access-Control-Expose-Headers": "Content-Disposition,download-filename",
        },
    )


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
                if isinstance(v, (int, float)) and not isinstance(v, bool):
                    if math.isfinite(float(v)):
                        ws.write_number(r, c, v)
                    else:
                        ws.write_string(r, c, "")
                else:
                    ws.write_string(r, c, _safe_excel_text(v))
    wb.close()
    return _build_xlsx_response(buf.getvalue(), sheet_name)


def _multi_sheet_excel_response(sheets: list[dict], filename_prefix: str) -> Response:
    """渲染带深蓝表头、首行冻结、自动筛选、斑马纹与列格式的多 Sheet Excel 文件。"""
    import xlsxwriter

    buf = io.BytesIO()
    wb = xlsxwriter.Workbook(buf, {"constant_memory": True, "in_memory": True})
    header_fmt = wb.add_format({
        "bold": True, "bg_color": "#1E3A5F", "font_color": "#FFFFFF",
        "align": "center", "valign": "vcenter", "border": 1, "border_color": "#1E3A5F",
    })
    fmt_map = {
        False: {
            "num": wb.add_format({"num_format": "#,##0", "align": "right", "valign": "vcenter", "border": 1, "border_color": "#E2E8F0"}),
            "float": wb.add_format({"num_format": "#,##0.00", "align": "right", "valign": "vcenter", "border": 1, "border_color": "#E2E8F0"}),
            "pct": wb.add_format({"num_format": "0.0%", "align": "right", "valign": "vcenter", "border": 1, "border_color": "#E2E8F0"}),
            "text": wb.add_format({"align": "left", "valign": "vcenter", "border": 1, "border_color": "#E2E8F0"}),
        },
        True: {
            "num": wb.add_format({"num_format": "#,##0", "align": "right", "valign": "vcenter", "bg_color": "#F8FAFC", "border": 1, "border_color": "#E2E8F0"}),
            "float": wb.add_format({"num_format": "#,##0.00", "align": "right", "valign": "vcenter", "bg_color": "#F8FAFC", "border": 1, "border_color": "#E2E8F0"}),
            "pct": wb.add_format({"num_format": "0.0%", "align": "right", "valign": "vcenter", "bg_color": "#F8FAFC", "border": 1, "border_color": "#E2E8F0"}),
            "text": wb.add_format({"align": "left", "valign": "vcenter", "bg_color": "#F8FAFC", "border": 1, "border_color": "#E2E8F0"}),
        },
    }
    for sheet in sheets:
        name = str(sheet.get("name") or "Sheet")[:31]
        columns = sheet.get("columns") or []
        rows = sheet.get("rows") or []
        ws = wb.add_worksheet(name)
        ws.set_row(0, 26)
        for c, col_def in enumerate(columns):
            _, label, _, width = col_def
            ws.set_column(c, c, width)
            ws.write(0, c, label, header_fmt)
        for r, row in enumerate(rows, 1):
            zebra = (r % 2 == 0)
            for c, col_def in enumerate(columns):
                key, _, col_type, _ = col_def
                fmt = fmt_map[zebra].get(col_type, fmt_map[zebra]["text"])
                val = row.get(key)
                if val is None or val == "":
                    ws.write_blank(r, c, None, fmt)
                elif col_type in ("num", "float", "pct") and isinstance(val, (int, float)) and not isinstance(val, bool):
                    if math.isfinite(float(val)):
                        ws.write_number(r, c, float(val), fmt)
                    else:
                        ws.write_blank(r, c, None, fmt)
                else:
                    ws.write_string(r, c, _safe_excel_text(val), fmt)
        ws.freeze_panes(1, 0)
        if columns:
            ws.autofilter(0, 0, max(len(rows), 1), len(columns) - 1)
    wb.close()
    return _build_xlsx_response(buf.getvalue(), filename_prefix)


def _calc_rate(curr: float | int, prev: float | int) -> float | None:
    """计算环比比率数值，供 Excel 百分比格式渲染。"""
    p = float(prev or 0)
    if p <= 0:
        return None
    return (float(curr or 0) - p) / p


_EXPORT_RISK_PAGE_SIZE = 500
_EXPORT_RISK_CAP = 5000


def _fetch_matrix_tier_rows(base_q: dict, user: dict, tier: str) -> tuple[list[dict], int]:
    """分页拉取指定风险等级园所并保留总数，超过上限时停止以免导出耗尽内存。"""
    rows: list[dict] = []
    page_num = 1
    total = 0
    while True:
        res = organ_core._matrix_query(
            {**base_q, "healthTier": tier, "sortBy": "healthAsc"},
            user, page_num, _EXPORT_RISK_PAGE_SIZE, skip_cache=True,
        )
        batch = res.get("rows") or []
        total = int(res.get("total") or 0)
        rows.extend(batch)
        if not batch or len(rows) >= total or len(rows) >= _EXPORT_RISK_CAP:
            break
        page_num += 1
    return rows[:_EXPORT_RISK_CAP], total


def _risk_sheets(body: dict, user: dict) -> list[dict]:
    """构建风险预警统计汇总与 D/C 级明细两个 Sheet 数据。"""
    base_q = {k: v for k, v in (body or {}).items() if k not in ("healthTier", "pageNum", "pageSize")}
    d_rows, d_total = _fetch_matrix_tier_rows(base_q, user, "D")
    c_rows, c_total = _fetch_matrix_tier_rows(base_q, user, "C")
    all_risk = list(d_rows) + list(c_rows)
    all_total = d_total + c_total
    unfollowed_d = sum(1 for r in d_rows if not r.get("latestFollowUpStatus"))
    unfollowed_c = sum(1 for r in c_rows if not r.get("latestFollowUpStatus"))
    summary_rows = [
        {
            "tier": "D级（高危）" + (f"（已导出前 {len(d_rows)}/{d_total} 所）" if d_total > len(d_rows) else ""),
            "count": d_total,
            "unfollowed": unfollowed_d,
            "ratio": d_total / all_total if all_total else 0.0,
        },
        {
            "tier": "C级（预警）" + (f"（已导出前 {len(c_rows)}/{c_total} 所）" if c_total > len(c_rows) else ""),
            "count": c_total,
            "unfollowed": unfollowed_c,
            "ratio": c_total / all_total if all_total else 0.0,
        },
        {"tier": "合计", "count": all_total, "unfollowed": unfollowed_d + unfollowed_c, "ratio": 1.0 if all_total else 0.0},
    ]
    if d_total > len(d_rows) or c_total > len(c_rows):
        summary_rows.append({
            "tier": f"说明：当前导出已达上限 {_EXPORT_RISK_CAP} 行/等级，系统总计 {all_total} 所",
            "count": len(all_risk),
            "unfollowed": None,
            "ratio": None,
        })
    return [
        {
            "name": "风险统计汇总",
            "columns": [
                ("tier", "风险等级", "text", 18),
                ("count", "园所数量", "num", 14),
                ("unfollowed", "未跟进数量", "num", 14),
                ("ratio", "占比", "pct", 14),
            ],
            "rows": summary_rows,
        },
        {
            "name": "D_C级风险园所明细",
            "columns": [
                ("organName", "机构名称", "text", 24),
                ("gardenName", "园所名称", "text", 24),
                ("cityName", "城市", "text", 14),
                ("salesperson", "负责人", "text", 14),
                ("healthTier", "风险等级", "text", 10),
                ("healthScore", "健康分", "float", 12),
                ("teacherCount", "教师人数", "num", 12),
                ("loginCount", "登录次数", "num", 12),
                ("zhjxCount", "智慧教学", "num", 12),
                ("tysgRecordCount", "童影拾光", "num", 12),
                ("jncPageCount", "成长册", "num", 12),
                ("gcjlCount", "观察记录", "num", 12),
                ("latestFollowUpStatus", "跟进状态", "text", 14),
                ("latestFollowUpTime", "最近跟进时间", "text", 20),
            ],
            "rows": all_risk,
        },
    ]


def _period_compare_sheets(body: dict, user: dict) -> list[dict]:
    """构建核心指标对比与分模块环比变化两个 Sheet 数据。"""
    data = organ_compare.period_compare(body or {}, user) or {}
    cf = data.get("currFunnel") or {}
    pf = data.get("prevFunnel") or {}
    ci = data.get("currInsights") or {}
    pi = data.get("prevInsights") or {}
    cp = data.get("currParent") or {}
    pp = data.get("prevParent") or {}
    core_items = [
        ("全部机构数", cf.get("l1TotalOrgans") or 0, pf.get("l1TotalOrgans") or 0),
        ("授权机构数", cf.get("l2AuthorizedOrgans") or 0, pf.get("l2AuthorizedOrgans") or 0),
        ("登录机构数", cf.get("l3LoginOrgans") or 0, pf.get("l3LoginOrgans") or 0),
        ("活跃机构数", cf.get("l4ActiveOrgans") or 0, pf.get("l4ActiveOrgans") or 0),
        ("深度使用机构数", cf.get("l5DeepOrgans") or 0, pf.get("l5DeepOrgans") or 0),
        ("全局健康均分", ci.get("globalHealthAvg") or 0, pi.get("globalHealthAvg") or 0),
        ("活跃健康均分", ci.get("activeHealthAvg") or 0, pi.get("activeHealthAvg") or 0),
        ("家长查看次数", cp.get("viewCount") or cp.get("totalViews") or 0, pp.get("viewCount") or pp.get("totalViews") or 0),
    ]
    core_rows = [
        {"metric": label, "curr": c, "prev": p, "diff": float(c or 0) - float(p or 0), "rate": _calc_rate(c, p)}
        for label, c, p in core_items
    ]
    curr_trend = data.get("currTrend") or []
    prev_trend = data.get("prevTrend") or []
    module_specs = [
        ("智慧教学", "zhjxCount"),
        ("童影拾光", "tysgRecordCount"),
        ("成长册", "jncPageCount"),
        ("观察记录", "gcjlCount"),
        ("AI 使用", "aiUseCount"),
    ]
    mod_rows = []
    for label, key in module_specs:
        c_sum = sum(float(r.get(key) or 0) for r in curr_trend)
        p_sum = sum(float(r.get(key) or 0) for r in prev_trend)
        mod_rows.append({"module": label, "curr": c_sum, "prev": p_sum, "diff": c_sum - p_sum, "rate": _calc_rate(c_sum, p_sum)})
    return [
        {
            "name": "核心指标对比",
            "columns": [
                ("metric", "指标名称", "text", 24),
                ("curr", "本期数值", "float", 14),
                ("prev", "对比期数值", "float", 14),
                ("diff", "差值", "float", 14),
                ("rate", "环比变化", "pct", 14),
            ],
            "rows": core_rows,
        },
        {
            "name": "分模块环比变化",
            "columns": [
                ("module", "模块名称", "text", 20),
                ("curr", "本期使用量", "num", 14),
                ("prev", "对比期使用量", "num", 14),
                ("diff", "差值", "num", 14),
                ("rate", "环比变化", "pct", 14),
            ],
            "rows": mod_rows,
        },
    ]


def _executive_pack_sheets(body: dict, user: dict) -> list[dict]:
    """构建 4 Sheet 高管综合汇报包。"""
    funnel = organ_core.funnel(body or {}, user) or {}
    sales_rows = organ_core.salesperson_summary(body or {}, user) or []
    matrix_rows = organ_core.export_organ_matrix(body or {}, user) or []
    d_risk_rows, d_risk_total = _fetch_matrix_tier_rows(body or {}, user, "D")
    total_org = float(funnel.get("l1TotalOrgans") or 0)
    kpi_rows = [
        {"metric": "全部机构数", "value": funnel.get("l1TotalOrgans") or 0, "ratio": 1.0 if total_org else 0.0},
        {"metric": "授权机构数", "value": funnel.get("l2AuthorizedOrgans") or 0, "ratio": (funnel.get("l2AuthorizedOrgans") or 0) / total_org if total_org else 0.0},
        {"metric": "登录机构数", "value": funnel.get("l3LoginOrgans") or 0, "ratio": (funnel.get("l3LoginOrgans") or 0) / total_org if total_org else 0.0},
        {"metric": "活跃机构数", "value": funnel.get("l4ActiveOrgans") or 0, "ratio": (funnel.get("l4ActiveOrgans") or 0) / total_org if total_org else 0.0},
        {"metric": "深度使用机构数", "value": funnel.get("l5DeepOrgans") or 0, "ratio": (funnel.get("l5DeepOrgans") or 0) / total_org if total_org else 0.0},
        {"metric": "D 级风险园所数", "value": d_risk_total, "ratio": d_risk_total / len(matrix_rows) if matrix_rows else 0.0},
    ]
    if d_risk_total > len(d_risk_rows):
        kpi_rows.append({
            "metric": f"当前导出已达上限 {_EXPORT_RISK_CAP} 行，系统总计 {d_risk_total} 所",
            "value": len(d_risk_rows),
            "ratio": None,
        })
    return [
        {
            "name": "1-核心KPI总览",
            "columns": [
                ("metric", "指标名称", "text", 24),
                ("value", "本期数值", "num", 14),
                ("ratio", "占比", "pct", 14),
            ],
            "rows": kpi_rows,
        },
        {
            "name": "2-负责人管辖汇总",
            "columns": [
                ("salesperson", "负责人", "text", 16),
                ("totalOrgans", "机构总数", "num", 12),
                ("activeOrgans", "活跃机构", "num", 12),
                ("tierA", "A级", "num", 10),
                ("tierB", "B级", "num", 10),
                ("tierC", "C级", "num", 10),
                ("tierD", "D级", "num", 10),
                ("loginCount", "登录次数", "num", 12),
                ("zhjxCount", "智慧教学", "num", 12),
                ("tysgCount", "童影拾光", "num", 12),
                ("jncCount", "成长册", "num", 12),
                ("gcjlCount", "观察记录", "num", 12),
                ("aiUseCount", "AI使用", "num", 12),
            ],
            "rows": sales_rows,
        },
        {
            "name": "3-园所全模块矩阵",
            "columns": [
                ("organName", "机构名称", "text", 24),
                ("gardenName", "园所名称", "text", 24),
                ("cityName", "城市", "text", 14),
                ("salesperson", "负责人", "text", 14),
                ("teacherCount", "教师数", "num", 10),
                ("studentCount", "幼儿数", "num", 10),
                ("healthScore", "健康分", "float", 12),
                ("healthTier", "等级", "text", 8),
                ("loginCount", "登录次数", "num", 12),
                ("zhjxCount", "智慧教学", "num", 12),
                ("tysgRecordCount", "童影拾光", "num", 12),
                ("jncPageCount", "成长册", "num", 12),
                ("gcjlCount", "观察记录", "num", 12),
                ("aiUseCount", "AI使用", "num", 12),
            ],
            "rows": matrix_rows,
        },
        {
            "name": "4-D级风险预警清单",
            "columns": [
                ("organName", "机构名称", "text", 24),
                ("gardenName", "园所名称", "text", 24),
                ("cityName", "城市", "text", 14),
                ("salesperson", "负责人", "text", 14),
                ("healthScore", "健康分", "float", 12),
                ("teacherCount", "教师数", "num", 10),
                ("loginCount", "登录次数", "num", 12),
                ("latestFollowUpStatus", "跟进状态", "text", 14),
                ("latestFollowUpTime", "最近跟进时间", "text", 20),
            ],
            "rows": d_risk_rows,
        },
    ]


def _run_export(fn, body: dict, user: dict, sheet_name: str) -> Response:
    with _EXPORT_SEM:
        rows = fn(body or {}, user)
        return _excel_response(rows, sheet_name)


def _run_multi_export(builder, body: dict, user: dict, filename_prefix: str) -> Response:
    with _EXPORT_SEM:
        return _multi_sheet_excel_response(builder(body or {}, user), filename_prefix)


async def _json_dict(request: Request) -> dict:
    raw = await request.body()
    if not raw:
        return {}
    try:
        parsed = json.loads(raw)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail="请求体不是合法的 JSON 格式") from exc
    if not isinstance(parsed, dict):
        raise HTTPException(status_code=400, detail="请求体必须为 JSON 对象")
    return parsed


@router.post("/organ/statistics/exportSummary")
async def export_summary(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    require_menu_permission(user, "detail", "ownerBoard")
    body = await _json_dict(request)
    return await run_in_threadpool(_run_export, organ_core.salesperson_summary, body, user, "负责人管辖汇总")


@router.post("/organ/statistics/exportMatrix")
async def export_matrix(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    require_menu_permission(user, "detail", "risk", "ownerBoard")
    body = await _json_dict(request)
    return await run_in_threadpool(_run_export, organ_core.export_organ_matrix, body, user, "园所全模块使用矩阵")


@router.post("/organ/statistics/exportTeachers")
async def export_teachers(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    require_menu_permission(user, "detail", "activity", "gardenLogin")
    body = await _json_dict(request)
    return await run_in_threadpool(_run_export, organ_core.export_teacher_daily_stats, body, user, "教师活跃与行为明细")


@router.post("/organ/statistics/exportRiskDigest")
async def export_risk_digest(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    require_menu_permission(user, "risk")
    body = await _json_dict(request)
    return await run_in_threadpool(_run_multi_export, _risk_sheets, body, user, "风险预警园所明细")


@router.post("/organ/statistics/exportPeriodCompare")
async def export_period_compare(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    require_menu_permission(user, "compare")
    body = await _json_dict(request)
    return await run_in_threadpool(_run_multi_export, _period_compare_sheets, body, user, "周期对比分析")


@router.post("/organ/statistics/exportExecutivePack")
async def export_executive_pack(request: Request):
    user = await run_in_threadpool(lambda: require_login(request.headers, allow_guest=False))
    require_menu_permission(user, "overview", "compare", "detail")
    body = await _json_dict(request)
    return await run_in_threadpool(_run_multi_export, _executive_pack_sheets, body, user, "运营驾驶舱综合汇报包")
