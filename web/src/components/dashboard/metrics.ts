import { CSS_PALETTE, CSS_TIER_TEXT } from '../../constants/theme'
import type {
  CockpitInsightsVO,
  CockpitScatterPointVO,
  OrganFunnelVO,
  OrganMatrixRowVO,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
} from '../../types/statistics'
import { asNumber, displayText } from '../../utils/format'

export interface DeltaMetric {
  text: string
  dir: 'up' | 'down' | 'flat'
  pct: number | null
}

export interface FunnelStepDiag {
  key: string
  label: string
  count: number
  overallRate: number
  prevStepRate: number | null
  dropFromPrev: number
}

export interface CockpitSignals {
  totalOrgans: number
  activeOrgans: number
  tierA: number
  tierB: number
  tierC: number
  tierD: number
  tierTotal: number
  globalHealthAvg: number
  activeHealthAvg: number
  sampleCount: number
  sampleIsFull: boolean
  l3Rate: number
  l5Rate: number
  authDropCount: number
  totalLogins: number
  totalActiveTeachers: number
  // 人均登录次数 = 累计登录次数 / 累计活跃教师人次（非留存粘性，仅表示周期内人均登录频次）
  loginPerTeacher: number
  totalAiUse: number
  // 四模块操作量合计：智慧教学次 + 童影拾光动态条 + 成长档案页 + 观察记录篇（4 项、不含照片视频与 AI），量纲不同，仅供趋势参考
  // 注意：趋势 tooltip 的 totalOps 是 6 项口径（含照片视频与 AI），两者不可直接互算；完整说明见 constants/glossary.ts
  totalDeliverables: number
  // AI 调用渗透率 = AI 调用次数 / 四模块操作量合计（分母不含照片视频与 AI 本身）
  aiCallRate: number
  totalZhjx: number
  totalTysgRecord: number
  totalTysgPhoto: number
  totalTysgVideo: number
  totalJnc: number
  totalGcjl: number
  peakPeriod: string
  peakValue: number
  deltaDeliverables: DeltaMetric
  deltaLogins: DeltaMetric
  deltaActiveTeachers: DeltaMetric
  deltaAi: DeltaMetric
}

export interface DiagnosedOrgan {
  row: OrganMatrixRowVO
  displayTitle: string
  subLocation: string
  prodTotal: number
  aiCount: number
  activeModules: number
  diagnosisTag: string
  diagnosisColor: string
  priorityWeight: number
}

export interface CityAggregate {
  city: string
  total: number
  healthyCount: number
  riskCount: number
  activeCount: number
  totalDeliverables: number
  avgHealth: number
}

export interface RadarDimension {
  key: string
  label: string
  healthyRaw: number
  riskRaw: number
  healthyNorm: number
  riskNorm: number
  maxRaw: number
}

export interface RadarComparison {
  dimensions: RadarDimension[]
  healthySampleSize: number
  riskSampleSize: number
}

function trendDeliverables(t: OrganModuleTrendVO): number {
  return (
    asNumber(t.zhjxCount) + asNumber(t.tysgRecordCount) + asNumber(t.jncPageCount) + asNumber(t.gcjlCount)
  )
}

/** 计算数值序列后半段日均相对前半段日均的变化百分比（兼容奇偶天数） */
export function calcHalfDelta(values: number[]): number | null {
  if (values.length < 2) return null
  const mid = Math.floor(values.length / 2)
  const prevSlice = values.slice(0, mid)
  const currSlice = values.slice(mid)
  const prevAvg = prevSlice.reduce((s, n) => s + n, 0) / prevSlice.length
  const currAvg = currSlice.reduce((s, n) => s + n, 0) / currSlice.length
  if (prevAvg <= 0) return null
  return Number((((currAvg - prevAvg) / prevAvg) * 100).toFixed(1))
}

