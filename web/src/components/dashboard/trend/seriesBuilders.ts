import { MODULES, MODULE_KEYS, getModulePalette } from '../../../constants/modules'
import { CHART_BAR_RADIUS, hexToRgba } from '../../../constants/theme'
import { asNumber, formatNumber } from '../../../utils/format'
import type { EChartOption } from '../echarts'
import { buildDataZoom, resolveResponsiveGrid } from './responsiveLayout'
import { buildBaseTooltip, buildTrendLegend } from './themeTokens'
import {
  formatActivityTooltip,
  formatBehaviorTooltip,
  formatCompareTooltip,
  formatDauVsLoginTooltip,
  formatLiveLoginTooltip,
  formatWowTooltip,
} from './tooltipFormatter'
import type { BuildTrendOptionParams, TrendThemeTokens, WowMetricItem } from './types'

function categoryXAxis(
  data: string[],
  tokens: TrendThemeTokens,
  fontSize: number,
  rotate: number,
  hideOverlap = false,
) {
  return {
    type: 'category' as const,
    data,
    axisLine: { lineStyle: { color: tokens.line } },
    axisLabel: { color: tokens.muted, fontSize, rotate, ...(hideOverlap ? { hideOverlap: true } : {}) },
  }
}

/** 构造实时登录走势图配置 */
export function buildLiveLoginOption(
  params: BuildTrendOptionParams,
  tokens: TrendThemeTokens,
): EChartOption | null {
  const { liveLoginData, parentActiveByPeriod, containerWidth } = params
  if (!liveLoginData.length) return null
  const rows = [...liveLoginData].sort((a, b) => String(a.statPeriod).localeCompare(String(b.statPeriod)))
  const periods = rows.map((r) => r.statPeriod)
  const parentUv = rows.map((r) => parentActiveByPeriod.get(String(r.statPeriod)) ?? 0)
  const hasParent = parentUv.some((v) => v > 0)
  const layout = resolveResponsiveGrid({
    containerWidth,
    left: 16,
    right: hasParent ? 24 : 16,
    top: 56,
    bottom: 48,
    containLabel: true,
  })
  return {
    animationDuration: 360,
    tooltip: {
      ...buildBaseTooltip('axis', 'shadow'),
      formatter: (p: unknown) => formatLiveLoginTooltip(p, hasParent),
    },
    legend: buildTrendLegend(tokens),
    grid: layout.grid,
    xAxis: categoryXAxis(periods, tokens, layout.labelFontSize, layout.axisRotate, true),
    yAxis: [
      {
        type: 'value',
        name: '人次',
        minInterval: 1,
        splitLine: { lineStyle: { color: tokens.lineSoft, type: 'dashed' } },
        axisLabel: { color: tokens.muted, fontSize: layout.labelFontSize },
      },
      {
        type: 'value',
        name: '人数',
        minInterval: 1,
        splitLine: { show: false },
        axisLabel: { color: tokens.teal, fontSize: layout.labelFontSize },
      },
      ...(hasParent
        ? [
            {
              type: 'value' as const,
              name: '家长(人)',
              position: 'right' as const,
              offset: layout.isNarrow ? 40 : 56,
              minInterval: 1,
              splitLine: { show: false },
              axisLabel: { color: tokens.violet, fontSize: layout.labelFontSize },
              nameTextStyle: { color: tokens.violet, fontSize: layout.labelFontSize },
            },
          ]
        : []),
    ],
    dataZoom: buildDataZoom(rows.length, tokens, true),
    series: [
      {
        name: '登录人次',
        type: 'bar',
        yAxisIndex: 0,
        barMaxWidth: 22,
        itemStyle: { color: hexToRgba(tokens.brand, 0.85), borderRadius: CHART_BAR_RADIUS.top },
        data: rows.map((r) => asNumber(r.loginPv)),
      },
      {
        name: '登录教师',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        symbolSize: 6,
        lineStyle: { width: 2.2, color: tokens.teal },
        itemStyle: { color: tokens.teal },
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
              lineStyle: { width: 2.2, color: tokens.violet },
              itemStyle: { color: tokens.violet },
              data: parentUv,
            },
          ]
        : []),
    ],
  }
}

