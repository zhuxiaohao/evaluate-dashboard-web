import dayjs from 'dayjs'
import { describe, expect, it } from 'vitest'
import { resolveInitialDateRange } from './dashboardInit'

const FALLBACK: [string, string] = ['2026-12-01', '2026-12-07']

describe('dashboardInit 属性测试（PT-06）', () => {
  const invalidCases: Array<[string, string]> = [
    ['2026-02-31', '2026-03-05'],
    ['2026-04-31', '2026-05-01'],
    ['2026-13-01', '2026-12-31'],
    ['2026-00-10', '2026-01-10'],
    ['2026-12-10', '2026-12-01'],
    ['2026-2-1', '2026-02-05'],
    ['not-a-date', '2026-12-07'],
    ['2026-12-01', ''],
  ]

  it.each(invalidCases)('非法或倒序日期区间 (%s, %s) 一律回退 fallback', (start, end) => {
    const sp = new URLSearchParams({ start, end })
    expect(resolveInitialDateRange(sp, FALLBACK)).toEqual(FALLBACK)
  })

  it('range=all 时返回 null', () => {
    const sp = new URLSearchParams({ range: 'all', start: '2026-01-01', end: '2026-01-02' })
    expect(resolveInitialDateRange(sp, FALLBACK)).toBeNull()
  })

  it('随机生成 100 组合法日期区间，返回值均满足格式合法、真实存在且 start <= end', () => {
    let seed = 42
    const next = () => {
      seed = (1664525 * seed + 1013904223) >>> 0
      return seed / 0x100000000
    }
    const base = dayjs('2024-01-01')
    for (let i = 0; i < 100; i++) {
      const a = Math.floor(next() * 1000)
      const b = a + Math.floor(next() * 120)
      const start = base.add(a, 'day').format('YYYY-MM-DD')
      const end = base.add(b, 'day').format('YYYY-MM-DD')
      const result = resolveInitialDateRange(new URLSearchParams({ start, end }), FALLBACK)
      expect(result).toEqual([start, end])
      expect(result![0] <= result![1]).toBe(true)
    }
  })
})
