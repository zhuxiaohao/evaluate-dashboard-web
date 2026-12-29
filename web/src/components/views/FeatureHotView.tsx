import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Alert, Button, Input, Segmented, Select, Table, Tabs, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { ArrowRightOutlined } from '@ant-design/icons'
import { fetchModuleBehaviorHot, fetchPageBehaviorHot } from '../../api/statistics'
import { APP_LABEL_MAP, BIZ_TYPE_LABELS } from '../../constants/modules'
import { CHART_BAR_RADIUS, TOOLTIP_INK } from '../../constants/theme'
import { useChartPalette } from '../../hooks/useChartPalette'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'
import type { ModuleBehaviorHotVO, OrganModuleStatsQuery } from '../../types/statistics'
import {
  asNumber,
  escapeHtml,
  formatCompactAxis,
  formatDurationSeconds,
  formatNumber,
  messageOf,
} from '../../utils/format'
import { useEChart, type EChartOption } from '../dashboard/echarts'
import AnimatedNumber from '../ui/AnimatedNumber'
import { EmptyBlock, KpiSkeleton, SkeletonRows } from '../ui/StateBlocks'
import '../../styles/cockpit.css'

/** 功能与页面热度榜入参 */
interface FeatureHotViewProps {
  active?: boolean
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
  onNavigateView?: (mode: 'activity') => void
}

function resolveMedian(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid]
}

function formatBizLabel(row: ModuleBehaviorHotVO): string {
  const biz = row.bizType ? (BIZ_TYPE_LABELS[row.bizType] ?? row.bizType) : ''
  return row.bizName || biz || APP_LABEL_MAP[row.appCode] || `应用 ${row.appCode}`
}

