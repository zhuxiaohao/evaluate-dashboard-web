import { CHART_BAR_RADIUS, TOOLTIP_INK, hexToRgba } from '../../../constants/theme'
import type { ChartThemePalette, ChartTooltipConfig } from '../../../hooks/useChartPalette'
import type { HourlyActivityVO, MinuteOnlineVO } from '../../../types/statistics'
import { asNumber, escapeHtml, formatNumber } from '../../../utils/format'
import type { EChartOption } from '../echarts'

export interface ActivityChartTheme {
  palette: ChartThemePalette
  tooltip: ChartTooltipConfig
}

export function buildHourlyActivityOption(
  hourlyActivity: HourlyActivityVO[],
  prevHourlyActivity: HourlyActivityVO[],
  compareYesterday: boolean,
  theme: ActivityChartTheme,
): EChartOption | null {
  if (!hourlyActivity.length) return null
  const { palette, tooltip } = theme
  // 颜色区角色（教师青 / 家长紫）、形状区口径（柱=活跃，线=登录），避免同一根轴上四组柱挤在一起
  const series: EChartOption['series'] = [
    {
      name: '活跃教师',
      type: 'bar',
      yAxisIndex: 0,
      barMaxWidth: 7,
      itemStyle: { color: palette.teal, borderRadius: CHART_BAR_RADIUS.topCompact },
      data: hourlyActivity.map((h) => asNumber(h.activeTeachers ?? h.activeUsers)),
    },
    {
      name: '活跃家长',
      type: 'bar',
      yAxisIndex: 0,
      barMaxWidth: 7,
      itemStyle: { color: palette.violet, borderRadius: CHART_BAR_RADIUS.topCompact },
      data: hourlyActivity.map((h) => asNumber(h.activeParents)),
    },
    {
      name: '登录教师',
      type: 'line',
      yAxisIndex: 0,
      symbol: 'circle',
      symbolSize: 5,
      lineStyle: { width: 2, color: palette.teal },
      itemStyle: { color: palette.teal },
      data: hourlyActivity.map((h) => asNumber(h.teacherLoginUsers ?? h.loginUsers)),
    },
    {
      name: '登录家长',
      type: 'line',
      yAxisIndex: 0,
      symbol: 'triangle',
      symbolSize: 6,
      lineStyle: { width: 2, type: 'dashed', color: palette.violet },
      itemStyle: { color: palette.violet },
      data: hourlyActivity.map((h) => asNumber(h.parentLoginUsers)),
    },
    {
      name: '教研操作人次',
      type: 'line',
      yAxisIndex: 1,
      smooth: true,
      symbolSize: 4,
      lineStyle: { width: 1.6, color: palette.warning },
      itemStyle: { color: palette.warning },
      data: hourlyActivity.map((h) => asNumber(h.pv)),
    },
    ...(compareYesterday && prevHourlyActivity.length > 0
      ? [
          {
            name: '昨日活跃人数',
            type: 'line' as const,
            yAxisIndex: 0,
            smooth: true,
            symbol: 'none',
            lineStyle: { width: 1.5, type: 'dashed' as const, color: palette.slate },
            itemStyle: { color: palette.slate },
            data: prevHourlyActivity.map((h) => asNumber(h.activeUsers)),
          },
        ]
      : []),
  ]
  return {
    tooltip: {
      ...tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : []
        if (!list.length) return ''
        const header = escapeHtml(
          (list[0] as { axisValueLabel?: string; axisValue?: string }).axisValueLabel ??
            (list[0] as { axisValue?: string }).axisValue ??
            '',
        )
        const rows = list
          .map((item) => {
            const entry = item as { marker?: string; seriesName?: string; value?: number }
            const name = entry.seriesName ?? ''
            const unit = name.includes('操作') ? '人次' : '人'
            return `<div style="display:flex;justify-content:space-between;gap:18px"><span>${entry.marker ?? ''}${escapeHtml(name)}</span><b>${formatNumber(entry.value)} ${unit}</b></div>`
          })
          .join('')
        return `<div style="font-weight:600;margin-bottom:4px">${header}</div>${rows}<div style="margin-top:6px;padding-top:4px;border-top:1px solid ${TOOLTIP_INK.divider};font-size:11px;color:${TOOLTIP_INK.muted}">点击柱条查看该小时明细 ›</div>`
      },
    },
    legend: {
      // 五条系列在窄卡片里会折行压住轴名，单行滚动图例固定占一行
      type: 'scroll',
      top: 0,
      left: 0,
      right: 0,
      itemWidth: 9,
      itemHeight: 9,
      itemGap: 8,
      textStyle: { color: palette.slate, fontSize: 12 },
    },
    grid: { left: 44, right: 46, top: 40, bottom: 28 },
    xAxis: {
      type: 'category',
      data: hourlyActivity.map((h) => `${h.hour}时`),
      axisLine: { lineStyle: { color: palette.line } },
      axisLabel: { color: palette.muted, fontSize: 11, interval: 2 },
    },
    yAxis: [
      {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
        axisLabel: { color: palette.muted, fontSize: 11 },
      },
      {
        type: 'value',
        minInterval: 1,
        splitLine: { show: false },
        axisLabel: { color: palette.warning, fontSize: 11 },
      },
    ],
    series,
  }
}

