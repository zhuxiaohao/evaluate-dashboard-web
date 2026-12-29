import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ConfigProvider, theme as antdTheme } from 'antd'
import { fetchCockpitInsights, fetchUserActivitySummary } from '../../api/statistics'
import { ANTD_BORDER_RADIUS, SCREEN, hexToRgba } from '../../constants/theme'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'
import type {
  CockpitInsightsVO,
  OrganFunnelVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
  TimeUnit,
  UserActivitySummaryVO,
} from '../../types/statistics'
import { asNumber, displayText, formatNumber } from '../../utils/format'
import type { EChartOption } from '../dashboard/echarts'
import {
  buildFunnelDiagnostics,
  computeCityAggregates,
  computeCockpitSignals,
  computeHalfPeriodDelta,
} from '../dashboard/metrics'
import { ViewSkeleton } from '../ui/StateBlocks'
import ScreenFilterDrawer from './ScreenFilterDrawer'
import { exportScreenSnapshot } from './screenExport'
import {
  buildScreenCityOption,
  buildScreenModulePieOption,
  buildScreenTrendOption,
} from './screenChartOptions'
import ScreenKpiBanner, { type ScreenKpiItem } from './components/ScreenKpiBanner'
import ScreenMainGrid from './components/ScreenMainGrid'
import ScreenTopBar from './components/ScreenTopBar'
import { useScreenAutoRefresh } from './hooks/useScreenAutoRefresh'
import { useScreenFullscreen } from './hooks/useScreenFullscreen'
import '../../styles/screen.css'

