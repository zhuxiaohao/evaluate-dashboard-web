import { CHART_BAR_RADIUS } from '../../../constants/theme'
import type { ChartThemePalette, ChartTooltipConfig } from '../../../hooks/useChartPalette'
import type { CockpitInsightsVO, ZhjxActivityVO, ZhjxCourseVO } from '../../../types/statistics'
import { asNumber, displayText, escapeHtml, formatNumber } from '../../../utils/format'
import type { EChartOption } from '../echarts'
import type { CityAggregate, buildRadarFromInsights } from '../metrics'

// 热门活动默认全量展开（通常几十项，一次取满）；热门课程数量大，仍按 10 门分批
export const COURSE_PAGE_SIZE = 10

export type RadarData = ReturnType<typeof buildRadarFromInsights>
export type CityRow = CityAggregate

export interface CityPulseChartTheme {
  palette: ChartThemePalette
  tooltip: ChartTooltipConfig
}

export function badgeOf(
  insights: CockpitInsightsVO | null | undefined,
  matrix: unknown[],
  matrixTotal: number,
  requireCitySample = false,
): string {
  const valid = insights?.cities?.length && insights?.sampleCount
  if (insights && (requireCitySample ? valid : insights.sampleCount)) {
    return `全量 ${formatNumber(insights.sampleCount)} 家`
  }
  return matrixTotal > 0 && matrix.length >= matrixTotal
    ? `全量 ${formatNumber(matrix.length)} 家`
    : `前 ${formatNumber(matrix.length)} / ${formatNumber(matrixTotal)} 家样本`
}

export function buildRadarOption(
  radar: RadarData,
  matrixLength: number,
  radarMode: 'tier' | 'city',
  activeCityA: CityRow | undefined,
  activeCityB: CityRow | undefined,
  theme: CityPulseChartTheme,
): EChartOption | null {
  const { palette, tooltip } = theme
  if (radarMode === 'city') {
    if (!activeCityA || !activeCityB) return null
    const metricsOf = (c: CityRow) => [
      c.total > 0 ? (c.activeCount / c.total) * 100 : 0,
      c.total > 0 ? (c.healthyCount / c.total) * 100 : 0,
      asNumber(c.avgHealth),
      c.total > 0 ? Math.min(100, (c.totalDeliverables / c.total / 50) * 100) : 0,
    ]
    return {
      animation: true,
      animationDuration: 360,
      animationEasing: 'cubicOut',
      tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: {
        type: 'scroll',
        bottom: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: palette.slate, fontSize: 12 },
      },
      grid: { left: 12, right: 18, top: 14, bottom: 38, containLabel: true },
      xAxis: {
        type: 'value',
        min: 0,
        max: 100,
        splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
        axisLabel: { color: palette.muted, fontSize: 11 },
      },
      yAxis: {
        type: 'category',
        data: ['活跃率(%)', '健康率(%)', '平均健康分', '园均产出指数'],
        axisLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.ink2, fontSize: 12 },
      },
      series: [
        {
          name: activeCityA.city,
          type: 'bar',
          barMaxWidth: 11,
          itemStyle: { color: palette.brand, borderRadius: CHART_BAR_RADIUS.right },
          data: metricsOf(activeCityA).map((v) => Number(v.toFixed(1))),
        },
        {
          name: activeCityB.city,
          type: 'bar',
          barMaxWidth: 11,
          itemStyle: {
            color: palette.teal,
            borderRadius: CHART_BAR_RADIUS.right,
            decal: {
              symbol: 'rect',
              rotation: Math.PI / 4,
              dashLineX: 5,
              dashLineY: 5,
              color: 'rgba(255,255,255,0.28)',
            },
          },
          data: metricsOf(activeCityB).map((v) => Number(v.toFixed(1))),
        },
      ],
    }
  }
  if (
    (!radar.healthySampleSize && !radar.riskSampleSize && !matrixLength) ||
    radar.dimensions.every((d) => d.healthyRaw <= 0 && d.riskRaw <= 0)
  ) {
    return null
  }
  const healthyName = `A/B 健康标杆 (${radar.healthySampleSize} 所)`
  const riskName = `C/D 待跟进园所 (${radar.riskSampleSize} 所)`
  return {
    animation: true,
    animationDuration: 360,
    animationEasing: 'cubicOut',
    tooltip: {
      ...tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = Array.isArray(params)
          ? (params as Array<{ seriesName?: string; value?: number; dataIndex?: number }>)
          : []
        const idx = list[0]?.dataIndex ?? 0
        const dim = radar.dimensions[idx]
        if (!dim) return ''
        const rows = list
          .map((item) => {
            const isHealthy = (item.seriesName ?? '').startsWith('A/B')
            const rawVal = isHealthy ? dim.healthyRaw : dim.riskRaw
            return `<div style="display:flex;justify-content:space-between;gap:18px"><span>${escapeHtml(item.seriesName ?? '')}</span><b>指数 ${Number(item.value ?? 0).toFixed(0)}（园均 ${rawVal.toFixed(1)}）</b></div>`
          })
          .join('')
        return `<div style="margin-bottom:4px;font-weight:600">${escapeHtml(dim.label)}</div>${rows}`
      },
    },
    legend: {
      bottom: 0,
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: palette.slate, fontSize: 11 },
    },
    grid: { left: 46, right: 18, top: 26, bottom: 46 },
    xAxis: {
      type: 'category',
      data: radar.dimensions.map((d) => d.label),
      axisLabel: { color: palette.ink2, fontSize: 11 },
      axisTick: { show: false },
      axisLine: { lineStyle: { color: palette.line } },
    },
    yAxis: {
      type: 'value',
      max: 100,
      axisLabel: { color: palette.muted, fontSize: 11 },
      splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
    },
    series: [
      {
        name: healthyName,
        type: 'bar',
        data: radar.dimensions.map((d) => d.healthyNorm),
        barMaxWidth: 24,
        itemStyle: { color: palette.success, borderRadius: CHART_BAR_RADIUS.top },
      },
      {
        name: riskName,
        type: 'bar',
        data: radar.dimensions.map((d) => d.riskNorm),
        barMaxWidth: 24,
        itemStyle: {
          color: palette.warning,
          borderRadius: CHART_BAR_RADIUS.top,
          decal: {
            symbol: 'rect',
            rotation: -Math.PI / 4,
            dashLineX: 5,
            dashLineY: 5,
            color: 'rgba(255,255,255,0.28)',
          },
        },
      },
    ],
  }
}

