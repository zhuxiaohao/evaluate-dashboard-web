import type {
  OrganLoginTrendVO,
  OrganModuleTrendVO,
  TimeUnit,
  UserActivityTrendVO,
} from '../../../types/statistics'
import type { computeDailyUserActivities } from '../metrics'

export type TrendMode =
  | 'behavior'
  | 'dauVsLogin'
  | 'liveLogin'
  | 'wow'
  | 'activity'
  | 'compare'
  | 'output'
  | 'media'

export interface WowTrendData {
  currTrend: OrganModuleTrendVO[]
  prevTrend: OrganModuleTrendVO[]
  currAct: UserActivityTrendVO[]
  prevAct: UserActivityTrendVO[]
  currRange: string
  prevRange: string
}

export interface BuildTrendOptionParams {
  mode: TrendMode
  sorted: OrganModuleTrendVO[]
  userActivities: ReturnType<typeof computeDailyUserActivities>
  activityTrend: UserActivityTrendVO[]
  parentActiveByPeriod: Map<string, number>
  wowData: WowTrendData | null
  liveLoginData: OrganLoginTrendVO[]
  allMergedPeriods: string[]
  timeUnit: TimeUnit
  realDurationSummary: { map: Map<string, UserActivityTrendVO>; avgMinutes: number }
  containerWidth?: number
  dark?: boolean
}

export interface WowMetricItem {
  label: string
  curr: number
  prev: number
}

export interface TrendThemeTokens {
  ink: string
  slate: string
  muted: string
  line: string
  lineSoft: string
  surface: string
  brand: string
  info: string
  teal: string
  success: string
  warning: string
  violet: string
}