/** 功能与页面热度榜视图：高频核心识别与低频功能诊断 */
export default function FeatureHotView({
  active = true,
  queryParams,
  refreshKey = 0,
  onLoadingChange,
  onLoaded,
  onNavigateView,
}: FeatureHotViewProps) {
  const [moduleHot, setModuleHot] = useState<ModuleBehaviorHotVO[]>([])
  const [pageHot, setPageHot] = useState<ModuleBehaviorHotVO[]>([])
  const [loading, setLoading] = useState(active)
  const [error, setError] = useState<string | null>(null)
  const [clientFilter, setClientFilter] = useState<string>('ALL')
  const [metric, setMetric] = useState<'pv' | 'uv'>('pv')
  const { palette, tooltip } = useChartPalette()
  const isSmallScreen = useIsSmallScreen()
  const [activeTab, setActiveTab] = useState<'module' | 'page'>('module')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(12)
  const [reloadKey, setReloadKey] = useState(0)
  const lastKeyRef = useRef('')

  useEffect(() => () => onLoadingChange?.(false), [onLoadingChange])

  useEffect(() => {
    setPage(1)
  }, [activeTab, clientFilter, keyword, metric])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}|${reloadKey}`
    if (lastKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    onLoadingChange?.(true)
    const scope = {
      organId: queryParams.organId,
      gardenId: queryParams.gardenId,
      salesperson: queryParams.salesperson,
      cityName: queryParams.cityName,
      organName: queryParams.organName,
      gardenName: queryParams.gardenName,
      startDate: queryParams.startDate,
      endDate: queryParams.endDate,
    }
    Promise.allSettled([
      fetchModuleBehaviorHot(scope, { signal: controller.signal }),
      fetchPageBehaviorHot(scope, { signal: controller.signal }),
    ])
      .then(([modRes, pageRes]) => {
        if (cancelled) return
        const failures: string[] = []
        if (modRes.status === 'fulfilled') {
          setModuleHot(Array.isArray(modRes.value) ? modRes.value : [])
        } else {
          failures.push(`模块热度：${messageOf(modRes.reason)}`)
        }
        if (pageRes.status === 'fulfilled') {
          setPageHot(Array.isArray(pageRes.value) ? pageRes.value : [])
        } else {
          failures.push(`页面热度：${messageOf(pageRes.reason)}`)
        }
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
    }
  }, [active, queryParams, refreshKey, reloadKey, onLoadingChange, onLoaded])

  const appOptions = useMemo(() => {
    const codes = Array.from(
      new Set([...moduleHot, ...pageHot].map((item) => item.appCode).filter((c) => c != null)),
    ).sort((a, b) => a - b)
    return [
      { label: '全部端', value: 'ALL' },
      ...codes.map((code) => ({
        label: APP_LABEL_MAP[code] || `应用 ${code}`,
        value: String(code),
      })),
    ]
  }, [moduleHot, pageHot])

  useEffect(() => {
    if (clientFilter !== 'ALL' && !appOptions.some((o) => o.value === clientFilter)) {
      setClientFilter('ALL')
    }
  }, [clientFilter, appOptions])

  const filteredModules = useMemo(() => {
    if (clientFilter === 'ALL') return moduleHot
    return moduleHot.filter((item) => String(item.appCode) === clientFilter)
  }, [moduleHot, clientFilter])

  const filteredPages = useMemo(() => {
    if (clientFilter === 'ALL') return pageHot
    return pageHot.filter((item) => String(item.appCode) === clientFilter)
  }, [pageHot, clientFilter])

  const isInitialLoading = loading && moduleHot.length === 0 && pageHot.length === 0

  const activeItems = activeTab === 'module' ? filteredModules : filteredPages
  const isPageTab = activeTab === 'page'
  const subjectLabel = isPageTab ? '页面' : '功能'
  const useSelectForClients = appOptions.length > 7

  const stats = useMemo(() => {
    const totalPv = activeItems.reduce((sum, item) => sum + asNumber(item.pv), 0)
    const totalUv = activeItems.reduce((sum, item) => sum + asNumber(item.uv), 0)
    const uvMedian = resolveMedian(activeItems.map((item) => asNumber(item.uv)))
    const lowThreshold = Math.max(1, uvMedian * 0.15)
    const highCount = Math.max(activeItems.length > 0 ? 1 : 0, Math.ceil(activeItems.length * 0.3))
    const zombies = activeItems
      .filter((item) => asNumber(item.uv) < lowThreshold || asNumber(item.pv) < 5)
      .sort((a, b) => asNumber(a.pv) - asNumber(b.pv) || asNumber(a.uv) - asNumber(b.uv))
    return {
      totalCount: activeItems.length,
      highCount,
      zombieCount: zombies.length,
      lowThreshold: Math.round(lowThreshold),
      totalPv,
      totalUv,
      zombies: zombies.slice(0, 5),
      hasStayDuration: [...moduleHot, ...pageHot].some(
        (item) => item.avgStaySeconds != null && Number.isFinite(Number(item.avgStaySeconds)),
      ),
      hasWowDelta: [...moduleHot, ...pageHot].some(
        (item) => item.wowDeltaPct != null && Number.isFinite(Number(item.wowDeltaPct)),
      ),
    }
  }, [activeItems, moduleHot, pageHot])

  const topChartRows = useMemo(
    () => [...activeItems].sort((a, b) => asNumber(b[metric]) - asNumber(a[metric])).slice(0, 10),
    [activeItems, metric],
  )

  const chartOption = useMemo<EChartOption | null>(() => {
    if (topChartRows.length === 0) return null
    const reversed = [...topChartRows].reverse()
    return {
      tooltip: {
        ...tooltip,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : [params]
          const idx = (list[0] as { dataIndex?: number } | undefined)?.dataIndex ?? 0
          const item = reversed[idx]
          if (!item) return ''
          return [
            `<div style="font-weight:600;color:${TOOLTIP_INK.title};margin-bottom:4px">${escapeHtml(formatBizLabel(item))}</div>`,
            `<div style="color:${TOOLTIP_INK.muted}">${escapeHtml(APP_LABEL_MAP[item.appCode] || `应用 ${item.appCode}`)}</div>`,
            `<div style="color:${TOOLTIP_INK.body};margin-top:4px">访问量 (PV)：<b>${formatNumber(item.pv)}</b> 次 · 独立用户 (UV)：<b>${formatNumber(item.uv)}</b> 人</div>`,
          ].join('')
        },
      },
      grid: { left: 10, right: isSmallScreen ? 52 : 56, top: 8, bottom: 20, containLabel: true },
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
        data: reversed.map((r) => formatBizLabel(r)),
        axisLine: { show: false },
        axisTick: { show: false },
        axisLabel: {
          color: palette.slate,
          fontSize: 12,
          width: isSmallScreen ? 82 : 130,
          overflow: 'truncate',
        },
      },
      series: [
        {
          name: metric === 'pv' ? '访问次数' : '去重人数',
          type: 'bar',
          barMaxWidth: 18,
          data: reversed.map((r) => ({
            value: asNumber(r[metric]),
            itemStyle: {
              color: metric === 'pv' ? palette.brand : palette.info,
              borderRadius: CHART_BAR_RADIUS.right,
            },
          })),
          label: {
            show: true,
            position: 'right',
            color: palette.muted,
            fontSize: 11,
            formatter: (params: { value?: number | string }) => {
              const v = asNumber(params.value)
              return isSmallScreen && Math.abs(v) >= 1e5 ? formatCompactAxis(v) : formatNumber(v)
            },
          },
        },
      ],
    }
  }, [topChartRows, metric, palette, tooltip, isSmallScreen])

  const chartRef = useEChart(chartOption)

  const tableRows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    const list = kw
      ? activeItems.filter((item) =>
          `${formatBizLabel(item)} ${item.bizType} ${APP_LABEL_MAP[item.appCode] ?? ''}`
            .toLowerCase()
            .includes(kw),
        )
      : activeItems
    return [...list].sort((a, b) => asNumber(b[metric]) - asNumber(a[metric]))
  }, [activeItems, keyword, metric])

  const columns = useMemo<ColumnsType<ModuleBehaviorHotVO>>(
    () => [
      {
        title: activeTab === 'module' ? '功能行为' : '页面名称',
        key: 'name',
        width: 240,
        ellipsis: true,
        render: (_, r) => {
          const fullText = formatBizLabel(r)
          return (
            <Tooltip title={r.bizType ? `${fullText}（${r.bizType}）` : fullText}>
              <div className="table-cell-stack">
                <div className="table-cell-title">{fullText}</div>
                {r.bizType && <div className="table-cell-sub">{r.bizType}</div>}
              </div>
            </Tooltip>
          )
        },
      },
      {
        title: '所属端',
        dataIndex: 'appCode',
        width: 150,
        render: (code: number) => <Tag>{APP_LABEL_MAP[code] || `应用 ${code}`}</Tag>,
      },
      {
        title: <Tooltip title="页面或功能被访问的总次数 (PV)">访问次数</Tooltip>,
        dataIndex: 'pv',
        width: 115,
        align: 'right',
        sorter: (a, b) => asNumber(a.pv) - asNumber(b.pv),
        render: (v: number) => <strong className="tabular-nums">{formatNumber(v)}</strong>,
      },
      {
        title: <Tooltip title="统计周期内访问的去重用户人数 (UV)">去重人数</Tooltip>,
        dataIndex: 'uv',
        width: 120,
        align: 'right',
        sorter: (a, b) => asNumber(a.uv) - asNumber(b.uv),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '人均频次',
        key: 'depth',
        width: 110,
        align: 'right',
        render: (_, r) => (
          <span className="tabular-nums">
            {asNumber(r.uv) > 0 ? (asNumber(r.pv) / asNumber(r.uv)).toFixed(1) : '—'}
          </span>
        ),
      },
      ...(stats.hasStayDuration
        ? [
            {
              title: '人均停留',
              dataIndex: 'avgStaySeconds',
              width: 115,
              align: 'right' as const,
              render: (v?: number | null) => (
                <span className="tabular-nums">
                  {v != null && Number.isFinite(Number(v)) ? formatDurationSeconds(Number(v)) : '—'}
                </span>
              ),
            },
          ]
        : []),
      ...(stats.hasWowDelta
        ? [
            {
              title: <Tooltip title="访问次数较上一等长周期变化百分比 (PV 环比)">访问量环比</Tooltip>,
              dataIndex: 'wowDeltaPct',
              width: 105,
              align: 'right' as const,
              render: (v?: number | null) => {
                if (v == null || !Number.isFinite(Number(v))) return '—'
                const num = Number(v)
                return (
                  <span className={`tabular-nums ${num >= 0 ? 'text-success' : 'text-danger'}`}>
                    {num >= 0 ? '+' : ''}
                    {num.toFixed(1)}%
                  </span>
                )
              },
            },
          ]
        : []),
    ],
    [activeTab, stats.hasStayDuration, stats.hasWowDelta],
  )

  return (
    <div className="cockpit-shell">
      <div className="view-intro-bar">
        <div className="view-intro-bar__text">
          <span className="view-intro-bar__desc">
            监测各端核心功能与页面访问次数和去重人数热度排行，快速识别高频核心能力与低频入口
          </span>
        </div>
        <div className="view-intro-bar__actions">
          {useSelectForClients ? (
            <Select
              size="small"
              aria-label="按所属端筛选"
              value={clientFilter}
              onChange={(val) => setClientFilter(String(val))}
              options={appOptions}
              className="ops-days-select"
            />
          ) : (
            <Segmented
              size="small"
              aria-label="按所属端筛选"
              value={clientFilter}
              onChange={(val) => setClientFilter(String(val))}
              options={appOptions}
            />
          )}
          {onNavigateView && (
            <Button size="small" type="link" onClick={() => onNavigateView('activity')}>
              用户活跃与留存 <ArrowRightOutlined />
            </Button>
          )}
        </div>
      </div>

      {error && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="部分热度数据加载异常"
          description={error}
          action={
            <Button
              size="small"
              onClick={() => {
                lastKeyRef.current = ''
                setReloadKey((k) => k + 1)
              }}
            >
              重试
            </Button>
          }
        />
      )}

      <div className="kpi-grid">
        <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 0 } as CSSProperties}>
          <div className="clean-kpi-card__head">
            <span>监测{subjectLabel}点总数</span>
          </div>
          <div className="clean-kpi-card__value tabular-nums">
            {isInitialLoading ? <KpiSkeleton /> : <AnimatedNumber value={stats.totalCount} />}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading
              ? '—'
              : isPageTab
                ? `模块监测 ${formatNumber(filteredModules.length)} 项`
                : `页面监测 ${formatNumber(filteredPages.length)} 项`}
          </div>
        </div>
        <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 1 } as CSSProperties}>
          <div className="clean-kpi-card__head">
            <span>高频核心{subjectLabel}数</span>
          </div>
          <div className="clean-kpi-card__value tabular-nums">
            {isInitialLoading ? <KpiSkeleton /> : <AnimatedNumber value={stats.highCount} />}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading ? '—' : `按访问次数排名前 30% 核心${subjectLabel}`}
          </div>
        </div>
        <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 2 } as CSSProperties}>
          <div className="clean-kpi-card__head">
            <Tooltip
              title={`判定规则：去重人数 (UV) 低于全量中位数 15%（约 ${stats.lowThreshold} 人）或访问次数 (PV) < 5`}
            >
              <span>低频{subjectLabel} ⓘ</span>
            </Tooltip>
          </div>
          <div
            className={`clean-kpi-card__value tabular-nums ${
              stats.zombieCount > 0 ? 'text-danger' : 'text-success'
            }`}
          >
            {isInitialLoading ? <KpiSkeleton /> : <AnimatedNumber value={stats.zombieCount} />}
          </div>
          <div className="clean-kpi-card__sub">{isInitialLoading ? '—' : '建议评估入口深度或下线收敛'}</div>
        </div>
        <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 3 } as CSSProperties}>
          <div className="clean-kpi-card__head">
            <Tooltip title="总访问次数 (PV) 与累计去重人数 (UV)">
              <span>总访问次数 / 去重人数</span>
            </Tooltip>
          </div>
          <div className="clean-kpi-card__value tabular-nums">
            {isInitialLoading ? <KpiSkeleton /> : <AnimatedNumber value={stats.totalPv} />}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading ? '—' : `${subjectLabel}累计去重 ${formatNumber(stats.totalUv)} 人次`}
          </div>
        </div>
      </div>

      <div className="analytics-split-grid analytics-split-grid--75">
        <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 1 } as CSSProperties}>
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">Top 10 高频{subjectLabel}</div>
              <div className="cockpit-panel__subtitle">按所选指标降序展示当前端范围最热{subjectLabel}</div>
            </div>
            <Segmented
              size="small"
              aria-label="热度排序指标"
              value={metric}
              onChange={(val) => setMetric(val as 'pv' | 'uv')}
              options={[
                { label: '按访问次数', value: 'pv' },
                { label: '按去重人数', value: 'uv' },
              ]}
            />
          </div>
          {loading && activeItems.length === 0 ? (
            <SkeletonRows rows={6} />
          ) : !chartOption ? (
            <EmptyBlock title={`暂无${subjectLabel}热度数据`} compact />
          ) : (
            <div ref={chartRef} className="chart-box--standard" />
          )}
        </div>

        <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 2 } as CSSProperties}>
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">低频{subjectLabel}诊断</div>
              <div className="cockpit-panel__subtitle">
                末端 5 项低访问{subjectLabel}（去重人数低于中位数 15% 或访问次数&lt;5）
              </div>
            </div>
          </div>
          {loading && activeItems.length === 0 ? (
            <SkeletonRows rows={5} />
          ) : stats.zombies.length === 0 ? (
            <EmptyBlock title={`当前无低频${subjectLabel}告警`} compact />
          ) : (
            <div className="diag-list">
              {stats.zombies.map((item) => (
                <div
                  key={`${item.appCode}-${item.bizType ?? ''}-${item.bizName ?? ''}`}
                  className="diag-list__item"
                >
                  <div className="diag-list__main">
                    <div className="diag-list__title">{formatBizLabel(item)}</div>
                    <div className="diag-list__meta">
                      {APP_LABEL_MAP[item.appCode] || `应用 ${item.appCode}`}
                    </div>
                  </div>
                  <div className="diag-list__stat tabular-nums">
                    <Tag color="error">访问 {formatNumber(item.pv)}</Tag>
                    <span className="fs-label text-muted">去重 {formatNumber(item.uv)} 人</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 3 } as CSSProperties}>
        <div className="cockpit-panel__header">
          <Tabs
            size="small"
            activeKey={activeTab}
            onChange={(key) => setActiveTab(key as 'module' | 'page')}
            items={[
              { key: 'module', label: `模块行为热度 (${filteredModules.length})` },
              { key: 'page', label: `页面行为热度 (${filteredPages.length})` },
            ]}
          />
          <Input
            allowClear
            size="small"
            className="cockpit-panel__search"
            placeholder="搜索功能名、bizType 或端…"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        {loading && tableRows.length === 0 ? (
          <SkeletonRows rows={6} />
        ) : tableRows.length === 0 ? (
          <EmptyBlock title="当前筛选范围暂无热度明细" compact />
        ) : (
          <Table<ModuleBehaviorHotVO>
            size="small"
            rowKey={(r) => `${r.appCode}-${r.bizType ?? ''}-${r.bizName ?? ''}`}
            columns={columns}
            dataSource={tableRows}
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
          />
        )}
      </div>
    </div>
  )
}