export function computeHalfPeriodDelta(
  sortedTrend: OrganModuleTrendVO[],
  pick: (item: OrganModuleTrendVO) => number,
): DeltaMetric {
  if (sortedTrend.length < 2) {
    return { text: '单期暂无环比', dir: 'flat', pct: null }
  }
  const mid = Math.floor(sortedTrend.length / 2)
  const prevSlice = sortedTrend.slice(0, mid)
  const currSlice = sortedTrend.slice(mid)
  const avgPrev = prevSlice.reduce((s, item) => s + pick(item), 0) / Math.max(prevSlice.length, 1)
  const avgCurr = currSlice.reduce((s, item) => s + pick(item), 0) / Math.max(currSlice.length, 1)

  if (avgPrev === 0 && avgCurr === 0) {
    return { text: '持平（0.0%）', dir: 'flat', pct: 0 }
  }
  if (avgPrev === 0) {
    return avgCurr > 0
      ? { text: '上期为0 · 新增', dir: 'up', pct: null }
      : { text: '上期为0', dir: 'down', pct: null }
  }
  const pct = ((avgCurr - avgPrev) / avgPrev) * 100
  if (Math.abs(pct) < 0.05) {
    return { text: '持平（0.0%）', dir: 'flat', pct: 0 }
  }
  return {
    text: `较上期 ${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`,
    dir: pct > 0 ? 'up' : 'down',
    pct,
  }
}

export function getRowAiCount(row: OrganMatrixRowVO): number {
  return row.aiUseCount !== undefined && row.aiUseCount !== null
    ? asNumber(row.aiUseCount)
    : asNumber(row.jncAiCount)
}

export function getRowProdTotal(row: OrganMatrixRowVO): number {
  return (
    asNumber(row.zhjxCount) +
    asNumber(row.tysgRecordCount) +
    asNumber(row.jncPageCount) +
    asNumber(row.gcjlCount)
  )
}

export function buildOrganDisplayLabel(row: OrganMatrixRowVO): string {
  const organ = row.organName?.trim() ? displayText(row.organName.trim()) : '未命名机构'
  const garden = row.gardenName?.trim() ? displayText(row.gardenName.trim()) : ''
  if (garden && garden !== organ) {
    return `${organ} · ${garden}`
  }
  return organ
}

