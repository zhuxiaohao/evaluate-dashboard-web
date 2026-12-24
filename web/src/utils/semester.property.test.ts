import { describe, expect, it } from 'vitest'
import { buildSemesterOptions, resolveDefaultSemester } from './semester'

describe('semester 属性测试（PT-19）', () => {
  it('PT-19：buildSemesterOptions 去重后 value 唯一，且真实学年（含 0/-1）恒排在 unassigned 之前', () => {
    const options = buildSemesterOptions([
      [
        { schoolYearId: null, semesterType: 1, semesterLabel: '未归属上' },
        { schoolYearId: -1, semesterType: 2, semesterLabel: '特殊学年-1' },
        { schoolYearId: 0, semesterType: 1, semesterLabel: '特殊学年0' },
      ],
      [
        { schoolYearId: 2026, semesterType: 1, semesterLabel: '2026上', current: true },
        { schoolYearId: 2026, semesterType: 1, semesterLabel: '2026上重复' },
        { schoolYearId: 2025, semesterType: 2, semesterLabel: '2025下' },
      ],
    ])
    const values = options.map((o) => o.value)
    expect(new Set(values).size).toBe(values.length)
    expect(values[values.length - 1]).toMatch(/^unassigned-/)
    const realPart = values.slice(0, -1)
    for (const v of realPart) {
      expect(v).not.toMatch(/^unassigned-/)
    }
    expect(resolveDefaultSemester(options, '2026-1')).toBe('2026-1')
    expect(resolveDefaultSemester(options, 'missing')).toBe('2026-1')
    expect(resolveDefaultSemester([], null)).toBe('all')
  })
})
