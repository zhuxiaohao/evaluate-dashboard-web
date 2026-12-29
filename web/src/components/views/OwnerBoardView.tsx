import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Alert, Button, Table, Tag, Tooltip, message } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { DownloadOutlined } from '@ant-design/icons'
import { exportSalespersonSummary, fetchSalespersonSummary } from '../../api/statistics'
import { TIER_LABELS } from '../../constants/copy'
import { CHART_BAR_RADIUS, TIER_HEX, TOOLTIP_INK } from '../../constants/theme'
import { useChartPalette } from '../../hooks/useChartPalette'
import { useMediaQuery } from '../../hooks/useMediaQuery'
import type { OrganModuleStatsQuery, SalespersonSummaryVO } from '../../types/statistics'
import { downloadBlob, exportFilename } from '../../utils/download'
import { asNumber, escapeHtml, formatCompactAxis, formatNumber, messageOf } from '../../utils/format'
import { useEChart, type EChartOption } from '../dashboard/echarts'
import AnimatedNumber from '../ui/AnimatedNumber'
import { EmptyBlock, KpiSkeleton, SkeletonRows } from '../ui/StateBlocks'
import '../../styles/cockpit.css'

/** 运营负责人绩效看板入参 */
interface OwnerBoardViewProps {
  active?: boolean
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  hasToken?: boolean
  onRefresh?: () => void
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
  onSelectOwner?: (salesperson: string) => void
}