/** 构造日活与登录对比图配置 */
export function buildDauVsLoginOption(
  params: BuildTrendOptionParams,
  tokens: TrendThemeTokens,
): EChartOption {
  const { userActivities, activityTrend, allMergedPeriods, timeUnit, containerWidth } = params
  const statMap = new Map(userActivities.list.map((item) => [item.statPeriod, item]))
  const actMap = new Map(activityTrend.map((item) => [item.statPeriod, item]))
  const dauUsers = allMergedPeriods.map((p) => asNumber(actMap.get(p)?.activeUsers))
  const loginUsers = allMergedPeriods.map((p) => asNumber(statMap.get(p)?.uv))
  const loginTimes = allMergedPeriods.map((p) => asNumber(statMap.get(p)?.pv))
  const activeLabel =
    timeUnit === 'MONTH' ? '月活人数(MAU)' : timeUnit === 'YEAR' ? '年活人数' : '日活人数(DAU)'
  const layout = resolveResponsiveGrid({ containerWidth, left: 48, right: 24, top: 52, bottom: 54 })
  return {
    animationDuration: 360,
    tooltip: {
      ...buildBaseTooltip('axis', 'shadow'),
      formatter: (p: unknown) =>
        formatDauVsLoginTooltip(p, actMap, dauUsers, loginUsers, loginTimes, activeLabel),
    },
    legend: buildTrendLegend(tokens),
    grid: layout.grid,
    xAxis: categoryXAxis(allMergedPeriods, tokens, layout.labelFontSize, layout.axisRotate, layout.isNarrow),
    yAxis: {
      type: 'value',
      name: '人数 / 人次数',
      minInterval: 1,
      nameTextStyle: { color: tokens.slate, fontSize: layout.labelFontSize },
      splitLine: { lineStyle: { color: tokens.lineSoft, type: 'dashed' } },
      axisLabel: { color: tokens.muted, fontSize: layout.labelFontSize },
    },
    dataZoom: buildDataZoom(allMergedPeriods.length, tokens),
    series: [
      {
        name: activeLabel,
        type: 'bar',
        barMaxWidth: 16,
        barGap: '18%',
        itemStyle: { color: tokens.teal, borderRadius: CHART_BAR_RADIUS.topCompact },
        data: dauUsers,
      },
      {
        name: '登录人数(教师)',
        type: 'bar',
        barMaxWidth: 16,
        itemStyle: { color: tokens.brand, borderRadius: CHART_BAR_RADIUS.topCompact },
        data: loginUsers,
      },
      {
        name: '登录人次数',
        type: 'bar',
        barMaxWidth: 16,
        itemStyle: { color: tokens.info, borderRadius: CHART_BAR_RADIUS.topCompact },
        data: loginTimes,
      },
    ],
  }
}

/** 构造周期环比柱状对比图配置 */
export function buildWowOption(
  params: BuildTrendOptionParams,
  tokens: TrendThemeTokens,
): EChartOption | null {
  const { wowData, sorted, activityTrend, containerWidth } = params
  if (
    !wowData ||
    (!wowData.currTrend.length &&
      !wowData.prevTrend.length &&
      !wowData.currAct.length &&
      !wowData.prevAct.length)
  ) {
    return null
  }
  const sum = (rows: typeof sorted, actRows: typeof activityTrend) => ({
    dau: actRows.reduce((s, r) => s + asNumber(r.activeUsers), 0),
    uv: rows.reduce((s, r) => s + asNumber(r.activeTeachers), 0),
    pv: rows.reduce((s, r) => s + asNumber(r.loginCount), 0),
    zhjx: rows.reduce((s, r) => s + asNumber(r.zhjxCount), 0),
    tysg: rows.reduce((s, r) => s + asNumber(r.tysgRecordCount), 0),
    jnc: rows.reduce((s, r) => s + asNumber(r.jncPageCount), 0),
    gcjl: rows.reduce((s, r) => s + asNumber(r.gcjlCount), 0),
  })
  const curr = sum(wowData.currTrend ?? sorted, wowData.currAct ?? activityTrend)
  const prev = sum(wowData.prevTrend ?? [], wowData.prevAct ?? [])
  const metrics: WowMetricItem[] = [
    { label: '累计日活人次', curr: curr.dau, prev: prev.dau },
    { label: '登录教师人次', curr: curr.uv, prev: prev.uv },
    { label: '登录次数', curr: curr.pv, prev: prev.pv },
    { label: '智慧教学', curr: curr.zhjx, prev: prev.zhjx },
    { label: '童影拾光', curr: curr.tysg, prev: prev.tysg },
    { label: '成长档案', curr: curr.jnc, prev: prev.jnc },
    { label: '观察记录', curr: curr.gcjl, prev: prev.gcjl },
  ]
  const layout = resolveResponsiveGrid({ containerWidth, left: 48, right: 24, top: 48, bottom: 32 })
  return {
    animationDuration: 360,
    tooltip: {
      ...buildBaseTooltip('axis', 'shadow'),
      formatter: (p: unknown) =>
        formatWowTooltip(p, metrics, wowData.currRange ?? '当前', wowData.prevRange ?? '上期'),
    },
    legend: buildTrendLegend(tokens),
    grid: layout.grid,
    xAxis: categoryXAxis(
      metrics.map((m) => m.label),
      tokens,
      layout.labelFontSize,
      layout.axisRotate,
      layout.isNarrow,
    ),
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: tokens.lineSoft, type: 'dashed' } },
      axisLabel: { color: tokens.muted, fontSize: layout.labelFontSize },
    },
    series: [
      {
        name: '上期',
        type: 'bar',
        barMaxWidth: 20,
        itemStyle: { color: hexToRgba(tokens.slate, 0.35), borderRadius: CHART_BAR_RADIUS.topCompact },
        data: metrics.map((m) => m.prev),
      },
      {
        name: '本期',
        type: 'bar',
        barMaxWidth: 20,
        itemStyle: { color: tokens.brand, borderRadius: CHART_BAR_RADIUS.topCompact },
        data: metrics.map((m) => m.curr),
      },
    ],
  }
}

