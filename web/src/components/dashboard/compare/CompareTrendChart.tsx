import { useMemo, useState } from 'react'
import { Select } from 'antd'
import dayjs from 'dayjs'
import { useIsSmallScreen } from '../../../hooks/useMediaQuery'
import { useChartPalette } from '../../../hooks/useChartPalette'
import { TOOLTIP_INK, hexToRgba } from '../../../constants/theme'
import type { OrganModuleTrendVO, TimeUnit, UserActivityTrendVO } from '../../../types/statistics'
import type { PeriodPair } from '../../../utils/comparePeriod'
import { asNumber, escapeHtml, formatNumber } from '../../../utils/format'
import { EmptyBlock, SkeletonRows } from '../../ui/StateBlocks'
import { usePanelZoom } from '../../ui/usePanelZoom'
import { useEChart, type EChartOption } from '../echarts'

type ChartMetricKey =
  | 'prodTotal'
  | 'zhjxCount'
  | 'tysgRecordCount'
  | 'jncPageCount'
  | 'gcjlCount'
  | 'aiUseCount'
  | 'loginCount'
  | 'activeTeachers'
  | 'activeUsers'
  | 'avgDurationMinutes'
  | 'activeParents'
  | 'activeOrganCount'

const METRIC_OPTIONS: {
  value: ChartMetricKey
  label: string
  unit: string
  source: 'module' | 'activity'
}[] = [
  { value: 'prodTotal', label: '四大模块总产出', unit: '次/条/页', source: 'module' },
  { value: 'zhjxCount', label: '智慧教学', unit: '次', source: 'module' },
  { value: 'tysgRecordCount', label: '童影拾光动态', unit: '条', source: 'module' },
  { value: 'jncPageCount', label: '成长档案页数', unit: '页', source: 'module' },
  { value: 'gcjlCount', label: '观察记录', unit: '篇', source: 'module' },
  { value: 'aiUseCount', label: 'AI 辅教调用', unit: '次', source: 'module' },
  { value: 'loginCount', label: '教师登录次数', unit: '次', source: 'module' },
  { value: 'activeTeachers', label: '活跃教师人次', unit: '人', source: 'module' },
  { value: 'activeOrganCount', label: '有产出活跃园所', unit: '家', source: 'module' },
  { value: 'activeUsers', label: '日活总用户 (DAU)', unit: '人', source: 'activity' },
  { value: 'activeParents', label: '活跃家长', unit: '人', source: 'activity' },
  { value: 'avgDurationMinutes', label: '实测人均时长', unit: '分钟', source: 'activity' },
]

interface CompareTrendChartProps {
  currTrend: OrganModuleTrendVO[]
  prevTrend: OrganModuleTrendVO[]
  currActivityTrend: UserActivityTrendVO[]
  prevActivityTrend: UserActivityTrendVO[]
  periodPair: PeriodPair
  timeUnit: TimeUnit
  loading: boolean
}

function pickModuleValue(row: OrganModuleTrendVO | undefined, key: ChartMetricKey): number {
  if (!row) return 0
  if (key === 'prodTotal') {
    return (
      asNumber(row.zhjxCount) +
      asNumber(row.tysgRecordCount) +
      asNumber(row.jncPageCount) +
      asNumber(row.gcjlCount)
    )
  }
  return asNumber((row as unknown as Record<string, unknown>)[key])
}

function pickActivityValue(row: UserActivityTrendVO | undefined, key: ChartMetricKey): number {
  if (!row) return 0
  return asNumber((row as unknown as Record<string, unknown>)[key])
}

