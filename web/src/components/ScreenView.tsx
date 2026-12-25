import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Button, ConfigProvider, Segmented, Select, message, theme as antdTheme } from 'antd'
import { CameraOutlined, FilterOutlined, ShareAltOutlined } from '@ant-design/icons'
import { fetchCockpitInsights, fetchUserActivitySummary } from '../api/statistics'
import { useMediaQuery, useIsSmallScreen } from '../hooks/useMediaQuery'
import { MODULES, MODULE_KEYS } from '../constants/modules'
import { SCREEN, hexToRgba } from '../constants/theme'
import type {
  CockpitInsightsVO,
  OrganFunnelVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
  TimeUnit,
  UserActivitySummaryVO,
} from '../types/statistics'
import { asNumber, copyText, displayText, formatNumber } from '../utils/format'
import type { EChartOption } from './dashboard/echarts'
import { Clock, ScreenChart, ScreenPanel } from './screen/ScreenPrimitives'
import {
  buildScreenCityOption,
  buildScreenModulePieOption,
  buildScreenTrendOption,
} from './screen/screenChartOptions'
import ScreenFilterDrawer from './screen/ScreenFilterDrawer'
import { exportScreenSnapshot } from './screen/screenExport'
import '../styles/screen.css'
import { computeCityAggregates, computeCockpitSignals, computeHalfPeriodDelta } from './dashboard/metrics'

interface ScreenViewProps {
  trend: OrganModuleTrendVO[]
  funnel: OrganFunnelVO | null
  spList: SalespersonSummaryVO[]
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  timeUnit: TimeUnit
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  loading?: boolean
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
  salesperson?: string
  salespersonOptions?: { label: string; value: string }[]
  cityInput?: string
  organInput?: string
  gardenInput?: string
  healthTier?: 'A' | 'B' | 'C' | 'D'
  dateRange?: [string, string] | null
  onSalespersonChange?: (value: string | undefined) => void
  onCityChange?: (value: string, commit: boolean) => void
  onOrganChange?: (value: string, commit: boolean) => void
  onGardenChange?: (value: string, commit: boolean) => void
  onHealthTierChange?: (tier: 'A' | 'B' | 'C' | 'D' | undefined) => void
  onDateRangeChange?: (range: [string, string] | null) => void
  onTimeUnitChange?: (unit: TimeUnit) => void
  onResetFilters?: () => void
  onAutoRefresh?: () => void
}

const UNIT_LABEL: Record<TimeUnit, string> = {
  DAY: '趋势粒度：按日',
  MONTH: '趋势粒度：按月',
  YEAR: '趋势粒度：按年',
}
const MAX_CANVAS_WIDTH = 2160
const MIN_SCALE = 0.68
const MAX_SCALE = 2