export function buildMinuteOnlineOption(
  minuteOnline: MinuteOnlineVO[],
  minuteRoleSplitReady: boolean,
  theme: ActivityChartTheme,
): EChartOption | null {
  if (!minuteOnline.length) return null
  const { palette, tooltip } = theme
  const unclassified = minuteOnline.map((m) =>
    Math.max(0, asNumber(m.onlineUsers) - asNumber(m.teacherOnline) - asNumber(m.parentOnline)),
  )
  return {
    tooltip: {
      ...tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : []
        if (!list.length) return ''
        const header = escapeHtml(
          (list[0] as { axisValueLabel?: string; axisValue?: string }).axisValueLabel ??
            (list[0] as { axisValue?: string }).axisValue ??
            '',
        )
        const rows = list
          .map((item) => {
            const entry = item as { marker?: string; seriesName?: string; value?: number }
            return `<div style="display:flex;justify-content:space-between;gap:18px"><span>${entry.marker ?? ''}${escapeHtml(entry.seriesName ?? '')}</span><b>${formatNumber(entry.value)} 人</b></div>`
          })
          .join('')
        return `<div style="font-weight:600;margin-bottom:4px">${header}</div>${rows}`
      },
    },
    legend: minuteRoleSplitReady
      ? {
          type: 'scroll',
          top: 0,
          left: 0,
          right: 0,
          itemWidth: 9,
          itemHeight: 9,
          itemGap: 8,
          textStyle: { color: palette.slate, fontSize: 12 },
        }
      : { show: false },
    grid: { left: 44, right: 16, top: minuteRoleSplitReady ? 32 : 18, bottom: 28 },
    xAxis: {
      type: 'category',
      data: minuteOnline.map((m) => m.minute),
      axisLine: { lineStyle: { color: palette.line } },
      axisLabel: { color: palette.muted, fontSize: 11, interval: 9 },
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
      axisLabel: { color: palette.muted, fontSize: 11 },
    },
    series: minuteRoleSplitReady
      ? [
          {
            name: '在线教师',
            type: 'bar',
            stack: 'online',
            barMaxWidth: 10,
            itemStyle: { color: hexToRgba(palette.teal, 0.9) },
            data: minuteOnline.map((m) => asNumber(m.teacherOnline)),
          },
          {
            name: '在线家长',
            type: 'bar',
            stack: 'online',
            barMaxWidth: 10,
            itemStyle: {
              color: hexToRgba(palette.violet, 0.9),
              decal: {
                symbol: 'rect',
                rotation: Math.PI / 4,
                dashLineX: 5,
                dashLineY: 5,
                color: 'rgba(255,255,255,0.28)',
              },
            },
            data: minuteOnline.map((m) => asNumber(m.parentOnline)),
          },
          {
            // 只有「合计 - 教师 - 家长」的余额才落在这里：上线前的心跳没有角色标记，不能硬算成教师
            name: '未分类',
            type: 'bar',
            stack: 'online',
            barMaxWidth: 10,
            itemStyle: {
              color: hexToRgba(palette.slate, 0.35),
              borderRadius: CHART_BAR_RADIUS.topCompact,
              decal: {
                symbol: 'circle',
                symbolSize: 1,
                dashLineX: 5,
                dashLineY: 5,
                color: 'rgba(255,255,255,0.4)',
              },
            },
            data: unclassified,
          },
        ]
      : [
          {
            name: '实时在线人数',
            type: 'bar',
            barMaxWidth: 8,
            itemStyle: { color: hexToRgba(palette.brand, 0.78), borderRadius: CHART_BAR_RADIUS.topCompact },
            data: minuteOnline.map((m) => asNumber(m.onlineUsers)),
          },
        ],
  }
}
