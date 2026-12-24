import { apiClient, type RequestConfig } from '../http'
import type { OrganModuleStatsQuery } from '../../types/stats/common'
import type {
  ClassStudentStatVO,
  ClassSummaryVO,
  PrincipalGardenCompareVO,
  PrincipalModuleBoardVO,
  PrincipalScopeVO,
} from '../../types/stats/principal'
import { STATS_BASE, withOpenAccess } from './shared'

export function fetchPrincipalScope(config?: RequestConfig): Promise<PrincipalScopeVO> {
  return apiClient.get<PrincipalScopeVO>(`${STATS_BASE}/principalScope`, undefined, config)
}

/** 查询园所下各班级保教工作汇总 */
export function fetchClassSummary(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<ClassSummaryVO[]> {
  return apiClient.get<ClassSummaryVO[]>(
    withOpenAccess(`${STATS_BASE}/classSummary`, authOnly),
    params,
    config,
  )
}

/** 查询园长视角三大保教模块趋势看板（后端仅提供鉴权路由，无 /open 映射） */
export function fetchPrincipalModuleBoard(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<PrincipalModuleBoardVO> {
  return apiClient.get<PrincipalModuleBoardVO>(`${STATS_BASE}/principalModuleBoard`, params, config)
}

/** 查询指定班级下每位幼儿的三模块保教明细 */
export function fetchClassStudentStats(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<ClassStudentStatVO[]> {
  return apiClient.get<ClassStudentStatVO[]>(
    withOpenAccess(`${STATS_BASE}/classStudents`, authOnly),
    params,
    config,
  )
}

export function fetchPrincipalGardenCompare(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<PrincipalGardenCompareVO[]> {
  return apiClient.get<PrincipalGardenCompareVO[]>(`${STATS_BASE}/principalGardenCompare`, params, config)
}
