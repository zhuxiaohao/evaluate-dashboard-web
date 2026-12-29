"""每日 D 级风险预警与每周高管周报 Markdown 播报内容构建器。"""
from __future__ import annotations

from datetime import date, timedelta

from ..auth import open_scope
from ..config import settings
from . import organ_compare, organ_content, organ_core


def _fmt_delta(curr: float | int, prev: float | int) -> str:
    """格式化环比增减百分比文案。"""
    c = float(curr or 0)
    p = float(prev or 0)
    if p <= 0:
        return "新增" if c > 0 else "持平"
    pct = (c - p) * 100.0 / p
    sign = "+" if pct > 0 else ""
    return f"{sign}{pct:.1f}%"


def _fmt_ratio(num: float | int, den: float | int) -> str:
    """格式化覆盖率百分比文案。"""
    d = float(den or 0)
    if d <= 0:
        return "0.0%"
    return f"{float(num or 0) * 100.0 / d:.1f}%"


_RISK_FETCH_PAGE_SIZE = 200
_RISK_FETCH_CAP = 5000


def _fetch_all_risk_rows(query: dict) -> tuple[list[dict], int, bool]:
    """分页拉取 D 级风险园所并保留真实总数，超过上限时标记 truncated。"""
    rows: list[dict] = []
    page_num = 1
    total = 0
    while True:
        res = organ_core._matrix_query(
            {**query, "healthTier": "D", "sortBy": "healthAsc"},
            None, page_num, _RISK_FETCH_PAGE_SIZE, skip_cache=True,
        )
        batch = res.get("rows") or []
        total = int(res.get("total") or 0)
        rows.extend(batch)
        if not batch or len(rows) >= total or len(rows) >= _RISK_FETCH_CAP:
            break
        page_num += 1
    capped = total > len(rows)
    return rows[:_RISK_FETCH_CAP], total, capped


def build_daily_risk_markdown(stat_date: date | None = None) -> tuple[str, str]:
    """构建每日 D 级风险预警 Markdown 标题与正文，复用现有统计服务与全量系统作用域。"""
    target_date = stat_date or (date.today() - timedelta(days=1))
    prev_date = target_date - timedelta(days=1)
    curr_q = {"startDate": target_date.isoformat(), "endDate": target_date.isoformat()}
    prev_q = {"startDate": prev_date.isoformat(), "endDate": prev_date.isoformat()}
    with open_scope():
        curr_funnel = organ_core.funnel(curr_q, None) or {}
        curr_risk_rows, curr_risk_total, curr_capped = _fetch_all_risk_rows(curr_q)
        prev_risk_rows, _prev_risk_total, prev_capped = _fetch_all_risk_rows(prev_q)
    curr_keys = {f"{r.get('organId')}-{r.get('gardenId') or 0}" for r in curr_risk_rows}
    prev_keys = {f"{r.get('organId')}-{r.get('gardenId') or 0}" for r in prev_risk_rows}
    added_cnt = len(curr_keys - prev_keys)
    resolved_cnt = len(prev_keys - curr_keys)
    active_organs = int(curr_funnel.get("l4ActiveOrgans") or 0)
    risk_total = curr_risk_total
    cap_note = f"（变化对比仅覆盖前 {_RISK_FETCH_CAP} 所）" if (curr_capped or prev_capped) else ""
    title = f"每日 D 级风险预警（{target_date.isoformat()}）"
    lines = [
        f"**昨日活跃机构**：{active_organs} 所 ｜ **D 级风险园所**：{risk_total} 所",
        f"**较前日变化**：新增 {added_cnt} 所，解除 {resolved_cnt} 所{cap_note}",
        "",
        "**Top 10 高危园所清单**",
    ]
    top_rows = curr_risk_rows[:10]
    if not top_rows:
        lines.append("- 当前无 D 级高危园所")
    else:
        for idx, row in enumerate(top_rows, 1):
            label = "-".join(x for x in (str(row.get("organName") or "").strip(), str(row.get("gardenName") or "").strip()) if x) or f"园所#{row.get('gardenId') or row.get('organId')}"
            owner = (row.get("salesperson") or "未分配").strip()
            score = row.get("healthScore")
            score_txt = f"{round(float(score))}" if score is not None else "—"
            silent = row.get("silentDays")
            silent_txt = f"沉默 {silent} 天" if silent is not None else "待跟进"
            lines.append(f"{idx}. {label}（负责人：{owner}｜健康分：{score_txt}｜{silent_txt}）")
    base_url = settings.dashboard_public_url.rstrip("/")
    lines.extend(["", f"[查看完整风险预警列表]({base_url}/?view=risk)"])
    return title, "\n".join(lines)