export function computeCockpitSignals(
  trend: OrganModuleTrendVO[],
  funnel: OrganFunnelVO | null,
  spList: SalespersonSummaryVO[],
  matrix: OrganMatrixRowVO[],
  matrixTotal: number,
  insights?: CockpitInsightsVO | null,
): CockpitSignals {
  const sortedTrend = [...trend].sort((a, b) => a.statPeriod.localeCompare(b.statPeriod))

  let tierA = 0
  let tierB = 0
  let tierC = 0
  let tierD = 0
  let spTotalOrgans = 0
  let spActiveOrgans = 0

  for (const sp of spList) {
    tierA += asNumber(sp.tierA)
    tierB += asNumber(sp.tierB)
    tierC += asNumber(sp.tierC)
    tierD += asNumber(sp.tierD)
    spTotalOrgans += asNumber(sp.totalOrgans)
    spActiveOrgans += asNumber(sp.activeOrgans)
  }

  const tierTotal = tierA + tierB + tierC + tierD
  const hasFullInsights = Boolean(insights && insights.sampleCount > 0)
  const sampleCount = hasFullInsights ? asNumber(insights?.sampleCount) : matrix.length
  const sampleIsFull = hasFullInsights ? true : matrixTotal > 0 && sampleCount >= matrixTotal

  let globalHealthAvg = 0
  let activeHealthAvg = 0
  if (hasFullInsights && insights) {
    globalHealthAvg = asNumber(insights.globalHealthAvg)
    activeHealthAvg = asNumber(insights.activeHealthAvg)
  } else if (sampleCount > 0) {
    const sumHealth = matrix.reduce((s, r) => s + asNumber(r.healthScore), 0)
    globalHealthAvg = sumHealth / sampleCount
    const activeRows = matrix.filter((r) => asNumber(r.loginCount) > 0 || getRowProdTotal(r) > 0)
    if (activeRows.length > 0) {
      activeHealthAvg = activeRows.reduce((s, r) => s + asNumber(r.healthScore), 0) / activeRows.length
    }
  }

  const l1 = funnel ? asNumber(funnel.l1TotalOrgans) : spTotalOrgans
  const l2 = asNumber(funnel?.l2AuthorizedOrgans)
  const l3 = asNumber(funnel?.l3LoginOrgans)
  const l4 = funnel ? asNumber(funnel.l4ActiveOrgans) : spActiveOrgans
  const l5 = asNumber(funnel?.l5DeepOrgans)

  let totalLogins = 0
  let totalActiveTeachers = 0
  let totalAiUse = 0
  let totalZhjx = 0
  let totalTysgRecord = 0
  let totalTysgPhoto = 0
  let totalTysgVideo = 0
  let totalJnc = 0
  let totalGcjl = 0
  let peakPeriod = '-'
  let peakValue = 0

  for (const t of sortedTrend) {
    totalLogins += asNumber(t.loginCount)
    totalActiveTeachers += asNumber(t.activeTeachers)
    totalAiUse += asNumber(t.aiUseCount)
    totalZhjx += asNumber(t.zhjxCount)
    totalTysgRecord += asNumber(t.tysgRecordCount)
    totalTysgPhoto += asNumber(t.tysgPhotoCount)
    totalTysgVideo += asNumber(t.tysgVideoCount)
    totalJnc += asNumber(t.jncPageCount)
    totalGcjl += asNumber(t.gcjlCount)

    const dayProd = trendDeliverables(t)
    if (dayProd > 0 && dayProd >= peakValue && t.statPeriod) {
      peakValue = dayProd
      peakPeriod = t.statPeriod
    }
  }

  const totalDeliverables = totalZhjx + totalTysgRecord + totalJnc + totalGcjl

  return {
    totalOrgans: l1,
    activeOrgans: l4,
    tierA,
    tierB,
    tierC,
    tierD,
    tierTotal,
    globalHealthAvg,
    activeHealthAvg,
    sampleCount,
    sampleIsFull,
    l3Rate: l1 > 0 ? (l3 / l1) * 100 : 0,
    l5Rate: l1 > 0 ? (l5 / l1) * 100 : 0,
    authDropCount: Math.max(0, l2 - l3),
    totalLogins,
    totalActiveTeachers,
    loginPerTeacher: totalActiveTeachers > 0 ? totalLogins / totalActiveTeachers : 0,
    totalAiUse,
    totalDeliverables,
    aiCallRate: totalDeliverables > 0 ? (totalAiUse / totalDeliverables) * 100 : 0,
    totalZhjx,
    totalTysgRecord,
    totalTysgPhoto,
    totalTysgVideo,
    totalJnc,
    totalGcjl,
    peakPeriod,
    peakValue,
    deltaDeliverables: computeHalfPeriodDelta(sortedTrend, trendDeliverables),
    deltaLogins: computeHalfPeriodDelta(sortedTrend, (t) => asNumber(t.loginCount)),
    deltaActiveTeachers: computeHalfPeriodDelta(sortedTrend, (t) => asNumber(t.activeTeachers)),
    deltaAi: computeHalfPeriodDelta(sortedTrend, (t) => asNumber(t.aiUseCount)),
  }
}

export function buildFunnelDiagnostics(funnel: OrganFunnelVO | null): FunnelStepDiag[] {
  if (!funnel) return []
  const raw = [
    { key: 'L1', label: '全量建档机构', count: asNumber(funnel.l1TotalOrgans) },
    { key: 'L2', label: '已开通应用授权', count: asNumber(funnel.l2AuthorizedOrgans) },
    { key: 'L3', label: '产生登录行为', count: asNumber(funnel.l3LoginOrgans) },
    { key: 'L4', label: '核心业务活跃产出', count: asNumber(funnel.l4ActiveOrgans) },
    { key: 'L5', label: '深度使用（≥2模块）', count: asNumber(funnel.l5DeepOrgans) },
  ]
  const base = raw[0].count
  const clampPct = (v: number) => Math.min(100, Math.max(0, v))
  return raw.map((item, idx) => {
    const prevCount = idx > 0 ? raw[idx - 1].count : null
    return {
      ...item,
      overallRate: base > 0 ? clampPct((item.count / base) * 100) : 0,
      prevStepRate: prevCount !== null && prevCount > 0 ? clampPct((item.count / prevCount) * 100) : null,
      dropFromPrev: prevCount !== null ? Math.max(0, prevCount - item.count) : 0,
    }
  })
}

