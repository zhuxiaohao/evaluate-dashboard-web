import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Button, Input, Segmented, Select, Table, Tag } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'
import { fetchCockpitInsights } from '../../api/statistics'
import { CHART_BAR_RADIUS, HEATMAP_BLUE_SCALE, TOOLTIP_INK } from '../../constants/theme'
import { useChartPalette } from '../../hooks/useChartPalette'
import type { CockpitCityItemVO, CockpitInsightsVO, OrganModuleStatsQuery } from '../../types/statistics'
import { escapeHtml, formatCompactAxis, formatNumber, messageOf } from '../../utils/format'
import { getMap, registerMap, useEChart, type EChartOption } from '../dashboard/echarts'
import { aggregateProvinces, normalizeProvinceName, type ProvinceAgg } from '../dashboard/regionAggregation'
import AnimatedNumber from '../ui/AnimatedNumber'
import { EmptyBlock, KpiSkeleton, SkeletonRows } from '../ui/StateBlocks'
import '../../styles/cockpit.css'

type RegionMetricKey = 'total' | 'activeCount' | 'totalDeliverables' | 'avgHealth'

const METRIC_OPTIONS: Array<{ label: string; value: RegionMetricKey; unit: string }> = [
  { label: '覆盖园所', value: 'total', unit: '家' },
  { label: '有产出活跃', value: 'activeCount', unit: '家' },
  { label: '四模块操作量', value: 'totalDeliverables', unit: '次' },
  { label: '平均健康分', value: 'avgHealth', unit: '分' },
]

interface RegionViewProps {
  active?: boolean
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  onSelectCity?: (city: string) => void
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
}

