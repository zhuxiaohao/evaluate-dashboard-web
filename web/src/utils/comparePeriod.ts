import dayjs from 'dayjs'
import type { CompareBaselineMode, CompareCalcMode, CompareMetricRow } from '../types/compare'
import type { TimeUnit } from '../types/statistics'
import { formatNumber } from './format'

export interface PeriodPair {
  currStart: string
  currEnd: string
  prevStart: string
  prevEnd: string
  currDays: number
  prevDays: number
  isEqualLength: boolean
}

export interface DeltaSummary {
  delta: number
  pct: number | null
  deltaText: string
  pctText: string
  dir: 'up' | 'down' | 'flat'
}

/** 计算两个日期区间的天数（含首尾） */
export function countRangeDays(start: string, end: string): number {
  const s = dayjs(start)
  const e = dayjs(end)
  if (!s.isValid() || !e.isValid()) return 1
  return Math.max(1, Math.abs(e.diff(s, 'day')) + 1)
}

/** 判断某区间是否恰好覆盖一个完整自然月 */
function isFullNaturalMonth(start: string, end: string): boolean {
  const s = dayjs(start)
  const e = dayjs(end)
  if (!s.isValid() || !e.isValid()) return false
  return (
    s.format('YYYY-MM-DD') === s.startOf('month').format('YYYY-MM-DD') &&
    e.format('YYYY-MM-DD') === e.endOf('month').format('YYYY-MM-DD') &&
    s.year() === e.year() &&
    s.month() === e.month()
  )
}

/** 根据本期区间与基准模式推算对比期区间 */
export function resolveComparePeriodPair(
  currRange: [string, string] | null,
  baselineMode: CompareBaselineMode,
  timeUnit: TimeUnit,
  customCompareRange?: [string, string] | null,
): PeriodPair {
  const fallbackEnd = dayjs().subtract(1, 'day')
  const rawStart = currRange?.[0] ? dayjs(currRange[0]) : fallbackEnd.subtract(29, 'day')
  const rawEnd = currRange?.[1] ? dayjs(currRange[1]) : fallbackEnd
  let s = rawStart.isValid() ? rawStart : fallbackEnd.subtract(29, 'day')
  let e = rawEnd.isValid() ? rawEnd : fallbackEnd
  if (s.isAfter(e)) {
    const tmp = s
    s = e
    e = tmp
  }
  const currStart = s.format('YYYY-MM-DD')
  const currEnd = e.format('YYYY-MM-DD')
  const currDays = countRangeDays(currStart, currEnd)

  let prevStart: string
  let prevEnd: string

  if (baselineMode === 'custom' && customCompareRange?.[0] && customCompareRange?.[1]) {
    const cs = dayjs(customCompareRange[0])
    const ce = dayjs(customCompareRange[1])
    if (cs.isValid() && ce.isValid()) {
      const ordered = cs.isAfter(ce) ? [ce, cs] : [cs, ce]
      prevStart = ordered[0].format('YYYY-MM-DD')
      prevEnd = ordered[1].format('YYYY-MM-DD')
    } else {
      const pe = s.subtract(1, 'day')
      prevEnd = pe.format('YYYY-MM-DD')
      prevStart = pe.subtract(currDays - 1, 'day').format('YYYY-MM-DD')
    }
  } else if (baselineMode === 'yoy') {
    prevStart = s.subtract(1, 'year').format('YYYY-MM-DD')
    prevEnd = e.subtract(1, 'year').format('YYYY-MM-DD')
  } else if (baselineMode === 'mom') {
    if (isFullNaturalMonth(currStart, currEnd)) {
      const prevMonth = s.subtract(1, 'month')
      prevStart = prevMonth.startOf('month').format('YYYY-MM-DD')
      prevEnd = prevMonth.endOf('month').format('YYYY-MM-DD')
    } else {
      prevStart = s.subtract(1, 'month').format('YYYY-MM-DD')
      prevEnd = e.subtract(1, 'month').format('YYYY-MM-DD')
    }
  } else {
    if (timeUnit === 'MONTH' && isFullNaturalMonth(currStart, currEnd)) {
      const prevMonth = s.subtract(1, 'month')
      prevStart = prevMonth.startOf('month').format('YYYY-MM-DD')
      prevEnd = prevMonth.endOf('month').format('YYYY-MM-DD')
    } else {
      const pe = s.subtract(1, 'day')
      prevEnd = pe.format('YYYY-MM-DD')
      prevStart = pe.subtract(currDays - 1, 'day').format('YYYY-MM-DD')
    }
  }

  const prevDays = countRangeDays(prevStart, prevEnd)
  return {
    currStart,
    currEnd,
    prevStart,
    prevEnd,
    currDays,
    prevDays,
    isEqualLength: currDays === prevDays,
  }
}

