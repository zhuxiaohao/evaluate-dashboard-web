import { describe, expect, it } from 'vitest'
import {
  buildCompareMetricRow,
  computeMetricDelta,
  countRangeDays,
  resolveComparePeriodPair,
} from './comparePeriod'

describe('comparePeriod utils', () => {
  it('calculates range days inclusively', () => {
    expect(countRangeDays('2026-12-01', '2026-12-07')).toBe(7)
    expect(countRangeDays('2026-12-07', '2026-12-07')).toBe(1)
  })

  it('resolves pop baseline as adjacent equal-length period', () => {
    const pair = resolveComparePeriodPair(['2026-12-08', '2026-12-14'], 'pop', 'DAY')
    expect(pair).toEqual({
      currStart: '2026-12-08',
      currEnd: '2026-12-14',
      prevStart: '2026-12-01',
      prevEnd: '2026-12-07',
      currDays: 7,
      prevDays: 7,
      isEqualLength: true,
    })
  })

  it('resolves pop full natural month to previous natural month under MONTH unit', () => {
    const pair = resolveComparePeriodPair(['2026-03-01', '2026-03-31'], 'pop', 'MONTH')
    expect(pair.prevStart).toBe('2026-02-01')
    expect(pair.prevEnd).toBe('2026-02-28')
    expect(pair.isEqualLength).toBe(false)
  })

  it('resolves yoy baseline including leap day alignment', () => {
    const pair = resolveComparePeriodPair(['2024-02-29', '2024-02-29'], 'yoy', 'DAY')
    expect(pair.prevStart).toBe('2023-02-28')
    expect(pair.prevEnd).toBe('2023-02-28')
  })

  it('computes percentage-point diff for rate metrics', () => {
    const res = computeMetricDelta(48.5, 45.0, 'rate', '%')
    expect(res.dir).toBe('up')
    expect(res.deltaText).toBe('+3.5 pp')
    expect(res.pctText).toBe('+3.5 pp')
  })

  it('handles zero baseline gracefully', () => {
    const res = computeMetricDelta(120, 0, 'count', '次')
    expect(res.dir).toBe('up')
    expect(res.pct).toBeNull()
    expect(res.pctText).toBe('上期为0 · 新增')
  })

  it('scales count metrics to daily average when daily mode is selected', () => {
    const row = buildCompareMetricRow({
      key: 'zhjx',
      groupKey: 'modules',
      name: '智慧教学',
      unit: '次',
      kind: 'count',
      curr: 310,
      prev: 280,
      calcMode: 'daily',
      currDays: 31,
      prevDays: 28,
    })
    expect(row.curr).toBe(10)
    expect(row.prev).toBe(10)
    expect(row.dir).toBe('flat')
  })
})