export interface ScreenViewProps {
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

/** 运营大屏外壳与数据编排器 */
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
  const rootRef = useRef<HTMLDivElement | null>(null)
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false)
  const [trendView, setTrendView] = useState<'content' | 'dual'>('content')
  const [cityMetric, setCityMetric] = useState<'deliverables' | 'perOrgan' | 'activeRate' | 'health'>(
    'deliverables',
  )
  const [rightMode, setRightMode] = useState<'benchmark' | 'risk'>('benchmark')
  const [screenLoading, setScreenLoading] = useState(false)
  const [insights, setInsights] = useState<CockpitInsightsVO | null>(null)
  const [activitySummary, setActivitySummary] = useState<UserActivitySummaryVO | null>(null)
  const [screenErrorMsg, setScreenErrorMsg] = useState<string | null>(null)
  const [localRetryKey, setLocalRetryKey] = useState(0)
  const [capturing, setCapturing] = useState(false)

  const isSmallScreen = useIsSmallScreen()
  const { isMobileScreen, viewportTop, metricsRef } = useScreenFullscreen(rootRef)
  const auto = useScreenAutoRefresh(loading, screenLoading, refreshKey, onAutoRefresh)

  useEffect(() => {
    const controller = new AbortController()
    const reqCfg = { signal: controller.signal }
    let cancelled = false
    setScreenLoading(true)
    setScreenErrorMsg(null)
    void Promise.allSettled([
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
      .then(([insRes, actRes]) => {
        if (cancelled) return
        const failedParts: string[] = []
        if (insRes.status === 'fulfilled') setInsights(insRes.value ?? null)
        else if (!controller.signal.aborted) failedParts.push('大盘洞察')
        if (actRes.status === 'fulfilled') setActivitySummary(actRes.value ?? null)
        else if (!controller.signal.aborted) failedParts.push('用户活跃')
        if (failedParts.length > 0) {
          setScreenErrorMsg(`${failedParts.join('或')}数据加载失败，请点击重试`)
        }
      })
      .finally(() => {
        if (!cancelled) setScreenLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [queryParams, refreshKey, localRetryKey])

  const handleRetryScreen = () => {
    setLocalRetryKey((k) => k + 1)
    if (screenErrorMsg) onAutoRefresh?.()
  }

  const handleExportScreenshot = async () => {
    if (capturing) return
    setCapturing(true)
    try {
      await exportScreenSnapshot(
        rootRef.current?.querySelector('.screen-stage') as HTMLElement | null,
        filterSummary,
      )
    } finally {
      setCapturing(false)
    }
  }

  const effectiveTotal = Math.max(matrixTotal, insights?.sampleCount ?? 0, matrix.length)
  const signals = useMemo(
    () => computeCockpitSignals(trend, funnel, spList, matrix, effectiveTotal, insights),
    [trend, funnel, spList, matrix, effectiveTotal, insights],
  )
  const funnelSteps = useMemo(() => buildFunnelDiagnostics(funnel), [funnel])
  const healthSummary = useMemo(() => {
    const total = Math.max(signals.tierTotal, 1)
    const rawTiers = [
      { key: 'A' as const, label: 'A 标杆', count: signals.tierA, color: SCREEN.green },
      { key: 'B' as const, label: 'B 稳健', count: signals.tierB, color: SCREEN.cyan },
      { key: 'C' as const, label: 'C 预警', count: signals.tierC, color: SCREEN.orange },
      { key: 'D' as const, label: 'D 高危', count: signals.tierD, color: SCREEN.red },
    ]
    return {
      globalHealthAvg: signals.globalHealthAvg,
      l3Rate: signals.l3Rate,
      l5Rate: signals.l5Rate,
      tierTotal: signals.tierTotal,
      tiers: rawTiers.map((item) => ({
        ...item,
        ratio: signals.tierTotal > 0 ? (item.count / total) * 100 : 0,
      })),
    }
  }, [signals])

  const allCities = useMemo(
    () =>
      insights?.cities?.length
        ? insights.cities
        : !insights && matrix.length
          ? computeCityAggregates(matrix)
          : [],
    [insights, matrix],
  )
  const sortedTrend = useMemo(
    () => [...trend].sort((a, b) => a.statPeriod.localeCompare(b.statPeriod)),
    [trend],
  )

  const filterSummary = useMemo(() => {
    const parts: string[] = []
    if (queryParams.salesperson) parts.push(`负责人 ${displayText(queryParams.salesperson)}`)
    if (queryParams.cityName) parts.push(`城市 ${displayText(queryParams.cityName)}`)
    if (queryParams.organName) parts.push(`机构 ${displayText(queryParams.organName)}`)
    if (queryParams.gardenName) parts.push(`园所 ${displayText(queryParams.gardenName)}`)
    if (healthTier) parts.push(`健康等级 ${healthTier} 级`)
    if (queryParams.startDate && queryParams.endDate)
      parts.push(`${queryParams.startDate} 至 ${queryParams.endDate}`)
    parts.push(UNIT_LABEL[queryParams.timeUnit ?? 'DAY'])
    return parts.join(' · ')
  }, [queryParams, healthTier])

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

  const kpis: ScreenKpiItem[] = [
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
      sub: `占建档 ${activeRate}% · 覆盖 ${allCities.length} 城`,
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
      value: formatNumber(asNumber(signals.tierA)),
      unit: '家',
      hint: '健康分层 A 级的园所数量，代表常态化教研应用成效突出的优秀样板',
      sub: '健康 A 级样板 · 可直接查看右侧标杆榜',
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

  const rankedCities = useMemo(() => {
    const scoreOf = (c: (typeof allCities)[number]) =>
      cityMetric === 'perOrgan'
        ? c.total > 0
          ? c.totalDeliverables / c.total
          : 0
        : cityMetric === 'activeRate'
          ? c.total > 0
            ? (c.activeCount / c.total) * 100
            : 0
          : cityMetric === 'health'
            ? asNumber(c.avgHealth)
            : c.totalDeliverables
    return [...allCities].sort((a, b) => scoreOf(b) - scoreOf(a)).slice(0, 8)
  }, [allCities, cityMetric])

  const trendOption = useMemo<EChartOption | null>(
    () => buildScreenTrendOption(sortedTrend, trendView),
    [sortedTrend, trendView],
  )
  const modulePieOption = useMemo<EChartOption | null>(() => buildScreenModulePieOption(signals), [signals])
  const cityOption = useMemo<EChartOption | null>(
    () => buildScreenCityOption(rankedCities, cityMetric),
    [rankedCities, cityMetric],
  )

  const benchmarkRows = useMemo(
    () =>
      [...(insights?.benchmarkOrgans ?? [])]
        .sort((a, b) => asNumber(b.healthScore) - asNumber(a.healthScore))
        .slice(0, 8),
    [insights],
  )
  const riskRows = useMemo(
    () =>
      [...(insights?.riskOrgans ?? [])]
        .sort((a, b) => asNumber(a.healthScore) - asNumber(b.healthScore))
        .slice(0, 8),
    [insights],
  )
  const cityOrganRows = useMemo(
    () =>
      queryParams.cityName
        ? [...matrix]
            .filter((r) => r.cityName === queryParams.cityName)
            .sort((a, b) => asNumber(a.healthScore) - asNumber(b.healthScore))
            .slice(0, 8)
        : [],
    [matrix, queryParams.cityName],
  )

  const hasCityRows = Boolean(queryParams.cityName && cityOrganRows.length)
  const rightRows = hasCityRows ? cityOrganRows : rightMode === 'risk' ? riskRows : benchmarkRows
  const rightTitle = hasCityRows
    ? `${queryParams.cityName} · 园所健康排行`
    : rightMode === 'risk'
      ? '高危预警动态'
      : '标杆园所风采'
  const rightMeta = hasCityRows
    ? '城市下钻联动 · 按健康分升序'
    : rightMode === 'risk'
      ? 'C/D 级 · 按健康分升序'
      : '健康 A 级样板 · 按健康分与产出排序'

  const contentPeakPeriod = useMemo(() => {
    const best = [...sortedTrend].sort(
      (a, b) =>
        asNumber(b.tysgRecordCount) +
        asNumber(b.jncPageCount) +
        asNumber(b.gcjlCount) -
        (asNumber(a.tysgRecordCount) + asNumber(a.jncPageCount) + asNumber(a.gcjlCount)),
    )[0]
    if (!best) return '-'
    return asNumber(best.tysgRecordCount) + asNumber(best.jncPageCount) + asNumber(best.gcjlCount) > 0
      ? best.statPeriod
      : '-'
  }, [sortedTrend])

  const rootStyle = {
    top: viewportTop,
    '--screen-scale': metricsRef.current.scale,
    '--screen-stage-width': `${metricsRef.current.stageWidth}px`,
    '--screen-stage-height': `${metricsRef.current.stageHeight}px`,
    '--screen-canvas-width': `${metricsRef.current.canvasWidth}px`,
    '--screen-top': `${viewportTop}px`,
  } as CSSProperties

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
          ...ANTD_BORDER_RADIUS,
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
        data-refreshing={loading || screenLoading ? 'true' : undefined}
      >
        {screenLoading && !insights && trend.length === 0 ? (
          <ViewSkeleton variant="screen" />
        ) : (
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
              <ScreenTopBar
                rootRef={rootRef}
                filterSummary={filterSummary}
                screenLoading={screenLoading}
                screenErrorMsg={screenErrorMsg}
                capturing={capturing}
                cityName={queryParams.cityName}
                isSmallScreen={isSmallScreen}
                carouselSec={auto.carouselSec}
                onCarouselSecChange={auto.setCarouselSec}
                carouselPaused={auto.carouselPaused}
                onToggleCarouselPause={() => auto.setCarouselPaused((p) => !p)}
                autoRefreshSec={auto.autoRefreshSec}
                onAutoRefreshSecChange={auto.setAutoRefreshSec}
                onRetry={handleRetryScreen}
                onExitCityDrill={() => onCityChange?.('', true)}
                onExportScreenshot={() => void handleExportScreenshot()}
                onOpenFilter={() => setFilterDrawerOpen(true)}
              />
              <ScreenKpiBanner items={kpis} />
              <ScreenMainGrid
                trendView={trendView}
                onTrendViewChange={setTrendView}
                trendCount={sortedTrend.length}
                peakPeriod={trendView === 'dual' ? signals.peakPeriod : contentPeakPeriod}
                trendOption={trendOption}
                totalZhjx={signals.totalZhjx}
                modulePieOption={modulePieOption}
                totalCityCount={allCities.length}
                cityMetric={cityMetric}
                onCityMetricChange={setCityMetric}
                cityOption={cityOption}
                onCityClick={(name) => onCityChange?.(name, true)}
                rightTitle={rightTitle}
                rightMeta={rightMeta}
                rightMode={rightMode}
                onRightModeChange={setRightMode}
                rightRows={rightRows}
                cityName={queryParams.cityName}
                showFunnelHealth={isMobileScreen}
                funnelSteps={funnelSteps}
                healthSummary={healthSummary}
                carouselPanel={auto.carouselPanel}
                onStopCarousel={() => {
                  auto.setCarouselSec(0)
                  auto.setCarouselPanel(null)
                }}
                onSelectOrgan={onSelectOrgan}
              />
            </div>
          </div>
        )}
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
