import { MODULES, MODULE_KEYS } from '../../../constants/modules'
import { CHART_TOOLTIP, PALETTE, TOOLTIP_INK, hexToRgba } from '../../../constants/theme'
import type {
  OrganLoginTrendVO,
  OrganModuleTrendVO,
  TimeUnit,
  UserActivityTrendVO,
} from '../../../types/statistics'
import { asNumber, escapeHtml, formatNumber } from '../../../utils/format'
import type { EChartOption } from '../echarts'
import type { computeDailyUserActivities } from '../metrics'

export type TrendMode =
  'behavior' | 'dauVsLogin' | 'liveLogin' | 'wow' | 'activity' | 'compare' | 'output' | 'media'

const TREND_LEGEND = {
  type: 'scroll' as const,
  top: 0,
  left: 0,
  right: 0,
  itemWidth: 10,
  itemHeight: 10,
  itemGap: 10,
  textStyle: { color: PALETTE.slate, fontSize: 11.5 },
}

export interface BuildTrendOptionParams {
  mode: TrendMode
  sorted: OrganModuleTrendVO[]
  userActivities: ReturnType<typeof computeDailyUserActivities>
  activityTrend: UserActivityTrendVO[]
  parentActiveByPeriod: Map<string, number>
  wowData: {
    currTrend: OrganModuleTrendVO[]
    prevTrend: OrganModuleTrendVO[]
    currAct: UserActivityTrendVO[]
    prevAct: UserActivityTrendVO[]
    currRange: string
    prevRange: string
  } | null
  liveLoginData: OrganLoginTrendVO[]
  allMergedPeriods: string[]
  timeUnit: TimeUnit
  realDurationSummary: { map: Map<string, UserActivityTrendVO>; avgMinutes: number }
}