export function diagnoseOrganRow(row: OrganMatrixRowVO): DiagnosedOrgan {
  const prodTotal = getRowProdTotal(row)
  const aiCount = getRowAiCount(row)
  const logins = asNumber(row.loginCount)
  const activeModules = [
    asNumber(row.zhjxCount) > 0,
    asNumber(row.tysgRecordCount) > 0,
    asNumber(row.jncPageCount) > 0,
    asNumber(row.gcjlCount) > 0,
  ].filter(Boolean).length

  // 浅色页上的标签文字：统一取 700 色阶，保证白底 4.5:1（大屏会再映射成亮色）
  let diagnosisTag = '使用稳定'
  let diagnosisColor: string = CSS_PALETTE.success
  let priorityWeight = 1

  if (logins > 0 && prodTotal === 0) {
    diagnosisTag = '登录零产出'
    diagnosisColor = CSS_TIER_TEXT.D
    priorityWeight = 100 + logins
  } else if (logins === 0 && prodTotal === 0) {
    diagnosisTag = '已建档零登录'
    diagnosisColor = CSS_PALETTE.violet
    priorityWeight = 70 + Math.min(25, asNumber(row.teacherCount))
  } else if (activeModules === 1) {
    diagnosisTag = '仅用单一模块'
    diagnosisColor = CSS_PALETTE.warning
    priorityWeight = 60 + logins
  } else if (asNumber(row.jncPageCount) > 0 && aiCount === 0) {
    diagnosisTag = '未使用智能辅教'
    diagnosisColor = CSS_PALETTE.teal
    priorityWeight = 45
  } else if (row.healthTier === 'C') {
    diagnosisTag = '中等待提升'
    diagnosisColor = CSS_PALETTE.warning
    priorityWeight = 55
  } else if (row.healthTier === 'D') {
    diagnosisTag = '低分待重点跟进'
    diagnosisColor = CSS_TIER_TEXT.D
    priorityWeight = 85
  }

  // 防止业务细分标签覆盖 D 级低分园所的基础优先级（见 issues/118 INV-17）
  if (row.healthTier === 'D' && priorityWeight < 85) {
    priorityWeight = 85
  } else if (row.healthTier === 'C' && priorityWeight < 55) {
    priorityWeight = 55
  }

  const regionParts = [row.provinceName, row.cityName].filter(
    (s) => s && s.trim() && s.trim() !== '-' && s.trim() !== 'null',
  )
  const sp = row.salesperson?.trim() ? displayText(row.salesperson.trim()) : '未分配'
  const subLocation = regionParts.length ? `${regionParts.join(' · ')} · ${sp}` : sp

  return {
    row,
    displayTitle: buildOrganDisplayLabel(row),
    subLocation,
    prodTotal,
    aiCount,
    activeModules,
    diagnosisTag,
    diagnosisColor,
    priorityWeight,
  }
}

export function computeCityAggregates(rows: OrganMatrixRowVO[]): CityAggregate[] {
  const map = new Map<
    string,
    {
      total: number
      healthyCount: number
      riskCount: number
      activeCount: number
      totalDeliverables: number
      healthSum: number
    }
  >()

  for (const r of rows) {
    const rawCity = r.cityName?.trim()
    const city = rawCity && rawCity !== 'null' ? rawCity : '未标注地市'
    const entry = map.get(city) ?? {
      total: 0,
      healthyCount: 0,
      riskCount: 0,
      activeCount: 0,
      totalDeliverables: 0,
      healthSum: 0,
    }
    entry.total += 1
    if (r.healthTier === 'A' || r.healthTier === 'B') entry.healthyCount += 1
    else entry.riskCount += 1
    if (asNumber(r.loginCount) > 0 || getRowProdTotal(r) > 0) entry.activeCount += 1
    entry.totalDeliverables += getRowProdTotal(r)
    entry.healthSum += asNumber(r.healthScore)
    map.set(city, entry)
  }

  return Array.from(map.entries())
    .map(([city, s]) => ({
      city,
      total: s.total,
      healthyCount: s.healthyCount,
      riskCount: s.riskCount,
      activeCount: s.activeCount,
      totalDeliverables: s.totalDeliverables,
      avgHealth: s.total > 0 ? s.healthSum / s.total : 0,
    }))
    .sort((a, b) => b.totalDeliverables - a.totalDeliverables || b.total - a.total)
}