export default function CompareTrendChart({
  currTrend,
  prevTrend,
  currActivityTrend,
  prevActivityTrend,
  periodPair,
  timeUnit,
  loading,
}: CompareTrendChartProps) {
  const [metricKey, setMetricKey] = useState<ChartMetricKey>('prodTotal')
  const zoom = usePanelZoom('双期走势叠加对比')
  const isMobile = useIsSmallScreen()
  const { palette, tooltip } = useChartPalette()

  const metricMeta = METRIC_OPTIONS.find((m) => m.value === metricKey) ?? METRIC_OPTIONS[0]

  const aligned = useMemo(() => {
    const buildSlotMap = <T extends { statPeriod: string }>(
      rows: T[],
      startStr: string,
      pick: (row: T) => number,
    ) => {
      const map = new Map<number, { label: string; val: number }>()
      const base = dayjs(startStr)
      for (const row of rows) {
        const raw = String(row.statPeriod)
        let idx = -1
        if (timeUnit === 'DAY') {
          const d = dayjs(raw)
          if (d.isValid() && base.isValid()) idx = d.diff(base, 'day')
        } else if (timeUnit === 'MONTH') {
          const [y, m] = raw.split('-').map(Number)
          if (Number.isFinite(y) && Number.isFinite(m) && base.isValid()) {
            idx = (y - base.year()) * 12 + (m - (base.month() + 1))
          }
        } else {
          const y = Number(raw)
          if (Number.isFinite(y) && base.isValid()) idx = y - base.year()
        }
        if (idx >= 0) {
          map.set(idx, { label: raw, val: pick(row) })
        }
      }
      return map
    }

    const slotCount =
      timeUnit === 'DAY'
        ? Math.max(periodPair.currDays, periodPair.prevDays)
        : timeUnit === 'MONTH'
          ? Math.max(
              1,
              (dayjs(periodPair.currEnd).year() - dayjs(periodPair.currStart).year()) * 12 +
                (dayjs(periodPair.currEnd).month() - dayjs(periodPair.currStart).month()) +
                1,
              (dayjs(periodPair.prevEnd).year() - dayjs(periodPair.prevStart).year()) * 12 +
                (dayjs(periodPair.prevEnd).month() - dayjs(periodPair.prevStart).month()) +
                1,
            )
          : Math.max(
              1,
              dayjs(periodPair.currEnd).year() - dayjs(periodPair.currStart).year() + 1,
              dayjs(periodPair.prevEnd).year() - dayjs(periodPair.prevStart).year() + 1,
            )

    const cMap =
      metricMeta.source === 'activity'
        ? buildSlotMap(currActivityTrend, periodPair.currStart, (r) => pickActivityValue(r, metricKey))
        : buildSlotMap(currTrend, periodPair.currStart, (r) => pickModuleValue(r, metricKey))
    const pMap =
      metricMeta.source === 'activity'
        ? buildSlotMap(prevActivityTrend, periodPair.prevStart, (r) => pickActivityValue(r, metricKey))
        : buildSlotMap(prevTrend, periodPair.prevStart, (r) => pickModuleValue(r, metricKey))

    if (cMap.size === 0 && pMap.size === 0) return []

    const formatExpectedLabel = (startStr: string, offset: number) => {
      const base = dayjs(startStr)
      if (!base.isValid()) return '—'
      if (timeUnit === 'MONTH') return base.add(offset, 'month').format('YYYY-MM')
      if (timeUnit === 'YEAR') return base.add(offset, 'year').format('YYYY')
      return base.add(offset, 'day').format('YYYY-MM-DD')
    }

    return Array.from({ length: slotCount }, (_, idx) => {
      const c = cMap.get(idx)
      const p = pMap.get(idx)
      return {
        slot: `${timeUnit === 'MONTH' ? 'M' : timeUnit === 'YEAR' ? 'Y' : 'D'}${idx + 1}`,
        currLabel: c?.label ?? formatExpectedLabel(periodPair.currStart, idx),
        prevLabel: p?.label ?? formatExpectedLabel(periodPair.prevStart, idx),
        currVal: c?.val ?? 0,
        prevVal: p?.val ?? 0,
      }
    })
  }, [
    currTrend,
    prevTrend,
    currActivityTrend,
    prevActivityTrend,
    periodPair,
    metricKey,
    metricMeta.source,
    timeUnit,
  ])

  const option = useMemo<EChartOption | null>(() => {
    if (!aligned.length) return null
    return {
      tooltip: {
        ...tooltip,
        trigger: 'axis',
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? (params as Array<{ dataIndex?: number }>) : []
          if (!list.length) return ''
          const idx = list[0].dataIndex ?? 0
          const pt = aligned[idx]
          if (!pt) return ''
          const diff = pt.currVal - pt.prevVal
          const pct =
            pt.prevVal > 0
              ? `${diff >= 0 ? '+' : ''}${((diff / pt.prevVal) * 100).toFixed(1)}%`
              : pt.currVal > 0
                ? '新增'
                : '0.0%'
          const diffColor = diff >= 0 ? TOOLTIP_INK.green : TOOLTIP_INK.amber
          return `
            <div style="font-size:12px;line-height:1.6;min-width:160px;max-width:min(260px,78vw);color:${TOOLTIP_INK.body};">
              <div style="font-weight:700;color:${TOOLTIP_INK.title};margin-bottom:4px;border-bottom:1px solid ${TOOLTIP_INK.divider};padding-bottom:4px;">
                ${escapeHtml(metricMeta.label)} · ${escapeHtml(pt.slot)}
              </div>
              <div style="display:flex;justify-content:space-between;gap:12px;">
                <span>本期（${escapeHtml(pt.currLabel)}）：</span>
                <strong>${formatNumber(pt.currVal)} ${metricMeta.unit}</strong>
              </div>
              <div style="display:flex;justify-content:space-between;gap:12px;color:${TOOLTIP_INK.muted};">
                <span>对比期（${escapeHtml(pt.prevLabel)}）：</span>
                <strong>${formatNumber(pt.prevVal)} ${metricMeta.unit}</strong>
              </div>
              <div style="border-top:1px dashed ${TOOLTIP_INK.divider};margin-top:4px;padding-top:4px;display:flex;justify-content:space-between;color:${diffColor};">
                <span>变化：</span>
                <strong>${diff >= 0 ? '+' : ''}${formatNumber(diff)}（${pct}）</strong>
              </div>
            </div>
          `
        },
      },
      legend: {
        top: 0,
        right: 0,
        textStyle: { color: palette.slate, fontSize: 12 },
      },
      grid: { left: isMobile ? 8 : 16, right: isMobile ? 12 : 20, top: 44, bottom: 16, containLabel: true },
      xAxis: {
        type: 'category',
        data: aligned.map((a) => a.slot),
        axisLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontSize: 11, interval: isMobile ? 'auto' : 0 },
      },
      yAxis: {
        type: 'value',
        minInterval: metricKey === 'avgDurationMinutes' ? undefined : 1,
        splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
        axisLabel: { color: palette.muted, fontSize: 11 },
      },
      series: [
        {
          name: '本期',
          type: 'line',
          smooth: 0.3,
          symbolSize: 6,
          lineStyle: { color: palette.brand, width: 2.5 },
          itemStyle: { color: palette.brand },
          areaStyle: { color: hexToRgba(palette.brand, 0.08) },
          data: aligned.map((a) => a.currVal),
        },
        {
          name: '对比期',
          type: 'line',
          smooth: 0.3,
          symbolSize: 5,
          lineStyle: { color: palette.slate, width: 2, type: 'dashed' },
          itemStyle: { color: palette.slate },
          data: aligned.map((a) => a.prevVal),
        },
      ],
    }
  }, [aligned, metricKey, metricMeta, isMobile, palette, tooltip])

  const chartRef = useEChart(option)
  const chartRefZoom = useEChart(zoom.zoomed ? option : null, undefined, { disableAnimation: true })

  return zoom.wrap((expanded) => (
    <div className="cockpit-panel" style={{ marginBottom: 14 }}>
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">双期走势叠加对比</div>
          <div className="cockpit-panel__subtitle">实线为本期、虚线为对比期，按周期序号（D1..Dn）对齐</div>
        </div>
        <div className="cockpit-panel__actions" style={isMobile ? { width: '100%' } : undefined}>
          <Select
            size="small"
            aria-label="双期走势对比指标"
            value={metricKey}
            onChange={setMetricKey}
            options={METRIC_OPTIONS}
            style={{ width: isMobile ? undefined : 170, flex: isMobile ? 1 : undefined, minWidth: 0 }}
          />
          {zoom.zoomButton}
        </div>
      </div>

      {loading && !option ? (
        <SkeletonRows rows={5} />
      ) : !option ? (
        <EmptyBlock title="暂无双期走势数据" description="请尝试调整日期范围或清空部分筛选条件" compact />
      ) : (
        <div ref={expanded ? chartRefZoom : chartRef} className="cockpit-zoom-fill compare-trend-chart" />
      )}
    </div>
  ))
}
