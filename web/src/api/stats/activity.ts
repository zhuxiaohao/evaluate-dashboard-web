import { API_BASE_URL, apiClient, getAuthToken, type RequestConfig } from '../http'
import { fetchWithCache, stableStringify } from '../queryCache'
import type { OrganModuleStatsQuery } from '../../types/stats/common'
import type { SdkHealthVO } from '../../types/stats/organ'
import type {
  ActiveUserRange,
  GardenLoginSummaryVO,
  GardenLoginUserVO,
  HourlyActiveUserVO,
  HourlyActivityVO,
  MinuteOnlineVO,
  ModuleBehaviorHotVO,
  OnlineUserVO,
  UserActiveDetailVO,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
  UserActivityTrendVO,
  UserVisitTrajectoryVO,
} from '../../types/stats/activity'
import { ACTIVITY_BASE, accessTag, type ActivityScopeQuery, withInnerSignal, withOpenAccess } from './shared'

export function fetchUserActivitySummary(
  params: ActivityScopeQuery & { statDate?: string },
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<UserActivitySummaryVO> {
  const endpoint = withOpenAccess(`${ACTIVITY_BASE}/summary`, authOnly)
  const key = `userActivitySummary:${accessTag(endpoint)}:${stableStringify(params)}`
  return fetchWithCache(
    key,
    (innerSignal) =>
      apiClient.get<UserActivitySummaryVO>(endpoint, params, withInnerSignal(config, innerSignal)),
    undefined,
    config?.signal,
  )
}

/** 查询用户留存率（次日/7日/30日）；roleType 传 TEACHER/PARENT 时按角色口径统计 */
export function fetchUserActivityRetention(
  params: ActivityScopeQuery & { baseDate?: string; roleType?: 'TEACHER' | 'PARENT' },
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<UserActivityRetentionVO> {
  return apiClient.get<UserActivityRetentionVO>(
    withOpenAccess(`${ACTIVITY_BASE}/retention`, authOnly),
    params,
    config,
  )
}

/** 查询模块功能使用热度排行（PV/UV） */
export function fetchModuleBehaviorHot(
  params: ActivityScopeQuery & { startDate?: string; endDate?: string },
  config?: RequestConfig,
): Promise<ModuleBehaviorHotVO[]> {
  return apiClient.get<ModuleBehaviorHotVO[]>(withOpenAccess(`${ACTIVITY_BASE}/moduleHot`), params, config)
}

/** 查询用户活跃按日/月/年趋势 */
export function fetchUserActivityTrend(
  params: ActivityScopeQuery & { startDate?: string; endDate?: string; timeUnit?: string },
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<UserActivityTrendVO[]> {
  return apiClient.get<UserActivityTrendVO[]>(
    withOpenAccess(`${ACTIVITY_BASE}/trend`, authOnly),
    params,
    config,
  )
}

/** 查询热门页面访问排行（PV/UV） */
export function fetchPageBehaviorHot(
  params: ActivityScopeQuery & { startDate?: string; endDate?: string },
  config?: RequestConfig,
): Promise<ModuleBehaviorHotVO[]> {
  return apiClient.get<ModuleBehaviorHotVO[]>(withOpenAccess(`${ACTIVITY_BASE}/pageHot`), params, config)
}

/** 查询当前实时在线人数（最近90秒有有效心跳） */
export function fetchOnlineUserCount(
  gardenId?: number,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<number> {
  return apiClient.get<number>(
    withOpenAccess('/activity/online/count', authOnly),
    gardenId !== undefined ? { gardenId } : undefined,
    config,
  )
}

/** 查询指定用户的访问会话轨迹与停留时长明细（免登录版，姓名脱敏） */
export function fetchUserVisitTrajectory(
  params: { userId: number; startDate?: string; endDate?: string },
  config?: RequestConfig,
): Promise<UserVisitTrajectoryVO> {
  return apiClient.get<UserVisitTrajectoryVO>(
    withOpenAccess(`${ACTIVITY_BASE}/userTrajectory`),
    params,
    config,
  )
}

/** 上报低频有效心跳（页面可见且近期有交互时触发） */
export function reportActivityHeartbeat(payload: {
  appCode?: number
  durationSeconds?: number
  pagePath?: string
  pageTitle?: string
  eventType?: string
  sessionId?: string
  bizType?: string
  bizId?: number
  bizName?: string
  extraJson?: string
}): Promise<void> {
  return apiClient.post<void>('/activity/heartbeat', payload)
}

/** 上报页面离开/切后台停留时长（携带鉴权头优先用 keepalive fetch） */
export function reportActivityLeave(payload: {
  appCode?: number
  durationSeconds: number
  pagePath?: string
  pageTitle?: string
  eventType?: string
  sessionId?: string
  bizName?: string
  extraJson?: string
}): void {
  if (!Number.isFinite(payload.durationSeconds) || payload.durationSeconds <= 0) return
  const token = getAuthToken()
  if (!token) return
  const body = JSON.stringify(payload)
  const url = `${API_BASE_URL}/activity/leave`
  if (typeof fetch === 'function') {
    fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: token.replace(/^Bearer\s+/i, ''),
      },
      body,
      keepalive: true,
    }).catch(() => {})
    return
  }
  apiClient.post<void>('/activity/leave', payload).catch(() => {})
}

export function fetchHourlyActivity(
  params: ActivityScopeQuery & { statDate?: string },
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<HourlyActivityVO[]> {
  return apiClient.get<HourlyActivityVO[]>(
    withOpenAccess(`${ACTIVITY_BASE}/hourly`, authOnly),
    params,
    config,
  )
}

/** 查询最近 N 分钟每分钟实时在线人数走势 */
export function fetchMinuteOnlineTrend(
  params?: { gardenId?: number; minutes?: number },
  config?: RequestConfig,
): Promise<MinuteOnlineVO[]> {
  return apiClient.get<MinuteOnlineVO[]>(withOpenAccess(`${ACTIVITY_BASE}/minuteOnline`), params, config)
}

/** 查询当前实时在线用户明细（90 秒窗口，姓名脱敏） */
export function fetchOnlineUsers(
  params?: { gardenId?: number; roleType?: 'TEACHER' | 'PARENT'; limit?: number },
  config?: RequestConfig,
): Promise<OnlineUserVO[]> {
  return apiClient.get<OnlineUserVO[]>(withOpenAccess(`${ACTIVITY_BASE}/onlineUsers`), params, config)
}

/** 分页查询当前实时在线用户明细（90 秒窗口，支持姓名与手机号搜索） */
export function fetchOnlineUsersPage(
  params?: {
    gardenId?: number
    roleType?: 'TEACHER' | 'PARENT'
    keyword?: string
    pageNum?: number
    pageSize?: number
  },
  config?: RequestConfig,
): Promise<{ rows: OnlineUserVO[]; total: number }> {
  return apiClient.getPage<OnlineUserVO>(withOpenAccess(`${ACTIVITY_BASE}/onlineUsersPage`), params, config)
}

/** 查询周期内各园所教师/家长登录汇总（免登录，走 /open） */
export function fetchGardenLoginSummary(
  params?: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<GardenLoginSummaryVO[]> {
  return apiClient.get<GardenLoginSummaryVO[]>(
    withOpenAccess(`${ACTIVITY_BASE}/gardenLoginSummary`),
    params,
    config,
  )
}

/** 查询某园所登录用户明细（免登录，姓名与手机号已脱敏，limit 上限 500） */
export function fetchGardenLoginUsers(
  params: { gardenId: number; startDate?: string; endDate?: string; roleType?: string; limit?: number },
  config?: RequestConfig,
): Promise<GardenLoginUserVO[]> {
  return apiClient.get<GardenLoginUserVO[]>(
    withOpenAccess(`${ACTIVITY_BASE}/gardenLoginUsers`),
    params,
    config,
  )
}

/** 分页查询某园所登录用户明细（免登录，姓名与手机号已脱敏） */
export function fetchGardenLoginUsersPage(
  params: {
    gardenId: number
    startDate?: string
    endDate?: string
    roleType?: string
    pageNum?: number
    pageSize?: number
  },
  config?: RequestConfig,
): Promise<{ rows: GardenLoginUserVO[]; total: number }> {
  return apiClient.getPage<GardenLoginUserVO>(
    withOpenAccess(`${ACTIVITY_BASE}/gardenLoginUsersPage`),
    params,
    config,
  )
}

/** 分页查询日活/周活/月活用户明细（含登录次数，免登录入口已脱敏） */
export function fetchActiveUserDetail(
  params: ActivityScopeQuery & {
    statDate?: string
    range: ActiveUserRange
    roleType?: 'TEACHER' | 'PARENT'
    keyword?: string
    pageNum?: number
    pageSize?: number
    orderByColumn?: 'activeDays' | 'loginCount' | 'durationMinutes'
    isAsc?: 'asc' | 'desc'
  },
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<{ rows: UserActiveDetailVO[]; total: number }> {
  return apiClient.getPage<UserActiveDetailVO>(
    withOpenAccess(`${ACTIVITY_BASE}/activeUsers`, authOnly),
    params,
    config,
  )
}

/** 分页查询指定小时内的活跃用户明细 */
export function fetchHourlyActiveUsers(
  params: ActivityScopeQuery & {
    statDate?: string
    hour?: string
    roleType?: 'TEACHER' | 'PARENT'
    keyword?: string
    pageNum?: number
    pageSize?: number
  },
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<{ rows: HourlyActiveUserVO[]; total: number }> {
  return apiClient.getPage<HourlyActiveUserVO>(
    withOpenAccess(`${ACTIVITY_BASE}/hourlyUsers`, authOnly),
    params,
    config,
  )
}

export function fetchSdkHealthStats(statDate?: string, config?: RequestConfig): Promise<SdkHealthVO[]> {
  return apiClient.get<SdkHealthVO[]>(
    withOpenAccess(`${ACTIVITY_BASE}/sdkHealth`),
    statDate ? { statDate } : undefined,
    config,
  )
}
