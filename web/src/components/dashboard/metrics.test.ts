import { describe, expect, it } from 'vitest'
import type { OrganMatrixRowVO, OrganModuleTrendVO } from '../../types/statistics'
import {
  buildFunnelDiagnostics,
  buildOrganDisplayLabel,
  calcHalfDelta,
  computeCityAggregates,
  computeCockpitSignals,
  computeDailyUserActivities,
  computeHalfPeriodDelta,
  computeRadarComparison,
  diagnoseOrganRow,
  getRowAiCount,
  getRowProdTotal,
  scatterPointsToMatrixRows,
} from './metrics'

function makeTrendRow(overrides: Partial<OrganModuleTrendVO> = {}): OrganModuleTrendVO {
  return {
    statPeriod: '2026-12-01',
    loginCount: 10,
    activeTeachers: 5,
    zhjxCount: 10,
    tysgRecordCount: 4,
    tysgPhotoCount: 0,
    tysgVideoCount: 0,
    jncPageCount: 2,
    gcjlCount: 1,
    aiUseCount: 3,
    ...overrides,
  }
}

function makeMatrixRow(overrides: Partial<OrganMatrixRowVO> = {}): OrganMatrixRowVO {
  return {
    organId: 1,
    gardenId: 10,
    organName: '测试机构',
    gardenName: '测试一园',
    provinceName: '浙江省',
    cityName: '杭州市',
    areaName: '西湖区',
    createByName: 'admin',
    salesperson: '张三',
    branchGardenQuantity: 1,
    teacherCount: 20,
    activeTeachers: 12,
    studentCount: 100,
    boundStudentCount: 80,
    loginCount: 30,
    zhjxCount: 10,
    tysgRecordCount: 5,
    tysgPhotoCount: 0,
    tysgVideoCount: 0,
    jncPageCount: 4,
    jncAiCount: 0,
    gcjlCount: 3,
    aiUseCount: 2,
    healthScore: 78,
    healthTier: 'A',
    ...overrides,
  }
}

describe('calcHalfDelta', () => {
  it('奇数天数等量数据返回 0 而非虚增', () => {
    expect(calcHalfDelta([10, 10, 10, 10, 10, 10, 10])).toBe(0)
  })

  it('长度不足或前半段均值为 0 返回 null', () => {
    expect(calcHalfDelta([10])).toBeNull()
    expect(calcHalfDelta([0, 0, 5])).toBeNull()
  })

  it('正确计算前后半段日均变化百分比', () => {
    expect(calcHalfDelta([10, 10, 10, 15, 15, 15, 15])).toBe(50)
  })
})

describe('computeHalfPeriodDelta', () => {
  it('单期数据返回暂无环比', () => {
    expect(computeHalfPeriodDelta([makeTrendRow()], (r) => r.loginCount)).toEqual({
      text: '单期暂无环比',
      dir: 'flat',
      pct: null,
    })
  })

  it('上期为0且本期大于0返回新增上升', () => {
    const res = computeHalfPeriodDelta(
      [
        makeTrendRow({ statPeriod: '2026-12-01', loginCount: 0 }),
        makeTrendRow({ statPeriod: '2026-12-02', loginCount: 8 }),
      ],
      (r) => r.loginCount,
    )
    expect(res).toEqual({ text: '上期为0 · 新增', dir: 'up', pct: null })
  })

  it('正确计算正负环比百分比', () => {
    const up = computeHalfPeriodDelta(
      [makeTrendRow({ loginCount: 10 }), makeTrendRow({ loginCount: 15 })],
      (r) => r.loginCount,
    )
    expect(up.dir).toBe('up')
    expect(up.pct).toBeCloseTo(50)
    expect(up.text).toBe('较上期 +50.0%')
  })
})

describe('diagnoseOrganRow', () => {
  it('识别登录零产出与已建档零登录', () => {
    const zeroProd = diagnoseOrganRow(
      makeMatrixRow({ loginCount: 12, zhjxCount: 0, tysgRecordCount: 0, jncPageCount: 0, gcjlCount: 0 }),
    )
    expect(zeroProd.diagnosisTag).toBe('登录零产出')

    const zeroLogin = diagnoseOrganRow(
      makeMatrixRow({ loginCount: 0, zhjxCount: 0, tysgRecordCount: 0, jncPageCount: 0, gcjlCount: 0 }),
    )
    expect(zeroLogin.diagnosisTag).toBe('已建档零登录')
  })

  it('多模块有产出但健康分为 D 级时不被误判为使用稳定', () => {
    const dTier = diagnoseOrganRow(makeMatrixRow({ healthTier: 'D', healthScore: 22 }))
    expect(dTier.diagnosisTag).toBe('低分待重点跟进')
    expect(dTier.priorityWeight).toBe(85)
  })
})

