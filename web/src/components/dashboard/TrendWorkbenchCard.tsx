import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Alert, Button, Segmented, Tooltip } from 'antd'
import dayjs from 'dayjs'
import { fetchModuleTrend, fetchOrganLoginTrend, fetchUserActivityTrend } from '../../api/statistics'
import type {
  OrganLoginTrendVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  TimeUnit,
  UserActivityTrendVO,
} from '../../types/statistics'
import { asNumber, formatNumber, isAbortLikeError, messageOf } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import AnimatedNumber from '../ui/AnimatedNumber'
import { usePanelZoom } from '../ui/usePanelZoom'
import { useChartPalette } from '../../hooks/useChartPalette'
import { useEChart, type EChartOption } from './echarts'
import { buildTrendChartOption, type TrendMode } from './trend/buildTrendOption'
import { computeDailyUserActivities } from './metrics'

interface TrendWorkbenchCardProps {
  trend: OrganModuleTrendVO[]
  activityTrend?: UserActivityTrendVO[]
  queryParams?: OrganModuleStatsQuery
  refreshKey?: number
  timeUnit: TimeUnit
  loading: boolean
  authOnly?: boolean
  onRefresh?: () => void
}

const TIME_UNIT_LABEL: Record<TimeUnit, string> = {
  DAY: '按日',
  MONTH: '按月',
  YEAR: '按年',
}

const PERIOD_AVG_LABEL: Record<TimeUnit, string> = {
  DAY: '日均',
  MONTH: '月均',
  YEAR: '年均',
}

/** 趋势工作台：平铺展示全部 8 个分析视角 */
const TREND_OPTIONS: { label: string; value: TrendMode }[] = [
  { label: '模块操作', value: 'behavior' },
  { label: '日活对比', value: 'dauVsLogin' },
  { label: '周期环比', value: 'wow' },
  { label: '活跃时长', value: 'activity' },
  { label: '实时登录', value: 'liveLogin' },
  { label: '用户对比', value: 'compare' },
  { label: '产出峰值', value: 'output' },
  { label: '照片视频', value: 'media' },
]

