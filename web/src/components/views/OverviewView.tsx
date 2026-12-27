import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Button } from 'antd'
import {
  fetchCockpitInsights,
  fetchJncStyleUsage,
  fetchModuleSemesterCoverage,
  fetchUserActivitySummary,
  fetchUserActivityTrend,
} from '../../api/statistics'
import type { ViewMode } from '../../constants/nav'
import type {
  CockpitInsightsVO,
  JncStyleUsageSummaryVO,
  ModuleSemesterCoverageVO,
  OrganFunnelVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
  TimeUnit,
  UserActivitySummaryVO,
  UserActivityTrendVO,
} from '../../types/statistics'
import { messageOf } from '../../utils/format'
import ActiveUsersDrawer from '../dashboard/ActiveUsersDrawer'
import CommandHeroBand from '../dashboard/CommandHeroBand'
import FunnelDiagnosisCard from '../dashboard/FunnelDiagnosisCard'
import OverviewModuleSummaryBand from '../dashboard/OverviewModuleSummaryBand'
import TrendWorkbenchCard from '../dashboard/TrendWorkbenchCard'
import { computeCockpitSignals } from '../dashboard/metrics'
import '../../styles/cockpit.css'

/** 运营总览页入参 */
interface OverviewViewProps {
  active?: boolean
  trend: OrganModuleTrendVO[]
  funnel: OrganFunnelVO | null
  spList: SalespersonSummaryVO[]
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  loading: boolean
  timeUnit: TimeUnit
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  onDrillFunnelStep?: (stepKey: string) => void
  onSelectHealthTier?: (tier: 'A' | 'B' | 'C' | 'D') => void
  onNavigateView?: (mode: Extract<ViewMode, 'content' | 'zhjx' | 'crossModule' | 'detail'>) => void
}

/** 运营总览视图：4 列极简 KPI + 四大业务模块概况 + 趋势工作台与生命周期漏斗 */
export default function OverviewView({
  active = true,
  trend,
  funnel,
  spList,
  matrix,
  matrixTotal,
  loading,
  timeUnit,
  queryParams,
  refreshKey = 0,
  onRefresh,
  onDrillFunnelStep,
  onSelectHealthTier,
  onNavigateView,
}: OverviewViewProps) {
  const [insights, setInsights] = useState<CockpitInsightsVO | null>(null)
  const [activityTrend, setActivityTrend] = useState<UserActivityTrendVO[]>([])
  const [activitySummary, setActivitySummary] = useState<UserActivitySummaryVO | null>(null)
  const [tysgCoverage, setTysgCoverage] = useState<ModuleSemesterCoverageVO | null>(null)
  const [gcjlCoverage, setGcjlCoverage] = useState<ModuleSemesterCoverageVO | null>(null)
  const [styleUsage, setStyleUsage] = useState<JncStyleUsageSummaryVO | null>(null)
  const [activeDrawerOpen, setActiveDrawerOpen] = useState(false)
  const [extraLoading, setExtraLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lastKeyRef = useRef('')

  const activityScope = useMemo(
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

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}`
    if (lastKeyRef.current === key) return
    const controller = new AbortController()
    const reqCfg = { signal: controller.signal }
    let cancelled = false
    setExtraLoading(true)
    setError(null)
    Promise.allSettled([
      fetchCockpitInsights({ ...queryParams, includeScatter: false }, reqCfg),
      fetchUserActivityTrend(
        {
          ...activityScope,
          startDate: queryParams.startDate,
          endDate: queryParams.endDate,
          timeUnit: queryParams.timeUnit,
        },
        reqCfg,
      ),
      fetchUserActivitySummary({ ...activityScope, statDate: queryParams.endDate }, reqCfg),
      fetchModuleSemesterCoverage('TYSG', activityScope, reqCfg),
      fetchModuleSemesterCoverage('GCJL', activityScope, reqCfg),
      fetchJncStyleUsage({ ...activityScope, studentPageCountGt: 6 }, reqCfg),
    ])
      .then(([insightsRes, actRes, actSumRes, tysgRes, gcjlRes, jncRes]) => {
        if (cancelled) return
        const failures: string[] = []
        if (insightsRes.status === 'fulfilled') {
          setInsights(insightsRes.value ?? null)
        } else {
          setInsights(null)
          failures.push(`全量聚合统计：${messageOf(insightsRes.reason)}`)
        }
        if (actRes.status === 'fulfilled' && Array.isArray(actRes.value)) {
          setActivityTrend(actRes.value)
        } else {
          setActivityTrend([])
          if (actRes.status === 'rejected') failures.push(`用户活跃趋势：${messageOf(actRes.reason)}`)
        }
        setActivitySummary(actSumRes.status === 'fulfilled' ? (actSumRes.value ?? null) : null)
        setTysgCoverage(tysgRes.status === 'fulfilled' ? (tysgRes.value ?? null) : null)
        setGcjlCoverage(gcjlRes.status === 'fulfilled' ? (gcjlRes.value ?? null) : null)
        setStyleUsage(jncRes.status === 'fulfilled' ? (jncRes.value ?? null) : null)
        setError(failures.length ? failures.join('；') : null)
        if (!failures.length) lastKeyRef.current = key
      })
      .finally(() => {
        if (!cancelled) setExtraLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setExtraLoading(false)
    }
  }, [active, activityScope, queryParams, refreshKey])

  const effectiveTotal = Math.max(matrixTotal, insights?.sampleCount ?? 0, matrix.length)
  const signals = useMemo(
    () => computeCockpitSignals(trend, funnel, spList, matrix, effectiveTotal, insights),
    [trend, funnel, spList, matrix, effectiveTotal, insights],
  )
  const cockpitLoading = loading || extraLoading

  return (
    <div className="cockpit-shell">
      {error && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="部分概览数据加载异常"
          description={error}
          action={
            onRefresh ? (
              <Button size="small" onClick={onRefresh}>
                重试
              </Button>
            ) : undefined
          }
        />
      )}
      <CommandHeroBand
        signals={signals}
        loading={cockpitLoading}
        dau={activitySummary?.dau ?? null}
        onlineUsers={activitySummary?.onlineUserCount ?? null}
        onSelectTier={onSelectHealthTier}
        onOpenGardens={onNavigateView ? () => onNavigateView('detail') : undefined}
        onOpenActiveUsers={() => setActiveDrawerOpen(true)}
      />
      <OverviewModuleSummaryBand
        trend={trend}
        tysgCoverage={tysgCoverage}
        gcjlCoverage={gcjlCoverage}
        styleUsage={styleUsage}
        sampleCount={signals.sampleCount}
        activeOrgans={signals.activeOrgans}
        onNavigateView={onNavigateView}
      />
      <div className="overview-main-grid">
        <TrendWorkbenchCard
          trend={trend}
          activityTrend={activityTrend}
          queryParams={queryParams}
          refreshKey={refreshKey}
          timeUnit={timeUnit}
          loading={cockpitLoading}
          onRefresh={onRefresh}
        />
        <FunnelDiagnosisCard funnel={funnel} loading={loading} onDrillStep={onDrillFunnelStep} />
      </div>
      <ActiveUsersDrawer
        open={activeDrawerOpen}
        onClose={() => setActiveDrawerOpen(false)}
        range="DAY"
        statDate={queryParams.endDate}
        scope={activityScope}
      />
    </div>
  )
}
