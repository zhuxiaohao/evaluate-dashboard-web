import { MODULES } from '../../../constants/modules'
import type { UserActivityTrendVO } from '../../../types/statistics'
import { asNumber, escapeHtml, formatNumber } from '../../../utils/format'
import type { computeDailyUserActivities } from '../metrics'
import { TREND_TOOLTIP_INK } from './themeTokens'
import type { WowMetricItem } from './types'

type DailyActivityRow = ReturnType<typeof computeDailyUserActivities>['list'][number]

/** 生成实时登录走势 Tooltip HTML */
export function formatLiveLoginTooltip(params: unknown, hasParent: boolean): string {
  const items = Array.isArray(params)
    ? (params as Array<{ marker?: string; seriesName?: string; value?: number; axisValue?: string }>)
    : []
  if (!items.length) return ''
  const lines = items.map((p) => {
    const unit = p.seriesName === '登录人次' ? '次' : '人'
    return `<div style="display:flex;justify-content:space-between;gap:16px"><span>${p.marker ?? ''}${escapeHtml(p.seriesName ?? '')}</span><b>${formatNumber(p.value)} ${unit}</b></div>`
  })
  const note = hasParent
    ? `<div style="margin-top:4px;padding-top:4px;border-top:1px dashed ${TREND_TOOLTIP_INK.divider};font-size:10px;color:${TREND_TOOLTIP_INK.muted};line-height:1.5;">* 家长为网关日活口径（当日登录或使用即计活跃），仅覆盖已上报数据源的园所</div>`
    : ''
  return `<div style="font-size:12px;line-height:1.65;min-width:190px;max-width:300px;color:${TREND_TOOLTIP_INK.body};"><div style="font-weight:700;color:${TREND_TOOLTIP_INK.title};margin-bottom:4px;border-bottom:1px solid ${TREND_TOOLTIP_INK.divider};padding-bottom:4px;">${escapeHtml(items[0].axisValue ?? '')}</div>${lines.join('')}${note}</div>`
}

/** 生成日活与登录对比 Tooltip HTML */
export function formatDauVsLoginTooltip(
  params: unknown,
  actMap: Map<string, UserActivityTrendVO>,
  dauUsers: number[],
  loginUsers: number[],
  loginTimes: number[],
  activeUserSeriesLabel: string,
): string {
  const items = Array.isArray(params) ? (params as Array<{ axisValue?: string; dataIndex?: number }>) : []
  if (!items.length) return ''
  const idx = items[0].dataIndex ?? 0
  const period = items[0].axisValue ?? ''
  const act = actMap.get(period)
  const dau = dauUsers[idx] ?? 0
  const uv = loginUsers[idx] ?? 0
  const pv = loginTimes[idx] ?? 0
  const freq = uv > 0 ? (pv / uv).toFixed(1) : '0.0'
  return `<div style="font-size:12px;line-height:1.65;min-width:200px;max-width:300px;color:${TREND_TOOLTIP_INK.body};"><div style="font-weight:700;color:${TREND_TOOLTIP_INK.title};margin-bottom:4px;border-bottom:1px solid ${TREND_TOOLTIP_INK.divider};padding-bottom:4px;">${escapeHtml(period)} · 活跃与登录对比</div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.green};"><span>● ${activeUserSeriesLabel}：</span><strong>${formatNumber(dau)} 人</strong></div>${act ? `<div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.muted};font-size:11px;padding-left:12px;"><span>└ 教师 ${formatNumber(act.activeTeachers)} / 家长 ${formatNumber(act.activeParents)}</span></div>` : ''}<div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.blue};margin-top:2px;"><span>● 登录人数（教师UV）：</span><strong>${formatNumber(uv)} 人</strong></div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.purple};margin-top:2px;"><span>● 登录人次数（PV）：</span><strong>${formatNumber(pv)} 次</strong></div><div style="border-top:1px dashed ${TREND_TOOLTIP_INK.divider};margin-top:4px;padding-top:4px;display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.amber};"><span>人均登录频次：</span><strong>${freq} 次/人</strong></div></div>`
}

