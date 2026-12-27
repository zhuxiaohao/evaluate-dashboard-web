import type { OrganMatrixRowVO } from '../../types/statistics'
import { asNumber } from '../../utils/format'

export type CrossModuleKey = 'photo' | 'observe' | 'archive' | 'zhjx'

export const CROSS_MODULE_META: Array<{ key: CrossModuleKey; label: string; short: string }> = [
  { key: 'photo', label: '童影拾光', short: '拾光' },
  { key: 'observe', label: '观察记录', short: '观察' },
  { key: 'archive', label: '成长档案', short: '档案' },
  { key: 'zhjx', label: '智慧教学', short: '智慧教学' },
]

export interface CrossModuleUsageFlags {
  photo: boolean
  observe: boolean
  archive: boolean
  zhjx: boolean
  count: number
}

export interface ModuleCountBucket {
  moduleCount: number
  gardenCount: number
  avgHealthScore: number
}

export interface CrossPromoRow {
  organ: OrganMatrixRowVO
  flags: CrossModuleUsageFlags
  strongModule: CrossModuleKey
  strongCount: number
  missingModules: CrossModuleKey[]
  totalOps: number
}

export interface CrossModuleMetrics {
  sampleSize: number
  fullModuleCount: number
  fullModuleRate: number
  singleModuleCount: number
  zeroModuleCount: number
  photoNoZhjxCount: number
  fullAvgHealth: number
  singleAvgHealth: number
  healthGap: number
  matrix: Record<CrossModuleKey, Record<CrossModuleKey, number>>
  matrixCounts: Record<CrossModuleKey, Record<CrossModuleKey, number>>
  rowTotals: Record<CrossModuleKey, number>
  buckets: ModuleCountBucket[]
  promoRows: CrossPromoRow[]
}

/** 计算单所园的四大模块启用标记 */
export function resolveModuleFlags(row: OrganMatrixRowVO): CrossModuleUsageFlags {
  const photo = asNumber(row.tysgRecordCount) > 0
  const observe = asNumber(row.gcjlCount) > 0
  const archive = asNumber(row.jncPageCount) > 0
  const zhjx = asNumber(row.zhjxCount) > 0
  return {
    photo,
    observe,
    archive,
    zhjx,
    count: Number(photo) + Number(observe) + Number(archive) + Number(zhjx),
  }
}

function moduleCountOf(row: OrganMatrixRowVO, key: CrossModuleKey): number {
  if (key === 'photo') return asNumber(row.tysgRecordCount)
  if (key === 'observe') return asNumber(row.gcjlCount)
  if (key === 'archive') return asNumber(row.jncPageCount)
  return asNumber(row.zhjxCount)
}

/** 聚合四模块 4×4 共现渗透矩阵、模块数量健康度分布与精准推广缺口名单 */
export function computeCrossModuleMetrics(rows: OrganMatrixRowVO[]): CrossModuleMetrics {
  const keys = CROSS_MODULE_META.map((m) => m.key)
  const rowTotals: Record<CrossModuleKey, number> = { photo: 0, observe: 0, archive: 0, zhjx: 0 }
  const matrixCounts: Record<CrossModuleKey, Record<CrossModuleKey, number>> = {
    photo: { photo: 0, observe: 0, archive: 0, zhjx: 0 },
    observe: { photo: 0, observe: 0, archive: 0, zhjx: 0 },
    archive: { photo: 0, observe: 0, archive: 0, zhjx: 0 },
    zhjx: { photo: 0, observe: 0, archive: 0, zhjx: 0 },
  }
  const bucketTotals = Array.from({ length: 5 }, () => ({ count: 0, healthSum: 0 }))
  const promoRows: CrossPromoRow[] = []
  let photoNoZhjxCount = 0

  for (const row of rows) {
    const flags = resolveModuleFlags(row)
    const health = asNumber(row.healthScore)
    bucketTotals[flags.count].count += 1
    bucketTotals[flags.count].healthSum += health

    for (const rKey of keys) {
      if (!flags[rKey]) continue
      rowTotals[rKey] += 1
      for (const cKey of keys) {
        if (flags[cKey]) matrixCounts[rKey][cKey] += 1
      }
    }

    if (flags.photo && !flags.zhjx) photoNoZhjxCount += 1

    if (flags.count >= 1 && flags.count < 4) {
      let strongModule: CrossModuleKey = 'photo'
      let strongCount = -1
      const missingModules: CrossModuleKey[] = []
      let totalOps = 0
      for (const key of keys) {
        const val = moduleCountOf(row, key)
        totalOps += val
        if (flags[key] && val > strongCount) {
          strongCount = val
          strongModule = key
        }
        if (!flags[key]) missingModules.push(key)
      }
      promoRows.push({
        organ: row,
        flags,
        strongModule,
        strongCount: Math.max(strongCount, 0),
        missingModules,
        totalOps,
      })
    }
  }

  const matrix: Record<CrossModuleKey, Record<CrossModuleKey, number>> = {
    photo: { photo: 0, observe: 0, archive: 0, zhjx: 0 },
    observe: { photo: 0, observe: 0, archive: 0, zhjx: 0 },
    archive: { photo: 0, observe: 0, archive: 0, zhjx: 0 },
    zhjx: { photo: 0, observe: 0, archive: 0, zhjx: 0 },
  }
  for (const rKey of keys) {
    const denom = rowTotals[rKey]
    for (const cKey of keys) {
      matrix[rKey][cKey] = denom > 0 ? Number(((matrixCounts[rKey][cKey] / denom) * 100).toFixed(1)) : 0
    }
  }

  const buckets: ModuleCountBucket[] = bucketTotals.map((item, idx) => ({
    moduleCount: idx,
    gardenCount: item.count,
    avgHealthScore: item.count > 0 ? Number((item.healthSum / item.count).toFixed(1)) : 0,
  }))

  const sampleSize = rows.length
  const fullModuleCount = buckets[4].gardenCount
  const singleModuleCount = buckets[1].gardenCount
  const zeroModuleCount = buckets[0].gardenCount
  const fullAvgHealth = buckets[4].avgHealthScore
  const singleAvgHealth = buckets[1].avgHealthScore

  promoRows.sort((a, b) => b.strongCount - a.strongCount || b.totalOps - a.totalOps)

  return {
    sampleSize,
    fullModuleCount,
    fullModuleRate: sampleSize > 0 ? Number(((fullModuleCount / sampleSize) * 100).toFixed(1)) : 0,
    singleModuleCount,
    zeroModuleCount,
    photoNoZhjxCount,
    fullAvgHealth,
    singleAvgHealth,
    healthGap: Number((fullAvgHealth - singleAvgHealth).toFixed(1)),
    matrix,
    matrixCounts,
    rowTotals,
    buckets,
    promoRows,
  }
}