/** 运营负责人绩效看板视图：健康分层堆叠分布、四模块产出贡献与 D 级跟进覆盖 */
export default function OwnerBoardView({
  active = true,
  queryParams,
  refreshKey = 0,
  hasToken = false,
  onLoadingChange,
  onLoaded,
  onSelectOwner,
}: OwnerBoardViewProps) {
  const [rows, setRows] = useState<SalespersonSummaryVO[]>([])
  const [loading, setLoading] = useState(active)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const lastKeyRef = useRef('')
  const isNarrowChart = useMediaQuery('(max-width: 900px)')
  const { palette, tooltip } = useChartPalette()

  useEffect(() => () => onLoadingChange?.(false), [onLoadingChange])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}|${reloadKey}`
    if (lastKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    onLoadingChange?.(true)
    fetchSalespersonSummary(queryParams, { signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        lastKeyRef.current = key
        setRows(Array.isArray(res) ? res : [])
        setError(null)
        onLoaded?.()
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setError(`负责人汇总加载失败：${messageOf(err)}`)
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

  const isInitialLoading = loading && rows.length === 0

  const summary = useMemo(() => {
    const totalOrgans = rows.reduce((s, r) => s + asNumber(r.totalOrgans), 0)
    const activeOrgans = rows.reduce((s, r) => s + asNumber(r.activeOrgans), 0)
    const tierAB = rows.reduce((s, r) => s + asNumber(r.tierA) + asNumber(r.tierB), 0)
    const tierD = rows.reduce((s, r) => s + asNumber(r.tierD), 0)
    const followedD = rows.reduce((s, r) => s + asNumber(r.followedDCount), 0)
    return {
      ownerCount: rows.length,
      totalOrgans,
      activeOrgans,
      activeRate: totalOrgans > 0 ? (activeOrgans / totalOrgans) * 100 : 0,
      abRate: totalOrgans > 0 ? (tierAB / totalOrgans) * 100 : 0,
      tierD,
      followedD,
      dFollowRate: tierD > 0 ? Math.min(100, (followedD / tierD) * 100) : null,
      hasRebound: rows.some((r) => r.reboundRate7d != null && Number.isFinite(Number(r.reboundRate7d))),
    }
  }, [rows])

  const sortedByTotal = useMemo(
    () => [...rows].sort((a, b) => asNumber(b.totalOrgans) - asNumber(a.totalOrgans)),
    [rows],
  )

  const tierStackOption = useMemo<EChartOption | null>(() => {
    if (sortedByTotal.length === 0) return null
    const chartRows = isNarrowChart ? [...sortedByTotal.slice(0, 12)].reverse() : sortedByTotal.slice(0, 12)
    const names = chartRows.map((r) => r.salesperson || '未分配')
    return {
      tooltip: {
        ...tooltip,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
        formatter: (params: unknown) => {
          const list = (Array.isArray(params) ? params : [params]) as Array<{
            axisValue?: string
            marker?: string
            seriesName?: string
            value?: number
          }>
          const title = list[0]?.axisValue ?? ''
          const lines = list.map(
            (p) =>
              `<div style="color:${TOOLTIP_INK.body}">${p.marker ?? ''}${escapeHtml(p.seriesName)}：<b>${formatNumber(p.value)}</b> 所</div>`,
          )
          return `<div style="font-weight:600;color:${TOOLTIP_INK.title};margin-bottom:4px">${escapeHtml(title)}</div>${lines.join('')}`
        },
      },
      legend: {
        top: 0,
        textStyle: { color: palette.slate, fontSize: 12 },
      },
      grid: { left: 10, right: 16, top: 34, bottom: 26, containLabel: true },
      xAxis: isNarrowChart
        ? {
            type: 'value',
            splitNumber: 3,
            splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
            axisLabel: {
              color: palette.muted,
              fontSize: 11,
              hideOverlap: true,
              formatter: formatCompactAxis,
            },
          }
        : {
            type: 'category',
            data: names,
            axisLabel: {
              color: palette.slate,
              fontSize: 12,
              interval: 0,
              width: 72,
              overflow: 'truncate',
            },
            axisLine: { lineStyle: { color: palette.line } },
          },
      yAxis: isNarrowChart
        ? {
            type: 'category',
            data: names,
            axisLabel: { color: palette.slate, fontSize: 12, width: 64, overflow: 'truncate' },
            axisLine: { lineStyle: { color: palette.line } },
          }
        : {
            type: 'value',
            splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
            axisLabel: {
              color: palette.muted,
              fontSize: 11,
              hideOverlap: true,
              formatter: formatCompactAxis,
            },
          },
      series: [
        {
          name: TIER_LABELS.A,
          type: 'bar',
          stack: 'tier',
          barMaxWidth: isNarrowChart ? 16 : 28,
          itemStyle: { color: TIER_HEX.A },
          data: chartRows.map((r) => asNumber(r.tierA)),
        },
        {
          name: TIER_LABELS.B,
          type: 'bar',
          stack: 'tier',
          barMaxWidth: isNarrowChart ? 16 : 28,
          itemStyle: { color: TIER_HEX.B },
          data: chartRows.map((r) => asNumber(r.tierB)),
        },
        {
          name: TIER_LABELS.C,
          type: 'bar',
          stack: 'tier',
          barMaxWidth: isNarrowChart ? 16 : 28,
          itemStyle: { color: TIER_HEX.C },
          data: chartRows.map((r) => asNumber(r.tierC)),
        },
        {
          name: TIER_LABELS.D,
          type: 'bar',
          stack: 'tier',
          barMaxWidth: isNarrowChart ? 16 : 28,
          itemStyle: {
            color: palette.danger,
            borderRadius: isNarrowChart ? CHART_BAR_RADIUS.right : CHART_BAR_RADIUS.top,
          },
          data: chartRows.map((r) => asNumber(r.tierD)),
        },
      ],
    }
  }, [sortedByTotal, isNarrowChart, palette, tooltip])

  const tierStackRef = useEChart(tierStackOption)

  const outputRank = useMemo(() => {
    return [...rows]
      .map((r) => ({
        row: r,
        totalOps:
          asNumber(r.tysgCount) + asNumber(r.gcjlCount) + asNumber(r.jncCount) + asNumber(r.zhjxCount),
      }))
      .sort((a, b) => b.totalOps - a.totalOps)
      .slice(0, 8)
  }, [rows])

  const handleExport = () => {
    if (!hasToken) {
      message.warning('请先登录正式账号后再导出')
      return
    }
    setExporting(true)
    void exportSalespersonSummary(queryParams)
      .then((blob) => downloadBlob(blob, exportFilename('运营负责人汇总', 'xlsx')))
      .then(() => message.success('负责人汇总已开始下载'))
      .catch((err: unknown) => message.error(messageOf(err) || '导出失败'))
      .finally(() => setExporting(false))
  }

  const columns = useMemo<ColumnsType<SalespersonSummaryVO>>(
    () => [
      {
        title: '负责人',
        dataIndex: 'salesperson',
        width: 120,
        render: (v: string) => <strong className="text-ink">{v || '未分配'}</strong>,
      },
      {
        title: '负责园数',
        dataIndex: 'totalOrgans',
        width: 96,
        align: 'right',
        sorter: (a, b) => asNumber(a.totalOrgans) - asNumber(b.totalOrgans),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '活跃园数',
        dataIndex: 'activeOrgans',
        width: 96,
        align: 'right',
        sorter: (a, b) => asNumber(a.activeOrgans) - asNumber(b.activeOrgans),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: 'A/B 级占比',
        key: 'abRate',
        width: 110,
        align: 'right',
        render: (_, r) => {
          const total = asNumber(r.totalOrgans)
          const pct = total > 0 ? ((asNumber(r.tierA) + asNumber(r.tierB)) / total) * 100 : 0
          return <span className="tabular-nums">{pct.toFixed(1)}%</span>
        },
      },
      {
        title: 'C/D 预警数',
        key: 'cdCount',
        width: 105,
        align: 'right',
        render: (_, r) => (
          <Tag color={asNumber(r.tierD) > 0 ? 'error' : asNumber(r.tierC) > 0 ? 'warning' : 'success'}>
            {formatNumber(asNumber(r.tierC) + asNumber(r.tierD))}
          </Tag>
        ),
      },
      {
        title: 'D 级已跟进',
        dataIndex: 'followedDCount',
        width: 105,
        align: 'right',
        render: (v?: number, r?: SalespersonSummaryVO) => (
          <span className="tabular-nums">
            {formatNumber(v)} / {formatNumber(r?.tierD)}
          </span>
        ),
      },
      {
        title: '四模块总产出',
        key: 'totalOps',
        width: 120,
        align: 'right',
        sorter: (a, b) =>
          asNumber(a.tysgCount) +
          asNumber(a.gcjlCount) +
          asNumber(a.jncCount) +
          asNumber(a.zhjxCount) -
          (asNumber(b.tysgCount) + asNumber(b.gcjlCount) + asNumber(b.jncCount) + asNumber(b.zhjxCount)),
        render: (_, r) => (
          <strong className="tabular-nums">
            {formatNumber(
              asNumber(r.tysgCount) + asNumber(r.gcjlCount) + asNumber(r.jncCount) + asNumber(r.zhjxCount),
            )}
          </strong>
        ),
      },
      {
        title: 'AI 调用数',
        dataIndex: 'aiUseCount',
        width: 100,
        align: 'right',
        sorter: (a, b) => asNumber(a.aiUseCount) - asNumber(b.aiUseCount),
        render: (v?: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      ...(summary.hasRebound
        ? [
            {
              title: '7 日回升率',
              dataIndex: 'reboundRate7d',
              width: 105,
              align: 'right' as const,
              render: (v?: number | null) => (
                <span className="tabular-nums">
                  {v != null && Number.isFinite(Number(v)) ? `${Number(v).toFixed(1)}%` : '—'}
                </span>
              ),
            },
          ]
        : []),
      {
        title: '操作',
        width: 120,
        align: 'center',
        render: (_, r) => (
          <Button
            type="link"
            size="small"
            disabled={!onSelectOwner || !r.salesperson}
            onClick={() => onSelectOwner?.(r.salesperson)}
          >
            查看名下园所
          </Button>
        ),
      },
    ],
    [onSelectOwner, summary.hasRebound],
  )

  return (
    <div className="cockpit-shell">
      <div className="view-intro-bar">
        <div className="view-intro-bar__text">
          <span className="view-intro-bar__desc">
            对比各运营负责人名下园所健康分层、四模块产出贡献与 D 级待跟进覆盖率
          </span>
        </div>
        <div className="view-intro-bar__actions">
          <Button size="small" icon={<DownloadOutlined />} loading={exporting} onClick={handleExport}>
            导出负责人汇总
          </Button>
        </div>
      </div>

      {error && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="负责人绩效数据加载异常"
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
          <div className="clean-kpi-card__head">在岗运营负责人</div>
          <div className="clean-kpi-card__value tabular-nums">
            {isInitialLoading ? <KpiSkeleton /> : <AnimatedNumber value={summary.ownerCount} suffix=" 人" />}
          </div>
          <div className="clean-kpi-card__sub">{isInitialLoading ? '—' : '覆盖当前筛选全部负责人'}</div>
        </div>
        <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 1 } as CSSProperties}>
          <div className="clean-kpi-card__head">负责在营园所 / 活跃占比</div>
          <div className="clean-kpi-card__value tabular-nums">
            {isInitialLoading ? <KpiSkeleton /> : <AnimatedNumber value={summary.totalOrgans} suffix=" 所" />}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading
              ? '—'
              : `活跃 ${formatNumber(summary.activeOrgans)} 所（${summary.activeRate.toFixed(1)}%）`}
          </div>
        </div>
        <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 2 } as CSSProperties}>
          <div className="clean-kpi-card__head">团队 A/B 级健康占比</div>
          <div className="clean-kpi-card__value tabular-nums text-success">
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <AnimatedNumber value={summary.abRate} decimals={1} suffix="%" />
            )}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading ? '—' : `D 级待跟进 ${formatNumber(summary.tierD)} 所`}
          </div>
        </div>
        <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 3 } as CSSProperties}>
          <div className="clean-kpi-card__head">D 级待跟进覆盖率</div>
          <div className="clean-kpi-card__value tabular-nums">
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : summary.dFollowRate === null ? (
              '—'
            ) : (
              <AnimatedNumber value={summary.dFollowRate} decimals={1} suffix="%" />
            )}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading
              ? '—'
              : `已跟进 ${formatNumber(summary.followedD)} / 当前 D 级 ${formatNumber(summary.tierD)} 所`}
          </div>
        </div>
      </div>

      <div className="analytics-split-grid analytics-split-grid--75">
        <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 1 } as CSSProperties}>
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">负责人园所健康分层分布</div>
              <div className="cockpit-panel__subtitle">按负责人展示 A/B/C/D 四级园所数量堆叠对比</div>
            </div>
          </div>
          {loading && rows.length === 0 ? (
            <SkeletonRows rows={6} />
          ) : !tierStackOption ? (
            <EmptyBlock title="暂无负责人分层数据" compact />
          ) : (
            <div ref={tierStackRef} className="chart-box--standard" />
          )}
        </div>

        <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 2 } as CSSProperties}>
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">四模块产出贡献排行</div>
              <div className="cockpit-panel__subtitle">按负责人统计童影、观察、档案、智慧教学及 AI 调用</div>
            </div>
          </div>
          {loading && outputRank.length === 0 ? (
            <SkeletonRows rows={5} />
          ) : outputRank.length === 0 ? (
            <EmptyBlock title="暂无产出贡献数据" compact />
          ) : (
            <div className="diag-list">
              {outputRank.map(({ row, totalOps }, idx) => (
                <div key={row.salesperson || `owner-${idx}`} className="diag-list__item">
                  <div className="diag-list__main">
                    <div className="diag-list__title">{row.salesperson || '未分配'}</div>
                    <div className="diag-list__meta tabular-nums">
                      <Tooltip title="童影拾光">
                        <span>拾</span>
                      </Tooltip>{' '}
                      {formatNumber(row.tysgCount)} ·{' '}
                      <Tooltip title="观察记录">
                        <span>观</span>
                      </Tooltip>{' '}
                      {formatNumber(row.gcjlCount)} ·{' '}
                      <Tooltip title="成长档案">
                        <span>档</span>
                      </Tooltip>{' '}
                      {formatNumber(row.jncCount)} ·{' '}
                      <Tooltip title="智慧教学">
                        <span>教</span>
                      </Tooltip>{' '}
                      {formatNumber(row.zhjxCount)}
                    </div>
                  </div>
                  <div className="diag-list__stat tabular-nums">
                    <strong className="text-ink">{formatNumber(totalOps)}</strong>
                    <span className="fs-label text-muted">AI {formatNumber(row.aiUseCount)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 3 } as CSSProperties}>
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">负责人绩效明细表</div>
            <div className="cockpit-panel__subtitle">点击「查看名下园所」将自动带入负责人筛选并跳转明细</div>
          </div>
        </div>
        {loading && rows.length === 0 ? (
          <SkeletonRows rows={6} />
        ) : rows.length === 0 ? (
          <EmptyBlock title="当前筛选范围暂无负责人数据" compact />
        ) : (
          <Table<SalespersonSummaryVO>
            size="small"
            rowKey={(r) => r.salesperson || 'unassigned'}
            columns={columns}
            dataSource={sortedByTotal}
            pagination={{ pageSize: 15, showSizeChanger: true }}
            scroll={{ x: 960 }}
          />
        )}
      </div>
    </div>
  )
}