export function buildCityOption(cities: CityRow[], theme: CityPulseChartTheme): EChartOption | null {
  if (!cities.length) return null
  const { palette, tooltip } = theme
  const reversed = [...cities].reverse()
  return {
    animation: true,
    animationDuration: 360,
    animationEasing: 'cubicOut',
    tooltip: {
      ...tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : []
        const idx = (list[0] as { dataIndex?: number } | undefined)?.dataIndex ?? 0
        const row = reversed[idx]
        if (!row) return ''
        return [
          `<strong>${escapeHtml(row.city)}</strong>`,
          `园所总数：${row.total} 所（活跃 ${row.activeCount}）`,
          `A/B 健康：${row.healthyCount} 所 · C/D 待跟进：${row.riskCount} 所`,
          `操作量合计：${formatNumber(row.totalDeliverables)} 次操作 · 均分 ${asNumber(row.avgHealth).toFixed(1)}`,
        ].join('<br/>')
      },
    },
    legend: {
      top: 0,
      right: 0,
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: palette.slate, fontSize: 12 },
    },
    grid: { left: 12, right: reversed.length > 10 ? 36 : 24, top: 32, bottom: 18, containLabel: true },
    dataZoom:
      reversed.length > 10
        ? [
            {
              type: 'inside',
              yAxisIndex: 0,
              startValue: Math.max(0, reversed.length - 10),
              endValue: reversed.length - 1,
              zoomOnMouseWheel: false,
              moveOnMouseWheel: true,
            },
            {
              type: 'slider',
              yAxisIndex: 0,
              right: 4,
              width: 12,
              startValue: Math.max(0, reversed.length - 10),
              endValue: reversed.length - 1,
              showDetail: false,
              brushSelect: false,
            },
          ]
        : undefined,
    xAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
      axisLabel: { color: palette.muted, fontSize: 11 },
    },
    yAxis: {
      type: 'category',
      data: reversed.map((c) => c.city),
      axisLine: { lineStyle: { color: palette.line } },
      axisLabel: { color: palette.ink2, fontSize: 11 },
    },
    series: [
      {
        name: 'A/B 健康',
        type: 'bar',
        stack: 'city',
        barMaxWidth: 16,
        itemStyle: { color: palette.success },
        data: reversed.map((c) => c.healthyCount),
      },
      {
        name: 'C/D 待跟进',
        type: 'bar',
        stack: 'city',
        barMaxWidth: 16,
        itemStyle: {
          color: palette.warning,
          borderRadius: CHART_BAR_RADIUS.right,
          decal: {
            symbol: 'rect',
            rotation: -Math.PI / 4,
            dashLineX: 5,
            dashLineY: 5,
            color: 'rgba(255,255,255,0.28)',
          },
        },
        label: {
          show: true,
          position: 'right',
          color: palette.slate,
          fontSize: 12,
          formatter: (params: unknown) => {
            const idx = (params as { dataIndex?: number }).dataIndex ?? 0
            const item = reversed[idx]
            return item ? `${item.total}所 ›` : ''
          },
        },
        data: reversed.map((c) => c.riskCount),
      },
    ],
  }
}

