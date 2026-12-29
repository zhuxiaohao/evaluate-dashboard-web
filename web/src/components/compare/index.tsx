import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, message } from 'antd'
import {
  exportPeriodCompare,
  fetchJncStyleUsage,
  fetchModuleSemesterCoverage,
  fetchPeriodCompare,
} from '../../api/statistics'
import { downloadBlob, exportFilename } from '../../utils/download'
import type { CompareBaselineMode, CompareCalcMode, PeriodCompareSummaryVO } from '../../types/compare'
import type {
  JncStyleUsageSummaryVO,
  ModuleSemesterCoverageVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  TimeUnit,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
  UserActivityTrendVO,
} from '../../types/statistics'
import { resolveComparePeriodPair } from '../../utils/comparePeriod'
import { messageOf } from '../../utils/format'
import CompareControlBar from '../dashboard/compare/CompareControlBar'
import CompareDimensionTabs from '../dashboard/compare/CompareDimensionTabs'
import '../../styles/cockpit.css'
import CompareKpiRow from './CompareKpiRow'
import CompareTable from './CompareTable'
import CompareTrendChart from './CompareTrendChart'
import {
  buildSemesterCards,
  pickKpiItems,
  sumTrendTotals,
  type CompareMetricContext,
  type CompareMetricGroup,
} from './helpers'
import { scaleAndActivityGroups } from './scaleActivityGroups'
import { moduleAndParentGroups } from './moduleParentGroups'

interface CompareDashboardViewProps {
  active?: boolean
  dateRange: [string, string] | null
  timeUnit: TimeUnit
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  /** 是否具备登录导出权限 */
  canManage?: boolean
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
}

