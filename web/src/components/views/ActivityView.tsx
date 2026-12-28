import { useEffect, useRef, useState } from 'react'
import { Alert, Button } from 'antd'
import {
  fetchHourlyActivity,
  fetchMinuteOnlineTrend,
  fetchModuleBehaviorHot,
  fetchPageBehaviorHot,
  fetchSdkHealthStats,
  fetchUserActivityRetention,
  fetchUserActivitySummary,
} from '../../api/statistics'
import type {
  HourlyActivityVO,
  MinuteOnlineVO,
  ModuleBehaviorHotVO,
  OrganModuleStatsQuery,
  SdkHealthVO,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
} from '../../types/statistics'
import { isAbortLikeError, messageOf } from '../../utils/format'
import UserActivityBand, { type RetentionRole } from '../dashboard/UserActivityBand'
import '../../styles/cockpit.css'

/** 用户活跃页入参 */
interface ActivityViewProps {
  active?: boolean
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
}

/** 用户活跃独立视图：DAU/MAU、留存率、模块热度、分时活跃与实时在线 */
export default function ActivityView({
  active = true,
  queryParams,
  refreshKey = 0,
  onRefresh,
  onLoadingChange,
  onLoaded,
}: ActivityViewProps) {
  const [activitySummary, setActivitySummary] = useState<UserActivitySummaryVO | null>(null)
  const [activityRetention, setActivityRetention] = useState<UserActivityRetentionVO | null>(null)
  const [moduleHot, setModuleHot] = useState<ModuleBehaviorHotVO[]>([])
  const [pageHot, setPageHot] = useState<ModuleBehaviorHotVO[]>([])
  const [hourlyActivity, setHourlyActivity] = useState<HourlyActivityVO[]>([])
  const [prevHourlyActivity, setPrevHourlyActivity] = useState<HourlyActivityVO[]>([])
  const [compareYesterday, setCompareYesterday] = useState(false)
  const [onlineMinutes, setOnlineMinutes] = useState(60)
  const [retentionDays, setRetentionDays] = useState(30)
  const [retentionRole, setRetentionRole] = useState<RetentionRole>('ALL')
  const [sdkDateOffset, setSdkDateOffset] = useState(0)
  const [minuteOnline, setMinuteOnline] = useState<MinuteOnlineVO[]>([])
  const [sdkHealth, setSdkHealth] = useState<SdkHealthVO[]>([])
  const [mainLoading, setMainLoading] = useState(false)
  const [rtLoading, setRtLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const lastMainKeyRef = useRef('')
  const lastRtKeyRef = useRef('')
  const pageLoading = mainLoading || rtLoading

  useEffect(() => {
    onLoadingChange?.(pageLoading)
  }, [pageLoading, onLoadingChange])

  useEffect(() => () => onLoadingChange?.(false), [onLoadingChange])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}`
    if (lastMainKeyRef.current === key) return
    const controller = new AbortController()
    const reqCfg = { signal: controller.signal }
    let cancelled = false
    setMainLoading(true)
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
      fetchUserActivitySummary({ ...activityScope, statDate: queryParams.endDate }, reqCfg),
      fetchModuleBehaviorHot(
        { ...activityScope, startDate: queryParams.startDate, endDate: queryParams.endDate },
        reqCfg,
      ),
      fetchPageBehaviorHot(
        { ...activityScope, startDate: queryParams.startDate, endDate: queryParams.endDate },
        reqCfg,
      ),
      fetchHourlyActivity({ ...activityScope, statDate: queryParams.endDate || undefined }, reqCfg),
    ])
      .then(([summaryRes, hotRes, pageHotRes, hourlyRes]) => {
        if (cancelled) return
        const failures: string[] = []
        if (summaryRes.status === 'fulfilled') setActivitySummary(summaryRes.value ?? null)
        else {
          setActivitySummary(null)
          failures.push(`用户活跃汇总：${messageOf(summaryRes.reason)}`)
        }
        if (hotRes.status === 'fulfilled' && Array.isArray(hotRes.value)) setModuleHot(hotRes.value)
        else {
          setModuleHot([])
          if (hotRes.status === 'rejected') failures.push(`模块热度：${messageOf(hotRes.reason)}`)
        }
        if (pageHotRes.status === 'fulfilled' && Array.isArray(pageHotRes.value)) setPageHot(pageHotRes.value)
        else {
          setPageHot([])
          if (pageHotRes.status === 'rejected') failures.push(`热门页面：${messageOf(pageHotRes.reason)}`)
        }
        if (hourlyRes.status === 'fulfilled' && Array.isArray(hourlyRes.value))
          setHourlyActivity(hourlyRes.value)
        else {
          setHourlyActivity([])
          if (hourlyRes.status === 'rejected') failures.push(`分时活跃：${messageOf(hourlyRes.reason)}`)
        }
        setError(failures.length ? failures.join('；') : null)
        if (!failures.length) {
          lastMainKeyRef.current = key
          onLoaded?.()
        }
      })
      .finally(() => {
        if (!cancelled) setMainLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setMainLoading(false)
    }
  }, [active, queryParams, refreshKey, onLoaded])

  useEffect(() => {
    if (!active) return
    const prevStatDate = (() => {
      const base = queryParams.endDate ? new Date(`${queryParams.endDate}T00:00:00`) : new Date()
      if (Number.isNaN(base.getTime())) return undefined
      base.setDate(base.getDate() - 1)
      return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`
    })()
    const sdkTargetDate = (() => {
      if (sdkDateOffset === 0) return queryParams.endDate || undefined
      const base = queryParams.endDate ? new Date(`${queryParams.endDate}T00:00:00`) : new Date()
      if (Number.isNaN(base.getTime())) return queryParams.endDate || undefined
      base.setDate(base.getDate() + sdkDateOffset)
      return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`
    })()
    const rtKey = JSON.stringify({
      organId: queryParams.organId,
      gardenId: queryParams.gardenId,
      salesperson: queryParams.salesperson,
      cityName: queryParams.cityName,
      organName: queryParams.organName,
      gardenName: queryParams.gardenName,
      endDate: queryParams.endDate,
      retentionDays,
      retentionRole,
      sdkDateOffset,
      compareYesterday,
      refreshKey,
    })
    if (lastRtKeyRef.current === rtKey) return
    const controller = new AbortController()
    const reqCfg = { signal: controller.signal }
    let cancelled = false
    setRtLoading(true)
    Promise.allSettled([
      fetchSdkHealthStats(sdkTargetDate, reqCfg),
      fetchUserActivityRetention(
        {
          organId: queryParams.organId,
          gardenId: queryParams.gardenId,
          salesperson: queryParams.salesperson,
          cityName: queryParams.cityName,
          organName: queryParams.organName,
          gardenName: queryParams.gardenName,
          baseDate: (() => {
            const base = queryParams.endDate ? new Date(`${queryParams.endDate}T00:00:00`) : new Date()
            if (Number.isNaN(base.getTime())) return undefined
            base.setDate(base.getDate() - retentionDays)
            return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`
          })(),
          roleType: retentionRole === 'ALL' ? undefined : retentionRole,
        },
        reqCfg,
      ),
      compareYesterday
        ? fetchHourlyActivity(
            {
              organId: queryParams.organId,
              gardenId: queryParams.gardenId,
              salesperson: queryParams.salesperson,
              cityName: queryParams.cityName,
              organName: queryParams.organName,
              gardenName: queryParams.gardenName,
              statDate: prevStatDate,
            },
            reqCfg,
          )
        : Promise.resolve([]),
    ])
      .then(([sdkRes, retRes, prevHourlyRes]) => {
        if (cancelled) return
        if (sdkRes.status === 'fulfilled' && Array.isArray(sdkRes.value)) setSdkHealth(sdkRes.value)
        else setSdkHealth([])
        if (retRes.status === 'fulfilled' && retRes.value) setActivityRetention(retRes.value)
        if (prevHourlyRes.status === 'fulfilled' && Array.isArray(prevHourlyRes.value)) {
          setPrevHourlyActivity(prevHourlyRes.value)
        } else {
          setPrevHourlyActivity([])
        }
        lastRtKeyRef.current = rtKey
      })
      .finally(() => {
        if (!cancelled) setRtLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setRtLoading(false)
    }
  }, [
    active,
    queryParams.organId,
    queryParams.gardenId,
    queryParams.salesperson,
    queryParams.cityName,
    queryParams.organName,
    queryParams.gardenName,
    queryParams.endDate,
    retentionDays,
    retentionRole,
    sdkDateOffset,
    compareYesterday,
    refreshKey,
  ])

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    let cancelled = false
    fetchMinuteOnlineTrend(
      { gardenId: queryParams.gardenId, minutes: onlineMinutes },
      { signal: controller.signal },
    )
      .then((res) => {
        if (!cancelled && Array.isArray(res)) setMinuteOnline(res)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted || isAbortLikeError(err)) return
        setMinuteOnline([])
        setError((prev) => prev || `实时在线趋势加载失败：${messageOf(err)}`)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [active, queryParams.gardenId, onlineMinutes, refreshKey])

  return (
    <div className="cockpit-shell">
      {error && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="部分活跃数据加载异常"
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
      <UserActivityBand
        summary={activitySummary}
        retention={activityRetention}
        moduleHot={moduleHot}
        pageHot={pageHot}
        hourlyActivity={hourlyActivity}
        prevHourlyActivity={prevHourlyActivity}
        compareYesterday={compareYesterday}
        onCompareYesterdayChange={setCompareYesterday}
        minuteOnline={minuteOnline}
        onlineMinutes={onlineMinutes}
        onOnlineMinutesChange={setOnlineMinutes}
        gardenId={queryParams.gardenId}
        gardenName={queryParams.gardenName}
        retentionDays={retentionDays}
        onRetentionDaysChange={setRetentionDays}
        retentionRole={retentionRole}
        onRetentionRoleChange={setRetentionRole}
        sdkDateOffset={sdkDateOffset}
        onSdkDateOffsetChange={setSdkDateOffset}
        sdkHealth={sdkHealth}
        statDateLabel={queryParams.endDate || '今日'}
        statDate={queryParams.endDate}
        activityScope={{
          organId: queryParams.organId,
          gardenId: queryParams.gardenId,
          salesperson: queryParams.salesperson,
          cityName: queryParams.cityName,
          organName: queryParams.organName,
          gardenName: queryParams.gardenName,
        }}
        loading={mainLoading || rtLoading}
      />
    </div>
  )
}
