import { describe, expect, it } from 'vitest'
import { computeMetricDelta, resolveComparePeriodPair } from './comparePeriod'

describe('comparePeriod 属性测试（PT-13）', () => {
  const values = [-1e6, -1, -0, 0, 0.01, 1, 1e6, NaN, Infinity, -Infinity]
  const kinds: Array<'count' | 'rate' | 'avg'> = ['count', 'rate', 'avg']

  it('PT-13：任意 (curr, prev, kind) 组合下 pct 必为 null 或有限数，且文案不含 Infinity/NaN', () => {
    for (const kind of kinds) {
      for (const curr of values) {
        for (const prev of values) {
          const res = computeMetricDelta(curr, prev, kind, '次')
          if (res.pct !== null) {
            expect(Number.isFinite(res.pct)).toBe(true)
          }
          expect(res.pctText).not.toMatch(/Infinity|NaN/)
          expect(res.deltaText).not.toMatch(/Infinity|NaN/)
        }
      }
    }
  })

  it('PT-13 特例：prev === 0 && curr < 0 时 pct 为 null、dir 为 down', () => {
    const res = computeMetricDelta(-5, 0, 'count', '次')
    expect(res.pct).toBeNull()
    expect(res.dir).toBe('down')
    expect(res.pctText).toBe('上期为0')
  })

  it('resolveComparePeriodPair 任意输入区间均保证 currStart <= currEnd 且 prevStart <= prevEnd', () => {
    const pairs: Array<[string, string] | null> = [
      null,
      ['2026-12-01', '2026-12-07'],
      ['2026-12-10', '2026-12-01'],
      ['2026-02-01', '2026-02-28'],
      ['invalid', '2026-12-01'],
    ]
    for (const pair of pairs) {
      for (const mode of ['pop', 'yoy', 'mom', 'custom'] as const) {
        const res = resolveComparePeriodPair(pair, mode, 'DAY', ['2026-11-10', '2026-11-01'])
        expect(res.currStart <= res.currEnd).toBe(true)
        expect(res.prevStart <= res.prevEnd).toBe(true)
        expect(res.currDays).toBeGreaterThanOrEqual(1)
        expect(res.prevDays).toBeGreaterThanOrEqual(1)
      }
    }
  })
})