def build_weekly_executive_markdown(end_date: date | None = None) -> tuple[str, str]:
    """构建每周高管周报 Markdown 标题与正文，对比近 7 天与上 7 天核心指标。"""
    curr_end = end_date or (date.today() - timedelta(days=1))
    curr_start = curr_end - timedelta(days=6)
    prev_end = curr_start - timedelta(days=1)
    prev_start = prev_end - timedelta(days=6)
    compare_q = {
        "currStartDate": curr_start.isoformat(),
        "currEndDate": curr_end.isoformat(),
        "prevStartDate": prev_start.isoformat(),
        "prevEndDate": prev_end.isoformat(),
    }
    curr_q = {"startDate": curr_start.isoformat(), "endDate": curr_end.isoformat()}
    with open_scope():
        cmp_data = organ_compare.period_compare(compare_q, None) or {}
        insights = organ_content.cockpit_insights(curr_q, None, include_scatter=True) or {}
    curr_funnel = cmp_data.get("currFunnel") or {}
    prev_funnel = cmp_data.get("prevFunnel") or {}
    curr_act = cmp_data.get("currActSummary") or {}
    prev_act = cmp_data.get("prevActSummary") or {}
    points = insights.get("scatterPoints") or []
    sample_total = len(points)
    zhjx_cov = sum(1 for p in points if int(p.get("zhjxCount") or 0) > 0)
    gcjl_cov = sum(1 for p in points if int(p.get("gcjlCount") or 0) > 0)
    jnc_cov = sum(1 for p in points if int(p.get("jncPageCount") or 0) > 0)
    cities = [c for c in (insights.get("cities") or []) if int(c.get("total") or 0) > 0]
    top_cities = sorted(cities, key=lambda c: (float(c.get("avgHealth") or 0), int(c.get("activeCount") or 0)), reverse=True)[:3]
    weak_cities = sorted(cities, key=lambda c: (float(c.get("avgHealth") or 0), -int(c.get("riskCount") or 0)))[:3]
    curr_active = int(curr_funnel.get("l4ActiveOrgans") or 0)
    prev_active = int(prev_funnel.get("l4ActiveOrgans") or 0)
    curr_dau = int(curr_act.get("teacherDau") or curr_act.get("activeTeachers") or 0)
    prev_dau = int(prev_act.get("teacherDau") or prev_act.get("activeTeachers") or 0)
    title = f"高管运营周报（{curr_start.isoformat()} ~ {curr_end.isoformat()}）"
    lines = [
        f"**活跃机构数**：{curr_active} 所（环比 {_fmt_delta(curr_active, prev_active)}）",
        f"**教师活跃指标**：{curr_dau}（环比 {_fmt_delta(curr_dau, prev_dau)}）",
        f"**核心模块覆盖率**：智慧教学 {_fmt_ratio(zhjx_cov, sample_total)} ｜ 观察记录 {_fmt_ratio(gcjl_cov, sample_total)} ｜ 成长册 {_fmt_ratio(jnc_cov, sample_total)}",
        "",
        "**区域健康度 Top 3**",
    ]
    if top_cities:
        for c in top_cities:
            lines.append(f"- {c.get('city')}：均分 {c.get('avgHealth')}（活跃 {c.get('activeCount')}/{c.get('total')}）")
    else:
        lines.append("- 暂无区域数据")
    lines.extend(["", "**待帮扶区域 Top 3**"])
    if weak_cities:
        for c in weak_cities:
            lines.append(f"- {c.get('city')}：均分 {c.get('avgHealth')}（风险 {c.get('riskCount')}/{c.get('total')}）")
    else:
        lines.append("- 暂无待帮扶区域数据")
    base_url = settings.dashboard_public_url.rstrip("/")
    lines.extend(["", f"[打开运营驾驶舱查看详情]({base_url}/)"])
    return title, "\n".join(lines)
