import { apiClient, type RequestConfig } from '../http'
import { fetchWithCache, stableStringify } from '../queryCache'
import { fetchWithSwr } from '../swrCache'
import type { ModuleKey, OrganModuleStatsQuery } from '../../types/stats/common'
import type {
  CockpitInsightsVO,
  CoveredGardenClassVO,
  CoveredGardenVO,
  JncStyleUsageSummaryVO,
  ModuleSemesterCoverageVO,
  OrganBenchmarkVO,
  OrganFollowUpDTO,
  OrganFollowUpVO,
  OrganFunnelVO,
  OrganHealthDeltaVO,
  OrganLoginTrendVO,
  OrganMatrixRowVO,
  OrganModuleTrendVO,
  OrganOnboardingVO,
  ParentEngagementTrendVO,
  ParentEngagementVO,
  RiskWebhookConfigVO,
  SalespersonSummaryVO,
  SyncHistoryVO,
  TeacherDailyStatVO,
  TeacherTimelineItemVO,
} from '../../types/stats/organ'
import type { OrganPeriodCompareRowVO, PeriodCompareSummaryVO } from '../../types/compare'
import { STATS_BASE, accessTag, withInnerSignal, withOpenAccess } from './shared'

export function fetchSalespersonSummary(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  onRevalidate?: (fresh: SalespersonSummaryVO[]) => void,
): Promise<SalespersonSummaryVO[]> {
  const endpoint = withOpenAccess(`${STATS_BASE}/salespersonSummary`)
  return fetchWithSwr<SalespersonSummaryVO[]>({
    key: `salespersonSummary:${accessTag(endpoint)}:${stableStringify(params)}`,
    persist: true,
    signal: config?.signal,
    onRevalidate: onRevalidate ? (res) => onRevalidate(res.data) : undefined,
    loader: (signal) =>
      apiClient.get<SalespersonSummaryVO[]>(endpoint, params, withInnerSignal(config, signal)),
  }).then((res) => res.data)
}

export function fetchOrganFunnel(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  onRevalidate?: (fresh: OrganFunnelVO) => void,
): Promise<OrganFunnelVO> {
  const endpoint = withOpenAccess(`${STATS_BASE}/funnel`)
  return fetchWithSwr<OrganFunnelVO>({
    key: `organFunnel:${accessTag(endpoint)}:${stableStringify(params)}`,
    signal: config?.signal,
    onRevalidate: onRevalidate ? (res) => onRevalidate(res.data) : undefined,
    loader: (signal) => apiClient.get<OrganFunnelVO>(endpoint, params, withInnerSignal(config, signal)),
  }).then((res) => res.data)
}

/** 查询新园 30 天冷启动激活看板 */
export function fetchOrganOnboarding(
  params: OrganModuleStatsQuery & { windowDays?: number; province?: string; city?: string },
  config?: RequestConfig,
): Promise<OrganOnboardingVO> {
  const endpoint = withOpenAccess(`${STATS_BASE}/onboarding`)
  return apiClient.get<OrganOnboardingVO>(endpoint, params, config)
}

