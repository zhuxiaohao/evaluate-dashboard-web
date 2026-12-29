import { MODULES } from '../../constants/modules'
import { MODULE_DECAL, SCREEN, SCREEN_MODULE_COLORS, hexToRgba } from '../../constants/theme'
import type { CockpitCityItemVO, OrganModuleTrendVO } from '../../types/statistics'
import { asNumber, escapeHtml, formatNumber } from '../../utils/format'
import type { EChartOption } from '../dashboard/echarts'

const CONTENT_KEYS: Array<'tysg' | 'jnc' | 'gcjl'> = ['tysg', 'jnc', 'gcjl']

export function buildScreenTrendOption(
  sortedTrend: OrganModuleTrendVO[],
  trendView: 'content' | 'dual',
): EChartOption | null {
  if (!sortedTrend.length) return null
  const hasAnyValue = sortedTrend.some(
    (row) =>
      asNumber(row.tysgRecordCount) > 0 ||
      asNumber(row.jncPageCount) > 0 ||
      asNumber(row.gcjlCount) > 0 ||
      (trendView === 'dual' && asNumber(row.zhjxCount) > 0),
  )
  if (!hasAnyValue) return null
  const contentSeries = CONTENT_KEYS.map((key) => ({
    name: MODULES[key].label,
    type: 'bar' as const,
    stack: 'content',
    yAxisIndex: 0,
    barMaxWidth: 28,
    itemStyle: {
      color: {
        type: 'linear' as const,
        x: 0,
        y: 0,
        x2: 0,
        y2: 1,
        colorStops: [
          { offset: 0, color: SCREEN_MODULE_COLORS[key] },
          { offset: 1, color: hexToRgba(SCREEN_MODULE_COLORS[key], 0.48) },
        ],
      },
      decal: MODULE_DECAL[key],
      borderRadius: key === 'gcjl' ? [4, 4, 0, 0] : 0,
    },
    data: sortedTrend.map((row) =>
      asNumber(row[key === 'tysg' ? 'tysgRecordCount' : key === 'jnc' ? 'jncPageCount' : 'gcjlCount']),
    ),
  }))

  const dualSeries =
    trendView === 'dual'
      ? [
          ...contentSeries,
          {
            name: `${MODULES.zhjx.label}（右轴）`,
            type: 'line' as const,
            yAxisIndex: 1,
            smooth: 0.3,
            symbolSize: 5,
            lineStyle: { color: SCREEN.cyan, width: 2.2 },
            itemStyle: { color: SCREEN.cyan },
            data: sortedTrend.map((row) => asNumber(row.zhjxCount)),
          },
        ]
      : contentSeries

  return {
    animation: true,
    animationDuration: 800,
    animationEasing: 'cubicOut',
    tooltip: {
      ...SCREEN.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow', shadowStyle: { color: hexToRgba(SCREEN.brand, 0.08) } },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : []
        if (!list.length) return ''
        const title = escapeHtml((list[0] as { axisValue?: string }).axisValue ?? '')
        const lines = list.map((item) => {
          const entry = item as { marker?: string; seriesName?: string; value?: number }
          return `<div style="display:flex;justify-content:space-between;gap:26px"><span>${entry.marker ?? ''}${escapeHtml(entry.seriesName ?? '')}</span><b>${formatNumber(entry.value)}</b></div>`
        })
        return `<div style="font-weight:700;margin-bottom:6px">${title}</div>${lines.join('')}`
      },
    },
    legend: {
      top: 0,
      left: 0,
      itemWidth: 12,
      itemHeight: 12,
      itemGap: 14,
      textStyle: { color: SCREEN.textMuted, fontSize: 12 },
    },
    grid: { left: 8, right: trendView === 'dual' ? 14 : 16, top: 46, bottom: 4, containLabel: true },
    xAxis: {
      type: 'category',
      data: sortedTrend.map((row) => row.statPeriod),
      axisLine: SCREEN.axisLine,
      axisTick: { show: false },
      axisLabel: { ...SCREEN.axisLabel, rotate: sortedTrend.length > 14 ? 30 : 0, hideOverlap: true },
    },
    yAxis:
      trendView === 'dual'
        ? [
            {
              type: 'value',
              minInterval: 1,
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: SCREEN.axisLabel,
              splitLine: SCREEN.splitLine,
            },
            {
              type: 'value',
              name: '智慧教学',
              nameTextStyle: { color: SCREEN.cyan, fontSize: 11 },
              minInterval: 1,
              axisLine: { show: false },
              axisTick: { show: false },
              axisLabel: { ...SCREEN.axisLabel, color: SCREEN.cyan },
              splitLine: { show: false },
            },
          ]
        : {
            type: 'value',
            minInterval: 1,
            axisLine: { show: false },
            axisTick: { show: false },
            axisLabel: SCREEN.axisLabel,
            splitLine: SCREEN.splitLine,
          },
    series: dualSeries,
  }
}

