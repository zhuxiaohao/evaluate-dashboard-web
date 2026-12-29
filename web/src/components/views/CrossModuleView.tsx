import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Alert, Button, Segmented, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { fetchOrganMatrix } from '../../api/statistics'
import { CHART_BAR_RADIUS, TOOLTIP_INK } from '../../constants/theme'
import { useChartPalette } from '../../hooks/useChartPalette'
import type { OrganMatrixRowVO, OrganModuleStatsQuery } from '../../types/statistics'
import { displayText, escapeHtml, formatNumber, messageOf } from '../../utils/format'
import {
  CROSS_MODULE_META,
  computeCrossModuleMetrics,
  type CrossModuleKey,
  type CrossPromoRow,
} from '../dashboard/crossModuleMetrics'
import { useEChart, type EChartOption } from '../dashboard/echarts'
import AnimatedNumber from '../ui/AnimatedNumber'
import { EmptyBlock, KpiSkeleton, SkeletonRows } from '../ui/StateBlocks'
import '../../styles/cockpit.css'

const PAGE_SIZE = 200
const MAX_PAGES = 10

type GapFilter = 'ALL' | CrossModuleKey

const MODULE_LABEL_MAP = Object.fromEntries(CROSS_MODULE_META.map((m) => [m.key, m.label])) as Record<
  CrossModuleKey,
  string
>

/** 四模块交叉渗透矩阵入参 */
interface CrossModuleViewProps {
  active?: boolean
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
}