export function buildTrendChartOption(params: BuildTrendOptionParams): EChartOption | null {
  const {
    mode,
    sorted,
    userActivities,
    activityTrend,
    parentActiveByPeriod,
    wowData,
    liveLoginData,
    allMergedPeriods,
    timeUnit,
    realDurationSummary,
  } = params
  const activePointCount =
    mode === 'dauVsLogin' || mode === 'compare' ? allMergedPeriods.length : sorted.length
  if (mode !== 'wow' && activePointCount === 0) return null
  const periods = sorted.map((t) => t.statPeriod)
  const buildDataZoom = (len: number) => {
    const zStart = len > 31 ? Math.round(((len - 30) / len) * 100) : 0
    return [
      { type: 'inside' as const, start: zStart, end: 100 },
      ...(len > 31
        ? [
            {
              type: 'slider' as const,
              start: zStart,
              end: 100,
              height: 18,
              bottom: 6,
              borderColor: PALETTE.line,
              fillerColor: hexToRgba(PALETTE.info, 0.12),
              handleSize: '85%',
              textStyle: { color: PALETTE.muted, fontSize: 10 },
            },
          ]
        : []),
    ]
  }
  const baseDataZoom = buildDataZoom(sorted.length)

  if (mode === 'liveLogin') {
    if (!liveLoginData.length) return null
    const rows = [...liveLoginData].sort((a, b) => String(a.statPeriod).localeCompare(String(b.statPeriod)))
    const periods = rows.map((r) => r.statPeriod)
    const parentUv = rows.map((r) => parentActiveByPeriod.get(String(r.statPeriod)) ?? 0)
    const hasParent = parentUv.some((v) => v > 0)
    return {
      animationDuration: 360,
      tooltip: {
        ...CHART_TOOLTIP,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const items = Array.isArray(params)
            ? (params as Array<{
                marker?: string
                seriesName?: string
                value?: number
                axisValue?: string
              }>)
            : []
          if (!items.length) return ''
          const lines = items.map((p) => {
            const unit = p.seriesName === '登录人次' ? '次' : '人'
            return `<div style="display:flex;justify-content:space-between;gap:16px"><span>${p.marker ?? ''}${escapeHtml(p.seriesName ?? '')}</span><b>${formatNumber(p.value)} ${unit}</b></div>`
          })
          return `
              <div style="font-size: 12px; line-height: 1.65; min-width: 200px; color: ${TOOLTIP_INK.body};">
                <div style="font-weight: 700; color: ${TOOLTIP_INK.title}; margin-bottom: 4px; border-bottom: 1px solid ${TOOLTIP_INK.divider}; padding-bottom: 4px;">
                  ${escapeHtml(items[0].axisValue ?? '')}
                </div>
                ${lines.join('')}
                ${
                  hasParent
                    ? `<div style="margin-top: 4px; padding-top: 4px; border-top: 1px dashed ${TOOLTIP_INK.divider}; font-size: 10px; color: ${TOOLTIP_INK.muted}; line-height: 1.5;">
                        * 家长为网关日活口径（当日登录或使用即计活跃），仅覆盖已上报数据源的园所
                      </div>`
                    : ''
                }
              </div>
            `
        },
      },
      legend: TREND_LEGEND,
      // 轴名画在网格顶端上方，grid.top 必须给图例留够高度，否则「人数」被图例盖住
      grid: { left: 16, right: hasParent ? 24 : 16, top: 56, bottom: 48, containLabel: true },
      xAxis: {
        type: 'category',
        data: periods,
        axisLine: { lineStyle: { color: PALETTE.line } },
        axisLabel: { color: PALETTE.muted, fontSize: 11, hideOverlap: true },
      },
      yAxis: [
        {
          type: 'value',
          name: '人次',
          minInterval: 1,
          splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
          axisLabel: { color: PALETTE.muted, fontSize: 11 },
        },
        {
          type: 'value',
          name: '人数',
          minInterval: 1,
          splitLine: { show: false },
          axisLabel: { color: PALETTE.teal, fontSize: 11 },
        },
        // 家长人数只有教师的几十分之一，共用一根轴会贴在 0 线上看不出走势，单独给一根右轴
        ...(hasParent
          ? [
              {
                type: 'value' as const,
                name: '家长(人)',
                position: 'right' as const,
                offset: 56,
                minInterval: 1,
                splitLine: { show: false },
                axisLabel: { color: PALETTE.violet, fontSize: 11 },
                nameTextStyle: { color: PALETTE.violet, fontSize: 11 },
              },
            ]
          : []),
      ],
      dataZoom: [
        { type: 'inside', start: 0, end: 100 },
        { type: 'slider', height: 14, bottom: 8 },
      ],
      series: [
        {
          name: '登录人次',
          type: 'bar',
          yAxisIndex: 0,
          barMaxWidth: 22,
          itemStyle: { color: hexToRgba(PALETTE.brand, 0.85), borderRadius: [4, 4, 0, 0] },
          data: rows.map((r) => asNumber(r.loginPv)),
        },
        {
          name: '登录教师',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 6,
          lineStyle: { width: 2.2, color: PALETTE.teal },
          itemStyle: { color: PALETTE.teal },
          data: rows.map((r) => asNumber(r.activeTeacherUv)),
        },
        ...(hasParent
          ? [
              {
                name: '活跃家长',
                type: 'line' as const,
                yAxisIndex: 2,
                smooth: true,
                symbolSize: 6,
                lineStyle: { width: 2.2, color: PALETTE.violet },
                itemStyle: { color: PALETTE.violet },
                data: parentUv,
              },
            ]
          : []),
      ],
    }
  }

  if (mode === 'dauVsLogin') {
    const statMap = new Map(userActivities.list.map((item) => [item.statPeriod, item]))
    const actMap = new Map(activityTrend.map((item) => [item.statPeriod, item]))
    const allPeriods = allMergedPeriods
    const dauUsers = allPeriods.map((p) => asNumber(actMap.get(p)?.activeUsers))
    const loginUsers = allPeriods.map((p) => asNumber(statMap.get(p)?.uv))
    const loginTimes = allPeriods.map((p) => asNumber(statMap.get(p)?.pv))
    const activeUserSeriesLabel =
      timeUnit === 'MONTH' ? '月活人数(MAU)' : timeUnit === 'YEAR' ? '年活人数' : '日活人数(DAU)'

    return {
      animationDuration: 360,
      tooltip: {
        ...CHART_TOOLTIP,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const items = Array.isArray(params)
            ? (params as Array<{ axisValue?: string; dataIndex?: number }>)
            : []
          if (!items.length) return ''
          const idx = items[0].dataIndex ?? 0
          const period = items[0].axisValue ?? ''
          const act = actMap.get(period)
          const dau = dauUsers[idx] ?? 0
          const uv = loginUsers[idx] ?? 0
          const pv = loginTimes[idx] ?? 0
          const freq = uv > 0 ? (pv / uv).toFixed(1) : '0.0'
          return `
              <div style="font-size: 12px; line-height: 1.65; min-width: 220px; color: ${TOOLTIP_INK.body};">
                <div style="font-weight: 700; color: ${TOOLTIP_INK.title}; margin-bottom: 4px; border-bottom: 1px solid ${TOOLTIP_INK.divider}; padding-bottom: 4px;">
                  ${escapeHtml(period)} · 活跃与登录对比
                </div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.green};">
                  <span>● ${activeUserSeriesLabel}：</span><strong>${formatNumber(dau)} 人</strong>
                </div>
                ${
                  act
                    ? `<div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.muted}; font-size: 11px; padding-left: 12px;">
                        <span>└ 教师 ${formatNumber(act.activeTeachers)} / 家长 ${formatNumber(act.activeParents)}</span>
                      </div>`
                    : ''
                }
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.blue}; margin-top: 2px;">
                  <span>● 登录人数（教师UV）：</span><strong>${formatNumber(uv)} 人</strong>
                </div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.purple}; margin-top: 2px;">
                  <span>● 登录人次数（PV）：</span><strong>${formatNumber(pv)} 次</strong>
                </div>
                <div style="border-top: 1px dashed ${TOOLTIP_INK.divider}; margin-top: 4px; padding-top: 4px; display: flex; justify-content: space-between; color: ${TOOLTIP_INK.amber};">
                  <span>人均登录频次：</span><strong>${freq} 次/人</strong>
                </div>
              </div>
            `
        },
      },
      legend: TREND_LEGEND,
      grid: { left: 48, right: 24, top: 52, bottom: 54 },
      xAxis: {
        type: 'category',
        data: allPeriods,
        axisLine: { lineStyle: { color: PALETTE.line } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        name: '人数 / 人次数',
        minInterval: 1,
        nameTextStyle: { color: PALETTE.slate, fontSize: 11 },
        splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      dataZoom: buildDataZoom(allPeriods.length),
      series: [
        {
          name: activeUserSeriesLabel,
          type: 'bar',
          barMaxWidth: 16,
          barGap: '18%',
          itemStyle: { color: PALETTE.teal, borderRadius: [3, 3, 0, 0] },
          data: dauUsers,
        },
        {
          name: '登录人数(教师)',
          type: 'bar',
          barMaxWidth: 16,
          itemStyle: { color: PALETTE.brand, borderRadius: [3, 3, 0, 0] },
          data: loginUsers,
        },
        {
          name: '登录人次数',
          type: 'bar',
          barMaxWidth: 16,
          itemStyle: { color: PALETTE.info, borderRadius: [3, 3, 0, 0] },
          data: loginTimes,
        },
      ],
    }
  }

  if (mode === 'wow') {
    if (!wowData) return null
    if (
      !wowData.currTrend.length &&
      !wowData.prevTrend.length &&
      !wowData.currAct.length &&
      !wowData.prevAct.length
    ) {
      return null
    }
    const sumTrend = (rows: OrganModuleTrendVO[], actRows: UserActivityTrendVO[]) => ({
      dau: actRows.reduce((s, r) => s + asNumber(r.activeUsers), 0),
      uv: rows.reduce((s, r) => s + asNumber(r.activeTeachers), 0),
      pv: rows.reduce((s, r) => s + asNumber(r.loginCount), 0),
      zhjx: rows.reduce((s, r) => s + asNumber(r.zhjxCount), 0),
      tysg: rows.reduce((s, r) => s + asNumber(r.tysgRecordCount), 0),
      jnc: rows.reduce((s, r) => s + asNumber(r.jncPageCount), 0),
      gcjl: rows.reduce((s, r) => s + asNumber(r.gcjlCount), 0),
    })
    const curr = sumTrend(wowData?.currTrend ?? sorted, wowData?.currAct ?? activityTrend)
    const prev = sumTrend(wowData?.prevTrend ?? [], wowData?.prevAct ?? [])
    const metrics = [
      { label: '累计日活人次', curr: curr.dau, prev: prev.dau },
      { label: '登录教师人次', curr: curr.uv, prev: prev.uv },
      { label: '登录次数', curr: curr.pv, prev: prev.pv },
      { label: '智慧教学', curr: curr.zhjx, prev: prev.zhjx },
      { label: '童影拾光', curr: curr.tysg, prev: prev.tysg },
      { label: '成长档案', curr: curr.jnc, prev: prev.jnc },
      { label: '观察记录', curr: curr.gcjl, prev: prev.gcjl },
    ]
    return {
      animationDuration: 360,
      tooltip: {
        ...CHART_TOOLTIP,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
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
          const pctColor = diff >= 0 ? TOOLTIP_INK.green : TOOLTIP_INK.amber
          return `
              <div style="font-size: 12px; line-height: 1.6; min-width: 210px; color: ${TOOLTIP_INK.body};">
                <div style="font-weight: 700; color: ${TOOLTIP_INK.title}; margin-bottom: 4px; border-bottom: 1px solid ${TOOLTIP_INK.divider}; padding-bottom: 4px;">
                  ${escapeHtml(m.label)} · 周期环比
                </div>
                <div style="display: flex; justify-content: space-between;"><span>本期（${escapeHtml(wowData?.currRange ?? '当前')}）：</span><strong>${formatNumber(m.curr)}</strong></div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.muted};"><span>上期（${escapeHtml(wowData?.prevRange ?? '上期')}）：</span><strong>${formatNumber(m.prev)}</strong></div>
                <div style="border-top: 1px dashed ${TOOLTIP_INK.divider}; margin-top: 4px; padding-top: 4px; display: flex; justify-content: space-between; color: ${pctColor};">
                  <span>环比变化：</span><strong>${diff >= 0 ? '+' : ''}${formatNumber(diff)}（${pct}）</strong>
                </div>
              </div>
            `
        },
      },
      legend: TREND_LEGEND,
      grid: { left: 48, right: 24, top: 48, bottom: 32 },
      xAxis: {
        type: 'category',
        data: metrics.map((m) => m.label),
        axisLine: { lineStyle: { color: PALETTE.line } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      series: [
        {
          name: '上期',
          type: 'bar',
          barMaxWidth: 20,
          itemStyle: { color: hexToRgba(PALETTE.slate, 0.35), borderRadius: [3, 3, 0, 0] },
          data: metrics.map((m) => m.prev),
        },
        {
          name: '本期',
          type: 'bar',
          barMaxWidth: 20,
          itemStyle: { color: PALETTE.brand, borderRadius: [3, 3, 0, 0] },
          data: metrics.map((m) => m.curr),
        },
      ],
    }
  }

  if (mode === 'behavior') {
    const zhjx = userActivities.list.map((t) => t.zhjxOps)
    const tysg = userActivities.list.map((t) => t.tysgOps)
    const jnc = userActivities.list.map((t) => t.jncOps)
    const gcjl = userActivities.list.map((t) => t.gcjlOps)
    const ai = userActivities.list.map((t) => t.aiOps)
    const totalOps = userActivities.list.map((t) => t.totalOps)

    return {
      animationDuration: 360,
      tooltip: {
        ...CHART_TOOLTIP,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? (params as Array<{ dataIndex: number }>) : []
          if (list.length === 0) return ''
          const idx = list[0].dataIndex
          const d = userActivities.list[idx]
          if (!d) return ''
          return `
              <div style="font-size: 12px; line-height: 1.6; min-width: 230px; color: ${TOOLTIP_INK.body};">
                <div style="font-weight: 600; color: ${TOOLTIP_INK.title}; margin-bottom: 4px; border-bottom: 1px solid ${TOOLTIP_INK.divider}; padding-bottom: 4px;">
                  ${escapeHtml(d.statPeriod)} · 各模块操作与活跃情况
                </div>
                <div style="color: ${TOOLTIP_INK.body}; margin-bottom: 6px;">
                  登录教师：<strong style="color: ${TOOLTIP_INK.blue};">${d.uv}</strong> 人 · 登录 <strong style="color: ${TOOLTIP_INK.blue};">${d.pv}</strong> 次（人均 ${d.visitsPerUser} 次）<br/>
                  估算活跃时长：${d.uv > 0 ? `人均约 <strong style="color: ${TOOLTIP_INK.green};">${d.estimatedDurationMinutes}</strong> 分钟 (全网共 ${d.totalDurationHours} 小时)` : `全网约 <strong style="color: ${TOOLTIP_INK.green};">${d.totalDurationHours}</strong> 小时 (暂无登录人数)`}<br/>
                  主要操作：<span style="color: ${TOOLTIP_INK.title}; font-weight: 500;">${escapeHtml(d.primaryAction)}</span>
                </div>
                <div style="font-weight: 600; color: ${TOOLTIP_INK.muted}; font-size: 11px; margin-bottom: 2px;">各模块具体操作内容：</div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.blue};">
                  <span>${MODULES.zhjx.label} (课堂互动)：</span><strong>${d.zhjxOps} 次</strong>
                </div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.green};">
                  <span>${MODULES.tysg.label} (动态/照片/视频)：</span><strong>${d.tysgOps} 次（动态/照片/视频合计）</strong>
                </div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.purple};">
                  <span>${MODULES.jnc.label} (档案编辑)：</span><strong>${d.jncOps} 页</strong>
                </div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.amber};">
                  <span>${MODULES.gcjl.label} (观察记录)：</span><strong>${d.gcjlOps} 篇</strong>
                </div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.cyan};">
                  <span>智能辅教：</span><strong>${d.aiOps} 次</strong>
                </div>
                <div style="border-top: 1px dashed ${TOOLTIP_INK.divider}; margin-top: 4px; padding-top: 4px; display: flex; justify-content: space-between; font-weight: 600; color: ${TOOLTIP_INK.title};">
                  <span>全部操作量（含照片视频与 AI）：</span><span>${d.totalOps} 次 (人均 ${d.opsPerUser})</span>
                </div>
              </div>
            `
        },
      },
      // 图例只保留四个模块；辅教与总量线仍可在提示框中查看
      legend: { ...TREND_LEGEND, data: MODULE_KEYS.map((key) => MODULES[key].label) },
      grid: { left: 48, right: 32, top: 52, bottom: 54 },
      xAxis: {
        type: 'category',
        data: periods,
        axisLine: { lineStyle: { color: PALETTE.line } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        name: '操作次数（混合口径）',
        nameTextStyle: { color: PALETTE.slate, fontSize: 11, padding: [0, 0, 0, -10] },
        splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      dataZoom: baseDataZoom,
      series: [
        {
          name: MODULES.zhjx.label,
          type: 'bar',
          stack: 'ops',
          barMaxWidth: 24,
          itemStyle: { color: MODULES.zhjx.color },
          data: zhjx,
        },
        {
          name: MODULES.tysg.label,
          type: 'bar',
          stack: 'ops',
          barMaxWidth: 24,
          itemStyle: { color: MODULES.tysg.color },
          data: tysg,
        },
        {
          name: MODULES.jnc.label,
          type: 'bar',
          stack: 'ops',
          barMaxWidth: 24,
          itemStyle: { color: MODULES.jnc.color },
          data: jnc,
        },
        {
          name: MODULES.gcjl.label,
          type: 'bar',
          stack: 'ops',
          barMaxWidth: 24,
          itemStyle: { color: MODULES.gcjl.color },
          data: gcjl,
        },
        {
          name: '智能辅教',
          type: 'bar',
          stack: 'ops',
          barMaxWidth: 24,
          itemStyle: { color: PALETTE.teal, borderRadius: [3, 3, 0, 0] },
          data: ai,
        },
        {
          name: '全模块操作总量',
          type: 'line',
          smooth: 0.3,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { color: PALETTE.ink, width: 2 },
          itemStyle: { color: PALETTE.ink },
          data: totalOps,
        },
      ],
    }
  }

  if (mode === 'output') {
    const zhjx = sorted.map((t) => asNumber(t.zhjxCount))
    const tysg = sorted.map((t) => asNumber(t.tysgRecordCount))
    const jnc = sorted.map((t) => asNumber(t.jncPageCount))
    const gcjl = sorted.map((t) => asNumber(t.gcjlCount))
    const totalLine = sorted.map(
      (t) =>
        asNumber(t.zhjxCount) +
        asNumber(t.tysgRecordCount) +
        asNumber(t.jncPageCount) +
        asNumber(t.gcjlCount),
    )

    return {
      animationDuration: 360,
      tooltip: {
        ...CHART_TOOLTIP,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      // 图例只保留四个模块；辅教与总量线仍可在提示框中查看
      legend: { ...TREND_LEGEND, data: MODULE_KEYS.map((key) => MODULES[key].label) },
      grid: { left: 48, right: 32, top: 52, bottom: 54 },
      xAxis: {
        type: 'category',
        data: periods,
        axisLine: { lineStyle: { color: PALETTE.line } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        name: '操作次数（混合口径）',
        nameTextStyle: { color: PALETTE.slate, fontSize: 11, padding: [0, 0, 0, -10] },
        splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      dataZoom: baseDataZoom,
      series: [
        {
          name: MODULES.zhjx.label,
          type: 'bar',
          stack: 'prod',
          barMaxWidth: 24,
          itemStyle: { color: MODULES.zhjx.color },
          data: zhjx,
        },
        {
          name: MODULES.tysg.label,
          type: 'bar',
          stack: 'prod',
          barMaxWidth: 24,
          itemStyle: { color: MODULES.tysg.color },
          data: tysg,
        },
        {
          name: MODULES.jnc.label,
          type: 'bar',
          stack: 'prod',
          barMaxWidth: 24,
          itemStyle: { color: MODULES.jnc.color },
          data: jnc,
        },
        {
          name: MODULES.gcjl.label,
          type: 'bar',
          stack: 'prod',
          barMaxWidth: 24,
          itemStyle: { color: MODULES.gcjl.color, borderRadius: [3, 3, 0, 0] },
          data: gcjl,
        },
        {
          name: '总产出趋势',
          type: 'line',
          smooth: 0.3,
          symbol: 'circle',
          symbolSize: 6,
          lineStyle: { color: PALETTE.ink, width: 2 },
          itemStyle: { color: PALETTE.ink },
          markPoint: {
            symbol: 'roundRect',
            symbolSize: [72, 24],
            symbolOffset: [0, -18],
            label: {
              fontSize: 11,
              fontWeight: 600,
              color: PALETTE.surface,
              formatter: (p: { value?: unknown }) => formatNumber(asNumber(p.value)),
            },
            itemStyle: { color: PALETTE.brand, borderRadius: 6 },
            data: [{ type: 'max', name: '峰值' }],
          },
          markLine: {
            symbol: ['none', 'none'],
            label: {
              position: 'insideEndTop',
              formatter: '均值 {c}',
              color: PALETTE.slate,
              fontSize: 11,
            },
            lineStyle: { color: PALETTE.slate, type: 'dashed' },
            data: [{ type: 'average', name: '期均产出' }],
          },
          data: totalLine,
        },
      ],
    }
  }

  if (mode === 'activity') {
    const logins = userActivities.list.map((t) => t.pv)
    const teachers = userActivities.list.map((t) => t.uv)
    const parents = periods.map((p) => parentActiveByPeriod.get(p) ?? 0)
    const hasParent = parents.some((v) => v > 0)
    const visitsPerUser = userActivities.list.map((t) => t.visitsPerUser)
    const realDurationMins = userActivities.list.map((t) =>
      asNumber(realDurationSummary.map.get(t.statPeriod)?.avgDurationMinutes),
    )

    return {
      animationDuration: 360,
      tooltip: {
        ...CHART_TOOLTIP,
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? (params as Array<{ dataIndex: number }>) : []
          if (list.length === 0) return ''
          const idx = list[0].dataIndex
          const d = userActivities.list[idx]
          if (!d) return ''
          const actPoint = realDurationSummary.map.get(d.statPeriod)
          const realAvgMin = asNumber(actPoint?.avgDurationMinutes)
          const realTotalMin = asNumber(actPoint?.totalDurationMinutes)
          return `
              <div style="font-size: 12px; line-height: 1.6; min-width: 210px; color: ${TOOLTIP_INK.body};">
                <div style="font-weight: 600; color: ${TOOLTIP_INK.title}; margin-bottom: 4px; border-bottom: 1px solid ${TOOLTIP_INK.divider}; padding-bottom: 4px;">
                  ${escapeHtml(d.statPeriod)} · 登录频次与实测活跃时长
                </div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.blue};">
                  <span>本期活跃教师：</span><strong>${d.uv} 人</strong>
                </div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.blue};">
                  <span>本期登录次数：</span><strong>${d.pv} 次</strong>
                </div>
                ${
                  hasParent
                    ? `<div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.purple}; margin-top: 3px;">
                        <span>本期活跃家长：</span><strong>${formatNumber(asNumber(actPoint?.activeParents))} 人</strong>
                      </div>`
                    : ''
                }
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.amber}; margin-top: 3px;">
                  <span>人均登录频次：</span><strong>${d.visitsPerUser} 次/人</strong>
                </div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.green}; margin-top: 3px;">
                  <span>实测人均活跃时长：</span><strong>${realAvgMin > 0 ? `${realAvgMin.toFixed(1)} 分钟/人` : '暂无实测记录'}</strong>
                </div>
                <div style="display: flex; justify-content: space-between; color: ${TOOLTIP_INK.muted}; font-size: 11px; margin-top: 2px;">
                  <span>实测累计总时长：</span><span>${formatNumber(realTotalMin)} 分钟</span>
                </div>
                <div style="color: ${TOOLTIP_INK.muted}; font-size: 10px; margin-top: 3px; line-height: 1.5;">
                  * 来自前端与小程序真实交互心跳及页面停留采集，未接入前的历史周期计为 0${hasParent ? '；家长取网关日活口径，仅覆盖已上报数据源的园所' : ''}
                </div>
              </div>
            `
        },
      },
      legend: TREND_LEGEND,
      grid: { left: 16, right: hasParent ? 24 : 16, top: 62, bottom: 48, containLabel: true },
      xAxis: {
        type: 'category',
        data: periods,
        axisLine: { lineStyle: { color: PALETTE.line } },
        axisLabel: { color: PALETTE.muted, fontSize: 11, hideOverlap: true },
      },
      yAxis: [
        {
          type: 'value',
          name: '登录次数/人数',
          nameTextStyle: { color: PALETTE.slate, fontSize: 11 },
          splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
          axisLabel: { color: PALETTE.muted, fontSize: 11 },
        },
        {
          type: 'value',
          name: '时长/频次',
          nameTextStyle: { color: PALETTE.success, fontSize: 11 },
          splitLine: { show: false },
          axisLabel: { color: PALETTE.success, fontSize: 11 },
        },
        // 活跃家长单独一根右轴：和教师人数差两个量级，同轴会压成一条贴底的直线
        ...(hasParent
          ? [
              {
                type: 'value' as const,
                name: '家长(人)',
                position: 'right' as const,
                offset: 56,
                minInterval: 1,
                splitLine: { show: false },
                axisLabel: { color: PALETTE.violet, fontSize: 11 },
                nameTextStyle: { color: PALETTE.violet, fontSize: 11 },
              },
            ]
          : []),
      ],
      dataZoom: baseDataZoom,
      series: [
        {
          name: '登录次数',
          type: 'bar',
          barMaxWidth: 20,
          itemStyle: { color: hexToRgba(PALETTE.info, 0.25), borderRadius: [3, 3, 0, 0] },
          data: logins,
        },
        {
          name: '活跃教师',
          type: 'line',
          smooth: 0.3,
          symbolSize: 6,
          lineStyle: { color: PALETTE.info, width: 2.5 },
          itemStyle: { color: PALETTE.info },
          data: teachers,
        },
        ...(hasParent
          ? [
              {
                name: '活跃家长',
                type: 'line' as const,
                yAxisIndex: 2,
                smooth: 0.3,
                symbolSize: 6,
                lineStyle: { color: PALETTE.violet, width: 2.5 },
                itemStyle: { color: PALETTE.violet },
                data: parents,
              },
            ]
          : []),
        {
          name: '人均频次(次/人)',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.3,
          symbolSize: 5,
          lineStyle: { color: PALETTE.warning, width: 2, type: 'dashed' },
          itemStyle: { color: PALETTE.warning },
          data: visitsPerUser,
        },
        {
          name: '实测人均时长(分)',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.3,
          symbolSize: 6,
          lineStyle: { color: PALETTE.success, width: 2.5 },
          itemStyle: { color: PALETTE.success },
          areaStyle: { color: hexToRgba(PALETTE.moduleTysg, 0.08) },
          data: realDurationMins,
        },
      ],
    }
  }

  if (mode === 'compare') {
    const statMap = new Map(sorted.map((item) => [item.statPeriod, item]))
    const actMap = new Map(activityTrend.map((item) => [item.statPeriod, item]))
    const comparePeriods = allMergedPeriods
    const teacherUsers = comparePeriods.map((p) => asNumber(actMap.get(p)?.activeTeachers))
    const parentUsers = comparePeriods.map((p) => asNumber(actMap.get(p)?.activeParents))
    const totalUsers = comparePeriods.map((p) => asNumber(actMap.get(p)?.activeUsers))
    const loginOrgans = comparePeriods.map((p) => asNumber(statMap.get(p)?.loginOrganCount))
    const activeOrgans = comparePeriods.map((p) => asNumber(statMap.get(p)?.activeOrganCount))

    return {
      animationDuration: 360,
      tooltip: {
        ...CHART_TOOLTIP,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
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
            `<div style="margin-top:4px;padding-top:4px;border-top:1px solid ${TOOLTIP_INK.divider};display:flex;justify-content:space-between;gap:14px;color:${TOOLTIP_INK.muted}"><span>去重总活跃用户</span><b>${formatNumber(totalUsers[idx])} 人</b></div>`,
          )
          return `<div style="font-weight:700;margin-bottom:6px">${escapeHtml(first.axisValue ?? '')}</div>${lines.join('')}`
        },
      },
      legend: TREND_LEGEND,
      grid: { left: 48, right: 48, top: 58, bottom: 54 },
      xAxis: {
        type: 'category',
        data: comparePeriods,
        axisLine: { lineStyle: { color: PALETTE.line } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      yAxis: [
        {
          type: 'value',
          name: '活跃用户(人)',
          nameTextStyle: { color: PALETTE.slate, fontSize: 11 },
          splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
          axisLabel: { color: PALETTE.muted, fontSize: 11 },
        },
        {
          type: 'value',
          name: '活跃园所(家)',
          nameTextStyle: { color: PALETTE.info, fontSize: 11 },
          splitLine: { show: false },
          axisLabel: { color: PALETTE.muted, fontSize: 11 },
        },
      ],
      dataZoom: baseDataZoom,
      series: [
        {
          name: '活跃教师用户',
          type: 'bar',
          stack: 'users',
          barMaxWidth: 20,
          itemStyle: { color: PALETTE.brand },
          data: teacherUsers,
        },
        {
          name: '活跃家长用户',
          type: 'bar',
          stack: 'users',
          barMaxWidth: 20,
          itemStyle: { color: PALETTE.teal, borderRadius: [4, 4, 0, 0] },
          data: parentUsers,
        },
        {
          name: '登录园所数',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.3,
          symbolSize: 6,
          lineStyle: { color: PALETTE.info, width: 2.2, type: 'dashed' },
          itemStyle: { color: PALETTE.info },
          data: loginOrgans,
        },
        {
          name: '有产出园所数',
          type: 'line',
          yAxisIndex: 1,
          smooth: 0.3,
          symbolSize: 6,
          lineStyle: { color: PALETTE.success, width: 2.5 },
          itemStyle: { color: PALETTE.success },
          areaStyle: { color: hexToRgba(PALETTE.success, 0.08) },
          data: activeOrgans,
        },
      ],
    }
  }

  const photos = sorted.map((t) => asNumber(t.tysgPhotoCount))
  const videos = sorted.map((t) => asNumber(t.tysgVideoCount))
  const records = sorted.map((t) => asNumber(t.tysgRecordCount))
  const aiSeries = sorted.map((t) => asNumber(t.aiUseCount))

  return {
    animationDuration: 360,
    tooltip: {
      ...CHART_TOOLTIP,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
    },
    legend: TREND_LEGEND,
    grid: { left: 52, right: 52, top: 68, bottom: sorted.length > 31 ? 54 : 28 },
    xAxis: {
      type: 'category',
      data: periods,
      axisLine: { lineStyle: { color: PALETTE.line } },
      axisLabel: { color: PALETTE.muted, fontSize: 11 },
    },
    yAxis: [
      {
        type: 'value',
        name: '拾光产出',
        nameTextStyle: { color: PALETTE.slate, fontSize: 11 },
        splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      {
        type: 'value',
        name: '智能辅教调用',
        nameTextStyle: { color: PALETTE.violet, fontSize: 11 },
        splitLine: { show: false },
        axisLabel: { color: PALETTE.violet, fontSize: 11 },
      },
    ],
    dataZoom: baseDataZoom,
    series: [
      {
        name: '拾光照片',
        type: 'bar',
        stack: 'media',
        barMaxWidth: 22,
        itemStyle: { color: MODULES.tysg.color },
        data: photos,
      },
      {
        name: '拾光记录',
        type: 'bar',
        stack: 'media',
        barMaxWidth: 22,
        itemStyle: { color: PALETTE.info },
        data: records,
      },
      {
        name: '拾光视频',
        type: 'bar',
        stack: 'media',
        barMaxWidth: 22,
        itemStyle: { color: PALETTE.warning, borderRadius: [3, 3, 0, 0] },
        data: videos,
      },
      {
        name: '智能辅教调用',
        type: 'line',
        yAxisIndex: 1,
        smooth: 0.3,
        lineStyle: { color: PALETTE.violet, width: 2.2 },
        itemStyle: { color: PALETTE.violet },
        data: aiSeries,
      },
    ],
  }
}