export default function TrendWorkbenchCard({
  trend,
  activityTrend = [],
  queryParams,
  refreshKey = 0,
  timeUnit,
  loading,
  authOnly = false,
  onRefresh,
}: TrendWorkbenchCardProps) {
  const [mode, setMode] = useState<TrendMode>('behavior')
  const zoom = usePanelZoom('使用趋势与活跃分析')
  const { isDark } = useChartPalette()
  const [wowLoading, setWowLoading] = useState(false)
  const [wowError, setWowError] = useState<string | null>(null)
  const [wowRetryKey, setWowRetryKey] = useState(0)
  const [liveLoginData, setLiveLoginData] = useState<OrganLoginTrendVO[]>([])
  const [liveLoginLoading, setLiveLoginLoading] = useState(false)
  const [liveLoginError, setLiveLoginError] = useState<string | null>(null)
  const [liveLoginRetryKey, setLiveLoginRetryKey] = useState(0)
  const [wowData, setWowData] = useState<{
    currTrend: OrganModuleTrendVO[]
    prevTrend: OrganModuleTrendVO[]
    currAct: UserActivityTrendVO[]
    prevAct: UserActivityTrendVO[]
    currRange: string
    prevRange: string
  } | null>(null)

  const wowCacheRef = useRef<{
    key: string
    data: {
      currTrend: OrganModuleTrendVO[]
      prevTrend: OrganModuleTrendVO[]
      currAct: UserActivityTrendVO[]
      prevAct: UserActivityTrendVO[]
      currRange: string
      prevRange: string
    }
  } | null>(null)

  useEffect(() => {
    if (mode !== 'liveLogin') {
      setLiveLoginError(null)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setLiveLoginLoading(true)
    setLiveLoginError(null)
    void fetchOrganLoginTrend({ ...(queryParams ?? {}), timeUnit }, { signal: controller.signal }, authOnly)
      .then((rows) => {
        if (!cancelled) setLiveLoginData(Array.isArray(rows) ? rows : [])
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted || isAbortLikeError(err)) return
        setLiveLoginData([])
        setLiveLoginError(`实时登录加载失败：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setLiveLoginLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setLiveLoginLoading(false)
    }
  }, [mode, queryParams, timeUnit, refreshKey, authOnly, liveLoginRetryKey])

  useEffect(() => {
    if (mode !== 'wow') {
      setWowError(null)
      return
    }
    const cacheKey = `${JSON.stringify(queryParams ?? {})}|${timeUnit}|${refreshKey}`
    if (wowCacheRef.current?.key === cacheKey) {
      setWowData(wowCacheRef.current.data)
      setWowError(null)
      setWowLoading(false)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setWowLoading(true)
    setWowError(null)
    const fallbackEnd = dayjs().subtract(1, 'day')
    const parsedEnd = queryParams?.endDate ? dayjs(queryParams.endDate) : fallbackEnd
    const end = parsedEnd.isValid() ? parsedEnd : fallbackEnd
    const parsedStart = queryParams?.startDate ? dayjs(queryParams.startDate) : end.subtract(6, 'day')
    let start = parsedStart.isValid() ? parsedStart : end.subtract(6, 'day')
    let normalizedEnd = end
    if (start.isAfter(normalizedEnd)) {
      const tmp = start
      start = normalizedEnd
      normalizedEnd = tmp
    }
    const spanDays = Math.max(1, normalizedEnd.diff(start, 'day') + 1)
    const prevEnd = start.subtract(1, 'day')
    const prevStart = prevEnd.subtract(spanDays - 1, 'day')
    const baseScope = {
      salesperson: queryParams?.salesperson,
      cityName: queryParams?.cityName,
      organName: queryParams?.organName,
      gardenName: queryParams?.gardenName,
      organId: queryParams?.organId,
      gardenId: queryParams?.gardenId,
      timeUnit,
    }
    const currParams = {
      ...baseScope,
      startDate: start.format('YYYY-MM-DD'),
      endDate: normalizedEnd.format('YYYY-MM-DD'),
    }
    const prevParams = {
      ...baseScope,
      startDate: prevStart.format('YYYY-MM-DD'),
      endDate: prevEnd.format('YYYY-MM-DD'),
    }
    const reqCfg = { signal: controller.signal }
    void Promise.allSettled([
      fetchModuleTrend(currParams, reqCfg, authOnly),
      fetchModuleTrend(prevParams, reqCfg, authOnly),
      fetchUserActivityTrend(currParams, reqCfg, authOnly),
      fetchUserActivityTrend(prevParams, reqCfg, authOnly),
    ])
      .then(([ct, pt, ca, pa]) => {
        if (cancelled) return
        const payload = {
          currTrend: ct.status === 'fulfilled' && Array.isArray(ct.value) ? ct.value : [],
          prevTrend: pt.status === 'fulfilled' && Array.isArray(pt.value) ? pt.value : [],
          currAct: ca.status === 'fulfilled' && Array.isArray(ca.value) ? ca.value : [],
          prevAct: pa.status === 'fulfilled' && Array.isArray(pa.value) ? pa.value : [],
          currRange: `${currParams.startDate} ~ ${currParams.endDate}`,
          prevRange: `${prevParams.startDate} ~ ${prevParams.endDate}`,
        }
        if (
          ct.status === 'fulfilled' &&
          pt.status === 'fulfilled' &&
          ca.status === 'fulfilled' &&
          pa.status === 'fulfilled'
        ) {
          wowCacheRef.current = { key: cacheKey, data: payload }
          setWowError(null)
          setWowData(payload)
        } else {
          const reasons = [ct, pt, ca, pa]
            .filter((res): res is PromiseRejectedResult => res.status === 'rejected')
            .map((res) => messageOf(res.reason))
            .filter(Boolean)
          setWowError(
            `周期环比对比数据加载失败${reasons.length ? `：${Array.from(new Set(reasons)).join('；')}` : '，请稍后重试'}`,
          )
          setWowData(null)
        }
      })
      .finally(() => {
        if (!cancelled) setWowLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setWowLoading(false)
    }
  }, [mode, queryParams, timeUnit, refreshKey, authOnly, wowRetryKey])

  const sorted = useMemo(() => [...trend].sort((a, b) => a.statPeriod.localeCompare(b.statPeriod)), [trend])

  const userActivities = useMemo(() => computeDailyUserActivities(sorted), [sorted])

  const realDurationSummary = useMemo(() => {
    const map = new Map(activityTrend.map((item) => [item.statPeriod, item]))
    const valid = activityTrend.filter((item) => asNumber(item.avgDurationMinutes) > 0)
    const avgMinutes =
      valid.length > 0
        ? Number(
            (valid.reduce((s, item) => s + asNumber(item.avgDurationMinutes), 0) / valid.length).toFixed(1),
          )
        : 0
    return { map, avgMinutes }
  }, [activityTrend])

  const summary = useMemo(() => {
    const periods = sorted.length
    if (!periods) {
      return { totalOut: 0, avgOut: 0, totalLogin: 0, totalAi: 0, latestPeriod: '-' }
    }
    let totalOut = 0
    let totalLogin = 0
    let totalAi = 0
    for (const item of sorted) {
      totalOut +=
        asNumber(item.zhjxCount) +
        asNumber(item.tysgRecordCount) +
        asNumber(item.jncPageCount) +
        asNumber(item.gcjlCount)
      totalLogin += asNumber(item.loginCount)
      totalAi += asNumber(item.aiUseCount)
    }
    return {
      totalOut,
      avgOut: totalOut / periods,
      totalLogin,
      totalAi,
      latestPeriod: sorted[periods - 1].statPeriod,
    }
  }, [sorted])

  /** 家长活跃（网关日活口径）：按统计周期索引，供「实时登录」「活跃时长」叠加家长曲线 */
  const parentActiveByPeriod = useMemo(
    () => new Map(activityTrend.map((item) => [String(item.statPeriod), asNumber(item.activeParents)])),
    [activityTrend],
  )

  const allMergedPeriods = useMemo(
    () =>
      Array.from(
        new Set([...sorted.map((t) => t.statPeriod), ...activityTrend.map((a) => a.statPeriod)]),
      ).sort((a, b) => a.localeCompare(b)),
    [sorted, activityTrend],
  )

  const option = useMemo<EChartOption | null>(
    () =>
      buildTrendChartOption({
        mode,
        sorted,
        userActivities,
        activityTrend,
        parentActiveByPeriod,
        wowData,
        liveLoginData,
        allMergedPeriods,
        timeUnit,
        realDurationSummary,
        dark: isDark,
      }),
    [
      mode,
      sorted,
      userActivities,
      activityTrend,
      parentActiveByPeriod,
      wowData,
      liveLoginData,
      allMergedPeriods,
      timeUnit,
      realDurationSummary,
      isDark,
    ],
  )

  const activeZoomLength =
    mode === 'dauVsLogin' || mode === 'compare' ? allMergedPeriods.length : sorted.length
  const zoomKey = `${mode}-${timeUnit}-${queryParams?.startDate ?? ''}-${queryParams?.endDate ?? ''}-${activeZoomLength}`
  const chartRef = useEChart(option, undefined, { preserveZoom: true, zoomKey })
  // 弹窗里是第二份实例：静默渲染避免与 Modal 缩放叠出双重晃动
  const chartRefZoom = useEChart(zoom.zoomed ? option : null, undefined, {
    preserveZoom: true,
    zoomKey,
    disableAnimation: true,
  })

  const isFetching = loading || (mode === 'wow' && wowLoading) || (mode === 'liveLogin' && liveLoginLoading)

  return zoom.wrap((expanded) => (
    <div
      className={`cockpit-panel lux-card${expanded ? '' : ' panel-stagger-in'}`}
      style={{ '--stagger-i': 1 } as CSSProperties}
      aria-busy={isFetching}
    >
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">使用趋势与活跃分析</div>
          <div
            className="cockpit-panel__subtitle"
            title={
              mode === 'wow' && wowData
                ? `按日汇总对比 · 本期（${wowData.currRange}）vs 上期（${wowData.prevRange}）`
                : undefined
            }
          >
            {mode === 'wow' && wowData
              ? `按日环比 · ${wowData.currRange.replace(/\d{4}-/g, '').replace(' ~ ', '~')} vs ${wowData.prevRange.replace(/\d{4}-/g, '').replace(' ~ ', '~')}`
              : mode === 'dauVsLogin' || mode === 'compare'
                ? `${TIME_UNIT_LABEL[timeUnit]}粒度 · 共 ${allMergedPeriods.length} 个统计周期（最近：${allMergedPeriods[allMergedPeriods.length - 1] ?? '-'}）`
                : mode === 'liveLogin'
                  ? `${TIME_UNIT_LABEL[timeUnit]}粒度 · 共 ${liveLoginData.length} 个统计周期（最近：${[...liveLoginData].sort((a, b) => String(a.statPeriod).localeCompare(String(b.statPeriod))).slice(-1)[0]?.statPeriod ?? '-'}）`
                  : `${TIME_UNIT_LABEL[timeUnit]}粒度 · 共 ${sorted.length} 个统计周期（最近：${summary.latestPeriod}）`}
          </div>
        </div>
        <div className="cockpit-panel__actions">{zoom.zoomButton}</div>
      </div>

      <div className="trend-mode-bar">
        <Segmented
          size="small"
          aria-label="趋势分析视角"
          value={mode}
          onChange={(val) => setMode(val as TrendMode)}
          options={TREND_OPTIONS}
        />
      </div>

      <div className="cockpit-telemetry-strip">
        <Tooltip title={`最近一期登录次数：${formatNumber(userActivities.summary.latestPv)} 次`}>
          <div className="cockpit-telemetry-pill">
            <span>最近一期登录教师</span>
            <strong className="tabular-nums">
              <AnimatedNumber value={userActivities.summary.latestUv} suffix=" 人" animateOnMount={false} />
            </strong>
          </div>
        </Tooltip>
        <div className="cockpit-telemetry-pill">
          <span>人均登录频次</span>
          <strong className="tabular-nums cockpit-telemetry-pill__val--warning">
            <AnimatedNumber
              value={userActivities.summary.latestVisitsPerUser}
              decimals={1}
              suffix=" 次/人"
              animateOnMount={false}
            />
          </strong>
        </div>
        <Tooltip title="基于前端与小程序真实交互心跳及页面停留采集的实测人均在线时长，未接入采集前的历史周期计为 0">
          <div className="cockpit-telemetry-pill">
            <span>周期实测人均时长 ⓘ</span>
            <strong className="tabular-nums cockpit-telemetry-pill__val--success">
              <AnimatedNumber
                value={realDurationSummary.avgMinutes}
                decimals={1}
                suffix=" 分钟/人"
                animateOnMount={false}
              />
            </strong>
          </div>
        </Tooltip>
        <div className="cockpit-telemetry-pill">
          <span>核心模块{PERIOD_AVG_LABEL[timeUnit]}操作</span>
          <strong className="tabular-nums">
            <AnimatedNumber value={userActivities.summary.avgDailyOps} suffix=" 次" animateOnMount={false} />
          </strong>
        </div>
      </div>

      {isFetching && !option ? (
        <SkeletonRows rows={5} />
      ) : (mode === 'wow' && wowError) || (mode === 'liveLogin' && liveLoginError) ? (
        <Alert
          type="warning"
          showIcon
          message={mode === 'wow' ? wowError : liveLoginError}
          action={
            <Button
              size="small"
              type="primary"
              onClick={() => {
                if (mode === 'wow') {
                  wowCacheRef.current = null
                  setWowRetryKey((k) => k + 1)
                } else {
                  setLiveLoginRetryKey((k) => k + 1)
                }
              }}
            >
              重试
            </Button>
          }
        />
      ) : !option ? (
        <EmptyBlock
          title="当前筛选范围暂无趋势数据"
          description="尝试放宽日期范围或清空部分筛选条件"
          compact
          action={
            <Button
              size="small"
              type="primary"
              onClick={() => (onRefresh ? onRefresh() : window.location.reload())}
            >
              刷新数据
            </Button>
          }
        />
      ) : (
        <div
          ref={expanded ? chartRefZoom : chartRef}
          className={`cockpit-zoom-fill trend-workbench-chart${isFetching ? ' ui-refetching' : ''}`}
        />
      )}
    </div>
  ))
}