/** 构造模块行为堆叠趋势图配置 */
export function buildBehaviorOption(params: BuildTrendOptionParams, tokens: TrendThemeTokens): EChartOption {
  const { sorted, userActivities, containerWidth } = params
  const modulePalette = getModulePalette(Boolean(params.dark))
  const periods = sorted.map((t) => t.statPeriod)
  const layout = resolveResponsiveGrid({
    containerWidth,
    left: 16,
    right: 32,
    top: 52,
    bottom: 54,
    containLabel: true,
  })
  return {
    animationDuration: 360,
    tooltip: {
      ...buildBaseTooltip('axis', 'shadow'),
      formatter: (p: unknown) => formatBehaviorTooltip(p, userActivities.list),
    },
    legend: buildTrendLegend(
      tokens,
      MODULE_KEYS.map((key) => MODULES[key].label),
    ),
    grid: layout.grid,
    xAxis: categoryXAxis(periods, tokens, layout.labelFontSize, layout.axisRotate, layout.isNarrow),
    yAxis: {
      type: 'value',
      name: '操作次数（混合口径）',
      nameTextStyle: { color: tokens.slate, fontSize: layout.labelFontSize, align: 'left' },
      splitLine: { lineStyle: { color: tokens.lineSoft, type: 'dashed' } },
      axisLabel: { color: tokens.muted, fontSize: layout.labelFontSize },
    },
    dataZoom: buildDataZoom(sorted.length, tokens),
    series: [
      {
        name: MODULES.zhjx.label,
        type: 'bar',
        stack: 'ops',
        barMaxWidth: 24,
        itemStyle: { color: modulePalette.zhjx },
        data: userActivities.list.map((t) => t.zhjxOps),
      },
      {
        name: MODULES.tysg.label,
        type: 'bar',
        stack: 'ops',
        barMaxWidth: 24,
        itemStyle: { color: modulePalette.tysg },
        data: userActivities.list.map((t) => t.tysgOps),
      },
      {
        name: MODULES.jnc.label,
        type: 'bar',
        stack: 'ops',
        barMaxWidth: 24,
        itemStyle: { color: modulePalette.jnc },
        data: userActivities.list.map((t) => t.jncOps),
      },
      {
        name: MODULES.gcjl.label,
        type: 'bar',
        stack: 'ops',
        barMaxWidth: 24,
        itemStyle: { color: modulePalette.gcjl },
        data: userActivities.list.map((t) => t.gcjlOps),
      },
      {
        name: '智能辅教',
        type: 'bar',
        stack: 'ops',
        barMaxWidth: 24,
        itemStyle: { color: tokens.teal, borderRadius: CHART_BAR_RADIUS.topCompact },
        data: userActivities.list.map((t) => t.aiOps),
      },
      {
        name: '全模块操作总量',
        type: 'line',
        smooth: 0.3,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { color: tokens.ink, width: 2 },
        itemStyle: { color: tokens.ink },
        data: userActivities.list.map((t) => t.totalOps),
      },
    ],
  }
}