export default function CompareDashboardView({
  active = true,
  dateRange,
  timeUnit,
  queryParams,
  refreshKey = 0,
  onRefresh: _onRefresh,
  canManage = false,
  onLoadingChange,
  onLoaded,
  onSelectOrgan,
}: CompareDashboardViewProps) {
  const [baselineMode, setBaselineMode] = useState<CompareBaselineMode>('pop')
  const [calcMode, setCalcMode] = useState<CompareCalcMode>('total')
  const [customCompareRange, setCustomCompareRange] = useState<[string, string] | null>(null)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [compareRetryKey, setCompareRetryKey] = useState(0)
  const [summaryData, setSummaryData] = useState<PeriodCompareSummaryVO | null>(null)
  const [currTrend, setCurrTrend] = useState<OrganModuleTrendVO[]>([])
  const [prevTrend, setPrevTrend] = useState<OrganModuleTrendVO[]>([])
  const [currActTrend, setCurrActTrend] = useState<UserActivityTrendVO[]>([])
  const [prevActTrend, setPrevActTrend] = useState<UserActivityTrendVO[]>([])
  const [currActSummary, setCurrActSummary] = useState<UserActivitySummaryVO | null>(null)
  const [prevActSummary, setPrevActSummary] = useState<UserActivitySummaryVO | null>(null)
  const [currRetention, setCurrRetention] = useState<UserActivityRetentionVO | null>(null)
  const [prevRetention, setPrevRetention] = useState<UserActivityRetentionVO | null>(null)
  const [jncStyle, setJncStyle] = useState<JncStyleUsageSummaryVO | null>(null)
  const [tysgSem, setTysgSem] = useState<ModuleSemesterCoverageVO | null>(null)
  const [gcjlSem, setGcjlSem] = useState<ModuleSemesterCoverageVO | null>(null)
  const [semesterError, setSemesterError] = useState<string | null>(null)
  const [semesterRetryKey, setSemesterRetryKey] = useState(0)
  const [exportingCompare, setExportingCompare] = useState(false)

  const periodPair = useMemo(
    () => resolveComparePeriodPair(dateRange, baselineMode, timeUnit, customCompareRange),
    [dateRange, baselineMode, timeUnit, customCompareRange],
  )

  const baseScope = useMemo<OrganModuleStatsQuery>(
    () => ({
      organId: queryParams.organId,
      gardenId: queryParams.gardenId,
      salesperson: queryParams.salesperson,
      cityName: queryParams.cityName,
      organName: queryParams.organName,
      gardenName: queryParams.gardenName,
    }),
    [
      queryParams.organId,
      queryParams.gardenId,
      queryParams.salesperson,
      queryParams.cityName,
      queryParams.organName,
      queryParams.gardenName,
    ],
  )

  const baseScopeKey = useMemo(() => JSON.stringify(baseScope), [baseScope])

  const handleExportCompare = () => {
    if (!canManage) {
      message.warning('请先登录正式账号后再导出')
      return
    }
    setExportingCompare(true)
    void exportPeriodCompare({
      ...baseScope,
      timeUnit,
      currStartDate: periodPair.currStart,
      currEndDate: periodPair.currEnd,
      prevStartDate: periodPair.prevStart,
      prevEndDate: periodPair.prevEnd,
    })
      .then((blob) => downloadBlob(blob, exportFilename('周期对比分析', 'xlsx')))
      .then(() => message.success('周期对比分析 Excel 已开始下载'))
      .catch((err: unknown) => message.error(messageOf(err) || '导出周期对比分析失败'))
      .finally(() => setExportingCompare(false))
  }

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setError(null)
    onLoadingChange?.(true)

    const reqCfg = { signal: controller.signal }

    void fetchPeriodCompare(
      {
        ...baseScope,
        timeUnit,
        currStartDate: periodPair.currStart,
        currEndDate: periodPair.currEnd,
        prevStartDate: periodPair.prevStart,
        prevEndDate: periodPair.prevEnd,
      },
      reqCfg,
    )
      .then((res) => {
        if (cancelled) return
        setSummaryData(res ?? null)
        setCurrTrend(Array.isArray(res?.currTrend) ? res.currTrend : [])
        setPrevTrend(Array.isArray(res?.prevTrend) ? res.prevTrend : [])
        setCurrActTrend(Array.isArray(res?.currActTrend) ? res.currActTrend : [])
        setPrevActTrend(Array.isArray(res?.prevActTrend) ? res.prevActTrend : [])
        setCurrActSummary(res?.currActSummary ?? null)
        setPrevActSummary(res?.prevActSummary ?? null)
        setCurrRetention(res?.currRetention ?? null)
        setPrevRetention(res?.prevRetention ?? null)
        onLoaded?.()
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setError(messageOf(err))
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
          onLoadingChange?.(false)
        }
      })

    return () => {
      cancelled = true
      controller.abort()
      setLoading(false)
      onLoadingChange?.(false)
    }
  }, [active, baseScope, periodPair, timeUnit, refreshKey, compareRetryKey, onLoadingChange, onLoaded])

  // 学期口径接口独立加载，切换对比周期或时间粒度时不重复拉取
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    let cancelled = false
    const reqCfg = { signal: controller.signal }
    setSemesterError(null)
    void Promise.allSettled([
      fetchJncStyleUsage({ ...baseScope, studentPageCountGt: 6 }, reqCfg),
      fetchModuleSemesterCoverage('TYSG', baseScope, reqCfg),
      fetchModuleSemesterCoverage('GCJL', baseScope, reqCfg),
    ]).then(([jncRes, tysgRes, gcjlRes]) => {
      if (cancelled) return
      setJncStyle(jncRes.status === 'fulfilled' ? jncRes.value : null)
      setTysgSem(tysgRes.status === 'fulfilled' ? tysgRes.value : null)
      setGcjlSem(gcjlRes.status === 'fulfilled' ? gcjlRes.value : null)
      const failedItems = [
        jncRes.status === 'rejected' ? { label: '成长档案', reason: messageOf(jncRes.reason) } : null,
        tysgRes.status === 'rejected' ? { label: '童影拾光', reason: messageOf(tysgRes.reason) } : null,
        gcjlRes.status === 'rejected' ? { label: '观察记录', reason: messageOf(gcjlRes.reason) } : null,
      ].filter((item): item is { label: string; reason: string } => item !== null)
      setSemesterError(
        failedItems.length
          ? `${failedItems.map((i) => i.label).join('、')}学期口径数据加载失败：${failedItems.map((i) => i.reason).join('；')}`
          : null,
      )
    })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [active, baseScopeKey, baseScope, refreshKey, semesterRetryKey])

  const metricGroups = useMemo<CompareMetricGroup[]>(() => {
    const ctx: CompareMetricContext = {
      calcMode,
      currDays: periodPair.currDays,
      prevDays: periodPair.prevDays,
      summaryData,
      moduleTotals: {
        curr: sumTrendTotals(currTrend, currActTrend),
        prev: sumTrendTotals(prevTrend, prevActTrend),
      },
      currActSummary,
      prevActSummary,
      currRetention,
      prevRetention,
      prevActTrendLength: prevActTrend.length,
    }
    return [...scaleAndActivityGroups(ctx), ...moduleAndParentGroups(ctx)]
  }, [
    summaryData,
    currTrend,
    prevTrend,
    currActTrend,
    prevActTrend,
    currActSummary,
    prevActSummary,
    currRetention,
    prevRetention,
    calcMode,
    periodPair,
  ])

  const kpiItems = useMemo(() => pickKpiItems(metricGroups), [metricGroups])
  const semesterCards = useMemo(
    () => buildSemesterCards(tysgSem, gcjlSem, jncStyle),
    [tysgSem, gcjlSem, jncStyle],
  )

  return (
    <div aria-busy={loading} className={loading && summaryData ? 'ui-refetching' : undefined}>
      <CompareControlBar
        baselineMode={baselineMode}
        onBaselineModeChange={setBaselineMode}
        calcMode={calcMode}
        onCalcModeChange={setCalcMode}
        customCompareRange={customCompareRange}
        onCustomCompareRangeChange={setCustomCompareRange}
        periodPair={periodPair}
        exporting={exportingCompare}
        onExportExcel={handleExportCompare}
        loading={loading}
      />

      {baselineMode === 'custom' && !customCompareRange && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 14 }}
          message="请选择自定义对比基线的起止日期，未选择前暂按环比上期对比"
        />
      )}

      {error && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          message={`部分对比汇总数据加载异常：${error}`}
          action={
            <Button size="small" onClick={() => setCompareRetryKey((k) => k + 1)}>
              重试
            </Button>
          }
        />
      )}

      <CompareKpiRow
        items={kpiItems}
        semesterCards={semesterCards}
        semesterError={semesterError}
        onRetrySemester={() => setSemesterRetryKey((k) => k + 1)}
      />

      <CompareTrendChart
        currTrend={currTrend}
        prevTrend={prevTrend}
        currActivityTrend={currActTrend}
        prevActivityTrend={prevActTrend}
        periodPair={periodPair}
        timeUnit={timeUnit}
        loading={loading}
      />

      <CompareTable groups={metricGroups} loading={loading} />

      <CompareDimensionTabs
        queryParams={baseScope}
        periodPair={periodPair}
        currSalespersons={summaryData?.currSalespersons ?? []}
        prevSalespersons={summaryData?.prevSalespersons ?? []}
        currCities={summaryData?.currInsights?.cities ?? []}
        prevCities={summaryData?.prevInsights?.cities ?? []}
        refreshKey={refreshKey}
        onSelectOrgan={onSelectOrgan}
      />
    </div>
  )
}