export default function ScreenView({
  trend,
  funnel,
  spList,
  matrix,
  matrixTotal,
  timeUnit,
  queryParams,
  refreshKey = 0,
  loading = false,
  onSelectOrgan,
  salesperson,
  salespersonOptions = [],
  cityInput = '',
  organInput = '',
  gardenInput = '',
  healthTier,
  dateRange = null,
  onSalespersonChange,
  onCityChange,
  onOrganChange,
  onGardenChange,
  onHealthTierChange,
  onDateRangeChange,
  onTimeUnitChange,
  onResetFilters,
  onAutoRefresh,
}: ScreenViewProps) {
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false)
  const [autoRefreshSec, setAutoRefreshSec] = useState<0 | 60 | 300>(0)
  const [carouselSec, setCarouselSec] = useState<0 | 15 | 30>(0)
  const [carouselPanel, setCarouselPanel] = useState<'trend' | 'pie' | 'city' | 'benchmark' | null>(null)
  const [trendView, setTrendView] = useState<'content' | 'dual'>('content')
  const [cityMetric, setCityMetric] = useState<'deliverables' | 'perOrgan' | 'activeRate' | 'health'>(
    'deliverables',
  )
  const [rightMode, setRightMode] = useState<'benchmark' | 'risk'>('benchmark')
  const [carouselPaused, setCarouselPaused] = useState(false)

  useEffect(() => {
    if (!carouselSec) {
      setCarouselPanel(null)
      return
    }
    const order: Array<'trend' | 'pie' | 'city' | 'benchmark'> = ['trend', 'pie', 'city', 'benchmark']
    let idx = 0
    setCarouselPanel(order[0])
    if (carouselPaused) return
    const timer = window.setInterval(() => {
      idx = (idx + 1) % order.length
      setCarouselPanel(order[idx])
    }, carouselSec * 1000)
    return () => window.clearInterval(timer)
  }, [carouselSec, carouselPaused])
  // 父级每次重渲染都会传入新的回调引用；用 ref 取最新值，避免轮询定时器被反复销毁重建。
  const autoRefreshRef = useRef(onAutoRefresh)
  autoRefreshRef.current = onAutoRefresh

  const [screenLoading, setScreenLoading] = useState(false)
  const screenLoadingRef = useRef(false)
  screenLoadingRef.current = screenLoading
  const parentLoadingRef = useRef(loading)
  parentLoadingRef.current = loading

  useEffect(() => {
    if (!autoRefreshSec) return
    let hiddenDuringWait = false
    const triggerIfReady = () => {
      if (document.visibilityState !== 'visible') {
        hiddenDuringWait = true
        return
      }
      if (parentLoadingRef.current || screenLoadingRef.current) return
      autoRefreshRef.current?.()
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && hiddenDuringWait) {
        hiddenDuringWait = false
        if (!parentLoadingRef.current && !screenLoadingRef.current) autoRefreshRef.current?.()
      }
    }
    const timer = window.setInterval(triggerIfReady, autoRefreshSec * 1000)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [autoRefreshSec, refreshKey])
  const rootRef = useRef<HTMLDivElement | null>(null)
  const topRef = useRef(68)
  const rafRef = useRef(0)
  const metricsRef = useRef({ scale: 1, canvasWidth: 1600, stageWidth: 1600, stageHeight: 1080, top: 68 })
  const [viewportTop, setViewportTop] = useState(68)
  const [insights, setInsights] = useState<CockpitInsightsVO | null>(null)
  const [activitySummary, setActivitySummary] = useState<UserActivitySummaryVO | null>(null)
  const [screenError, setScreenError] = useState(false)
  const isSmallScreen = useIsSmallScreen()
  const isMobileScreen = useMediaQuery('(max-width: 1279px), (max-height: 719px)')

  const applyMetrics = useCallback(() => {
    const root = rootRef.current
    if (!root) return
    const bar = document.querySelector('.app-topbar') as HTMLElement | null
    const topH = bar ? Math.round(bar.getBoundingClientRect().height) : topRef.current
    if (topH !== topRef.current) {
      topRef.current = topH
      setViewportTop(topH)
    }
    root.style.setProperty('--screen-top', `${topH}px`)
    if (isMobileScreen) return
    const widthScale = window.innerWidth / 1600
    const heightScale = Math.max(1, window.innerHeight - topH - 8) / 1080
    const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, widthScale, heightScale))
    const canvasWidth = Math.min(MAX_CANVAS_WIDTH, Math.max(1600, Math.round(window.innerWidth / scale)))
    const stageWidth = Math.min(Math.round(canvasWidth * scale), window.innerWidth)
    const stageHeight = Math.round(1080 * scale)
    metricsRef.current = { scale, canvasWidth, stageWidth, stageHeight, top: topH }
    root.style.setProperty('--screen-scale', String(scale))
    root.style.setProperty('--screen-stage-width', `${stageWidth}px`)
    root.style.setProperty('--screen-stage-height', `${stageHeight}px`)
    root.style.setProperty('--screen-canvas-width', `${canvasWidth}px`)
  }, [isMobileScreen])

  useEffect(() => {
    const bar = document.querySelector('.app-topbar') as HTMLElement | null
    const schedule = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0
        applyMetrics()
      })
    }
    applyMetrics()
    let observer: ResizeObserver | null = null
    if (bar && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(schedule)
      observer.observe(bar)
    }
    window.addEventListener('resize', schedule)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', schedule)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [applyMetrics])

  // 桌面端大屏是整屏 fixed 布局，锁掉页面滚动；手机端改为流式纵向滚动，不锁滚动
  useEffect(() => {
    if (isMobileScreen) return
    const prevBody = document.body.style.overflow
    const prevHtml = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevBody
      document.documentElement.style.overflow = prevHtml
    }
  }, [isMobileScreen])

  // 全盘3000+园所走后端全量SQL聚合，彻底取代局部矩阵样本估算；同时拉取用户日活汇总
  useEffect(() => {
    const controller = new AbortController()
    const reqCfg = { signal: controller.signal }
    let cancelled = false
    setScreenLoading(true)
    setScreenError(false)
    Promise.allSettled([
      fetchCockpitInsights({ ...queryParams, includeScatter: false }, reqCfg),
      fetchUserActivitySummary(
        {
          organId: queryParams.organId,
          gardenId: queryParams.gardenId,
          salesperson: queryParams.salesperson,
          cityName: queryParams.cityName,
          organName: queryParams.organName,
          gardenName: queryParams.gardenName,
          statDate: queryParams.endDate,
        },
        reqCfg,
      ),
    ])
      .then(([insightsRes, activityRes]) => {
        if (cancelled) return
        if (insightsRes.status === 'fulfilled') {
          setInsights(insightsRes.value ?? null)
        } else if (!controller.signal.aborted) {
          setScreenError(true)
        }
        if (activityRes.status === 'fulfilled') {
          setActivitySummary(activityRes.value ?? null)
        } else if (!controller.signal.aborted) {
          setScreenError(true)
        }
      })
      .finally(() => {
        if (!cancelled) setScreenLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [queryParams, refreshKey])

  const effectiveTotal = Math.max(matrixTotal, insights?.sampleCount ?? 0, matrix.length)

  const signals = useMemo(
    () => computeCockpitSignals(trend, funnel, spList, matrix, effectiveTotal, insights),
    [trend, funnel, spList, matrix, effectiveTotal, insights],
  )
  const allCities = useMemo(
    () =>
      insights?.cities?.length
        ? insights.cities
        : !insights && matrix.length
          ? computeCityAggregates(matrix)
          : [],
    [insights, matrix],
  )
  const totalCityCount = allCities.length

  const filterSummary = useMemo(() => {
    const parts: string[] = []
    if (queryParams.salesperson) parts.push(`负责人 ${displayText(queryParams.salesperson)}`)
    if (queryParams.cityName) parts.push(`城市 ${displayText(queryParams.cityName)}`)
    if (queryParams.organName) parts.push(`机构 ${displayText(queryParams.organName)}`)
    if (queryParams.gardenName) parts.push(`园所 ${displayText(queryParams.gardenName)}`)
    if (healthTier) parts.push(`健康等级 ${healthTier}级`)
    if (queryParams.startDate && queryParams.endDate) {
      parts.push(`${queryParams.startDate} 至 ${queryParams.endDate}`)
    }
    parts.push(UNIT_LABEL[queryParams.timeUnit ?? 'DAY'])
    return parts.join(' · ')
  }, [queryParams, healthTier])

  const sortedTrend = useMemo(
    () => [...trend].sort((a, b) => a.statPeriod.localeCompare(b.statPeriod)),
    [trend],
  )
  const contentTotal = signals.totalTysgRecord + signals.totalJnc + signals.totalGcjl
  const perOrganContent = signals.activeOrgans > 0 ? (contentTotal / signals.activeOrgans).toFixed(1) : '0.0'
  const contentDelta = useMemo(
    () =>
      computeHalfPeriodDelta(
        sortedTrend,
        (t) => asNumber(t.tysgRecordCount) + asNumber(t.jncPageCount) + asNumber(t.gcjlCount),
      ),
    [sortedTrend],
  )
  const zhjxDelta = useMemo(
    () => computeHalfPeriodDelta(sortedTrend, (t) => asNumber(t.zhjxCount)),
    [sortedTrend],
  )
  const l2Authorized = asNumber(funnel?.l2AuthorizedOrgans)
  const openRate = signals.totalOrgans > 0 ? ((l2Authorized / signals.totalOrgans) * 100).toFixed(1) : '0.0'
  const activeRate =
    signals.totalOrgans > 0 ? ((signals.activeOrgans / signals.totalOrgans) * 100).toFixed(1) : '0.0'
  const benchmarkTotal = asNumber(signals.tierA)

  const kpis = [
    {
      label: '有效建档机构',
      value: formatNumber(signals.totalOrgans),
      unit: '家',
      sub: `已开通应用 ${formatNumber(l2Authorized)} 家（${openRate}%）`,
      color: SCREEN.brand,
    },
    {
      label: '核心业务活跃机构',
      value: formatNumber(signals.activeOrgans),
      unit: '家',
      sub: `占建档 ${activeRate}% · 覆盖 ${totalCityCount} 城`,
      color: SCREEN.cyan,
    },
    {
      label: '深度保教总产出',
      value: formatNumber(contentTotal),
      unit: '条',
      hint: '仅统计童影拾光动态 + 成长档案页 + 观察记录篇（已剥离智慧教学高频访问）',
      sub: `园均 ${perOrganContent} 条 · ${contentDelta.text}`,
      color: SCREEN.green,
    },
    {
      label: '智慧教学访问量',
      value: formatNumber(signals.totalZhjx),
      unit: '次',
      hint: '独立流量访问口径；含智能辅教调用统计',
      sub: `辅教调用 ${formatNumber(signals.totalAiUse)} 次 · ${zhjxDelta.text}`,
      color: SCREEN.brand,
    },
    {
      label: '标杆园所',
      value: formatNumber(benchmarkTotal),
      unit: '家',
      hint: '健康分层 A 级的园所数量，代表常态化教研应用成效突出的优秀样板',
      sub: `健康 A 级样板 · 可直接查看右侧标杆榜`,
      color: SCREEN.green,
    },
    {
      label: '当前在线',
      value: formatNumber(activitySummary?.onlineUserCount ?? 0),
      unit: '人',
      hint: '当前实时在线人数与当日去重活跃用户数，为客观状态量',
      sub: `当日活跃 ${formatNumber(activitySummary?.dau ?? 0)} 人 · 活跃教师 ${formatNumber(activitySummary?.activeTeachers ?? 0)} 人`,
      color: SCREEN.cyan,
    },
  ]

  const trendOption = useMemo<EChartOption | null>(
    () => buildScreenTrendOption(sortedTrend, trendView),
    [sortedTrend, trendView],
  )

  const modulePieOption = useMemo<EChartOption | null>(() => buildScreenModulePieOption(signals), [signals])

  const rankedCities = useMemo(() => {
    const source = allCities
    if (!source.length) return []
    const scoreOf = (c: (typeof source)[number]) => {
      if (cityMetric === 'perOrgan') return c.total > 0 ? c.totalDeliverables / c.total : 0
      if (cityMetric === 'activeRate') return c.total > 0 ? (c.activeCount / c.total) * 100 : 0
      if (cityMetric === 'health') return asNumber(c.avgHealth)
      return c.totalDeliverables
    }
    return [...source].sort((a, b) => scoreOf(b) - scoreOf(a)).slice(0, 8)
  }, [allCities, cityMetric])

  const cityOption = useMemo<EChartOption | null>(
    () => buildScreenCityOption(rankedCities, cityMetric),
    [rankedCities, cityMetric],
  )

  const rootStyle = {
    top: viewportTop,
    '--screen-scale': metricsRef.current.scale,
    '--screen-stage-width': `${metricsRef.current.stageWidth}px`,
    '--screen-stage-height': `${metricsRef.current.stageHeight}px`,
    '--screen-canvas-width': `${metricsRef.current.canvasWidth}px`,
    '--screen-top': `${viewportTop}px`,
  } as CSSProperties

  const kpiCards = kpis.map((item) => (
    <div
      key={item.label}
      className="screen-kpi"
      style={{ '--kpi-color': item.color } as CSSProperties}
      title={'hint' in item ? String(item.hint) : undefined}
    >
      <div className="screen-kpi__label">{item.label}</div>
      <div className="screen-kpi__value tabular-nums">
        {item.value}
        <span>{item.unit}</span>
      </div>
      <div className="screen-kpi__sub tabular-nums">{item.sub}</div>
      <div className="screen-kpi__bar">
        <i />
      </div>
    </div>
  ))

  const benchmarkRows = useMemo(() => {
    if (insights?.benchmarkOrgans?.length) {
      return [...insights.benchmarkOrgans]
        .sort(
          (a, b) =>
            asNumber(b.healthScore) - asNumber(a.healthScore) ||
            asNumber(b.zhjxCount) +
              asNumber(b.tysgRecordCount) +
              asNumber(b.jncPageCount) +
              asNumber(b.gcjlCount) -
              (asNumber(a.zhjxCount) +
                asNumber(a.tysgRecordCount) +
                asNumber(a.jncPageCount) +
                asNumber(a.gcjlCount)),
        )
        .slice(0, 8)
    }
    return []
  }, [insights])

  const riskRows = useMemo(
    () =>
      [...(insights?.riskOrgans ?? [])]
        .sort((a, b) => asNumber(a.healthScore) - asNumber(b.healthScore))
        .slice(0, 8),
    [insights],
  )

  const cityOrganRows = useMemo(() => {
    if (!queryParams.cityName) return []
    return [...matrix]
      .filter((r) => r.cityName === queryParams.cityName)
      .sort((a, b) => asNumber(a.healthScore) - asNumber(b.healthScore))
      .slice(0, 8)
  }, [matrix, queryParams.cityName])

  const rightRows =
    queryParams.cityName && cityOrganRows.length
      ? cityOrganRows
      : rightMode === 'risk'
        ? riskRows
        : benchmarkRows
  const rightTitle =
    queryParams.cityName && cityOrganRows.length
      ? `${queryParams.cityName} · 园所健康排行`
      : rightMode === 'risk'
        ? '高危预警动态'
        : '标杆园所风采'
  const rightMeta =
    queryParams.cityName && cityOrganRows.length
      ? '城市下钻联动 · 按健康分升序'
      : rightMode === 'risk'
        ? 'C/D 级 · 按健康分升序'
        : '健康 A 级样板 · 按健康分与产出排序'

  const benchmarkList = (
    <div className="screen-rank-list">
      {rightRows.length ? (
        rightRows.map((row, idx) => {
          const organProd =
            asNumber(row.zhjxCount) +
            asNumber(row.tysgRecordCount) +
            asNumber(row.jncPageCount) +
            asNumber(row.gcjlCount)
          return (
            <button
              type="button"
              key={`${row.organId}-${row.gardenId ?? 0}`}
              className="screen-rank-item"
              onClick={() => onSelectOrgan(row)}
            >
              <span className="screen-rank-item__idx tabular-nums">{String(idx + 1).padStart(2, '0')}</span>
              <span
                className="screen-rank-item__name"
                title={`${row.gardenName || row.organName}（${row.cityName || '未标注城市'}）`}
              >
                {row.gardenName || row.organName}
                {row.cityName ? ` · ${row.cityName}` : ''}
              </span>
              <span
                className="screen-rank-item__tag"
                style={{
                  color: rightMode === 'risk' && !queryParams.cityName ? SCREEN.red : SCREEN.green,
                  borderColor: hexToRgba(
                    rightMode === 'risk' && !queryParams.cityName ? SCREEN.red : SCREEN.green,
                    0.35,
                  ),
                  background: hexToRgba(
                    rightMode === 'risk' && !queryParams.cityName ? SCREEN.red : SCREEN.green,
                    0.12,
                  ),
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <i
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: '50%',
                    background: rightMode === 'risk' && !queryParams.cityName ? SCREEN.red : SCREEN.green,
                    flexShrink: 0,
                  }}
                />
                {rightMode === 'risk' && !queryParams.cityName ? '预警' : '标杆'}
              </span>
              <span className="screen-rank-item__num tabular-nums">
                {Math.round(row.healthScore ?? 0)}分 · {formatNumber(organProd)} 次产出
              </span>
            </button>
          )
        })
      ) : (
        <div className="screen-empty">{rightMode === 'risk' ? '当前范围暂无高危预警' : '标杆数据积累中'}</div>
      )}
    </div>
  )

  const contentPeakPeriod = useMemo(() => {
    if (!sortedTrend.length) return '-'
    const best = [...sortedTrend].sort(
      (a, b) =>
        asNumber(b.tysgRecordCount) +
        asNumber(b.jncPageCount) +
        asNumber(b.gcjlCount) -
        (asNumber(a.tysgRecordCount) + asNumber(a.jncPageCount) + asNumber(a.gcjlCount)),
    )[0]
    if (!best) return '-'
    const total = asNumber(best.tysgRecordCount) + asNumber(best.jncPageCount) + asNumber(best.gcjlCount)
    return total > 0 ? best.statPeriod : '-'
  }, [sortedTrend])

  const trendPanel = (
    <ScreenPanel
      title={trendView === 'dual' ? '保教产出与智慧教学趋势（双轴）' : '深度保教产出趋势'}
      meta={`共 ${sortedTrend.length} 期有数据（宽表截至 T-1） · 峰值 ${trendView === 'dual' ? signals.peakPeriod : contentPeakPeriod}`}
      externalFocused={carouselPanel ? carouselPanel === 'trend' : undefined}
      onFocusedChange={(next) => {
        if (!next && carouselPanel === 'trend') {
          setCarouselSec(0)
          setCarouselPanel(null)
        }
      }}
      extra={
        <Segmented
          size="small"
          value={trendView}
          onChange={(v) => setTrendView(v as 'content' | 'dual')}
          options={[
            { label: '保教产出', value: 'content' },
            { label: '含智慧教学', value: 'dual' },
          ]}
        />
      }
    >
      <ScreenChart option={trendOption} />
    </ScreenPanel>
  )
  const piePanel = (
    <ScreenPanel
      title="深度保教成果构成"
      meta={`不含智慧教学访问（${formatNumber(signals.totalZhjx)} 次）`}
      externalFocused={carouselPanel ? carouselPanel === 'pie' : undefined}
      onFocusedChange={(next) => {
        if (!next && carouselPanel === 'pie') {
          setCarouselSec(0)
          setCarouselPanel(null)
        }
      }}
    >
      <ScreenChart option={modulePieOption} />
    </ScreenPanel>
  )
  const cityPanel = (
    <ScreenPanel
      title="服务版图"
      meta={totalCityCount > 0 ? `覆盖 ${totalCityCount} 城 · 产出 Top 8 点击下钻` : '产出 Top 8 点击下钻'}
      externalFocused={carouselPanel ? carouselPanel === 'city' : undefined}
      onFocusedChange={(next) => {
        if (!next && carouselPanel === 'city') {
          setCarouselSec(0)
          setCarouselPanel(null)
        }
      }}
      extra={
        <Segmented
          size="small"
          value={cityMetric}
          onChange={(v) => setCityMetric(v as 'deliverables' | 'perOrgan' | 'activeRate' | 'health')}
          options={[
            { label: '总量', value: 'deliverables' },
            { label: '园均', value: 'perOrgan' },
            { label: '活跃率', value: 'activeRate' },
            { label: '健康分', value: 'health' },
          ]}
        />
      }
    >
      <ScreenChart
        option={cityOption}
        onClick={(params) => {
          const rawName = typeof params.name === 'string' ? params.name.trim() : ''
          const name = rawName.replace(/^\d{2}\s+/, '')
          if (!name || name === '未标注区域' || name === '未标注城市' || name === '未标注地市') return
          onCityChange?.(name, true)
        }}
      />
    </ScreenPanel>
  )

  const handleExportScreenshot = () => {
    const stage = rootRef.current?.querySelector('.screen-stage') as HTMLElement | null
    exportScreenSnapshot(stage, filterSummary)
  }

  return (
    <ConfigProvider
      theme={{
        inherit: false,
        algorithm: antdTheme.darkAlgorithm,
        token: {
          colorPrimary: SCREEN.brand,
          colorBgContainer: hexToRgba(SCREEN.panel, 0.72),
          colorBgElevated: SCREEN.panel,
          colorBgLayout: SCREEN.canvas,
          colorBorder: SCREEN.line,
          colorBorderSecondary: SCREEN.line,
          colorText: SCREEN.text,
          colorTextSecondary: SCREEN.textMuted,
          colorTextTertiary: SCREEN.textMuted,
          colorTextPlaceholder: SCREEN.textMuted,
          borderRadius: 10,
          fontSize: 13,
        },
        components: {
          Select: {
            selectorBg: hexToRgba(SCREEN.panel, 0.72),
            optionSelectedBg: hexToRgba(SCREEN.brand, 0.24),
          },
          Segmented: {
            trackBg: hexToRgba(SCREEN.canvas, 0.8),
            itemSelectedBg: hexToRgba(SCREEN.brand, 0.24),
            itemSelectedColor: SCREEN.text,
          },
        },
      }}
    >
      <div
        ref={rootRef}
        className={`screen-root${isMobileScreen ? ' screen-root--mobile' : ''}`}
        style={isMobileScreen ? undefined : rootStyle}
      >
        <div
          className="screen-stage"
          style={
            isMobileScreen
              ? { width: '100%', height: 'auto' }
              : { width: 'var(--screen-stage-width)', height: 'var(--screen-stage-height)' }
          }
        >
          <div
            className="screen-canvas"
            style={
              isMobileScreen
                ? { width: '100%', transform: 'none' }
                : { width: 'var(--screen-canvas-width)', transform: 'scale(var(--screen-scale))' }
            }
          >
            <div className="screen-glow" aria-hidden="true" />

            {/* 品牌、刷新、全屏、视图切换都收在唯一的主顶栏里，这里只保留大屏自己的时间与筛选信息 */}
            <div className="screen-meta">
              <div className="screen-meta__left">
                <h1 className="screen-meta__view" style={{ margin: 0 }}>
                  运营大屏
                </h1>
                <span className="screen-meta__filter">
                  {filterSummary}
                  {screenLoading ? ' · 数据同步中…' : screenError ? ' · 部分指标加载异常' : ''}
                  {screenError && !screenLoading && (
                    <Button
                      size="small"
                      type="link"
                      onClick={() => onAutoRefresh?.()}
                      style={{ padding: '0 4px', height: 22 }}
                    >
                      重试
                    </Button>
                  )}
                </span>
                {queryParams.cityName && (
                  <Button
                    size="small"
                    type="link"
                    onClick={() => onCityChange?.('', true)}
                    style={{ color: SCREEN.brand, padding: '0 4px', height: 22 }}
                  >
                    退出城市下钻（{queryParams.cityName}）×
                  </Button>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                {!isSmallScreen && (
                  <>
                    <Select
                      size="small"
                      aria-label="设置自动轮播间隔"
                      value={carouselSec}
                      onChange={(v) => setCarouselSec(v)}
                      getPopupContainer={() => rootRef.current ?? document.body}
                      style={{ width: 108 }}
                      options={[
                        { label: '轮播：关闭', value: 0 },
                        { label: '轮播：15秒', value: 15 },
                        { label: '轮播：30秒', value: 30 },
                      ]}
                    />
                    {carouselSec > 0 && (
                      <Button
                        size="small"
                        ghost
                        className="screen-meta__btn"
                        onClick={() => setCarouselPaused((p) => !p)}
                      >
                        {carouselPaused ? '继续轮播' : '暂停轮播'}
                      </Button>
                    )}
                    <Select
                      size="small"
                      aria-label="设置自动轮询间隔"
                      value={autoRefreshSec}
                      onChange={(v) => setAutoRefreshSec(v)}
                      getPopupContainer={() => rootRef.current ?? document.body}
                      style={{ width: 108 }}
                      options={[
                        { label: '轮询：关闭', value: 0 },
                        { label: '轮询：1分钟', value: 60 },
                        { label: '轮询：5分钟', value: 300 },
                      ]}
                    />
                  </>
                )}
                <Button
                  size="small"
                  ghost
                  className="screen-meta__btn"
                  icon={<CameraOutlined aria-hidden="true" />}
                  onClick={handleExportScreenshot}
                >
                  导出截图
                </Button>
                <Button
                  size="small"
                  ghost
                  className="screen-meta__btn"
                  icon={<ShareAltOutlined aria-hidden="true" />}
                  onClick={() => {
                    void copyText(window.location.href)
                      .then(() => message.success('已复制大屏分享链接'))
                      .catch(() => message.warning('复制失败，请手动复制浏览器地址栏'))
                  }}
                >
                  分享
                </Button>
                <Button
                  size="small"
                  ghost
                  className="screen-meta__btn"
                  icon={<FilterOutlined aria-hidden="true" />}
                  onClick={() => setFilterDrawerOpen(true)}
                >
                  筛选条件
                </Button>
                <Clock />
              </div>
            </div>

            <section className="screen-kpis">{kpiCards}</section>

            <section className="screen-body">
              <div className="screen-col">
                {trendPanel}
                {piePanel}
              </div>
              <div className="screen-col">{cityPanel}</div>
              <div className="screen-col">
                <ScreenPanel
                  title={rightTitle}
                  meta={rightMeta}
                  className="screen-panel--rank"
                  externalFocused={carouselPanel ? carouselPanel === 'benchmark' : undefined}
                  onFocusedChange={(next) => {
                    if (!next && carouselPanel === 'benchmark') {
                      setCarouselSec(0)
                      setCarouselPanel(null)
                    }
                  }}
                  extra={
                    !queryParams.cityName ? (
                      <Segmented
                        size="small"
                        value={rightMode}
                        onChange={(v) => setRightMode(v as 'benchmark' | 'risk')}
                        options={[
                          { label: '标杆风采', value: 'benchmark' },
                          { label: '高危预警', value: 'risk' },
                        ]}
                      />
                    ) : undefined
                  }
                >
                  {benchmarkList}
                </ScreenPanel>
              </div>
            </section>

            <footer className="screen-footer">
              <span>
                <i className="screen-live-dot" /> 日汇总截至 T-1 · 活跃/DAU 为当日实时 · 园所明细查汇总表（部分直查）
              </span>
              <span>{MODULE_KEYS.map((key) => MODULES[key].label).join('　·　')}</span>
              <span>点击右侧园所可查看明细</span>
            </footer>
          </div>
        </div>

        <ScreenFilterDrawer
          open={filterDrawerOpen}
          onClose={() => setFilterDrawerOpen(false)}
          timeUnit={timeUnit}
          onTimeUnitChange={onTimeUnitChange}
          salesperson={salesperson}
          salespersonOptions={salespersonOptions}
          onSalespersonChange={onSalespersonChange}
          cityInput={cityInput}
          onCityChange={onCityChange}
          organInput={organInput}
          onOrganChange={onOrganChange}
          gardenInput={gardenInput}
          onGardenChange={onGardenChange}
          healthTier={healthTier}
          onHealthTierChange={onHealthTierChange}
          dateRange={dateRange}
          onDateRangeChange={onDateRangeChange}
          onResetFilters={onResetFilters}
        />
      </div>
    </ConfigProvider>
  )
}