export default function RegionView({
  active = true,
  queryParams,
  refreshKey = 0,
  onRefresh,
  onSelectCity,
  onLoadingChange,
  onLoaded,
}: RegionViewProps) {
  const [insights, setInsights] = useState<CockpitInsightsVO | null>(null)
  const [loading, setLoading] = useState(active)
  const [error, setError] = useState<string | null>(null)
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)
  const isSmallScreen = useIsSmallScreen()
  const { palette, tooltip } = useChartPalette()
  const [metric, setMetric] = useState<RegionMetricKey>('total')
  const [selectedProvince, setSelectedProvince] = useState<string | null>(null)
  const [mapReady, setMapReady] = useState(() => Boolean(getMap('china')))
  const [mapError, setMapError] = useState<string | null>(null)
  const lastKeyRef = useRef('')

  useEffect(() => {
    setPage(1)
  }, [selectedProvince, keyword])

  useEffect(() => {
    if (!active || mapReady) return
    let cancelled = false
    void fetch('./geo/china.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return res.json()
      })
      .then((geo) => {
        if (cancelled) return
        registerMap('china', geo)
        setMapReady(true)
        setMapError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) setMapError(`地图底图加载失败：${messageOf(err)}`)
      })
    return () => {
      cancelled = true
    }
  }, [active, mapReady])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}`
    if (lastKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    onLoadingChange?.(true)
    void fetchCockpitInsights({ ...queryParams, includeScatter: false }, { signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        lastKeyRef.current = key
        setInsights(res ?? null)
        setError(null)
        onLoaded?.()
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setInsights(null)
        setError(`区域统计加载失败：${messageOf(err)}`)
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

  const metricOption = useMemo(
    () => METRIC_OPTIONS.find((o) => o.value === metric) ?? METRIC_OPTIONS[0],
    [metric],
  )

  const provinceList = useMemo<ProvinceAgg[]>(
    () => aggregateProvinces(insights?.cities ?? []).sort((a, b) => b[metric] - a[metric]),
    [insights?.cities, metric],
  )

  const validProvinces = useMemo(() => provinceList.filter((p) => p.name !== '未标注省份'), [provinceList])

  const unlabeledProvince = useMemo(() => provinceList.find((p) => p.name === '未标注省份'), [provinceList])

  useEffect(() => {
    if (!selectedProvince || !insights || loading) return
    if (!validProvinces.some((p) => p.name === selectedProvince)) {
      setSelectedProvince(null)
    }
  }, [selectedProvince, insights, loading, validProvinces])

  const summaryTotals = useMemo(() => {
    return validProvinces.reduce(
      (acc, p) => {
        acc.total += p.total
        acc.activeCount += p.activeCount
        acc.totalDeliverables += p.totalDeliverables
        acc.riskCount += p.riskCount
        return acc
      },
      { total: 0, activeCount: 0, totalDeliverables: 0, riskCount: 0 },
    )
  }, [validProvinces])

  const topProvinces = useMemo(() => validProvinces.slice(0, 15), [validProvinces])

  const cityRows = useMemo(() => {
    const cities = insights?.cities ?? []
    return [
      ...(selectedProvince
        ? cities.filter((c) => normalizeProvinceName(c.province) === selectedProvince)
        : cities.filter((c) => c.city && c.city !== '未标注城市' && c.city !== '未标注区域')),
    ]
      .sort((a, b) => (b[metric] || 0) - (a[metric] || 0))
      .slice(0, 20)
  }, [insights?.cities, selectedProvince, metric])

  const tableRows = useMemo(() => {
    let rows = insights?.cities ?? []
    if (selectedProvince) rows = rows.filter((c) => normalizeProvinceName(c.province) === selectedProvince)
    const kw = keyword.trim()
    return kw ? rows.filter((c) => (c.city || '').includes(kw) || (c.province || '').includes(kw)) : rows
  }, [insights?.cities, selectedProvince, keyword])

  const isInitialLoading = loading && !insights
  const unlabeledTotal = unlabeledProvince?.total ?? 0

  const visualMax = useMemo(() => {
    const max = validProvinces.reduce((m, p) => Math.max(m, p[metric]), 0)
    return max > 0 ? max : 10
  }, [validProvinces, metric])

  const provinceMapOption = useMemo<EChartOption | null>(() => {
    if (!mapReady || validProvinces.length === 0) return null
    const byName = new Map(validProvinces.map((p) => [p.name, p]))
    return {
      tooltip: {
        ...tooltip,
        trigger: 'item',
        formatter: (params: unknown) => {
          const p = params as { name?: string }
          const name = p.name || '未知区域'
          const item = byName.get(name)
          if (!item) {
            return `<div style="font-weight:600;color:${TOOLTIP_INK.title}">${escapeHtml(name)}</div><div style="color:${TOOLTIP_INK.muted};margin-top:4px">暂无覆盖数据</div>`
          }
          const activeRate = item.total > 0 ? Math.round((item.activeCount / item.total) * 100) : 0
          return [
            `<div style="font-weight:600;color:${TOOLTIP_INK.title};margin-bottom:4px">${escapeHtml(name)}</div>`,
            `<div style="color:${TOOLTIP_INK.body}">覆盖园所：<b>${formatNumber(item.total)}</b> 家（${item.cityCount} 市）</div>`,
            `<div style="color:${TOOLTIP_INK.body}">有产出活跃：<b>${formatNumber(item.activeCount)}</b> 家（${activeRate}%）</div>`,
            `<div style="color:${TOOLTIP_INK.body}">四模块操作量：<b>${formatNumber(item.totalDeliverables)}</b> 次</div>`,
            `<div style="color:${TOOLTIP_INK.body}">平均健康分：<b>${item.avgHealth.toFixed(1)}</b> 分 · C/D预警 ${formatNumber(item.riskCount)}</div>`,
          ].join('')
        },
      },
      visualMap: isSmallScreen
        ? {
            min: 0,
            max: visualMax,
            orient: 'horizontal',
            left: 'center',
            bottom: 4,
            itemWidth: 10,
            itemHeight: 80,
            text: ['高', '低'],
            calculable: false,
            inRange: { color: [...HEATMAP_BLUE_SCALE] },
            textStyle: { color: palette.muted, fontSize: 11 },
          }
        : {
            min: 0,
            max: visualMax,
            left: 14,
            bottom: 14,
            text: ['高', '低'],
            calculable: false,
            inRange: { color: [...HEATMAP_BLUE_SCALE] },
            textStyle: { color: palette.muted, fontSize: 11 },
          },
      series: [
        {
          name: metricOption.label,
          type: 'map',
          map: 'china',
          roam: !isSmallScreen,
          zoom: isSmallScreen ? 1.15 : 1.22,
          selectedMode: false,
          label: { show: false },
          itemStyle: { areaColor: palette.lineSoft, borderColor: palette.surface, borderWidth: 0.9 },
          emphasis: {
            label: { show: true, color: palette.ink, fontSize: 11 },
            itemStyle: { areaColor: palette.info, borderColor: palette.surface, borderWidth: 1.2 },
          },
          data: validProvinces.map((p) => ({
            name: p.name,
            value: p[metric],
            itemStyle:
              selectedProvince === p.name ? { borderColor: palette.ink, borderWidth: 1.8 } : undefined,
          })),
        },
      ],
    }
  }, [
    mapReady,
    validProvinces,
    metric,
    visualMax,
    metricOption.label,
    selectedProvince,
    isSmallScreen,
    palette,
    tooltip,
  ])

  const provinceBarOption = useMemo<EChartOption | null>(() => {
    if (topProvinces.length === 0) return null
    const reversed = [...topProvinces].reverse()
    return {
      tooltip: {
        ...tooltip,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params]
          const idx = (list[0] as { dataIndex?: number } | undefined)?.dataIndex ?? 0
          const item = reversed[idx]
          return item
            ? `<div style="font-weight:600;color:${TOOLTIP_INK.title}">${escapeHtml(item.name)}</div><div style="color:${TOOLTIP_INK.body};margin-top:4px">${metricOption.label}：<b>${metric === 'avgHealth' ? item[metric].toFixed(1) : formatNumber(item[metric])}</b> ${metricOption.unit}</div><div style="color:${TOOLTIP_INK.muted}">点击下钻该省城市</div>`
            : ''
        },
      },
      grid: { left: 8, right: 56, top: 8, bottom: 20, containLabel: true },
      xAxis: {
        type: 'value',
        splitNumber: isSmallScreen ? 3 : 5,
        splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
        axisLabel: {
          color: palette.muted,
          fontSize: 11,
          hideOverlap: true,
          formatter: formatCompactAxis,
        },
      },
      yAxis: {
        type: 'category',
        data: reversed.map((p) =>
          p.name.replace(/(省|市|自治区|壮族自治区|回族自治区|维吾尔自治区|特别行政区)$/, ''),
        ),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.slate, fontSize: 12 },
      },
      series: [
        {
          type: 'bar',
          barMaxWidth: 16,
          data: reversed.map((p) => ({
            value: p[metric],
            itemStyle: {
              color: selectedProvince === p.name ? palette.ink : palette.info,
              borderRadius: CHART_BAR_RADIUS.right,
            },
          })),
          label: {
            show: true,
            position: 'right',
            color: palette.muted,
            fontSize: 11,
            formatter: (params: { value?: number | string }) => {
              const value = Number(params.value ?? 0)
              return metric === 'avgHealth'
                ? value.toFixed(1)
                : isSmallScreen && Math.abs(value) >= 1e5
                  ? formatCompactAxis(value)
                  : formatNumber(value)
            },
          },
        },
      ],
    }
  }, [topProvinces, metric, metricOption, selectedProvince, palette, tooltip, isSmallScreen])

  const cityBarOption = useMemo<EChartOption | null>(() => {
    if (cityRows.length === 0) return null
    const reversed = [...cityRows].reverse()
    return {
      tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
      grid: { left: 10, right: 56, top: 10, bottom: 24, containLabel: true },
      xAxis: {
        type: 'value',
        splitNumber: isSmallScreen ? 3 : 5,
        splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
        axisLabel: {
          color: palette.muted,
          fontSize: 11,
          hideOverlap: true,
          formatter: formatCompactAxis,
        },
      },
      yAxis: {
        type: 'category',
        data: reversed.map((c) => c.city || '—'),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: { color: palette.slate, fontSize: 12 },
      },
      series: [
        {
          name: metricOption.label,
          type: 'bar',
          barMaxWidth: 20,
          data: reversed.map((c) => ({
            value: c[metric] || 0,
            itemStyle: { color: palette.ink2, borderRadius: CHART_BAR_RADIUS.right },
          })),
          label: {
            show: true,
            position: 'right',
            color: palette.muted,
            fontSize: 11,
            formatter: (params: { value?: number | string }) => {
              const value = params.value ?? 0
              return metric === 'avgHealth' ? Number(value).toFixed(1) : formatNumber(value)
            },
          },
        },
      ],
    }
  }, [cityRows, metric, metricOption, palette, tooltip, isSmallScreen])

  const provinceMapRef = useEChart(
    provinceMapOption,
    (params) => {
      const name = typeof params.name === 'string' ? params.name : ''
      if (name && validProvinces.some((p) => p.name === name)) {
        setSelectedProvince((prev) => (prev === name ? null : name))
      }
    },
    { preserveZoom: true, zoomKey: isSmallScreen ? 'sm' : 'lg' },
  )

  const provinceBarRef = useEChart(provinceBarOption, (params) => {
    const idx = typeof params.dataIndex === 'number' ? params.dataIndex : -1
    const item = [...topProvinces].reverse()[idx]
    if (item) setSelectedProvince((prev) => (prev === item.name ? null : item.name))
  })

  const cityBarRef = useEChart(cityBarOption, (params) => {
    if (!onSelectCity) return
    const idx = typeof params.dataIndex === 'number' ? params.dataIndex : -1
    const item = [...cityRows].reverse()[idx]
    if (item != null && item.city && item.city !== '未标注区域' && item.city !== '未标注城市') {
      onSelectCity(item.city)
    }
  })

  const targetCityChartSizeClass =
    cityRows.length <= 5
      ? 'region-city-chart--sm'
      : cityRows.length <= 9
        ? 'region-city-chart--md'
        : cityRows.length <= 13
          ? 'region-city-chart--lg'
          : 'region-city-chart--xl'
  const [cityChartSizeClass, setCityChartSizeClass] = useState(targetCityChartSizeClass)
  const hadCityRowsRef = useRef(cityRows.length > 0)

  useEffect(() => {
    if (cityRows.length === 0) {
      hadCityRowsRef.current = false
      return
    }
    if (!hadCityRowsRef.current) {
      hadCityRowsRef.current = true
      setCityChartSizeClass(targetCityChartSizeClass)
      return
    }
    if (targetCityChartSizeClass === cityChartSizeClass) return
    const timer = window.setTimeout(() => {
      setCityChartSizeClass(targetCityChartSizeClass)
    }, 400)
    return () => window.clearTimeout(timer)
  }, [cityRows.length, targetCityChartSizeClass, cityChartSizeClass])

  return (
    <div className="cockpit-shell">
      {error && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="区域数据加载异常"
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

      <div className="view-summary-strip">
        <div className="view-summary-strip__metrics">
          <span className="view-summary-strip__item stagger-in stagger-0">
            覆盖省份：
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <>
                <strong>
                  <AnimatedNumber value={validProvinces.length} />
                </strong>{' '}
                个
              </>
            )}
          </span>
          <span className="view-summary-strip__item stagger-in stagger-1">
            覆盖园所：
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <>
                <strong>
                  <AnimatedNumber value={summaryTotals.total} />
                </strong>{' '}
                家
              </>
            )}
          </span>
          <span className="view-summary-strip__item stagger-in stagger-2">
            活跃园所：
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <>
                <strong>
                  <AnimatedNumber value={summaryTotals.activeCount} />
                </strong>{' '}
                家
              </>
            )}
          </span>
          <span className="view-summary-strip__hint">
            {unlabeledTotal > 0 ? `含未标注省份 ${formatNumber(unlabeledTotal)} 家 · ` : ''}
            点击地图或省份排行可下钻城市
          </span>
        </div>
        <div className="view-summary-strip__control">
          {isSmallScreen ? (
            <Select
              size="small"
              aria-label="选择区域统计指标"
              value={metric}
              className="ui-w-full"
              onChange={(v) => setMetric(v as RegionMetricKey)}
              options={METRIC_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
            />
          ) : (
            <Segmented
              size="small"
              value={metric}
              onChange={(v) => setMetric(v as RegionMetricKey)}
              options={METRIC_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
            />
          )}
        </div>
      </div>

      <div className="region-map-grid">
        <div className="cockpit-panel panel-stagger-in stagger-1">
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">全国{metricOption.label}地图热力（省级）</div>
              <div className="cockpit-panel__subtitle">
                {isSmallScreen ? '点击省份下钻查看城市分布' : '支持滚轮缩放与拖拽 · 点击省份下钻查看城市分布'}
                {selectedProvince && (
                  <Tag
                    closable
                    color="processing"
                    className="cockpit-panel__inline-tag"
                    onClose={() => setSelectedProvince(null)}
                  >
                    当前：{selectedProvince}
                  </Tag>
                )}
              </div>
            </div>
            {selectedProvince && (
              <Button size="small" icon={<ArrowLeftOutlined />} onClick={() => setSelectedProvince(null)}>
                返回全国
              </Button>
            )}
          </div>
          {mapError ? (
            <EmptyBlock title="地图加载失败" description={mapError} />
          ) : loading && !insights ? (
            <SkeletonRows rows={8} />
          ) : !mapReady || validProvinces.length === 0 ? (
            <EmptyBlock title="暂无地图数据" description="当前筛选条件下未命中省级统计数据" />
          ) : (
            <div ref={provinceMapRef} className="region-map-chart" />
          )}
        </div>
        <div className="cockpit-panel panel-stagger-in stagger-1">
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">省份{metricOption.label}排行 TOP15</div>
              <div className="cockpit-panel__subtitle">点击条形图可同步联动左侧地图与城市排行</div>
            </div>
          </div>
          {loading && !insights ? (
            <SkeletonRows rows={8} />
          ) : topProvinces.length === 0 ? (
            <EmptyBlock title="暂无排行数据" description="当前筛选条件下无省份统计" />
          ) : (
            <div ref={provinceBarRef} className="region-bar-chart" />
          )}
        </div>
      </div>

      <div className="cockpit-panel panel-stagger-in stagger-2">
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">
              {selectedProvince
                ? `${selectedProvince} · 城市${metricOption.label}排行`
                : `全国重点城市${metricOption.label}排行 TOP20`}
            </div>
            <div className="cockpit-panel__subtitle">
              {selectedProvince
                ? `共 ${cityRows.length} 个城市 · 点击条形可下钻至全局筛选`
                : '点击任意省份下钻，或点击城市直接联动筛选'}
            </div>
          </div>
          {selectedProvince && (
            <Button size="small" icon={<ArrowLeftOutlined />} onClick={() => setSelectedProvince(null)}>
              返回全国
            </Button>
          )}
        </div>
        {loading && !insights ? (
          <SkeletonRows rows={5} />
        ) : cityRows.length === 0 ? (
          <EmptyBlock title="暂无城市数据" description="当前范围下暂无城市分布统计" />
        ) : (
          <div ref={cityBarRef} className={`region-city-chart ${cityChartSizeClass}`} />
        )}
      </div>

      <div className="cockpit-panel panel-stagger-in stagger-3">
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">
              省 / 市区域运营表现排行与下钻
              {selectedProvince && (
                <Tag
                  closable
                  color="processing"
                  className="cockpit-panel__inline-tag"
                  onClose={() => setSelectedProvince(null)}
                >
                  已筛选：{selectedProvince}
                </Tag>
              )}
            </div>
            <div className="cockpit-panel__subtitle">
              全盘共覆盖 {insights?.cities?.length ?? 0} 个城市 · 点击「下钻筛选」可联动全局过滤条件
            </div>
          </div>
          <Input
            allowClear
            size="small"
            className="cockpit-panel__search"
            placeholder="搜索省份或城市…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        {loading && !insights ? (
          <SkeletonRows rows={6} />
        ) : tableRows.length === 0 ? (
          <EmptyBlock title="暂无区域数据" description="当前筛选条件下未命中城市统计记录" />
        ) : (
          <Table<CockpitCityItemVO>
            size="small"
            rowKey={(r) => `${r.province || ''}-${r.city}`}
            pagination={{
              current: page,
              pageSize,
              showSizeChanger: true,
              onChange: (nextPage, nextSize) => {
                if (nextSize !== pageSize) {
                  setPageSize(nextSize)
                  setPage(1)
                } else {
                  setPage(nextPage)
                }
              },
            }}
            scroll={{ x: 760 }}
            dataSource={tableRows}
            columns={[
              { title: '省份', dataIndex: 'province', width: 120, render: (v?: string) => v || '—' },
              { title: '城市', dataIndex: 'city', width: 130 },
              {
                title: '覆盖园所',
                dataIndex: 'total',
                width: 100,
                align: 'right',
                sorter: (a, b) => a.total - b.total,
                render: (v?: number) => formatNumber(v),
              },
              {
                title: '有产出活跃',
                width: 130,
                align: 'right',
                sorter: (a, b) => a.activeCount - b.activeCount,
                render: (_: unknown, r: { activeCount?: number; total?: number }) => {
                  const pct =
                    (r.total ?? 0) > 0 ? Math.round(((r.activeCount ?? 0) / (r.total ?? 0)) * 100) : 0
                  return `${formatNumber(r.activeCount)} (${pct}%)`
                },
              },
              {
                title: '平均健康分',
                dataIndex: 'avgHealth',
                width: 110,
                align: 'right',
                sorter: (a, b) => (a.avgHealth || 0) - (b.avgHealth || 0),
                render: (v?: number) => (
                  <Tag color={(v ?? 0) >= 60 ? 'success' : (v ?? 0) >= 30 ? 'warning' : 'error'}>
                    {Number(v || 0).toFixed(1)}
                  </Tag>
                ),
              },
              {
                title: 'C/D预警',
                dataIndex: 'riskCount',
                width: 100,
                align: 'right',
                sorter: (a, b) => a.riskCount - b.riskCount,
                render: (v?: number) => formatNumber(v),
              },
              {
                title: '四模块操作量',
                dataIndex: 'totalDeliverables',
                width: 120,
                align: 'right',
                sorter: (a, b) => a.totalDeliverables - b.totalDeliverables,
                render: (v?: number) => formatNumber(v),
              },
              {
                title: '操作',
                width: 100,
                align: 'center',
                render: (_: unknown, r: { city?: string }) => (
                  <Button
                    type="link"
                    size="small"
                    disabled={!onSelectCity || r.city === '未标注区域' || r.city === '未标注城市'}
                    onClick={() => onSelectCity?.(r.city ?? '')}
                  >
                    下钻筛选
                  </Button>
                ),
              },
            ]}
          />
        )}
      </div>
    </div>
  )
}