/** 生成周期环比对比 Tooltip HTML */
export function formatWowTooltip(
  params: unknown,
  metrics: WowMetricItem[],
  currRange: string,
  prevRange: string,
): string {
  const list = Array.isArray(params) ? (params as Array<{ dataIndex: number }>) : []
  if (!list.length) return ''
  const m = metrics[list[0].dataIndex]
  if (!m) return ''
  const diff = m.curr - m.prev
  const pct =
    m.prev > 0
      ? `${diff >= 0 ? '+' : ''}${((diff / m.prev) * 100).toFixed(1)}%`
      : m.curr > 0
        ? '新增'
        : '0.0%'
  const pctColor = diff >= 0 ? TREND_TOOLTIP_INK.green : TREND_TOOLTIP_INK.amber
  return `<div style="font-size:12px;line-height:1.6;min-width:190px;max-width:300px;color:${TREND_TOOLTIP_INK.body};"><div style="font-weight:700;color:${TREND_TOOLTIP_INK.title};margin-bottom:4px;border-bottom:1px solid ${TREND_TOOLTIP_INK.divider};padding-bottom:4px;">${escapeHtml(m.label)} · 周期环比</div><div style="display:flex;justify-content:space-between;"><span>本期（${escapeHtml(currRange)}）：</span><strong>${formatNumber(m.curr)}</strong></div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.muted};"><span>上期（${escapeHtml(prevRange)}）：</span><strong>${formatNumber(m.prev)}</strong></div><div style="border-top:1px dashed ${TREND_TOOLTIP_INK.divider};margin-top:4px;padding-top:4px;display:flex;justify-content:space-between;color:${pctColor};"><span>环比变化：</span><strong>${diff >= 0 ? '+' : ''}${formatNumber(diff)}（${pct}）</strong></div></div>`
}

/** 生成行为结构堆叠 Tooltip HTML */
export function formatBehaviorTooltip(params: unknown, rows: DailyActivityRow[]): string {
  const list = Array.isArray(params) ? (params as Array<{ dataIndex: number }>) : []
  if (!list.length) return ''
  const d = rows[list[0].dataIndex]
  if (!d) return ''
  return `<div style="font-size:12px;line-height:1.6;min-width:210px;max-width:310px;color:${TREND_TOOLTIP_INK.body};"><div style="font-weight:600;color:${TREND_TOOLTIP_INK.title};margin-bottom:4px;border-bottom:1px solid ${TREND_TOOLTIP_INK.divider};padding-bottom:4px;">${escapeHtml(d.statPeriod)} · 各模块操作与活跃情况</div><div style="color:${TREND_TOOLTIP_INK.body};margin-bottom:6px;">登录教师：<strong style="color:${TREND_TOOLTIP_INK.blue};">${d.uv}</strong> 人 · 登录 <strong style="color:${TREND_TOOLTIP_INK.blue};">${d.pv}</strong> 次（人均 ${d.visitsPerUser} 次）<br/>估算活跃时长：${d.uv > 0 ? `人均约 <strong style="color:${TREND_TOOLTIP_INK.green};">${d.estimatedDurationMinutes}</strong> 分钟 (全网共 ${d.totalDurationHours} 小时)` : `全网约 <strong style="color:${TREND_TOOLTIP_INK.green};">${d.totalDurationHours}</strong> 小时 (暂无登录人数)`}<br/>主要操作：<span style="color:${TREND_TOOLTIP_INK.title};font-weight:500;">${escapeHtml(d.primaryAction)}</span></div><div style="font-weight:600;color:${TREND_TOOLTIP_INK.muted};font-size:11px;margin-bottom:2px;">各模块具体操作内容：</div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.blue};"><span>${MODULES.zhjx.label} (课堂互动)：</span><strong>${d.zhjxOps} 次</strong></div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.green};"><span>${MODULES.tysg.label} (动态/照片/视频)：</span><strong>${d.tysgOps} 次（动态/照片/视频合计）</strong></div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.purple};"><span>${MODULES.jnc.label} (档案编辑)：</span><strong>${d.jncOps} 页</strong></div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.amber};"><span>${MODULES.gcjl.label} (观察记录)：</span><strong>${d.gcjlOps} 篇</strong></div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.cyan};"><span>智能辅教：</span><strong>${d.aiOps} 次</strong></div><div style="border-top:1px dashed ${TREND_TOOLTIP_INK.divider};margin-top:4px;padding-top:4px;display:flex;justify-content:space-between;font-weight:600;color:${TREND_TOOLTIP_INK.title};"><span>全部操作量（含照片视频与 AI）：</span><span>${d.totalOps} 次 (人均 ${d.opsPerUser})</span></div></div>`
}