const RADAR_BENCHMARKS: Record<string, number> = {
  login: 80,
  zhjx: 200,
  tysg: 30,
  jnc: 40,
  gcjl: 20,
  ai: 20,
}

export function computeRadarComparison(rows: OrganMatrixRowVO[]): RadarComparison {
  const healthy = rows.filter((r) => r.healthTier === 'A' || r.healthTier === 'B')
  const activeRisk = rows.filter(
    (r) =>
      (r.healthTier === 'C' || r.healthTier === 'D') &&
      (asNumber(r.loginCount) > 0 || getRowProdTotal(r) > 0),
  )

  const avgOf = (list: OrganMatrixRowVO[], pick: (r: OrganMatrixRowVO) => number) => {
    if (!list.length) return 0
    return list.reduce((s, r) => s + pick(r), 0) / list.length
  }

  const specs: Array<{ key: string; label: string; pick: (r: OrganMatrixRowVO) => number }> = [
    { key: 'login', label: '教师登录', pick: (r) => asNumber(r.loginCount) },
    { key: 'zhjx', label: '智慧教学', pick: (r) => asNumber(r.zhjxCount) },
    { key: 'tysg', label: '童影拾光', pick: (r) => asNumber(r.tysgRecordCount) },
    { key: 'jnc', label: '成长档案', pick: (r) => asNumber(r.jncPageCount) },
    { key: 'gcjl', label: '观察记录', pick: (r) => asNumber(r.gcjlCount) },
    { key: 'ai', label: '智能辅教', pick: getRowAiCount },
  ]

  const dimensions: RadarDimension[] = specs.map((spec) => {
    const healthyRaw = avgOf(healthy, spec.pick)
    const riskRaw = avgOf(activeRisk, spec.pick)
    let maxRowScaled = 0
    for (const r of rows) {
      const scaled = spec.pick(r) * 0.6
      if (scaled > maxRowScaled) maxRowScaled = scaled
    }
    const benchmark = RADAR_BENCHMARKS[spec.key] ?? 20
    const maxSample = Math.max(benchmark, healthyRaw * 1.15, riskRaw * 1.15, maxRowScaled, 1)
    return {
      key: spec.key,
      label: spec.label,
      healthyRaw,
      riskRaw,
      healthyNorm: Math.min(100, Number(((healthyRaw / maxSample) * 100).toFixed(1))),
      riskNorm: Math.min(100, Number(((riskRaw / maxSample) * 100).toFixed(1))),
      maxRaw: maxSample,
    }
  })

  return {
    dimensions,
    healthySampleSize: healthy.length,
    riskSampleSize: activeRisk.length,
  }
}

/** 每日用户活跃与操作明细指标 */
export interface DailyUserActivityMetric {
  statPeriod: string
  uv: number
  pv: number
  visitsPerUser: number
  estimatedDurationMinutes: number
  totalDurationHours: number
  zhjxOps: number
  tysgOps: number
  tysgRecord: number
  tysgPhoto: number
  tysgVideo: number
  jncOps: number
  gcjlOps: number
  aiOps: number
  totalOps: number
  opsPerUser: number
  primaryAction: string
}

/** 用户活跃与行为汇总指标 */
export interface UserActivitySummary {
  latestPeriod: string
  latestUv: number
  latestPv: number
  latestVisitsPerUser: number
  latestOps: number
  avgUv: number
  avgPv: number
  avgVisitsPerUser: number
  avgDailyOps: number
  avgDurationMinutes: number
  totalDurationHours: number
  moduleShares: {
    zhjx: number
    tysg: number
    jnc: number
    gcjl: number
    ai: number
  }
}

