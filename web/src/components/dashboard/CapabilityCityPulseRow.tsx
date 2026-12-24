import { useEffect, useMemo, useState, type UIEvent } from 'react'
import { Button, Col, Row, Segmented, Select } from 'antd'
import { BIZ_TYPE_LABELS } from '../../constants/modules'
import { CHART_TOOLTIP, PALETTE } from '../../constants/theme'
import { aggregateProvinceRows, filterCitiesByProvince } from './regionAggregation'
import type {
  CockpitInsightsVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  ZhjxActivityVO,
  ZhjxCourseVO,
} from '../../types/statistics'
import { asNumber, displayText, escapeHtml, formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import { usePanelZoom } from '../ui/usePanelZoom'
import { buildRadarFromInsights, computeCityAggregates, computeRadarComparison } from './metrics'
import { useEChart, type EChartOption } from './echarts'
import ZhjxUsageDrawer, { type ZhjxDrawerTarget } from './ZhjxUsageDrawer'

// 热门活动默认全量展开（通常几十项，一次取满）；热门课程数量大，仍按 10 门分批
const COURSE_PAGE_SIZE = 10

interface CapabilityCityPulseRowProps {
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  insights?: CockpitInsightsVO | null
  activities: ZhjxActivityVO[]
  courses: ZhjxCourseVO[]
  loading: boolean
  /** 热门课程单独加载态：课程排行接口比本卡片其它数据慢，不能复用 loading 拖住整卡 */
  coursesLoading?: boolean
  /** 热门活动单独加载态：活动排行同为秒级慢查询，同样不能复用 loading */
  activitiesLoading?: boolean
  selectedProvince?: string | null
  onSelectedProvinceChange?: (province: string | null) => void
  onSelectCity?: (city: string) => void
  queryParams?: OrganModuleStatsQuery
  onSelectOrgan?: (organ: OrganMatrixRowVO) => void
  /** 控制三张子卡的可见性，便于在「模块与内容」「智慧教学」「区域分析」间清晰解耦 */
  showRadar?: boolean
  showRegion?: boolean
  showZhjxHot?: boolean
}

export default function CapabilityCityPulseRow({
  matrix,
  matrixTotal,
  insights,
  activities,
  courses,
  loading,
  coursesLoading = false,
  activitiesLoading = false,
  selectedProvince: controlledProvince,
  onSelectedProvinceChange,
  onSelectCity,
  queryParams,
  onSelectOrgan,
  showRadar = true,
  showRegion = true,
  showZhjxHot = true,
}: CapabilityCityPulseRowProps) {
  const [hotRankMode, setHotRankMode] = useState<'activity' | 'course'>('activity')
  const [courseVisibleCount, setCourseVisibleCount] = useState(COURSE_PAGE_SIZE)
  const [regionLevel, setRegionLevel] = useState<'city' | 'province'>('city')
  const [innerProvince, setInnerProvince] = useState<string | null>(null)
  const selectedProvince = controlledProvince !== undefined ? controlledProvince : innerProvince
  const setSelectedProvince = (next: string | null) => {
    setInnerProvince(next)
    onSelectedProvinceChange?.(next)
  }
  const [radarMode, setRadarMode] = useState<'tier' | 'city'>('tier')
  const [compareCityA, setCompareCityA] = useState<string | undefined>(undefined)
  const [compareCityB, setCompareCityB] = useState<string | undefined>(undefined)
  const [drawerTarget, setDrawerTarget] = useState<ZhjxDrawerTarget | null>(null)
  const radar = useMemo(
    () => (insights ? buildRadarFromInsights(insights) : computeRadarComparison(matrix)),
    [insights, matrix],
  )
  const rawCities = useMemo(
    () => (insights?.cities?.length ? insights.cities : computeCityAggregates(matrix)),
    [insights, matrix],
  )
  const cities = useMemo(
    () =>
      regionLevel === 'province' && !selectedProvince
        ? aggregateProvinceRows(rawCities)
        : regionLevel === 'province' && selectedProvince
          ? filterCitiesByProvince(rawCities, selectedProvince)
          : rawCities,
    [rawCities, regionLevel, selectedProvince],
  )
  const radarZoom = usePanelZoom(radarMode === 'city' ? '双城横向对标' : '六维能力均衡对比')
  const cityZoom = usePanelZoom('区域分布')
  const activityZoom = usePanelZoom('智慧教学热榜')

  const radarBadge = insights?.sampleCount
    ? `全量 ${formatNumber(insights.sampleCount)} 家`
    : matrixTotal > 0 && matrix.length >= matrixTotal
      ? `全量 ${formatNumber(matrix.length)} 家`
      : `前 ${formatNumber(matrix.length)} / ${formatNumber(matrixTotal)} 家样本`
  const cityBadge =
    insights?.cities?.length && insights?.sampleCount
      ? `全量 ${formatNumber(insights.sampleCount)} 家`
      : matrixTotal > 0 && matrix.length >= matrixTotal
        ? `全量 ${formatNumber(matrix.length)} 家`
        : `前 ${formatNumber(matrix.length)} / ${formatNumber(matrixTotal)} 家样本`

  const activeCityA = useMemo(
    () => rawCities.find((c) => c.city === compareCityA) ?? rawCities[0],
    [rawCities, compareCityA],
  )
  const activeCityB = useMemo(
    () => rawCities.find((c) => c.city === compareCityB) ?? rawCities[1] ?? rawCities[0],
    [rawCities, compareCityB],
  )

  // 只有 3 个维度时雷达会退化成三角形，改为同维度分组柱：能直接读出每组差值
  const radarOption = useMemo<EChartOption | null>(() => {
    if (radarMode === 'city') {
      if (!activeCityA || !activeCityB) return null
      const metricsOf = (c: typeof activeCityA) => [
        c.total > 0 ? (c.activeCount / c.total) * 100 : 0,
        c.total > 0 ? (c.healthyCount / c.total) * 100 : 0,
        asNumber(c.avgHealth),
        c.total > 0 ? Math.min(100, (c.totalDeliverables / c.total / 50) * 100) : 0,
      ]
      return {
        animation: true,
        animationDuration: 360,
        animationEasing: 'cubicOut',
        tooltip: { ...CHART_TOOLTIP, trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: {
          bottom: 0,
          itemWidth: 10,
          itemHeight: 10,
          textStyle: { color: PALETTE.slate, fontSize: 12 },
        },
        grid: { left: 82, right: 18, top: 14, bottom: 38 },
        xAxis: {
          type: 'value',
          min: 0,
          max: 100,
          splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
          axisLabel: { color: PALETTE.muted, fontSize: 11 },
        },
        yAxis: {
          type: 'category',
          data: ['活跃率(%)', '健康率(%)', '平均健康分', '园均产出指数'],
          axisLine: { lineStyle: { color: PALETTE.line } },
          axisLabel: { color: PALETTE.ink2, fontSize: 12 },
        },
        series: [
          {
            name: activeCityA.city,
            type: 'bar',
            barMaxWidth: 11,
            itemStyle: { color: PALETTE.brand, borderRadius: [0, 4, 4, 0] },
            data: metricsOf(activeCityA).map((v) => Number(v.toFixed(1))),
          },
          {
            name: activeCityB.city,
            type: 'bar',
            barMaxWidth: 11,
            itemStyle: {
              color: PALETTE.teal,
              borderRadius: [0, 4, 4, 0],
              decal: {
                symbol: 'rect',
                rotation: Math.PI / 4,
                dashLineX: 5,
                dashLineY: 5,
                color: 'rgba(255,255,255,0.28)',
              },
            },
            data: metricsOf(activeCityB).map((v) => Number(v.toFixed(1))),
          },
        ],
      }
    }
    if (
      (!radar.healthySampleSize && !radar.riskSampleSize && !matrix.length) ||
      radar.dimensions.every((d) => d.healthyRaw <= 0 && d.riskRaw <= 0)
    ) {
      return null
    }
    const healthyName = `A/B 健康标杆 (${radar.healthySampleSize} 所)`
    const riskName = `C/D 待跟进园所 (${radar.riskSampleSize} 所)`
    return {
      animation: true,
      animationDuration: 360,
      animationEasing: 'cubicOut',
      tooltip: {
        ...CHART_TOOLTIP,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = Array.isArray(params)
            ? (params as Array<{ seriesName?: string; value?: number; dataIndex?: number }>)
            : []
          const idx = list[0]?.dataIndex ?? 0
          const dim = radar.dimensions[idx]
          if (!dim) return ''
          const rows = list
            .map((item) => {
              const isHealthy = (item.seriesName ?? '').startsWith('A/B')
              const rawVal = isHealthy ? dim.healthyRaw : dim.riskRaw
              return `<div style="display:flex;justify-content:space-between;gap:18px"><span>${escapeHtml(item.seriesName ?? '')}</span><b>指数 ${Number(item.value ?? 0).toFixed(0)}（园均 ${rawVal.toFixed(1)}）</b></div>`
            })
            .join('')
          return `<div style="margin-bottom:4px;font-weight:600">${escapeHtml(dim.label)}</div>${rows}`
        },
      },
      legend: {
        bottom: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: PALETTE.slate, fontSize: 11 },
      },
      grid: { left: 46, right: 18, top: 26, bottom: 46 },
      xAxis: {
        type: 'category',
        data: radar.dimensions.map((d) => d.label),
        axisLabel: { color: PALETTE.ink2, fontSize: 11 },
        axisTick: { show: false },
        axisLine: { lineStyle: { color: PALETTE.line } },
      },
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
        splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
      },
      series: [
        {
          name: healthyName,
          type: 'bar',
          data: radar.dimensions.map((d) => d.healthyNorm),
          barMaxWidth: 24,
          itemStyle: { color: PALETTE.success, borderRadius: [4, 4, 0, 0] },
        },
        {
          name: riskName,
          type: 'bar',
          data: radar.dimensions.map((d) => d.riskNorm),
          barMaxWidth: 24,
          itemStyle: {
            color: PALETTE.warning,
            borderRadius: [4, 4, 0, 0],
            decal: {
              symbol: 'rect',
              rotation: -Math.PI / 4,
              dashLineX: 5,
              dashLineY: 5,
              color: 'rgba(255,255,255,0.28)',
            },
          },
        },
      ],
    }
  }, [matrix.length, radar, radarMode, activeCityA, activeCityB])

  const cityOption = useMemo<EChartOption | null>(() => {
    if (!cities.length) return null
    const reversed = [...cities].reverse()
    return {
      animation: true,
      animationDuration: 360,
      animationEasing: 'cubicOut',
      tooltip: {
        ...CHART_TOOLTIP,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          const idx = (list[0] as { dataIndex?: number } | undefined)?.dataIndex ?? 0
          const row = reversed[idx]
          if (!row) return ''
          return [
            `<strong>${escapeHtml(row.city)}</strong>`,
            `园所总数：${row.total} 所（活跃 ${row.activeCount}）`,
            `A/B 健康：${row.healthyCount} 所 · C/D 待跟进：${row.riskCount} 所`,
            `操作量合计：${formatNumber(row.totalDeliverables)} 次操作 · 均分 ${asNumber(row.avgHealth).toFixed(1)}`,
          ].join('<br/>')
        },
      },
      legend: {
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: PALETTE.slate, fontSize: 12 },
      },
      grid: { left: 92, right: reversed.length > 10 ? 64 : 48, top: 32, bottom: 18 },
      dataZoom:
        reversed.length > 10
          ? [
              {
                type: 'inside',
                yAxisIndex: 0,
                startValue: Math.max(0, reversed.length - 10),
                endValue: reversed.length - 1,
                zoomOnMouseWheel: false,
                moveOnMouseWheel: true,
              },
              {
                type: 'slider',
                yAxisIndex: 0,
                right: 4,
                width: 12,
                startValue: Math.max(0, reversed.length - 10),
                endValue: reversed.length - 1,
                showDetail: false,
                brushSelect: false,
              },
            ]
          : undefined,
      xAxis: {
        type: 'value',
        minInterval: 1,
        splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      yAxis: {
        type: 'category',
        data: reversed.map((c) => c.city),
        axisLine: { lineStyle: { color: PALETTE.line } },
        axisLabel: { color: PALETTE.ink2, fontSize: 11 },
      },
      series: [
        {
          name: 'A/B 健康',
          type: 'bar',
          stack: 'city',
          barMaxWidth: 16,
          itemStyle: { color: PALETTE.success },
          data: reversed.map((c) => c.healthyCount),
        },
        {
          name: 'C/D 待跟进',
          type: 'bar',
          stack: 'city',
          barMaxWidth: 16,
          itemStyle: {
            color: PALETTE.warning,
            borderRadius: [0, 4, 4, 0],
            decal: {
              symbol: 'rect',
              rotation: -Math.PI / 4,
              dashLineX: 5,
              dashLineY: 5,
              color: 'rgba(255,255,255,0.28)',
            },
          },
          label: {
            show: true,
            position: 'right',
            color: PALETTE.slate,
            fontSize: 12,
            formatter: (params: unknown) => {
              const idx = (params as { dataIndex?: number }).dataIndex ?? 0
              const item = reversed[idx]
              return item ? `${item.total}所 ›` : ''
            },
          },
          data: reversed.map((c) => c.riskCount),
        },
      ],
    }
  }, [cities])

  const radarRef = useEChart(radarOption)
  // 弹窗里是第二份实例：独立 echarts 容器
  const radarRefZoom = useEChart(radarOption)
  const cityRef = useEChart(cityOption, (params) => {
    const name = typeof params.name === 'string' ? params.name.trim() : ''
    if (
      !name ||
      name === '未标注区域' ||
      name === '未标注城市' ||
      name === '未标注地市' ||
      name === '未标注省份'
    )
      return
    if (regionLevel === 'province' && !selectedProvince) {
      setSelectedProvince(name)
      return
    }
    onSelectCity?.(name)
  })

  const cityRefZoom = useEChart(cityOption, (params) => {
    const name = typeof params.name === 'string' ? params.name.trim() : ''
    if (
      !name ||
      name === '未标注区域' ||
      name === '未标注城市' ||
      name === '未标注地市' ||
      name === '未标注省份'
    )
      return
    if (regionLevel === 'province' && !selectedProvince) {
      setSelectedProvince(name)
      return
    }
    onSelectCity?.(name)
  })

  useEffect(() => {
    setCourseVisibleCount(COURSE_PAGE_SIZE)
  }, [courses])

  const sortedActivities = useMemo(() => {
    const agg = new Map<
      string,
      {
        activityId?: number
        name: string
        bizType: string
        courseId?: number
        courseName?: string
        themeName?: string
        clicks: number
        users: number
        gardens: number
        durationSeconds: number
      }
    >()
    for (const a of activities) {
      const name = a.activityName?.trim() ? displayText(a.activityName.trim()) : `活动#${a.activityId ?? '-'}`
      const key = `${a.activityId ?? name}::${a.bizType ?? ''}`
      const cur = agg.get(key) ?? {
        activityId: a.activityId,
        name,
        bizType: a.bizType ?? '',
        courseId: a.courseId,
        courseName: a.courseName?.trim() || undefined,
        themeName: a.themeName?.trim() || undefined,
        clicks: 0,
        users: 0,
        gardens: 0,
        durationSeconds: 0,
      }
      if (!cur.activityId && a.activityId) cur.activityId = a.activityId
      if (!cur.courseId && a.courseId) cur.courseId = a.courseId
      if (!cur.courseName && a.courseName?.trim()) cur.courseName = a.courseName.trim()
      if (!cur.themeName && a.themeName?.trim()) cur.themeName = a.themeName.trim()
      cur.clicks += asNumber(a.clickCount)
      cur.users += asNumber(a.activeUsers)
      cur.gardens = Math.max(cur.gardens, asNumber(a.gardenCount))
      cur.durationSeconds += asNumber(a.durationSeconds)
      agg.set(key, cur)
    }
    return Array.from(agg.values()).sort((a, b) => b.clicks - a.clicks)
  }, [activities])

  const maxActivityClicks = Math.max(...sortedActivities.map((a) => a.clicks), 1)

  const sortedCourses = useMemo(() => {
    return [...courses]
      .map((c) => ({
        courseId: c.courseId,
        name: c.courseName?.trim() ? displayText(c.courseName.trim()) : `课程#${c.courseId ?? '-'}`,
        clicks: asNumber(c.clickCount),
        users: asNumber(c.activeUsers),
        gardens: asNumber(c.gardenCount),
        durationSeconds: asNumber(c.durationSeconds),
        courseViews: asNumber(c.courseViewCount),
        activityClicks: asNumber(c.activityClickCount),
      }))
      .sort((a, b) => b.clicks - a.clicks)
  }, [courses])

  const maxCourseClicks = Math.max(...sortedCourses.map((c) => c.clicks), 1)
  const visibleCourses = sortedCourses.slice(0, courseVisibleCount)
  const hasMoreCourses = courseVisibleCount < sortedCourses.length
  // 热门排行骨架：活动/课程排行接口都可能有秒级延迟，各自叠加独立 loading，避免先显示"暂无数据"再突然填充。
  const hotRankLoading = hotRankMode === 'activity' ? loading || activitiesLoading : loading || coursesLoading
  const hotRankCount = hotRankMode === 'activity' ? sortedActivities.length : sortedCourses.length

  const handleRankScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    if (el.scrollTop + el.clientHeight < el.scrollHeight - 24) return
    if (hotRankMode === 'course' && hasMoreCourses) {
      setCourseVisibleCount((prev) => Math.min(prev + COURSE_PAGE_SIZE, sortedCourses.length))
    }
  }

  const visibleCount = Number(showRadar) + Number(showRegion) + Number(showZhjxHot)
  const radarSpan = visibleCount === 1 ? 24 : visibleCount === 2 ? 12 : 9
  const regionSpan = visibleCount === 1 ? 24 : visibleCount === 2 ? 12 : 8
  const hotSpan = visibleCount === 1 ? 24 : visibleCount === 2 ? 12 : 7
  const hotListClass =
    hotSpan === 24 ? 'cockpit-activity-list cockpit-activity-list--grid' : 'cockpit-activity-list'

  return (
    <Row gutter={[14, 14]} align="stretch">
      {showRadar && (
      <Col xs={24} lg={visibleCount === 1 ? 24 : 12} xl={radarSpan}>
        {radarZoom.wrap((expanded) => (
          <div className="cockpit-panel">
            <div className="cockpit-panel__header">
              <div>
                <div className="cockpit-panel__title">
                  {radarMode === 'city' ? '双城横向对标' : '六维能力均衡对比'}
                </div>
                <div className="cockpit-panel__subtitle">
                  {radarMode === 'city'
                    ? '对比任意两座城市的活跃率、健康结构与产出表现'
                    : 'A/B 健康标杆 vs C/D 待跟进园所（0–100 行业基准归一化指数）'}
                </div>
              </div>
              <div className="cockpit-panel__actions">
                <Segmented
                  size="small"
                  value={radarMode}
                  onChange={(v) => setRadarMode(v as 'tier' | 'city')}
                  options={[
                    { label: '分层对比', value: 'tier' },
                    { label: '双城对比', value: 'city', disabled: rawCities.length <= 1 },
                  ]}
                />
                <span className="cockpit-chip cockpit-chip--slate">{radarBadge}</span>
                {radarZoom.zoomButton}
              </div>
            </div>
            {radarMode === 'city' && rawCities.length > 1 && (
              <div className="cockpit-radar-picker" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <Select
                  size="small"
                  value={activeCityA?.city}
                  onChange={setCompareCityA}
                  style={{ minWidth: 110, flex: 1 }}
                  options={rawCities.map((c) => ({ label: c.city, value: c.city }))}
                />
                <span style={{ fontSize: 12, color: PALETTE.muted, alignSelf: 'center' }}>vs</span>
                <Select
                  size="small"
                  value={activeCityB?.city}
                  onChange={setCompareCityB}
                  style={{ minWidth: 110, flex: 1 }}
                  options={rawCities.map((c) => ({ label: c.city, value: c.city }))}
                />
              </div>
            )}
            {loading && !radarOption ? (
              <SkeletonRows rows={4} />
            ) : !radarOption ? (
              <EmptyBlock title="暂无样本数据" description="当前条件下没有可分析的园所样本" compact />
            ) : (
              <div ref={expanded ? radarRefZoom : radarRef} className="cockpit-chart-grow" />
            )}
          </div>
        ))}
      </Col>
      )}

      {showRegion && (
      <Col xs={24} lg={visibleCount === 1 ? 24 : 12} xl={regionSpan}>
        {cityZoom.wrap((expanded) => (
          <div className="cockpit-panel">
            <div className="cockpit-panel__header">
              <div>
                <div className="cockpit-panel__title">
                  {regionLevel === 'province' && !selectedProvince
                    ? `省份区域分布（共 ${cities.length} 省）`
                    : selectedProvince
                      ? `${selectedProvince} · 城市分布（${cities.length} 城）`
                      : cities.length > 0
                        ? `城市区域分布（共 ${cities.length} 城）`
                        : '城市区域分布'}
                </div>
                <div className="cockpit-panel__subtitle">
                  {regionLevel === 'province' && !selectedProvince
                    ? '点击省份下钻查看该省城市分布'
                    : `点击城市柱条联动筛选 · 按园所总数降序${cities.length > 10 ? '（可滚动查看全部）' : ''}`}
                </div>
              </div>
              <div className="cockpit-panel__actions">
                {selectedProvince && (
                  <Button size="small" type="link" onClick={() => setSelectedProvince(null)}>
                    返回全国
                  </Button>
                )}
                <Segmented
                  size="small"
                  value={regionLevel}
                  onChange={(v) => {
                    setRegionLevel(v as 'city' | 'province')
                    setSelectedProvince(null)
                  }}
                  options={[
                    { label: '城市', value: 'city' },
                    { label: '省份', value: 'province' },
                  ]}
                />
                <span className="cockpit-chip cockpit-chip--slate">{cityBadge}</span>
                {cityZoom.zoomButton}
              </div>
            </div>
            {loading && !cities.length ? (
              <SkeletonRows rows={4} />
            ) : !cities.length ? (
              <EmptyBlock title="暂无地域标注数据" description="园所尚未维护省市区域信息" compact />
            ) : (
              <div ref={expanded ? cityRefZoom : cityRef} className="cockpit-chart-grow" />
            )}
          </div>
        ))}
      </Col>
      )}

      {showZhjxHot && (
      <Col xs={24} xl={hotSpan}>
        {activityZoom.wrap(() => (
          <div className="cockpit-panel">
            <div className="cockpit-panel__header">
              <div>
                <div className="cockpit-panel__title">智慧教学热榜</div>
                <div className="cockpit-panel__subtitle">
                  {hotRankMode === 'activity'
                    ? '热门活动点击排行（全量展示）'
                    : '全平台课程访问汇总（含课程浏览与下属活动）'}
                </div>
              </div>
              <div className="cockpit-panel__actions">
                <Segmented
                  size="small"
                  value={hotRankMode}
                  onChange={(val) => setHotRankMode(val as 'activity' | 'course')}
                  options={[
                    { label: '热门活动', value: 'activity' },
                    { label: '热门课程', value: 'course' },
                  ]}
                />
                <span className="cockpit-chip cockpit-chip--indigo tabular-nums">
                  {hotRankMode === 'activity'
                    ? `${sortedActivities.length} 项活动`
                    : `${sortedCourses.length} 门课程`}
                </span>
                <Button
                  size="small"
                  type="link"
                  style={{ padding: '0 4px' }}
                  onClick={() => setDrawerTarget({ kind: 'all', name: '全平台' })}
                >
                  全部明细
                </Button>
                {activityZoom.zoomButton}
              </div>
            </div>

            {hotRankLoading && !hotRankCount ? (
              <SkeletonRows rows={3} />
            ) : hotRankMode === 'activity' ? (
              !sortedActivities.length ? (
                <EmptyBlock
                  title="当前条件暂无活动点击明细"
                  description="可切换筛选周期或查看其它模块"
                  compact
                />
              ) : (
                <div className={hotListClass} onScroll={handleRankScroll}>
                  {sortedActivities.map((item, idx) => {
                    const widthPct = (item.clicks / maxActivityClicks) * 100
                    const bizText = BIZ_TYPE_LABELS[item.bizType] ?? (item.bizType || '教学访问')
                    return (
                      <button
                        type="button"
                        key={`${item.name}-${idx}`}
                        className="cockpit-activity-item"
                        onClick={() => {
                          const extraMeta = [
                            `行为类型：${bizText}`,
                            item.courseName ? `所属课程：${item.courseName}` : '',
                            item.themeName ? `所属主题：${item.themeName}` : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')
                          setDrawerTarget({
                            kind: 'activity',
                            activityId: item.activityId,
                            name: item.name,
                            clicks: item.clicks,
                            users: item.users,
                            gardens: item.gardens,
                            durationSeconds: item.durationSeconds,
                            meta: extraMeta,
                          })
                        }}
                      >
                        <div className="cockpit-activity-item__head">
                          <span className="cockpit-activity-item__name" title={item.name}>
                            <span className="cockpit-rank-dot">{idx + 1}</span>
                            {item.name}
                          </span>
                          <span className="cockpit-activity-item__val tabular-nums">
                            {formatNumber(item.clicks)} 次 · {formatNumber(item.users)} 人{' '}
                            <span className="ui-drill-arrow">›</span>
                          </span>
                        </div>
                        <div className="cockpit-activity-bar-bg">
                          <div className="cockpit-activity-bar-fill" style={{ width: `${widthPct}%` }} />
                        </div>
                        <div className="cockpit-activity-item__meta">{bizText}</div>
                      </button>
                    )
                  })}
                  <div className="cockpit-activity-more">
                    <span>已展示全部 {sortedActivities.length} 项活动</span>
                  </div>
                </div>
              )
            ) : !sortedCourses.length ? (
              <EmptyBlock
                title="当前条件暂无课程访问明细"
                description="可切换筛选周期或查看热门活动"
                compact
              />
            ) : (
              <div className={hotListClass} onScroll={handleRankScroll}>
                {visibleCourses.map((item, idx) => {
                  const widthPct = (item.clicks / maxCourseClicks) * 100
                  const convertRate =
                    item.courseViews > 0 ? ((item.activityClicks / item.courseViews) * 100).toFixed(1) : '—'
                  return (
                    <button
                      type="button"
                      key={`${item.name}-${idx}`}
                      className="cockpit-activity-item"
                      onClick={() =>
                        setDrawerTarget({
                          kind: 'course',
                          courseId: item.courseId,
                          name: item.name,
                          clicks: item.clicks,
                          users: item.users,
                          gardens: item.gardens,
                          durationSeconds: item.durationSeconds,
                          meta: `课程/主题 ${formatNumber(item.courseViews)} 次 · 活动/课件 ${formatNumber(item.activityClicks)} 次 · 浏览→课件转化 ${convertRate}%`,
                        })
                      }
                    >
                      <div className="cockpit-activity-item__head">
                        <span className="cockpit-activity-item__name" title={item.name}>
                          <span className="cockpit-rank-dot">{idx + 1}</span>
                          {item.name}
                        </span>
                        <span className="cockpit-activity-item__val tabular-nums">
                          {formatNumber(item.clicks)} 次 · {formatNumber(item.users)} 人{' '}
                          <span className="ui-drill-arrow">›</span>
                        </span>
                      </div>
                      <div className="cockpit-activity-bar-bg">
                        <div className="cockpit-activity-bar-fill" style={{ width: `${widthPct}%` }} />
                      </div>
                      <div className="cockpit-activity-item__meta">
                        课程/主题 {formatNumber(item.courseViews)} 次 · 活动/课件{' '}
                        {formatNumber(item.activityClicks)} 次 · 转化{' '}
                        {convertRate === '—' ? '—' : `${convertRate}%`}
                      </div>
                    </button>
                  )
                })}
                <div className="cockpit-activity-more">
                  {hasMoreCourses ? (
                    <Button
                      type="link"
                      size="small"
                      onClick={() =>
                        setCourseVisibleCount((prev) =>
                          Math.min(prev + COURSE_PAGE_SIZE, sortedCourses.length),
                        )
                      }
                    >
                      加载更多（已展示 {visibleCourses.length} / {sortedCourses.length} 门）
                    </Button>
                  ) : (
                    <span>已展示全部 {sortedCourses.length} 门课程</span>
                  )}
                </div>
              </div>
            )}
          </div>
        ))}
      </Col>
      )}
      <ZhjxUsageDrawer
        target={drawerTarget}
        queryParams={queryParams || {}}
        onClose={() => setDrawerTarget(null)}
        onSelectOrgan={onSelectOrgan}
      />
    </Row>
  )
}
