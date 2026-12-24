import type {
  CockpitInsightsVO,
  OrganFunnelVO,
  OrganModuleTrendVO,
  ParentEngagementVO,
  SalespersonSummaryVO,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
  UserActivityTrendVO,
} from './statistics'

/** 周期对比基准模式 */
export type CompareBaselineMode = 'pop' | 'yoy' | 'mom' | 'custom'

/** 口径展示模式：总量 vs 日均 */
export type CompareCalcMode = 'total' | 'daily'

/** 全模块双期汇总对比返回体 */
export interface PeriodCompareSummaryVO {
  currFunnel?: OrganFunnelVO | null
  prevFunnel?: OrganFunnelVO | null
  currInsights?: CockpitInsightsVO | null
  prevInsights?: CockpitInsightsVO | null
  currParent?: ParentEngagementVO | null
  prevParent?: ParentEngagementVO | null
  currSalespersons?: SalespersonSummaryVO[]
  prevSalespersons?: SalespersonSummaryVO[]
  currTrend?: OrganModuleTrendVO[]
  prevTrend?: OrganModuleTrendVO[]
  currActTrend?: UserActivityTrendVO[]
  prevActTrend?: UserActivityTrendVO[]
  currActSummary?: UserActivitySummaryVO | null
  prevActSummary?: UserActivitySummaryVO | null
  currRetention?: UserActivityRetentionVO | null
  prevRetention?: UserActivityRetentionVO | null
}

/** 园所双期异动明细行 */
export interface OrganPeriodCompareRowVO {
  organId: number
  gardenId?: number
  organName?: string
  gardenName?: string
  provinceName?: string
  cityName?: string
  salesperson?: string
  teacherCount?: number
  currHealthScore: number
  prevHealthScore: number
  deltaHealth: number
  currHealthTier?: string
  prevHealthTier?: string
  currProdTotal: number
  prevProdTotal: number
  deltaProd: number
  prodDeltaPct?: number | null
  currLoginCount: number
  prevLoginCount: number
  currZhjxCount: number
  prevZhjxCount: number
  currTysgRecordCount: number
  prevTysgRecordCount: number
  currJncPageCount: number
  prevJncPageCount: number
  currGcjlCount: number
  prevGcjlCount: number
  currAiUseCount: number
  prevAiUseCount: number
}

/** 全模块对比树形表格行 */
export interface CompareMetricRow {
  key: string
  groupKey: string
  name: string
  unit: string
  kind: 'count' | 'rate' | 'avg'
  /** 是否反向语义（如 C/D 级预警数下降为利好） */
  inverse?: boolean
  /** 历史未采集提示（当对比期为 0 且属于后期新增埋点时提示） */
  trackingHint?: string
  curr: number
  prev: number
  delta: number
  pct: number | null
  deltaText: string
  pctText: string
  dir: 'up' | 'down' | 'flat'
  children?: CompareMetricRow[]
}