export function fetchModuleTrend(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<OrganModuleTrendVO[]> {
  const endpoint = withOpenAccess(`${STATS_BASE}/trend`, authOnly)
  return fetchWithSwr({
    key: `moduleTrend:${accessTag(endpoint)}:${stableStringify(params)}`,
    signal: config?.signal,
    loader: (signal) =>
      apiClient.get<OrganModuleTrendVO[]>(endpoint, params, withInnerSignal(config, signal)),
  }).then((res) => res.data)
}

/** 查询实时登录趋势（含当日，直查登录日志） */
export function fetchOrganLoginTrend(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<OrganLoginTrendVO[]> {
  return apiClient.get<OrganLoginTrendVO[]>(
    withOpenAccess(`${STATS_BASE}/loginTrend`, authOnly),
    params,
    config,
  )
}

/** 查询单园完整汇总行（用于散点补查与园长端本园指标） */
export function fetchOrganMatrixRow(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<OrganMatrixRowVO | null> {
  return apiClient.get<OrganMatrixRowVO | null>(
    withOpenAccess(`${STATS_BASE}/organMatrixRow`, authOnly),
    params,
    config,
  )
}

export function fetchOrganMatrix(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<{ rows: OrganMatrixRowVO[]; total: number }> {
  return apiClient.getPage<OrganMatrixRowVO>(withOpenAccess(`${STATS_BASE}/organMatrix`), params, config)
}

export function fetchModuleDetail(
  moduleKey: ModuleKey,
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<Record<string, unknown>[]> {
  return apiClient.get<Record<string, unknown>[]>(
    withOpenAccess(`${STATS_BASE}/${moduleKey}`),
    params,
    config,
  )
}

/** 分页查询园所教师行为与活跃时长明细 */ export function fetchTeacherDailyStats(
  params: OrganModuleStatsQuery & { pageNum?: number; pageSize?: number; teacherName?: string },
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<{ rows: TeacherDailyStatVO[]; total: number }> {
  return apiClient.getPage<TeacherDailyStatVO>(
    withOpenAccess(`${STATS_BASE}/teachers`, authOnly),
    params,
    config,
  )
}

/** 查询单个教师选定周期或单日（statDate）内的操作行为时间轴 */
export function fetchTeacherTimeline(
  teacherId: number,
  startDate?: string,
  endDate?: string,
  config?: RequestConfig,
  authOnly?: boolean,
  statDate?: string,
): Promise<TeacherTimelineItemVO[]> {
  return apiClient.get<TeacherTimelineItemVO[]>(
    withOpenAccess(`${STATS_BASE}/teacherTimeline`, authOnly),
    {
      teacherId,
      statDate,
      startDate,
      endDate,
    },
    config,
  )
}

const CONTENT_INSIGHT_CACHE_TTL_MS = 1_800_000

/** 剥离日期范围参数：内容生产与使用按学期口径统计，不受顶部时间筛选影响 */
function stripDateRange(params: OrganModuleStatsQuery): Omit<OrganModuleStatsQuery, 'startDate' | 'endDate'> {
  const rest = { ...params }
  delete rest.startDate
  delete rest.endDate
  return rest
}

/** 成长档案风格使用率：按班级档案所选风格统计份额 */
export function fetchJncStyleUsage(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<JncStyleUsageSummaryVO> {
  const scoped = stripDateRange(params)
  const endpoint = withOpenAccess(`${STATS_BASE}/jncStyleUsage`, authOnly)
  const key = `jncStyleUsage:${accessTag(endpoint)}:${stableStringify(scoped)}`
  return fetchWithCache(
    key,
    (innerSignal) =>
      apiClient.get<JncStyleUsageSummaryVO>(endpoint, scoped, withInnerSignal(config, innerSignal)),
    CONTENT_INSIGHT_CACHE_TTL_MS,
    config?.signal,
  )
}

/** 童影拾光/观察记录学期覆盖：按学期统计覆盖园所、班级与记录次数 */
export function fetchModuleSemesterCoverage(
  module: 'TYSG' | 'GCJL',
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<ModuleSemesterCoverageVO> {
  const scoped = stripDateRange(params)
  const endpoint = withOpenAccess(`${STATS_BASE}/moduleSemesterCoverage`, authOnly)
  const key = `moduleSemesterCoverage:${module}:${accessTag(endpoint)}:${stableStringify(scoped)}`
  return fetchWithCache(
    key,
    (innerSignal) =>
      apiClient.get<ModuleSemesterCoverageVO>(
        endpoint,
        { ...scoped, module },
        withInnerSignal(config, innerSignal),
      ),
    CONTENT_INSIGHT_CACHE_TTL_MS,
    config?.signal,
  )
}

/** 分页查询内容生产与使用模块覆盖园所明细 */
export function fetchCoveredGardens(
  params: OrganModuleStatsQuery & {
    module: 'TYSG' | 'GCJL' | 'JNC'
    schoolYearId?: number
    semesterType?: number
    keyword?: string
    /** 覆盖口径：covered 已产出园所（默认）/ silent 沉默园所（F-03） */
    coverageStatus?: 'covered' | 'silent'
    pageNum?: number
    pageSize?: number
    orderByColumn?: 'recordCount' | 'pageCount' | 'classCount' | 'studentCount' | 'lastRecordDate'
    isAsc?: 'asc' | 'desc'
  },
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<{ rows: CoveredGardenVO[]; total: number }> {
  const scoped = stripDateRange(params)
  const endpoint = withOpenAccess(`${STATS_BASE}/coveredGardens`, authOnly)
  const key = `coveredGardens:${accessTag(endpoint)}:${stableStringify(scoped)}`
  return fetchWithCache(
    key,
    (innerSignal) =>
      apiClient.getPage<CoveredGardenVO>(endpoint, scoped, withInnerSignal(config, innerSignal)),
    CONTENT_INSIGHT_CACHE_TTL_MS,
    config?.signal,
  )
}

/** 查询单个覆盖园所的各班级明细 */
export function fetchCoveredGardenClasses(
  params: OrganModuleStatsQuery & {
    module: 'TYSG' | 'GCJL' | 'JNC'
    gardenId: number
    schoolYearId?: number
    semesterType?: number
  },
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<CoveredGardenClassVO[]> {
  const scoped = stripDateRange(params)
  const endpoint = withOpenAccess(`${STATS_BASE}/coveredGardenClasses`, authOnly)
  const key = `coveredGardenClasses:${accessTag(endpoint)}:${stableStringify(scoped)}`
  return fetchWithCache(
    key,
    (innerSignal) =>
      apiClient.get<CoveredGardenClassVO[]>(endpoint, scoped, withInnerSignal(config, innerSignal)),
    CONTENT_INSIGHT_CACHE_TTL_MS,
    config?.signal,
  )
}

export function fetchParentEngagement(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<ParentEngagementVO> {
  return apiClient.get<ParentEngagementVO>(
    withOpenAccess(`${STATS_BASE}/parentEngagement`, authOnly),
    params,
    config,
  )
}

export function fetchParentEngagementTrend(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  authOnly?: boolean,
): Promise<ParentEngagementTrendVO[]> {
  return apiClient.get<ParentEngagementTrendVO[]>(
    withOpenAccess(`${STATS_BASE}/parentEngagementTrend`, authOnly),
    params,
    config,
  )
}

/** 导出负责人管辖园所汇总 Excel（需登录，单次最多 5000 条） */
export function exportSalespersonSummary(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<Blob> {
  return apiClient.postBlob(`${STATS_BASE}/exportSummary`, params, { signal: config?.signal })
}

/** 导出园所全模块使用矩阵 Excel（需登录） */
export function exportOrganMatrix(params: OrganModuleStatsQuery, config?: RequestConfig): Promise<Blob> {
  return apiClient.postBlob(`${STATS_BASE}/exportMatrix`, params, { signal: config?.signal })
}

/** 导出园所教师活跃与行为明细 Excel（需登录） */
export function exportTeacherDailyStats(
  params: OrganModuleStatsQuery & { teacherName?: string },
  config?: RequestConfig,
): Promise<Blob> {
  return apiClient.postBlob(`${STATS_BASE}/exportTeachers`, params, { signal: config?.signal })
}

/** 导出风险预警统计汇总与 D/C 级明细多 Sheet Excel（需登录） */
export function exportRiskDigest(params: OrganModuleStatsQuery, config?: RequestConfig): Promise<Blob> {
  return apiClient.postBlob(`${STATS_BASE}/exportRiskDigest`, params, { signal: config?.signal })
}

/** 导出周期对比分析多 Sheet Excel（需登录） */
export function exportPeriodCompare(
  params: OrganModuleStatsQuery & {
    currStartDate?: string
    currEndDate?: string
    prevStartDate?: string
    prevEndDate?: string
  },
  config?: RequestConfig,
): Promise<Blob> {
  return apiClient.postBlob(`${STATS_BASE}/exportPeriodCompare`, params, { signal: config?.signal })
}

/** 导出运营驾驶舱综合汇报包 4 Sheet Excel（需登录） */
export function exportExecutivePack(params: OrganModuleStatsQuery, config?: RequestConfig): Promise<Blob> {
  return apiClient.postBlob(`${STATS_BASE}/exportExecutivePack`, params, { signal: config?.signal })
}

/** 预览或试推每日风险预警 / 每周高管周报 Markdown（仅管理员） */
export function triggerDigestPreview(payload: {
  type: 'daily_risk' | 'weekly_executive'
  dryRun?: boolean
}): Promise<{ type: string; dryRun: boolean; title: string; markdown: string; sent: boolean }> {
  return apiClient.post(`${STATS_BASE}/triggerDigestPreview`, payload)
}

/** 查询全盘3000+园所全量SQL聚合驾驶舱洞察数据 */
export function fetchCockpitInsights(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
  onRevalidate?: (fresh: CockpitInsightsVO) => void,
): Promise<CockpitInsightsVO> {
  const endpoint = withOpenAccess(`${STATS_BASE}/cockpitInsights`)
  return fetchWithSwr<CockpitInsightsVO>({
    key: `cockpitInsights:${accessTag(endpoint)}:${stableStringify(params)}`,
    persist: true,
    signal: config?.signal,
    onRevalidate: onRevalidate ? (res) => onRevalidate(res.data) : undefined,
    loader: (innerSignal) =>
      apiClient.get<CockpitInsightsVO>(endpoint, params, withInnerSignal(config, innerSignal)),
  }).then((res) => res.data)
}

export function fetchOrganFollowUps(
  organId: number,
  gardenId?: number,
  config?: RequestConfig,
): Promise<OrganFollowUpVO[]> {
  return apiClient.get<OrganFollowUpVO[]>(
    withOpenAccess(`${STATS_BASE}/followUp`),
    { organId, gardenId },
    config,
  )
}

/** 新增园所运营跟进记录 */
export function addOrganFollowUp(payload: OrganFollowUpDTO): Promise<OrganFollowUpVO> {
  return apiClient.post<OrganFollowUpVO>(`${STATS_BASE}/followUp`, payload)
}

/** 查询高风险预警园所清单（Top 20） */
export function fetchRiskDigest(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<OrganMatrixRowVO[]> {
  return apiClient.get<OrganMatrixRowVO[]>(withOpenAccess(`${STATS_BASE}/riskDigest`), params, {
    signal: config?.signal,
  })
}

/** 查询宽表同步执行历史状态 */
export function fetchSyncHistory(config?: RequestConfig): Promise<SyncHistoryVO[]> {
  return apiClient.get<SyncHistoryVO[]>(withOpenAccess(`${STATS_BASE}/syncStatus`), undefined, config)
}

export function fetchRiskWebhookConfig(config?: RequestConfig): Promise<RiskWebhookConfigVO> {
  return apiClient.get<RiskWebhookConfigVO>(`${STATS_BASE}/riskWebhook`, undefined, {
    signal: config?.signal,
  })
}

/** 触发近 N 天宽表手动补算（需管理员登录态） */
export function triggerSyncDailyStat(days: number): Promise<unknown> {
  return apiClient.post<unknown>(`${STATS_BASE}/syncDailyStat?days=${encodeURIComponent(String(days))}`)
}

/** 保存高危预警Webhook自动推送配置 */
export function saveRiskWebhookConfig(config: RiskWebhookConfigVO): Promise<RiskWebhookConfigVO> {
  return apiClient.post<RiskWebhookConfigVO>(`${STATS_BASE}/riskWebhook`, config)
}

/** 立即触发推送一次高危预警播报 */
export function testRiskWebhookPush(query?: OrganModuleStatsQuery): Promise<RiskWebhookConfigVO> {
  return apiClient.post<RiskWebhookConfigVO>(`${STATS_BASE}/riskWebhook/test`, query ?? {})
}

export function fetchHealthDelta(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<OrganHealthDeltaVO[]> {
  return apiClient.get<OrganHealthDeltaVO[]>(withOpenAccess(`${STATS_BASE}/healthDelta`), params, config)
}

/** 查询单园同城与同规模对标基线 */
export function fetchOrganBenchmark(
  params: OrganModuleStatsQuery,
  config?: RequestConfig,
): Promise<OrganBenchmarkVO> {
  return apiClient.get<OrganBenchmarkVO>(withOpenAccess(`${STATS_BASE}/organBenchmark`), params, config)
}

export function fetchPeriodCompare(
  params: OrganModuleStatsQuery & {
    currStartDate: string
    currEndDate: string
    prevStartDate: string
    prevEndDate: string
  },
  config?: RequestConfig,
): Promise<PeriodCompareSummaryVO> {
  const endpoint = withOpenAccess(`${STATS_BASE}/periodCompare`)
  return fetchWithSwr({
    key: `periodCompare:${accessTag(endpoint)}:${stableStringify(params)}`,
    ttlMs: 300_000,
    persist: true,
    signal: config?.signal,
    loader: (innerSignal) =>
      apiClient.get<PeriodCompareSummaryVO>(endpoint, params, withInnerSignal(config, innerSignal)),
  }).then((res) => res.data)
}

/** 分页查询园所双期异动对比明细 */
export function fetchOrganComparePage(
  params: Omit<OrganModuleStatsQuery, 'sortBy'> & {
    currStartDate: string
    currEndDate: string
    prevStartDate: string
    prevEndDate: string
    keyword?: string
    sortBy?: string
    pageNum?: number
    pageSize?: number
  },
  config?: RequestConfig,
): Promise<{ rows: OrganPeriodCompareRowVO[]; total: number }> {
  const endpoint = withOpenAccess(`${STATS_BASE}/organComparePage`)
  const key = `organComparePage:${accessTag(endpoint)}:${stableStringify(params)}`
  return fetchWithCache(
    key,
    (innerSignal) =>
      apiClient.getPage<OrganPeriodCompareRowVO>(endpoint, params, withInnerSignal(config, innerSignal)),
    300_000,
    config?.signal,
  )
}
