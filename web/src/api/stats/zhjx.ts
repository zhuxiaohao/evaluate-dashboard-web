import { apiClient, type RequestConfig } from '../http'
import type { OrganModuleStatsQuery } from '../../types/stats/common'
import type {
  ZhjxContentNodeVO,
  ZhjxCourseGardenVO,
  ZhjxCourseTeacherVO,
  ZhjxHourlyHeatmapVO,
  ZhjxHourlyVO,
  ZhjxOverviewVO,
  ZhjxTabCountsVO,
  ZhjxUsageRecordVO,
} from '../../types/stats/zhjx'
import { STATS_BASE, withOpenAccess } from './shared'

export function fetchZhjxActivities(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<Record<string, unknown>[]> {
  return apiClient.get<Record<string, unknown>[]>(
    withOpenAccess(`${STATS_BASE}/zhjxActivities`),
    params,
    config,
  )
}

/** 查询智慧教学全平台热门课程排行 */
export function fetchZhjxCourses(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<Record<string, unknown>[]> {
  return apiClient.get<Record<string, unknown>[]>(withOpenAccess(`${STATS_BASE}/zhjxCourses`), params, config)
}

/** 分页查询智慧教学课程/活动使用园所明细 */
export function fetchZhjxCourseGardens(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<{ rows: ZhjxCourseGardenVO[]; total: number }> {
  return apiClient.getPage<ZhjxCourseGardenVO>(
    withOpenAccess(`${STATS_BASE}/zhjx/courseGardens`, authOnly),
    params,
    config,
  )
}

/** 分页查询智慧教学使用教师明细 */
export function fetchZhjxCourseTeachers(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<{ rows: ZhjxCourseTeacherVO[]; total: number }> {
  return apiClient.getPage<ZhjxCourseTeacherVO>(
    withOpenAccess(`${STATS_BASE}/zhjx/courseTeachers`, authOnly),
    params,
    config,
  )
}

/** 查询智慧教学 00~23 时段使用分布 */
export function fetchZhjxHourlyStats(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<ZhjxHourlyVO[]> {
  return apiClient.get<ZhjxHourlyVO[]>(withOpenAccess(`${STATS_BASE}/zhjx/hourly`), params, config)
}

/** 查询智慧教学明细各Tab计数汇总 */
export function fetchZhjxTabCounts(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<ZhjxTabCountsVO> {
  return apiClient.get<ZhjxTabCountsVO>(
    withOpenAccess(`${STATS_BASE}/zhjx/tabCounts`, authOnly),
    params,
    config,
  )
}

/** 查询智慧教学诊断总览、环期对比与四步转化漏斗 */
export function fetchZhjxOverview(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<ZhjxOverviewVO> {
  return apiClient.get<ZhjxOverviewVO>(
    withOpenAccess(`${STATS_BASE}/zhjx/overview`, authOnly),
    params,
    config,
  )
}

/** 查询智慧教学课程-主题-活动三级内容下钻 */
export function fetchZhjxContentTree(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<ZhjxContentNodeVO[]> {
  return apiClient.get<ZhjxContentNodeVO[]>(
    withOpenAccess(`${STATS_BASE}/zhjx/contentTree`, authOnly),
    params,
    config,
  )
}

/** 查询智慧教学工作日/周末对比与7×24时段热力分布 */
export function fetchZhjxHourlyHeatmap(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<ZhjxHourlyHeatmapVO> {
  return apiClient.get<ZhjxHourlyHeatmapVO>(
    withOpenAccess(`${STATS_BASE}/zhjx/hourlyHeatmap`, authOnly),
    params,
    config,
  )
}

/** 分页查询智慧教学逐条访问流水 */
export function fetchZhjxUsageRecords(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<{ rows: ZhjxUsageRecordVO[]; total: number }> {
  return apiClient.getPage<ZhjxUsageRecordVO>(
    withOpenAccess(`${STATS_BASE}/zhjx/records`, authOnly),
    params,
    config,
  )
}