/** 计算每日用户活跃度、登录频次、四大模块操作内容及估算有效活跃时长 */
export function computeDailyUserActivities(trend: OrganModuleTrendVO[]): {
  list: DailyUserActivityMetric[]
  summary: UserActivitySummary
} {
  const sorted = [...trend].sort((a, b) => a.statPeriod.localeCompare(b.statPeriod))
  const list: DailyUserActivityMetric[] = []

  let sumUv = 0
  let sumPv = 0
  let sumCoreFourOps = 0
  let sumDurationMins = 0
  let sumTotalHours = 0

  let totalZhjx = 0
  let totalTysg = 0
  let totalJnc = 0
  let totalGcjl = 0
  let totalAi = 0

  for (const item of sorted) {
    const uv = asNumber(item.activeTeachers)
    const pv = asNumber(item.loginCount)
    const zhjxOps = asNumber(item.zhjxCount)
    const tysgRecord = asNumber(item.tysgRecordCount)
    const tysgPhoto = asNumber(item.tysgPhotoCount)
    const tysgVideo = asNumber(item.tysgVideoCount)
    const tysgOps = tysgRecord + tysgPhoto + tysgVideo
    const jncOps = asNumber(item.jncPageCount)
    const gcjlOps = asNumber(item.gcjlCount)
    const aiOps = asNumber(item.aiUseCount)

    totalZhjx += zhjxOps
    totalTysg += tysgOps
    totalJnc += jncOps
    totalGcjl += gcjlOps
    totalAi += aiOps

    const totalOps = zhjxOps + tysgOps + jncOps + gcjlOps + aiOps
    const visitsPerUser = uv > 0 ? Number((pv / uv).toFixed(2)) : 0
    const opsPerUser = uv > 0 ? Number((totalOps / uv).toFixed(1)) : 0

    // 经验系数估算模型（非埋点实测，仅供趋势参考，不可作考核依据）
    // 观察记录: ~10分钟/篇; 智慧教学点击: ~2分钟/次; 童影拾光: ~4分钟/动态、2分钟/照片、5分钟/视频; 成长档案: ~5分钟/页; 智能辅教: ~1.5分钟/次; 基础会话底噪: 2分钟/次登录
    // 系数来源：教研作业经验值，未经过埋点校准；如进入考核场景需改为实测时长口径
    const effectiveOpMinutes =
      gcjlOps * 10 +
      zhjxOps * 2 +
      tysgRecord * 4 +
      tysgPhoto * 2 +
      tysgVideo * 5 +
      jncOps * 5 +
      aiOps * 1.5 +
      pv * 2

    const totalDurationHours = Number((effectiveOpMinutes / 60).toFixed(1))
    // 人均每日活跃时长（截断平滑，避免极端离群值，正常在 5 ~ 180 分钟）
    const rawPerUserMin = uv > 0 ? effectiveOpMinutes / uv : 0
    const estimatedDurationMinutes = uv > 0 ? Math.min(180, Math.max(0, Math.round(rawPerUserMin))) : 0

    // 识别当日主导操作类型
    const moduleMap = [
      { name: '观察记录深度教研', count: gcjlOps },
      { name: '照片与视频采集', count: tysgOps },
      { name: '智慧教学课堂互动', count: zhjxOps },
      { name: '成长档案编辑', count: jncOps },
      { name: '智能辅教', count: aiOps },
    ]
    moduleMap.sort((a, b) => b.count - a.count)
    const primaryAction = totalOps > 0 && moduleMap[0].count > 0 ? moduleMap[0].name : '仅登录未操作'

    list.push({
      statPeriod: item.statPeriod,
      uv,
      pv,
      visitsPerUser,
      estimatedDurationMinutes,
      totalDurationHours,
      zhjxOps,
      tysgOps,
      tysgRecord,
      tysgPhoto,
      tysgVideo,
      jncOps,
      gcjlOps,
      aiOps,
      totalOps,
      opsPerUser,
      primaryAction,
    })

    sumUv += uv
    sumPv += pv
    sumCoreFourOps += zhjxOps + tysgRecord + jncOps + gcjlOps
    sumDurationMins += estimatedDurationMinutes
    sumTotalHours += totalDurationHours
  }

  const count = Math.max(list.length, 1)
  const activePeriods = Math.max(list.filter((item) => item.uv > 0).length, 1)
  const latest = list.length > 0 ? list[list.length - 1] : null

  const grandOps = Math.max(totalZhjx + totalTysg + totalJnc + totalGcjl + totalAi, 1)
  const moduleShares = {
    zhjx: Number(((totalZhjx / grandOps) * 100).toFixed(1)),
    tysg: Number(((totalTysg / grandOps) * 100).toFixed(1)),
    jnc: Number(((totalJnc / grandOps) * 100).toFixed(1)),
    gcjl: Number(((totalGcjl / grandOps) * 100).toFixed(1)),
    ai: Number(((totalAi / grandOps) * 100).toFixed(1)),
  }

  return {
    list,
    summary: {
      latestPeriod: latest?.statPeriod ?? '-',
      latestUv: latest?.uv ?? 0,
      latestPv: latest?.pv ?? 0,
      latestVisitsPerUser: latest?.visitsPerUser ?? 0,
      latestOps: latest?.totalOps ?? 0,
      avgUv: Math.round(sumUv / count),
      avgPv: Math.round(sumPv / count),
      avgVisitsPerUser: sumUv > 0 ? Number((sumPv / sumUv).toFixed(2)) : 0,
      avgDailyOps: Math.round(sumCoreFourOps / count),
      avgDurationMinutes: Math.round(sumDurationMins / activePeriods),
      totalDurationHours: Number(sumTotalHours.toFixed(1)),
      moduleShares,
    },
  }
}

