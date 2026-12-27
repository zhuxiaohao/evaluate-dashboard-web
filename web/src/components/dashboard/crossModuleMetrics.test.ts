import { describe, expect, it } from 'vitest'
import type { OrganMatrixRowVO } from '../../types/statistics'
import { computeCrossModuleMetrics } from './crossModuleMetrics'

function makeRow(overrides: Partial<OrganMatrixRowVO>): OrganMatrixRowVO {
  return {
    organId: 1,
    organName: '测试集团',
    gardenId: 1,
    gardenName: '测试园',
    provinceName: '浙江省',
    cityName: '杭州市',
    areaName: '西湖区',
    createByName: 'admin',
    salesperson: '张三',
    branchGardenQuantity: 1,
    healthScore: 60,
    healthTier: 'B',
    loginCount: 0,
    zhjxCount: 0,
    tysgRecordCount: 0,
    tysgPhotoCount: 0,
    tysgVideoCount: 0,
    jncPageCount: 0,
    jncAiCount: 0,
    gcjlCount: 0,
    ...overrides,
  }
}

describe('computeCrossModuleMetrics 四模块交叉渗透纯函数', () => {
  it('空列表返回安全零值且无 NaN', () => {
    const res = computeCrossModuleMetrics([])
    expect(res.sampleSize).toBe(0)
    expect(res.fullModuleCount).toBe(0)
    expect(res.fullModuleRate).toBe(0)
    expect(res.healthGap).toBe(0)
    expect(res.matrix.photo.zhjx).toBe(0)
    expect(Number.isNaN(res.matrix.photo.zhjx)).toBe(false)
    expect(res.buckets.map((b) => b.gardenCount)).toEqual([0, 0, 0, 0, 0])
    expect(res.promoRows).toEqual([])
  })

  it('全零产出园所不进入精准推广名单，分母为 0 矩阵单元格为 0', () => {
    const res = computeCrossModuleMetrics([makeRow({ organId: 1, healthScore: 10 })])
    expect(res.zeroModuleCount).toBe(1)
    expect(res.singleModuleCount).toBe(0)
    expect(res.promoRows).toHaveLength(0)
    expect(res.matrix.photo.photo).toBe(0)
    expect(res.buckets[0].avgHealthScore).toBe(10)
  })

  it('正确计算单模块、全模块、共现占比与缺口名单', () => {
    const full = makeRow({
      organId: 1,
      gardenId: 1,
      healthScore: 90,
      tysgRecordCount: 10,
      gcjlCount: 8,
      jncPageCount: 12,
      zhjxCount: 20,
    })
    const photoOnly = makeRow({
      organId: 2,
      gardenId: 2,
      healthScore: 40,
      tysgRecordCount: 30,
    })
    const photoObserve = makeRow({
      organId: 3,
      gardenId: 3,
      healthScore: 70,
      tysgRecordCount: 5,
      gcjlCount: 15,
    })
    const res = computeCrossModuleMetrics([full, photoOnly, photoObserve])
    expect(res.sampleSize).toBe(3)
    expect(res.fullModuleCount).toBe(1)
    expect(res.singleModuleCount).toBe(1)
    expect(res.photoNoZhjxCount).toBe(2)
    expect(res.fullAvgHealth).toBe(90)
    expect(res.singleAvgHealth).toBe(40)
    expect(res.healthGap).toBe(50)
    expect(res.matrix.photo.photo).toBe(100)
    expect(res.matrix.photo.observe).toBe(66.7)
    expect(res.matrix.photo.zhjx).toBe(33.3)
    expect(res.promoRows).toHaveLength(2)
    expect(res.promoRows[0].organ.organId).toBe(2)
    expect(res.promoRows[0].strongModule).toBe('photo')
    expect(res.promoRows[0].missingModules).toEqual(['observe', 'archive', 'zhjx'])
  })
})