/** 构造模块产出堆叠与峰值趋势图配置 */
export function buildOutputOption(params: BuildTrendOptionParams, tokens: TrendThemeTokens): EChartOption {
  const { sorted, containerWidth } = params
  const modulePalette = getModulePalette(Boolean(params.dark))
  const periods = sorted.map((t) => t.statPeriod)
  const layout = resolveResponsiveGrid({
    containerWidth,
    left: 16,
    right: 32,
    top: 52,
    bottom: 54,
    containLabel: true,
  })
  return {
    animationDuration: 360,
    tooltip: buildBaseTooltip('axis', 'shadow'),
    legend: buildTrendLegend(
      tokens,
      MODULE_KEYS.map((key) => MODULES[key].label),
    ),
    grid: layout.grid,
    xAxis: categoryXAxis(periods, tokens, layout.labelFontSize, layout.axisRotate, layout.isNarrow),
    yAxis: {
      type: 'value',
      name: '操作次数（混合口径）',
      nameTextStyle: { color: tokens.slate, fontSize: layout.labelFontSize, align: 'left' },
      splitLine: { lineStyle: { color: tokens.lineSoft, type: 'dashed' } },
      axisLabel: { color: tokens.muted, fontSize: layout.labelFontSize },
    },
    dataZoom: buildDataZoom(sorted.length, tokens),
    series: [
      {
        name: MODULES.zhjx.label,
        type: 'bar',
        stack: 'prod',
        barMaxWidth: 24,
        itemStyle: { color: modulePalette.zhjx },
        data: sorted.map((t) => asNumber(t.zhjxCount)),
      },
      {
        name: MODULES.tysg.label,
        type: 'bar',
        stack: 'prod',
        barMaxWidth: 24,
        itemStyle: { color: modulePalette.tysg },
        data: sorted.map((t) => asNumber(t.tysgRecordCount)),
      },
      {
        name: MODULES.jnc.label,
        type: 'bar',
        stack: 'prod',
        barMaxWidth: 24,
        itemStyle: { color: modulePalette.jnc },
        data: sorted.map((t) => asNumber(t.jncPageCount)),
      },
      {
        name: MODULES.gcjl.label,
        type: 'bar',
        stack: 'prod',
        barMaxWidth: 24,
        itemStyle: { color: modulePalette.gcjl, borderRadius: CHART_BAR_RADIUS.topCompact },
        data: sorted.map((t) => asNumber(t.gcjlCount)),
      },
      {
        name: '总产出趋势',
        type: 'line',
        smooth: 0.3,
        symbol: 'circle',
        symbolSize: 6,
        lineStyle: { color: tokens.ink, width: 2 },
        itemStyle: { color: tokens.ink },
        markPoint: {
          symbol: 'roundRect',
          symbolSize: [72, 24],
          symbolOffset: [0, -18],
          label: {
            fontSize: 11,
            fontWeight: 600,
            color: tokens.surface,
            formatter: (p: { value?: unknown }) => formatNumber(asNumber(p.value)),
          },
          itemStyle: { color: tokens.brand, borderRadius: 6 },
          data: [{ type: 'max', name: '峰值' }],
        },
        markLine: {
          symbol: ['none', 'none'],
          label: { position: 'insideEndTop', formatter: '均值 {c}', color: tokens.slate, fontSize: 11 },
          lineStyle: { color: tokens.slate, type: 'dashed' },
          data: [{ type: 'average', name: '期均产出' }],
        },
        data: sorted.map(
          (t) =>
            asNumber(t.zhjxCount) +
            asNumber(t.tysgRecordCount) +
            asNumber(t.jncPageCount) +
            asNumber(t.gcjlCount),
        ),
      },
    ],
  }
}