/** 从全量SQL聚合的insights直接构建六维能力对比数据（覆盖全部3000+园所） */
export function buildRadarFromInsights(insights: CockpitInsightsVO): RadarComparison {
  const raw: Array<{ key: string; label: string; h: number; r: number }> = [
    {
      key: 'login',
      label: '教师登录',
      h: asNumber(insights.healthyLoginAvg),
      r: asNumber(insights.riskLoginAvg),
    },
    {
      key: 'zhjx',
      label: '智慧教学',
      h: asNumber(insights.healthyZhjxAvg),
      r: asNumber(insights.riskZhjxAvg),
    },
    {
      key: 'tysg',
      label: '童影拾光',
      h: asNumber(insights.healthyTysgAvg),
      r: asNumber(insights.riskTysgAvg),
    },
    { key: 'jnc', label: '成长档案', h: asNumber(insights.healthyJncAvg), r: asNumber(insights.riskJncAvg) },
    {
      key: 'gcjl',
      label: '观察记录',
      h: asNumber(insights.healthyGcjlAvg),
      r: asNumber(insights.riskGcjlAvg),
    },
    { key: 'ai', label: '智能辅教', h: asNumber(insights.healthyAiAvg), r: asNumber(insights.riskAiAvg) },
  ]
  const dimensions: RadarDimension[] = raw.map((item) => {
    const benchmark = RADAR_BENCHMARKS[item.key] ?? 20
    const maxRaw = Math.max(benchmark, item.h * 1.15, item.r * 1.15, 1)
    return {
      key: item.key,
      label: item.label,
      healthyRaw: Number(item.h.toFixed(1)),
      riskRaw: Number(item.r.toFixed(1)),
      healthyNorm: Number(((item.h / maxRaw) * 100).toFixed(1)),
      riskNorm: Number(((item.r / maxRaw) * 100).toFixed(1)),
      maxRaw,
    }
  })
  return {
    dimensions,
    healthySampleSize: asNumber(insights.healthySampleSize),
    riskSampleSize: asNumber(insights.riskSampleSize),
  }
}

/** 将精简散点点位转为矩阵行兼容结构，用于四象限3000+散点绘制与点击查看明细 */
export function scatterPointsToMatrixRows(points: CockpitScatterPointVO[]): OrganMatrixRowVO[] {
  return points.map((p) => ({
    organId: p.organId,
    gardenId: p.gardenId,
    organName: p.organName ?? '',
    gardenName: p.gardenName ?? '',
    gardenNames: p.gardenName ?? '',
    provinceName: p.provinceName ?? '',
    cityName: p.cityName ?? '',
    areaName: p.areaName ?? '',
    createByName: '',
    salesperson: p.salesperson ?? '未分配',
    branchGardenQuantity: 1,
    healthScore: asNumber(p.healthScore),
    healthTier: p.healthTier ?? 'D',
    teacherCount: asNumber(p.teacherCount),
    loginCount: asNumber(p.loginCount),
    zhjxCount: asNumber(p.zhjxCount),
    tysgRecordCount: asNumber(p.tysgRecordCount),
    jncPageCount: asNumber(p.jncPageCount),
    gcjlCount: asNumber(p.gcjlCount),
    aiUseCount: asNumber(p.aiUseCount),
    activeTeachers: 0,
    tysgPhotoCount: 0,
    tysgVideoCount: 0,
    jncAiCount: 0,
  }))
}