export interface HotActivityItem {
  activityId?: number
  name: string
  bizType: string
  courseId?: number
  courseName?: string
  themeName?: string
  clicks: number
  users: number
  gardens: number
  durationSeconds: number
}

export function aggregateActivities(activities: ZhjxActivityVO[]): HotActivityItem[] {
  const agg = new Map<string, HotActivityItem>()
  for (const a of activities) {
    const name = a.activityName?.trim() ? displayText(a.activityName.trim()) : `活动#${a.activityId ?? '-'}`
    const key = `${a.activityId ?? name}::${a.bizType ?? ''}`
    const cur = agg.get(key) ?? {
      activityId: a.activityId,
      name,
      bizType: a.bizType ?? '',
      courseId: a.courseId,
      courseName: a.courseName?.trim() || undefined,
      themeName: a.themeName?.trim() || undefined,
      clicks: 0,
      users: 0,
      gardens: 0,
      durationSeconds: 0,
    }
    if (!cur.activityId && a.activityId) cur.activityId = a.activityId
    if (!cur.courseId && a.courseId) cur.courseId = a.courseId
    if (!cur.courseName && a.courseName?.trim()) cur.courseName = a.courseName.trim()
    if (!cur.themeName && a.themeName?.trim()) cur.themeName = a.themeName.trim()
    cur.clicks += asNumber(a.clickCount)
    cur.users += asNumber(a.activeUsers)
    cur.gardens = Math.max(cur.gardens, asNumber(a.gardenCount))
    cur.durationSeconds += asNumber(a.durationSeconds)
    agg.set(key, cur)
  }
  return Array.from(agg.values()).sort((a, b) => b.clicks - a.clicks)
}

export interface HotCourseItem {
  courseId?: number
  name: string
  clicks: number
  users: number
  gardens: number
  durationSeconds: number
  courseViews: number
  activityClicks: number
}

export function aggregateCourses(courses: ZhjxCourseVO[]): HotCourseItem[] {
  return [...courses]
    .map((c) => ({
      courseId: c.courseId,
      name: c.courseName?.trim() ? displayText(c.courseName.trim()) : `课程#${c.courseId ?? '-'}`,
      clicks: asNumber(c.clickCount),
      users: asNumber(c.activeUsers),
      gardens: asNumber(c.gardenCount),
      durationSeconds: asNumber(c.durationSeconds),
      courseViews: asNumber(c.courseViewCount),
      activityClicks: asNumber(c.activityClickCount),
    }))
    .sort((a, b) => b.clicks - a.clicks)
}