/** 四模块交叉渗透矩阵视图：4×4 共现热力、模块数量健康度分布与精准推广缺口名单 */
export default function CrossModuleView({
  active = true,
  queryParams,
  refreshKey = 0,
  onLoadingChange,
  onLoaded,
  onSelectOrgan,
}: CrossModuleViewProps) {
  const [rows, setRows] = useState<OrganMatrixRowVO[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loading, setLoading] = useState(active)
  const [error, setError] = useState<string | null>(null)
  const [gapFilter, setGapFilter] = useState<GapFilter>('ALL')
  const [selectedPair, setSelectedPair] = useState<{
    has: CrossModuleKey
    missing: CrossModuleKey
  } | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(12)
  const [reloadKey, setReloadKey] = useState(0)
  const lastKeyRef = useRef('')
  const { palette, tooltip } = useChartPalette()
  const promoPanelRef = useRef<HTMLDivElement>(null)

  useEffect(() => () => onLoadingChange?.(false), [onLoadingChange])

  useEffect(() => {
    setPage(1)
  }, [gapFilter, selectedPair])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}|${reloadKey}`
    if (lastKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setError(null)
    onLoadingChange?.(true)
    const loadAll = async () => {
      const first = await fetchOrganMatrix(
        { ...queryParams, pageNum: 1, pageSize: PAGE_SIZE, sortBy: 'activeDesc' },
        { signal: controller.signal },
      )
      if (cancelled) return
      const collected = Array.isArray(first?.rows) ? [...first.rows] : []
      const total = Number(first?.total || collected.length)
      const totalPages = Math.min(MAX_PAGES, Math.ceil(total / PAGE_SIZE))
      let failedPages = 0
      if (totalPages > 1) {
        const rest = await Promise.allSettled(
          Array.from({ length: totalPages - 1 }, (_, i) =>
            fetchOrganMatrix(
              { ...queryParams, pageNum: i + 2, pageSize: PAGE_SIZE, sortBy: 'activeDesc' },
              { signal: controller.signal },
            ),
          ),
        )
        if (cancelled) return
        for (const res of rest) {
          if (res.status === 'fulfilled' && Array.isArray(res.value?.rows)) {
            collected.push(...res.value.rows)
          } else if (res.status === 'rejected') {
            failedPages += 1
          }
        }
      }
      setRows(collected)
      setTotalCount(total)
      if (failedPages > 0) {
        setError(`有 ${failedPages} 页矩阵明细拉取失败，当前聚合样本可能不完整，请点击重试`)
      } else {
        lastKeyRef.current = key
        onLoaded?.()
      }
    }
    void loadAll()
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setError(`交叉渗透聚合数据加载失败：${messageOf(err)}`)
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

  const metrics = useMemo(() => computeCrossModuleMetrics(rows), [rows])
  const isInitialLoading = loading && rows.length === 0

  const comboChartOption = useMemo<EChartOption | null>(() => {
    if (metrics.sampleSize === 0) return null
    return {
      tooltip: {
        ...tooltip,
        trigger: 'axis',
        axisPointer: { type: 'cross' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{
            axisValue?: string
            marker?: string
            seriesName?: string
            value?: number
          }>
          const title = list[0]?.axisValue ?? ''
          return [
            `<div style="font-weight:600;color:${TOOLTIP_INK.title};margin-bottom:4px">${escapeHtml(title)}</div>`,
            ...list.map(
              (p) =>
                `<div style="color:${TOOLTIP_INK.body}">${p.marker ?? ''}${escapeHtml(p.seriesName)}：<b>${p.seriesName?.includes('健康') ? Number(p.value || 0).toFixed(1) : formatNumber(p.value)}</b></div>`,
            ),
          ].join('')
        },
      },
      legend: { top: 0, textStyle: { color: palette.slate, fontSize: 12 } },
      grid: { left: 10, right: 16, top: 36, bottom: 24, containLabel: true },
      xAxis: {
        type: 'category',
        data: metrics.buckets.map((b) => `${b.moduleCount} 个模块`),
        axisLabel: { color: palette.slate, fontSize: 12 },
        axisLine: { lineStyle: { color: palette.line } },
      },
      yAxis: [
        {
          type: 'value',
          name: '园所数',
          nameTextStyle: { color: palette.muted, fontSize: 11 },
          splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
          axisLabel: { color: palette.muted, fontSize: 11 },
        },
        {
          type: 'value',
          name: '健康分',
          max: 100,
          nameTextStyle: { color: palette.muted, fontSize: 11 },
          splitLine: { show: false },
          axisLabel: { color: palette.muted, fontSize: 11 },
        },
      ],
      series: [
        {
          name: '园所数',
          type: 'bar',
          barMaxWidth: 32,
          itemStyle: { color: palette.info, borderRadius: CHART_BAR_RADIUS.top },
          data: metrics.buckets.map((b) => b.gardenCount),
        },
        {
          name: '平均健康分',
          type: 'line',
          yAxisIndex: 1,
          smooth: true,
          symbolSize: 7,
          itemStyle: { color: palette.brand },
          lineStyle: { width: 2.5, color: palette.brand },
          data: metrics.buckets.map((b) => b.avgHealthScore),
        },
      ],
    }
  }, [metrics, palette, tooltip])

  const comboChartRef = useEChart(comboChartOption)

  const filteredPromo = useMemo(() => {
    if (selectedPair) {
      return metrics.promoRows.filter(
        (item) => item.flags[selectedPair.has] && item.missingModules.includes(selectedPair.missing),
      )
    }
    if (gapFilter === 'ALL') return metrics.promoRows
    return metrics.promoRows.filter((item) => item.missingModules.includes(gapFilter))
  }, [metrics.promoRows, gapFilter, selectedPair])

  const clearSelection = () => {
    setSelectedPair(null)
    setGapFilter('ALL')
  }

  const handleCellClick = (has: CrossModuleKey, missing: CrossModuleKey) => {
    if (selectedPair?.has === has && selectedPair?.missing === missing) {
      clearSelection()
      return
    }
    setSelectedPair({ has, missing })
    setGapFilter(missing)
  }

  const handlePhotoNoZhjxClick = () => {
    setSelectedPair({ has: 'photo', missing: 'zhjx' })
    setGapFilter('zhjx')
    promoPanelRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }

  const columns = useMemo<ColumnsType<CrossPromoRow>>(
    () => [
      {
        title: '园所 / 所属机构',
        key: 'name',
        width: 230,
        ellipsis: true,
        render: (_, r) => {
          const fullText = displayText(r.organ.gardenName || r.organ.organName)
          return (
            <Tooltip title={fullText}>
              <Button
                type="link"
                size="small"
                aria-label={fullText}
                className="table-link-btn"
                onClick={() => onSelectOrgan(r.organ)}
              >
                {fullText}
              </Button>
            </Tooltip>
          )
        },
      },
      { title: '城市', key: 'city', width: 100, render: (_, r) => r.organ.cityName || '—' },
      {
        title: '负责人',
        key: 'salesperson',
        width: 100,
        render: (_, r) => r.organ.salesperson || '未分配',
      },
      {
        title: '优势模块',
        key: 'strong',
        width: 150,
        render: (_, r) => (
          <span className="tabular-nums">
            {MODULE_LABEL_MAP[r.strongModule]} ({formatNumber(r.strongCount)})
          </span>
        ),
      },
      {
        title: '待推广缺失模块',
        key: 'missing',
        width: 220,
        render: (_, r) => (
          <div className="flex-wrap-gap-8">
            {r.missingModules.map((key) => (
              <Tag key={key} color="warning">
                缺{MODULE_LABEL_MAP[key]}
              </Tag>
            ))}
          </div>
        ),
      },
      {
        title: '健康分',
        key: 'health',
        width: 90,
        align: 'right',
        sorter: (a, b) => Number(a.organ.healthScore || 0) - Number(b.organ.healthScore || 0),
        render: (_, r) => (
          <strong className="tabular-nums">{Number(r.organ.healthScore || 0).toFixed(1)}</strong>
        ),
      },
    ],
    [onSelectOrgan],
  )

  return (
    <div className="cockpit-shell">
      <div className="view-intro-bar">
        <div className="view-intro-bar__text">
          <span className="view-intro-bar__desc">
            基于园所矩阵实时聚合四大模块共现渗透率与模块数量健康度分布，圈选高潜交叉推广名单
            {totalCount > metrics.sampleSize && metrics.sampleSize > 0
              ? `（当前基于活跃排序前 ${formatNumber(metrics.sampleSize)} / 共 ${formatNumber(totalCount)} 所聚合）`
              : ''}
          </span>
        </div>
      </div>

      {error && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="交叉渗透数据加载异常"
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
          <div className="clean-kpi-card__head">四模块全用标杆园</div>
          <div className="clean-kpi-card__value tabular-nums">
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <AnimatedNumber value={metrics.fullModuleCount} suffix=" 所" />
            )}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading ? '—' : `占当前样本 ${metrics.fullModuleRate.toFixed(1)}%`}
          </div>
        </div>
        <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 1 } as CSSProperties}>
          <div className="clean-kpi-card__head">仅用单模块园所</div>
          <div className="clean-kpi-card__value tabular-nums">
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <AnimatedNumber value={metrics.singleModuleCount} suffix=" 所" />
            )}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading ? '—' : `零产出园所 ${formatNumber(metrics.zeroModuleCount)} 所`}
          </div>
        </div>
        <button
          type="button"
          className={`clean-kpi-card clean-kpi-card--interactive lux-card stagger-in${
            selectedPair?.has === 'photo' && selectedPair?.missing === 'zhjx'
              ? ' clean-kpi-card--selected'
              : ''
          }`}
          style={{ '--stagger-i': 2 } as CSSProperties}
          onClick={handlePhotoNoZhjxClick}
        >
          <div className="clean-kpi-card__head">
            <span>高潜推广（童影缺智慧教学）</span>
            <span className="clean-kpi-card__hint">筛出名单 ›</span>
          </div>
          <div className="clean-kpi-card__value tabular-nums text-brand">
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <AnimatedNumber value={metrics.photoNoZhjxCount} suffix=" 所" />
            )}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading ? '—' : '已用童影拾光但未用智慧教学，点击筛出名单'}
          </div>
        </button>
        <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 3 } as CSSProperties}>
          <div className="clean-kpi-card__head">全用 vs 单模块健康分差</div>
          <div className="clean-kpi-card__value tabular-nums text-success">
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <AnimatedNumber
                value={metrics.healthGap}
                decimals={1}
                prefix={metrics.healthGap >= 0 ? '+' : ''}
              />
            )}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading
              ? '—'
              : `全用 ${metrics.fullAvgHealth.toFixed(1)} vs 单模块 ${metrics.singleAvgHealth.toFixed(1)}`}
          </div>
        </div>
      </div>

      <div className="analytics-split-grid analytics-split-grid--75">
        <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 1 } as CSSProperties}>
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">4×4 模块共现渗透矩阵</div>
              <div className="cockpit-panel__subtitle">
                行表示“已使用该模块园所”，单元格为同时使用列模块占比；点击低渗透格筛选下方缺口名单
              </div>
            </div>
          </div>
          {loading && rows.length === 0 ? (
            <SkeletonRows rows={5} />
          ) : metrics.sampleSize === 0 ? (
            <EmptyBlock title="暂无交叉渗透样本数据" compact />
          ) : (
            <div className="cross-matrix-wrap">
              <table className="cross-matrix">
                <thead>
                  <tr>
                    <th>已使用 \ 同时使用</th>
                    {CROSS_MODULE_META.map((col) => (
                      <th key={col.key}>{col.short}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {CROSS_MODULE_META.map((rowMeta) => (
                    <tr key={rowMeta.key}>
                      <th>
                        <div>{rowMeta.label}</div>
                        <span className="cross-matrix__denom tabular-nums">
                          n={formatNumber(metrics.rowTotals[rowMeta.key])}
                        </span>
                      </th>
                      {CROSS_MODULE_META.map((colMeta) => {
                        const pct = metrics.matrix[rowMeta.key][colMeta.key]
                        const isSelf = rowMeta.key === colMeta.key
                        const isHigh = !isSelf && pct >= 70
                        const isMid = !isSelf && pct >= 40 && pct < 70
                        const isSelected =
                          selectedPair?.has === rowMeta.key && selectedPair?.missing === colMeta.key
                        const coCount = metrics.matrixCounts[rowMeta.key][colMeta.key]
                        const rowTotal = metrics.rowTotals[rowMeta.key]
                        const cellTitle = isSelf
                          ? `已用${rowMeta.label}的 ${formatNumber(rowTotal)} 所园自身覆盖率 ${pct.toFixed(1)}%`
                          : `已用${rowMeta.label}的 ${formatNumber(rowTotal)} 所园中，有 ${formatNumber(coCount)} 所同时使用${colMeta.label}（${pct.toFixed(1)}%）；点击筛选缺${colMeta.label}的 ${formatNumber(rowTotal - coCount)} 所`
                        return (
                          <td key={colMeta.key}>
                            <button
                              type="button"
                              disabled={isSelf}
                              aria-pressed={isSelected}
                              title={cellTitle}
                              className={`cross-matrix__cell${
                                isSelf
                                  ? ' cross-matrix__cell--self'
                                  : isHigh
                                    ? ' cross-matrix__cell--high'
                                    : isMid
                                      ? ' cross-matrix__cell--mid'
                                      : ' cross-matrix__cell--low'
                              }${isSelected ? ' cross-matrix__cell--selected' : ''}`}
                              onClick={() => handleCellClick(rowMeta.key, colMeta.key)}
                            >
                              <strong className="tabular-nums">{pct.toFixed(1)}%</strong>
                              <span className="tabular-nums">
                                {formatNumber(metrics.matrixCounts[rowMeta.key][colMeta.key])} 所
                              </span>
                            </button>
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 2 } as CSSProperties}>
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">模块数量与健康分分布</div>
              <div className="cockpit-panel__subtitle">柱状为园所数，折线为对应组平均健康分</div>
            </div>
          </div>
          {loading && rows.length === 0 ? (
            <SkeletonRows rows={5} />
          ) : !comboChartOption ? (
            <EmptyBlock title="暂无分布数据" compact />
          ) : (
            <div ref={comboChartRef} className="chart-box--standard" />
          )}
        </div>
      </div>

      <div
        className="cockpit-panel panel-stagger-in"
        style={{ '--stagger-i': 3 } as CSSProperties}
        ref={promoPanelRef}
      >
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">
              精准交叉推广名单 ({formatNumber(filteredPromo.length)})
            </div>
            <div className="cockpit-panel__subtitle">
              至少活跃使用 1 个模块但仍存在模块缺失的高潜园所
              {selectedPair && (
                <Tag
                  closable
                  color="default"
                  className="cross-combo-tag"
                  onClose={(event) => {
                    event.preventDefault()
                    clearSelection()
                  }}
                >
                  已选交叉组合：已用{MODULE_LABEL_MAP[selectedPair.has]} · 缺
                  {MODULE_LABEL_MAP[selectedPair.missing]}
                </Tag>
              )}
            </div>
          </div>
          <Segmented
            size="small"
            aria-label="按缺失模块筛选"
            value={gapFilter}
            onChange={(val) => {
              setGapFilter(val as GapFilter)
              setSelectedPair(null)
            }}
            options={[
              { label: '全部缺口', value: 'ALL' },
              { label: '缺智慧教学', value: 'zhjx' },
              { label: '缺成长档案', value: 'archive' },
              { label: '缺观察记录', value: 'observe' },
              { label: '缺童影拾光', value: 'photo' },
            ]}
          />
        </div>
        {loading && rows.length === 0 ? (
          <SkeletonRows rows={6} />
        ) : filteredPromo.length === 0 ? (
          <EmptyBlock title="当前筛选下无待推广缺口园所" compact />
        ) : (
          <Table<CrossPromoRow>
            size="small"
            rowKey={(r) => `${r.organ.organId}-${r.organ.gardenId ?? 0}`}
            columns={columns}
            dataSource={filteredPromo}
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
            scroll={{ x: 860 }}
          />
        )}
      </div>
    </div>
  )
}
