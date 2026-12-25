import type { CompareCalcMode, CompareMetricRow } from '../../types/compare'
import type {
  JncStyleUsageSummaryVO,
  ModuleSemesterCoverageVO,
  OrganModuleTrendVO,
  UserActivityTrendVO,
} from '../../types/statistics'
import { asNumber, formatNumber } from '../../utils/format'

export interface ModuleTotals {
  loginCount: number
  activeTeachers: number
  zhjx: number
  tysgRecord: number
  tysgPhoto: number
  tysgVideo: number
  jnc: number
  gcjl: number
  ai: number
  prod: number
  actUsers: number
  avgDur: number
  avgDurWeighted: boolean
}

export interface CompareMetricContext {
  calcMode: CompareCalcMode
  currDays: number
  prevDays: number
  summaryData: import('../../types/compare').PeriodCompareSummaryVO | null
  moduleTotals: { curr: ModuleTotals; prev: ModuleTotals }
  currActSummary: import('../../types/statistics').UserActivitySummaryVO | null
  prevActSummary: import('../../types/statistics').UserActivitySummaryVO | null
  currRetention: import('../../types/statistics').UserActivityRetentionVO | null
  prevRetention: import('../../types/statistics').UserActivityRetentionVO | null
  prevActTrendLength: number
}

export interface CompareMetricGroup {
  key: string
  name: string
  rows: CompareMetricRow[]
}

/** 汇总双期趋势明细；活跃时长按每日活跃人数加权平均，缺人数口径时退回算术平均 */
export function sumTrendTotals(rows: OrganModuleTrendVO[], actRows: UserActivityTrendVO[]): ModuleTotals {
  const loginCount = rows.reduce((s, r) => s + asNumber(r.loginCount), 0)
  const activeTeachers = rows.reduce((s, r) => s + asNumber(r.activeTeachers), 0)
  const zhjx = rows.reduce((s, r) => s + asNumber(r.zhjxCount), 0)
  const tysgRecord = rows.reduce((s, r) => s + asNumber(r.tysgRecordCount), 0)
  const tysgPhoto = rows.reduce((s, r) => s + asNumber(r.tysgPhotoCount), 0)
  const tysgVideo = rows.reduce((s, r) => s + asNumber(r.tysgVideoCount), 0)
  const jnc = rows.reduce((s, r) => s + asNumber(r.jncPageCount), 0)
  const gcjl = rows.reduce((s, r) => s + asNumber(r.gcjlCount), 0)
  const ai = rows.reduce((s, r) => s + asNumber(r.aiUseCount), 0)
  const prod = zhjx + tysgRecord + jnc + gcjl
  const actUsers = actRows.reduce((s, r) => s + asNumber(r.activeUsers), 0)
  const validDur = actRows.filter((r) => asNumber(r.avgDurationMinutes) > 0)
  // 按每日活跃人数加权平均；缺少人数口径时退回算术平均并标记口径提示（issues/125 B-02）
  const totalWeight = validDur.reduce((s, r) => s + asNumber(r.activeUsers), 0)
  const avgDur =
    totalWeight > 0
      ? validDur.reduce((s, r) => s + asNumber(r.avgDurationMinutes) * asNumber(r.activeUsers), 0) /
        totalWeight
      : validDur.length > 0
        ? validDur.reduce((s, r) => s + asNumber(r.avgDurationMinutes), 0) / validDur.length
        : 0
  return {
    loginCount,
    activeTeachers,
    zhjx,
    tysgRecord,
    tysgPhoto,
    tysgVideo,
    jnc,
    gcjl,
    ai,
    prod,
    actUsers,
    avgDur,
    avgDurWeighted: totalWeight > 0,
  }
}

/** 从全部分组中提取 KPI 条带所需的重点指标 */
export function pickKpiItems(groups: CompareMetricGroup[]): CompareMetricRow[] {
  const flat = groups.flatMap((g) => g.rows)
  const keys = ['activeOrgans', 'healthAvg', 'dau', 'loginCount', 'prodTotal', 'zhjx', 'ai', 'bindRate']
  return keys.map((k) => flat.find((r) => r.key === k)).filter((r): r is CompareMetricRow => Boolean(r))
}

export interface SemesterCard {
  title: string
  label: string
  curr: number
  prev: number | null | undefined
  delta: number | null | undefined
  unit: string
  extra: string
}

/** 组装内容生产与使用 · 学期同周窗口对比卡片 */
export function buildSemesterCards(
  tysgSem: ModuleSemesterCoverageVO | null,
  gcjlSem: ModuleSemesterCoverageVO | null,
  jncStyle: JncStyleUsageSummaryVO | null,
): SemesterCard[] {
  const curTysg = tysgSem?.semesters?.find((s) => s.current) ?? tysgSem?.semesters?.[0]
  const curGcjl = gcjlSem?.semesters?.find((s) => s.current) ?? gcjlSem?.semesters?.[0]
  const curJnc = jncStyle?.semesters?.find((s) => s.current) ?? jncStyle?.semesters?.[0]
  return [
    {
      title: '童影拾光 · 学期同周对比',
      label: curTysg?.semesterLabel ?? '当前学期',
      curr: asNumber(curTysg?.recordCount),
      prev: curTysg?.prevPeriodRecordCount,
      delta: curTysg?.recordDelta,
      unit: '条',
      extra: `覆盖 ${formatNumber(curTysg?.gardenCount)} 园 · 沉默 ${formatNumber(curTysg?.silentGardenCount)} 园`,
    },
    {
      title: '观察记录 · 学期同周对比',
      label: curGcjl?.semesterLabel ?? '当前学期',
      curr: asNumber(curGcjl?.recordCount),
      prev: curGcjl?.prevPeriodRecordCount,
      delta: curGcjl?.recordDelta,
      unit: '篇',
      extra: `覆盖 ${formatNumber(curGcjl?.gardenCount)} 园 · 沉默 ${formatNumber(curGcjl?.silentGardenCount)} 园`,
    },
    {
      title: '成长档案 · 学期同周对比',
      label: curJnc?.semesterLabel ?? '当前学期',
      curr: asNumber(curJnc?.totalPages),
      prev: curJnc?.prevPeriodPageCount,
      delta: curJnc?.pageDelta,
      unit: '页',
      extra: `覆盖 ${formatNumber(curJnc?.gardenCount)} 园 · 沉默 ${formatNumber(curJnc?.silentGardenCount)} 园`,
    },
  ]
}
