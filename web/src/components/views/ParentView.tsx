import { useEffect, useRef, useState } from 'react'
import { Alert, Button } from 'antd'
import {
  fetchParentEngagement,
  fetchParentEngagementTrend,
  fetchUserActivitySummary,
} from '../../api/statistics'
import type {
  OrganModuleStatsQuery,
  ParentEngagementTrendVO,
  ParentEngagementVO,
  UserActivitySummaryVO,
} from '../../types/statistics'
import { messageOf } from '../../utils/format'
import ParentEngagementBand from '../dashboard/ParentEngagementBand'
import '../../styles/cockpit.css'

/** 家长参与页入参 */
interface ParentViewProps {
  active?: boolean
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
}

/** 家长参与独立视图：绑定率、家长可见记录、已发布成长档案与家园分享 */
export default function ParentView({
  active = true,
  queryParams,
  refreshKey = 0,
  onRefresh,
  onLoadingChange,
  onLoaded,
}: ParentViewProps) {
  const [engagement, setEngagement] = useState<ParentEngagementVO | null>(null)
  const [trend, setTrend] = useState<ParentEngagementTrendVO[]>([])
  const [summary, setSummary] = useState<UserActivitySummaryVO | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lastKeyRef = useRef('')

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}`
    if (lastKeyRef.current === key) return
    const controller = new AbortController()
    const reqCfg = { signal: controller.signal }
    let cancelled = false
    setLoading(true)
    setError(null)
    onLoadingChange?.(true)
    const activityScope = {
      organId: queryParams.organId,
      gardenId: queryParams.gardenId,
      salesperson: queryParams.salesperson,
      cityName: queryParams.cityName,
      organName: queryParams.organName,
      gardenName: queryParams.gardenName,
    }
    Promise.allSettled([
      fetchParentEngagement(queryParams, reqCfg),
      fetchParentEngagementTrend(queryParams, reqCfg),
      fetchUserActivitySummary({ ...activityScope, statDate: queryParams.endDate }, reqCfg),
    ])
      .then(([pRes, ptRes, sRes]) => {
        if (cancelled) return
        const failures: string[] = []
        if (pRes.status === 'fulfilled') setEngagement(pRes.value ?? null)
        else {
          setEngagement(null)
          failures.push(`家长参与度：${messageOf(pRes.reason)}`)
        }
        if (ptRes.status === 'fulfilled' && Array.isArray(ptRes.value)) setTrend(ptRes.value)
        else {
          setTrend([])
          if (ptRes.status === 'rejected') failures.push(`家长参与趋势：${messageOf(ptRes.reason)}`)
        }
        if (sRes.status === 'fulfilled') setSummary(sRes.value ?? null)
        else setSummary(null)
        setError(failures.length ? failures.join('；') : null)
        if (!failures.length) {
          lastKeyRef.current = key
          onLoaded?.()
        }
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
  }, [active, queryParams, refreshKey, onLoadingChange, onLoaded])

  return (
    <div className="cockpit-shell">
      {error && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="部分家长参与数据加载异常"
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
      <ParentEngagementBand
        engagement={engagement}
        trend={trend}
        loading={loading}
        fallbackActiveParents={summary?.activeParents ?? 0}
      />
    </div>
  )
}