describe('computeDailyUserActivities', () => {
  it('按有效周期（uv > 0）计算平均活跃时长', () => {
    const res = computeDailyUserActivities([
      makeTrendRow({ statPeriod: '2026-12-01', activeTeachers: 4, loginCount: 8, zhjxCount: 4 }),
      makeTrendRow({
        statPeriod: '2026-12-02',
        activeTeachers: 0,
        loginCount: 0,
        zhjxCount: 0,
        tysgRecordCount: 0,
        jncPageCount: 0,
        gcjlCount: 0,
        aiUseCount: 0,
      }),
    ])
    expect(res.list).toHaveLength(2)
    expect(res.summary.avgDurationMinutes).toBe(res.list[0].estimatedDurationMinutes)
  })
})

describe('computeCityAggregates & computeRadarComparison', () => {
  it('按城市聚合园所并兼容缺失城市兜底', () => {
    const agg = computeCityAggregates([
      makeMatrixRow({ cityName: '杭州市', healthScore: 80, healthTier: 'A' }),
      makeMatrixRow({ organId: 2, provinceName: '', cityName: '', healthScore: 30, healthTier: 'D' }),
    ])
    expect(agg).toHaveLength(2)
    expect(agg.some((c) => c.city === '杭州市' && c.healthyCount === 1)).toBe(true)
    expect(agg.some((c) => c.city === '未标注地市' && c.riskCount === 1)).toBe(true)
  })

  it('对比健康园所与待跟进园所生成六维归一化指标', () => {
    const cmp = computeRadarComparison([
      makeMatrixRow({ healthTier: 'A', loginCount: 40 }),
      makeMatrixRow({ organId: 2, healthTier: 'D', loginCount: 10 }),
    ])
    expect(cmp.healthySampleSize).toBe(1)
    expect(cmp.riskSampleSize).toBe(1)
    expect(cmp.dimensions).toHaveLength(6)
    expect(cmp.dimensions.every((d) => d.healthyNorm <= 100 && d.riskNorm <= 100)).toBe(true)
  })
})

describe('metrics helpers & diagnostics', () => {
  it('正确计算行 AI 次数、保教产出合计与展示名', () => {
    const row = makeMatrixRow({
      aiUseCount: 5,
      jncAiCount: 2,
      zhjxCount: 100,
      tysgRecordCount: 4,
      jncPageCount: 6,
      gcjlCount: 3,
    })
    expect(getRowAiCount(row)).toBe(5)
    expect(getRowProdTotal(row)).toBe(113)
    expect(buildOrganDisplayLabel(row)).toBe('测试机构 · 测试一园')
    expect(buildOrganDisplayLabel(makeMatrixRow({ gardenName: '测试机构' }))).toBe('测试机构')
  })

  it('构建漏斗转化并识别最大流失阶段', () => {
    const steps = buildFunnelDiagnostics({
      l1TotalOrgans: 100,
      l2AuthorizedOrgans: 80,
      l3LoginOrgans: 20,
      l4ActiveOrgans: 10,
      l5DeepOrgans: 5,
    })
    expect(steps).toHaveLength(5)
    expect(steps[2].dropFromPrev).toBe(60)
    expect(steps[2].prevStepRate).toBe(25)
  })

  it('散点数据可兼容转为矩阵行并聚合全盘信号', () => {
    const rows = scatterPointsToMatrixRows([
      {
        organId: 99,
        gardenId: 1,
        organName: '散点园',
        healthScore: 65,
        healthTier: 'B',
        loginCount: 12,
        zhjxCount: 8,
        teacherCount: 10,
      },
    ])
    expect(rows).toHaveLength(1)
    expect(rows[0].organName).toBe('散点园')

    const signals = computeCockpitSignals(
      [makeTrendRow({ statPeriod: '2026-12-07', loginCount: 20, tysgRecordCount: 5 })],
      { l1TotalOrgans: 10, l2AuthorizedOrgans: 8, l3LoginOrgans: 5, l4ActiveOrgans: 3, l5DeepOrgans: 1 },
      [],
      rows,
      1,
    )
    expect(signals.totalOrgans).toBe(10)
    expect(signals.sampleCount).toBe(1)
    expect(signals.peakPeriod).toBe('2026-12-07')
  })
})