/** 构造登录频次与实测活跃时长双轴图配置 */
export function buildActivityOption(params: BuildTrendOptionParams, tokens: TrendThemeTokens): EChartOption {
  const { sorted, userActivities, parentActiveByPeriod, realDurationSummary, containerWidth } = params
  const periods = sorted.map((t) => t.statPeriod)
  const parents = periods.map((p) => parentActiveByPeriod.get(p) ?? 0)
  const hasParent = parents.some((v) => v > 0)
  const layout = resolveResponsiveGrid({
    containerWidth,
    left: 16,
    right: hasParent ? 24 : 16,
    top: 62,
    bottom: 48,
    containLabel: true,
  })
  return {
    animationDuration: 360,
    tooltip: {
      ...buildBaseTooltip('axis', 'cross'),
      formatter: (p: unknown) =>
        formatActivityTooltip(p, userActivities.list, realDurationSummary.map, hasParent),
    },
    legend: buildTrendLegend(tokens),
    grid: layout.grid,
    xAxis: categoryXAxis(periods, tokens, layout.labelFontSize, layout.axisRotate, true),
    yAxis: [
      {
        type: 'value',
        name: '登录次数/人数',
        nameTextStyle: { color: tokens.slate, fontSize: layout.labelFontSize },
        splitLine: { lineStyle: { color: tokens.lineSoft, type: 'dashed' } },
        axisLabel: { color: tokens.muted, fontSize: layout.labelFontSize },
      },
      {
        type: 'value',
        name: '时长/频次',
        nameTextStyle: { color: tokens.success, fontSize: layout.labelFontSize },
        splitLine: { show: false },
        axisLabel: { color: tokens.success, fontSize: layout.labelFontSize },
      },
      ...(hasParent
        ? [
            {
              type: 'value' as const,
              name: '家长(人)',
              position: 'right' as const,
              offset: layout.isNarrow ? 40 : 56,
              minInterval: 1,
              splitLine: { show: false },
              axisLabel: { color: tokens.violet, fontSize: layout.labelFontSize },
              nameTextStyle: { color: tokens.violet, fontSize: layout.labelFontSize },
            },
          ]
        : []),
    ],
    dataZoom: buildDataZoom(sorted.length, tokens),
    series: [
      {
        name: '登录次数',
        type: 'bar',
        barMaxWidth: 20,
        itemStyle: { color: hexToRgba(tokens.info, 0.25), borderRadius: CHART_BAR_RADIUS.topCompact },
        data: userActivities.list.map((t) => t.pv),
      },
      {
        name: '活跃教师',
        type: 'line',
        smooth: 0.3,
        symbolSize: 6,
        lineStyle: { color: tokens.info, width: 2.5 },
        itemStyle: { color: tokens.info },
        data: userActivities.list.map((t) => t.uv),
      },
      ...(hasParent
        ? [
            {
              name: '活跃家长',
              type: 'line' as const,
              yAxisIndex: 2,
              smooth: 0.3,
              symbolSize: 6,
              lineStyle: { color: tokens.violet, width: 2.5 },
              itemStyle: { color: tokens.violet },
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
        lineStyle: { color: tokens.warning, width: 2, type: 'dashed' },
        itemStyle: { color: tokens.warning },
        data: userActivities.list.map((t) => t.visitsPerUser),
      },
      {
        name: '实测人均时长(分)',
        type: 'line',
        yAxisIndex: 1,
        smooth: 0.3,
        symbolSize: 6,
        lineStyle: { color: tokens.success, width: 2.5 },
        itemStyle: { color: tokens.success },
        areaStyle: { color: hexToRgba(tokens.success, 0.08) },
        data: userActivities.list.map((t) =>
          asNumber(realDurationSummary.map.get(t.statPeriod)?.avgDurationMinutes),
        ),
      },
    ],
  }
}

/** 构造活跃用户与园所双轴对比图配置 */
export function buildCompareOption(params: BuildTrendOptionParams, tokens: TrendThemeTokens): EChartOption {
  const { sorted, activityTrend, allMergedPeriods, containerWidth } = params
  const statMap = new Map(sorted.map((item) => [item.statPeriod, item]))
  const actMap = new Map(activityTrend.map((item) => [item.statPeriod, item]))
  const totalUsers = allMergedPeriods.map((p) => asNumber(actMap.get(p)?.activeUsers))
  const layout = resolveResponsiveGrid({ containerWidth, left: 48, right: 48, top: 58, bottom: 54 })
  return {
    animationDuration: 360,
    tooltip: {
      ...buildBaseTooltip('axis', 'shadow'),
      formatter: (p: unknown) => formatCompareTooltip(p, totalUsers),
    },
    legend: buildTrendLegend(tokens),
    grid: layout.grid,
    xAxis: categoryXAxis(allMergedPeriods, tokens, layout.labelFontSize, layout.axisRotate, layout.isNarrow),
    yAxis: [
      {
        type: 'value',
        name: '活跃用户(人)',
        nameTextStyle: { color: tokens.slate, fontSize: layout.labelFontSize },
        splitLine: { lineStyle: { color: tokens.lineSoft, type: 'dashed' } },
        axisLabel: { color: tokens.muted, fontSize: layout.labelFontSize },
      },
      {
        type: 'value',
        name: '活跃园所(家)',
        nameTextStyle: { color: tokens.info, fontSize: layout.labelFontSize },
        splitLine: { show: false },
        axisLabel: { color: tokens.info, fontSize: layout.labelFontSize },
      },
    ],
    dataZoom: buildDataZoom(sorted.length, tokens),
    series: [
      {
        name: '活跃教师用户',
        type: 'bar',
        stack: 'users',
        barMaxWidth: 20,
        itemStyle: { color: tokens.brand },
        data: allMergedPeriods.map((p) => asNumber(actMap.get(p)?.activeTeachers)),
      },
      {
        name: '活跃家长用户',
        type: 'bar',
        stack: 'users',
        barMaxWidth: 20,
        itemStyle: { color: tokens.teal, borderRadius: CHART_BAR_RADIUS.top },
        data: allMergedPeriods.map((p) => asNumber(actMap.get(p)?.activeParents)),
      },
      {
        name: '登录园所数',
        type: 'line',
        yAxisIndex: 1,
        smooth: 0.3,
        symbolSize: 6,
        lineStyle: { color: tokens.info, width: 2.2, type: 'dashed' },
        itemStyle: { color: tokens.info },
        data: allMergedPeriods.map((p) => asNumber(statMap.get(p)?.loginOrganCount)),
      },
      {
        name: '有产出园所数',
        type: 'line',
        yAxisIndex: 1,
        smooth: 0.3,
        symbolSize: 6,
        lineStyle: { color: tokens.success, width: 2.5 },
        itemStyle: { color: tokens.success },
        areaStyle: { color: hexToRgba(tokens.success, 0.08) },
        data: allMergedPeriods.map((p) => asNumber(statMap.get(p)?.activeOrganCount)),
      },
    ],
  }
}

/** 构造拾光媒体产出与智能辅教调用图配置 */
export function buildMediaOption(params: BuildTrendOptionParams, tokens: TrendThemeTokens): EChartOption {
  const { sorted, containerWidth } = params
  const modulePalette = getModulePalette(Boolean(params.dark))
  const periods = sorted.map((t) => t.statPeriod)
  const layout = resolveResponsiveGrid({
    containerWidth,
    left: 52,
    right: 52,
    top: 68,
    bottom: sorted.length > 31 ? 54 : 28,
  })
  return {
    animationDuration: 360,
    tooltip: buildBaseTooltip('axis', 'shadow'),
    legend: buildTrendLegend(tokens),
    grid: layout.grid,
    xAxis: categoryXAxis(periods, tokens, layout.labelFontSize, layout.axisRotate, layout.isNarrow),
    yAxis: [
      {
        type: 'value',
        name: '拾光产出',
        nameTextStyle: { color: tokens.slate, fontSize: layout.labelFontSize },
        splitLine: { lineStyle: { color: tokens.lineSoft, type: 'dashed' } },
        axisLabel: { color: tokens.muted, fontSize: layout.labelFontSize },
      },
      {
        type: 'value',
        name: '智能辅教调用',
        nameTextStyle: { color: tokens.violet, fontSize: layout.labelFontSize },
        splitLine: { show: false },
        axisLabel: { color: tokens.violet, fontSize: layout.labelFontSize },
      },
    ],
    dataZoom: buildDataZoom(sorted.length, tokens),
    series: [
      {
        name: '拾光照片',
        type: 'bar',
        stack: 'media',
        barMaxWidth: 22,
        itemStyle: { color: modulePalette.tysg },
        data: sorted.map((t) => asNumber(t.tysgPhotoCount)),
      },
      {
        name: '拾光记录',
        type: 'bar',
        stack: 'media',
        barMaxWidth: 22,
        itemStyle: { color: tokens.info },
        data: sorted.map((t) => asNumber(t.tysgRecordCount)),
      },
      {
        name: '拾光视频',
        type: 'bar',
        stack: 'media',
        barMaxWidth: 22,
        itemStyle: { color: tokens.warning, borderRadius: CHART_BAR_RADIUS.topCompact },
        data: sorted.map((t) => asNumber(t.tysgVideoCount)),
      },
      {
        name: '智能辅教调用',
        type: 'line',
        yAxisIndex: 1,
        smooth: 0.3,
        lineStyle: { color: tokens.violet, width: 2.2 },
        itemStyle: { color: tokens.violet },
        data: sorted.map((t) => asNumber(t.aiUseCount)),
      },
    ],
  }
}
