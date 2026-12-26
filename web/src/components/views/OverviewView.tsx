import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Button } from 'antd'
import { fetchCockpitInsights, fetchUserActivityTrend } from '../../api/statistics'
import type {
  CockpitInsightsVO,
  OrganFunnelVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
  TimeUnit,
  UserActivityTrendVO,
} from '../../types/statistics'
import { messageOf } from '../../utils/format'
import CommandHeroBand from '../dashboard/CommandHeroBand'
import FunnelDiagnosisCard from '../dashboard/FunnelDiagnosisCard'
import TrendWorkbenchCard from '../dashboard/TrendWorkbenchCard'
import { computeCockpitSignals } from '../dashboard/metrics'
import '../../styles/cockpit.css'

/** 运营概览页入参 */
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
}

/** 运营概览视图：聚焦全盘核心指标、趋势工作台与生命周期漏斗 */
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
}: OverviewViewProps) {
  const [insights, setInsights] = useState<CockpitInsightsVO | null>(null)
  const [activityTrend, setActivityTrend] = useState<UserActivityTrendVO[]>([])
  const [extraLoading, setExtraLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lastKeyRef = useRef('')

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}`
    if (lastKeyRef.current === key) return
    const controller = new AbortController()
    const reqCfg = { signal: controller.signal }
    let cancelled = false
    setExtraLoading(true)
    setError(null)
    const activityScope = {
      organId: queryParams.organId,
      gardenId: queryParams.gardenId,
      salesperson: queryParams.salesperson,
      cityName: queryParams.cityName,
      organName: queryParams.organName,
      gardenName: queryParams.gardenName,
    }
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
    ])
      .then(([insightsRes, actRes]) => {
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
  }, [active, queryParams, refreshKey])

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
      <CommandHeroBand signals={signals} loading={cockpitLoading} onSelectTier={onSelectHealthTier} />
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
    </div>
  )
}
