import type { TimeUnit } from '../types/statistics'
import type { ViewMode } from '../constants/nav'

/** 看板核心筛选条件 -> URL 查询串的唯一序列化口径（issues/125 C-04） */
export interface DashboardUrlState {
  salesperson?: string
  viewMode: ViewMode
  cityName: string
  organName: string
  gardenName: string
  healthTier?: 'A' | 'B' | 'C' | 'D'
  timeUnit: TimeUnit
  dateRange: [string, string] | null
  isDefaultDateRange: boolean
  sortBy: string
  pageNum: number
  pageSize: number
  onlyUnfollowed: boolean
  onlyMultiGarden: boolean
  onlyStarred: boolean
}

export function buildDashboardSearch(state: DashboardUrlState): string {
  const params = new URLSearchParams()
  const sync = (key: string, val?: string) => {
    if (val) params.set(key, val)
  }
  const isDetail = state.viewMode === 'detail'
  sync('sp', state.salesperson)
  sync('view', state.viewMode !== 'overview' ? state.viewMode : undefined)
  sync('city', state.cityName)
  sync('organ', state.organName)
  sync('garden', state.gardenName)
  sync('tier', state.healthTier)
  sync('unit', state.timeUnit !== 'DAY' ? state.timeUnit : undefined)
  sync('start', state.dateRange && !state.isDefaultDateRange ? state.dateRange[0] : undefined)
  sync('end', state.dateRange && !state.isDefaultDateRange ? state.dateRange[1] : undefined)
  sync('range', !state.dateRange ? 'all' : undefined)
  sync('sort', isDetail && state.sortBy !== 'activeDesc' ? state.sortBy : undefined)
  sync('page', isDetail && state.pageNum > 1 ? String(state.pageNum) : undefined)
  sync('size', isDetail && state.pageSize !== 20 ? String(state.pageSize) : undefined)
  sync('unfollowed', isDetail && state.onlyUnfollowed ? '1' : undefined)
  sync('multi', isDetail && state.onlyMultiGarden ? '1' : undefined)
  sync('starred', isDetail && state.onlyStarred ? '1' : undefined)
  const search = params.toString()
  return search ? `?${search}` : ''
}