export function buildScreenModulePieOption(signals: {
  totalTysgRecord: number
  totalJnc: number
  totalGcjl: number
}): EChartOption | null {
  const values: Record<'tysg' | 'jnc' | 'gcjl', number> = {
    tysg: signals.totalTysgRecord,
    jnc: signals.totalJnc,
    gcjl: signals.totalGcjl,
  }
  const contentSum = CONTENT_KEYS.reduce((sum, key) => sum + values[key], 0)
  if (contentSum <= 0) return null
  return {
    tooltip: {
      ...SCREEN.tooltip,
      trigger: 'item',
      formatter: (params: unknown) => {
        const p = params as { marker?: string; name?: string; value?: number; percent?: number }
        return `${p.marker ?? ''}${escapeHtml(p.name ?? '')}<br/><b>${formatNumber(p.value)}</b> 条产出（占 ${p.percent ?? 0}%）`
      },
    },
    title: {
      text: formatNumber(contentSum),
      subtext: '三大保教产出合计',
      left: '31%',
      top: '39%',
      textAlign: 'center',
      textStyle: { color: SCREEN.text, fontSize: 24, fontWeight: 700 },
      subtextStyle: { color: SCREEN.textMuted, fontSize: 12 },
    },
    legend: {
      orient: 'vertical',
      right: 6,
      top: 'center',
      itemWidth: 12,
      itemHeight: 12,
      itemGap: 14,
      textStyle: { color: SCREEN.text, fontSize: 12 },
      formatter: (name: string) => {
        const matchedKey = CONTENT_KEYS.find((k) => MODULES[k].label === name)
        const val = matchedKey ? values[matchedKey] : 0
        const pct = contentSum > 0 ? ((val / contentSum) * 100).toFixed(1) : '0.0'
        return `${name}  ${formatNumber(val)} (${pct}%)`
      },
    },
    series: [
      {
        type: 'pie' as const,
        radius: ['52%', '76%'],
        center: ['31%', '52%'],
        avoidLabelOverlap: true,
        itemStyle: { borderColor: SCREEN.panel, borderWidth: 2 },
        label: { show: true, formatter: '{d}%', color: SCREEN.textMuted, fontSize: 12 },
        labelLine: { show: true, length: 8, length2: 6, lineStyle: { color: SCREEN.textFaint } },
        data: CONTENT_KEYS.map((key) => ({
          name: MODULES[key].label,
          value: values[key],
          itemStyle: { color: SCREEN_MODULE_COLORS[key], decal: MODULE_DECAL[key] },
        })),
      },
    ],
  }
}

export function buildScreenCityOption(
  rankedCities: CockpitCityItemVO[],
  cityMetric: 'deliverables' | 'perOrgan' | 'activeRate' | 'health',
): EChartOption | null {
  const list = rankedCities
  if (!list.length) return null
  const reversed = [...list].reverse()
  const pickVal = (city: (typeof list)[number]) => {
    if (cityMetric === 'perOrgan')
      return city.total > 0 ? Number((city.totalDeliverables / city.total).toFixed(1)) : 0
    if (cityMetric === 'activeRate')
      return city.total > 0 ? Number(((city.activeCount / city.total) * 100).toFixed(1)) : 0
    if (cityMetric === 'health') return Number(asNumber(city.avgHealth).toFixed(1))
    return city.totalDeliverables
  }
  if (reversed.every((city) => pickVal(city) <= 0)) return null
  const fmtLabel = (v: number) => {
    if (cityMetric === 'perOrgan') return `${v.toFixed(1)}/园`
    if (cityMetric === 'activeRate') return `${v.toFixed(1)}%`
    if (cityMetric === 'health') return `${v.toFixed(1)}分`
    return formatNumber(v)
  }
  return {
    tooltip: {
      ...SCREEN.tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const arr = Array.isArray(params) ? params : []
        const first = arr[0] as { dataIndex?: number; name?: string; value?: number } | undefined
        if (!first) return ''
        const cityRow = reversed[first.dataIndex ?? -1]
        if (!cityRow) {
          return `${escapeHtml(first.name ?? '')}<br/>数值 <b>${fmtLabel(asNumber(first.value))}</b>`
        }
        const activePct = cityRow.total > 0 ? ((cityRow.activeCount / cityRow.total) * 100).toFixed(1) : '0.0'
        const perOrg = cityRow.total > 0 ? (cityRow.totalDeliverables / cityRow.total).toFixed(1) : '0.0'
        return [
          `<strong>${escapeHtml(cityRow.city)}</strong>`,
          `园所总数：${formatNumber(cityRow.total)} 家（活跃 ${formatNumber(cityRow.activeCount)} 家 · ${activePct}%）`,
          `操作量合计：<b>${formatNumber(cityRow.totalDeliverables)}</b> · 园均 ${perOrg} · 均分 ${asNumber(cityRow.avgHealth).toFixed(1)}`,
        ].join('<br/>')
      },
    },
    grid: { left: 8, right: 78, top: 10, bottom: 4, containLabel: true },
    xAxis: {
      type: 'value',
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { show: false },
      splitLine: { show: false },
    },
    yAxis: {
      type: 'category',
      data: reversed.map((city, idx) => `${String(list.length - idx).padStart(2, '0')} ${city.city}`),
      axisLine: { show: false },
      axisTick: { show: false },
      axisLabel: { ...SCREEN.axisLabel, fontSize: 12 },
    },
    series: [
      {
        type: 'bar' as const,
        barWidth: 16,
        data: reversed.map((city) => ({
          value: pickVal(city),
          itemStyle: {
            color: {
              type: 'linear' as const,
              x: 0,
              y: 0,
              x2: 1,
              y2: 0,
              colorStops: [
                { offset: 0, color: hexToRgba(SCREEN.brand, 0.42) },
                { offset: 1, color: SCREEN.cyan },
              ],
            },
            borderRadius: [0, 5, 5, 0],
          },
        })),
        label: {
          show: true,
          position: 'right' as const,
          color: SCREEN.text,
          fontSize: 12,
          formatter: (params: unknown) => `${fmtLabel(asNumber((params as { value?: number }).value))} ›`,
        },
      },
    ],
  }
}