/** 生成登录频次与实测时长 Tooltip HTML */
export function formatActivityTooltip(
  params: unknown,
  rows: DailyActivityRow[],
  realDurationMap: Map<string, UserActivityTrendVO>,
  hasParent: boolean,
): string {
  const list = Array.isArray(params) ? (params as Array<{ dataIndex: number }>) : []
  if (!list.length) return ''
  const d = rows[list[0].dataIndex]
  if (!d) return ''
  const actPoint = realDurationMap.get(d.statPeriod)
  const realAvgMin = asNumber(actPoint?.avgDurationMinutes)
  const realTotalMin = asNumber(actPoint?.totalDurationMinutes)
  return `<div style="font-size:12px;line-height:1.6;min-width:200px;max-width:300px;color:${TREND_TOOLTIP_INK.body};"><div style="font-weight:600;color:${TREND_TOOLTIP_INK.title};margin-bottom:4px;border-bottom:1px solid ${TREND_TOOLTIP_INK.divider};padding-bottom:4px;">${escapeHtml(d.statPeriod)} · 登录频次与实测活跃时长</div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.blue};"><span>本期活跃教师：</span><strong>${d.uv} 人</strong></div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.blue};"><span>本期登录次数：</span><strong>${d.pv} 次</strong></div>${hasParent ? `<div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.purple};margin-top:3px;"><span>本期活跃家长：</span><strong>${formatNumber(asNumber(actPoint?.activeParents))} 人</strong></div>` : ''}<div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.amber};margin-top:3px;"><span>人均登录频次：</span><strong>${d.visitsPerUser} 次/人</strong></div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.green};margin-top:3px;"><span>实测人均活跃时长：</span><strong>${realAvgMin > 0 ? `${realAvgMin.toFixed(1)} 分钟/人` : '暂无实测记录'}</strong></div><div style="display:flex;justify-content:space-between;color:${TREND_TOOLTIP_INK.muted};font-size:11px;margin-top:2px;"><span>实测累计总时长：</span><span>${formatNumber(realTotalMin)} 分钟</span></div><div style="color:${TREND_TOOLTIP_INK.muted};font-size:10px;margin-top:3px;line-height:1.5;">* 来自前端与小程序真实交互心跳及页面停留采集，未接入前的历史周期计为 0${hasParent ? '；家长取网关日活口径，仅覆盖已上报数据源的园所' : ''}</div></div>`
}

/** 生成用户与园所双轴对比 Tooltip HTML */
export function formatCompareTooltip(params: unknown, totalUsers: number[]): string {
  const items = Array.isArray(params) ? params : []
  if (!items.length) return ''
  const first = items[0] as { axisValue?: string; dataIndex?: number }
  const idx = first.dataIndex ?? 0
  const lines = items.map((raw) => {
    const p = raw as { marker?: string; seriesName?: string; value?: number }
    const unit = p.seriesName?.includes('园所') ? '家' : '人'
    return `<div style="display:flex;justify-content:space-between;gap:14px"><span>${p.marker ?? ''}${escapeHtml(p.seriesName ?? '')}</span><b>${formatNumber(p.value)} ${unit}</b></div>`
  })
  lines.push(
    `<div style="margin-top:4px;padding-top:4px;border-top:1px solid ${TREND_TOOLTIP_INK.divider};display:flex;justify-content:space-between;gap:14px;color:${TREND_TOOLTIP_INK.muted}"><span>去重总活跃用户</span><b>${formatNumber(totalUsers[idx])} 人</b></div>`,
  )
  return `<div style="font-weight:700;margin-bottom:6px">${escapeHtml(first.axisValue ?? '')}</div>${lines.join('')}`
}
