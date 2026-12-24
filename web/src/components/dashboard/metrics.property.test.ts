import { describe, expect, it } from 'vitest'
import type { OrganMatrixRowVO, OrganModuleTrendVO } from '../../types/statistics'
import { buildFunnelDiagnostics, computeHalfPeriodDelta, diagnoseOrganRow } from './metrics'

function createRng(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function makeOrganRow(overrides: Partial<OrganMatrixRowVO> = {}): OrganMatrixRowVO {
  return {
    organId: 1,
    gardenId: 1,
    organName: '测试园',
    gardenName: '测试分园',
    provinceName: '浙江',
    cityName: '杭州',
    salesperson: '张三',
    teacherCount: 10,
    loginCount: 5,
    zhjxCount: 0,
    tysgRecordCount: 0,
    jncPageCount: 0,
    gcjlCount: 0,
    aiUseCount: 0,
    healthScore: 60,
    healthTier: 'C',
    ...overrides,
  } as OrganMatrixRowVO
}

describe('metrics 属性测试（PT-14 / PT-15 / PT-16）', () => {
  it('PT-14：computeHalfPeriodDelta 任意趋势序列（含全 0、负值、空数组）均不输出 Infinity/NaN', () => {
    const rng = createRng(119)
    for (let i = 0; i < 100; i++) {
      const len = Math.floor(rng() * 12)
      const list: OrganModuleTrendVO[] = Array.from({ length: len }, (_, idx) => ({
        statPeriod: `2026-12-${String(idx + 1).padStart(2, '0')}`,
        loginCount: idx < len / 2 && i % 3 === 0 ? 0 : Math.floor((rng() - 0.5) * 40),
        activeTeachers: 0,
        zhjxCount: 0,
        tysgRecordCount: 0,
        tysgPhotoCount: 0,
        tysgVideoCount: 0,
        jncPageCount: 0,
        gcjlCount: 0,
        aiUseCount: 0,
      }))
      const res = computeHalfPeriodDelta(list, (item) => item.loginCount)
      if (res.pct !== null) {
        expect(Number.isFinite(res.pct)).toBe(true)
      }
      expect(res.text).not.toMatch(/Infinity|NaN/)
    }
    const negRes = computeHalfPeriodDelta(
      [
        { statPeriod: '2026-12-01', loginCount: 0 } as OrganModuleTrendVO,
        { statPeriod: '2026-12-02', loginCount: -10 } as OrganModuleTrendVO,
      ],
      (item) => item.loginCount,
    )
    expect(negRes.pct).toBeNull()
    expect(negRes.dir).toBe('down')
    expect(negRes.text).toBe('上期为0')
  })

  it('PT-15：diagnoseOrganRow 任意模块组合下 D 级园所优先级永不低于 85 且不低于同条件 C 级', () => {
    const rng = createRng(115)
    for (let i = 0; i < 200; i++) {
      const common: Partial<OrganMatrixRowVO> = {
        loginCount: Math.floor(rng() * 10),
        zhjxCount: Math.floor(rng() * 5),
        tysgRecordCount: Math.floor(rng() * 5),
        jncPageCount: Math.floor(rng() * 5),
        gcjlCount: Math.floor(rng() * 5),
        aiUseCount: rng() > 0.5 ? 0 : Math.floor(rng() * 5),
      }
      const d = diagnoseOrganRow(makeOrganRow({ ...common, healthTier: 'D' }))
      const c = diagnoseOrganRow(makeOrganRow({ ...common, healthTier: 'C' }))
      expect(d.priorityWeight).toBeGreaterThanOrEqual(85)
      expect(c.priorityWeight).toBeGreaterThanOrEqual(55)
      expect(d.priorityWeight).toBeGreaterThanOrEqual(c.priorityWeight)
    }
  })

  it('PT-16：buildFunnelDiagnostics 任意脏漏斗均满足 rate ∈ [0, 100] 且 dropFromPrev >= 0', () => {
    const cases = [
      { l1TotalOrgans: 0, l2AuthorizedOrgans: 0, l3LoginOrgans: 0, l4ActiveOrgans: 0, l5DeepOrgans: 0 },
      {
        l1TotalOrgans: 100,
        l2AuthorizedOrgans: 120,
        l3LoginOrgans: 80,
        l4ActiveOrgans: 95,
        l5DeepOrgans: 10,
      },
      { l1TotalOrgans: -5, l2AuthorizedOrgans: 10, l3LoginOrgans: 0, l4ActiveOrgans: 5, l5DeepOrgans: 2 },
    ]
    for (const funnel of cases) {
      const steps = buildFunnelDiagnostics(funnel)
      expect(steps).toHaveLength(5)
      for (const s of steps) {
        expect(s.overallRate).toBeGreaterThanOrEqual(0)
        expect(s.overallRate).toBeLessThanOrEqual(100)
        if (s.prevStepRate !== null) {
          expect(s.prevStepRate).toBeGreaterThanOrEqual(0)
          expect(s.prevStepRate).toBeLessThanOrEqual(100)
        }
        expect(s.dropFromPrev).toBeGreaterThanOrEqual(0)
      }
    }
  })
})