/** 计算单组指标的差值、百分比与展示文案 */
export function computeMetricDelta(
  currRaw: number,
  prevRaw: number,
  kind: 'count' | 'rate' | 'avg',
  unit: string,
): DeltaSummary {
  const curr = Number.isFinite(currRaw) ? currRaw : 0
  const prev = Number.isFinite(prevRaw) ? prevRaw : 0
  const delta = curr - prev

  if (kind === 'rate') {
    if (Math.abs(delta) < 0.05) {
      return { delta: 0, pct: 0, deltaText: '0.0 pp', pctText: '持平', dir: 'flat' }
    }
    const sign = delta > 0 ? '+' : ''
    return {
      delta,
      pct: delta,
      deltaText: `${sign}${delta.toFixed(1)} pp`,
      pctText: `${sign}${delta.toFixed(1)} pp`,
      dir: delta > 0 ? 'up' : 'down',
    }
  }

  const formattedDelta =
    kind === 'avg'
      ? `${delta > 0 ? '+' : ''}${delta.toFixed(1)}${unit ? ` ${unit}` : ''}`
      : `${delta > 0 ? '+' : ''}${formatNumber(Math.round(delta))}${unit ? ` ${unit}` : ''}`

  if (prev === 0 && curr === 0) {
    return { delta: 0, pct: 0, deltaText: `0${unit ? ` ${unit}` : ''}`, pctText: '0.0%', dir: 'flat' }
  }
  if (prev === 0) {
    return {
      delta,
      pct: null,
      deltaText: formattedDelta,
      pctText: curr > 0 ? '上期为0 · 新增' : '上期为0',
      dir: curr > 0 ? 'up' : 'down',
    }
  }

  const pct = ((curr - prev) / Math.abs(prev)) * 100
  if (Math.abs(pct) < 0.05 && Math.abs(delta) < 0.05) {
    return { delta: 0, pct: 0, deltaText: `0${unit ? ` ${unit}` : ''}`, pctText: '0.0%', dir: 'flat' }
  }
  return {
    delta,
    pct,
    deltaText: formattedDelta,
    pctText: `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`,
    dir: delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat',
  }
}

/** 构造全模块对比表格行（自动处理日均折算） */
export function buildCompareMetricRow(params: {
  key: string
  groupKey: string
  name: string
  unit: string
  kind: 'count' | 'rate' | 'avg'
  curr: number
  prev: number
  calcMode: CompareCalcMode
  currDays: number
  prevDays: number
  inverse?: boolean
  trackingHint?: string
  scaleToDaily?: boolean
}): CompareMetricRow {
  const shouldScale = params.calcMode === 'daily' && params.scaleToDaily !== false && params.kind === 'count'
  const rawCurr = Number.isFinite(params.curr) ? params.curr : 0
  const rawPrev = Number.isFinite(params.prev) ? params.prev : 0
  const currVal = shouldScale ? rawCurr / Math.max(1, params.currDays) : rawCurr
  const prevVal = shouldScale ? rawPrev / Math.max(1, params.prevDays) : rawPrev
  const evalKind = shouldScale ? 'avg' : params.kind
  const summary = computeMetricDelta(currVal, prevVal, evalKind, params.unit)

  return {
    key: params.key,
    groupKey: params.groupKey,
    name: params.name,
    unit: params.unit,
    kind: evalKind,
    inverse: params.inverse,
    trackingHint: params.trackingHint,
    curr: currVal,
    prev: prevVal,
    delta: summary.delta,
    pct: summary.pct,
    deltaText: summary.deltaText,
    pctText: summary.pctText,
    dir: summary.dir,
  }
}
