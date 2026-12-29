import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Alert, Button, Progress, Segmented, Table, Tag, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { CheckCircleOutlined, ClockCircleOutlined } from '@ant-design/icons'
import { fetchOrganOnboarding } from '../../api/statistics'
import { CSS_PALETTE, TOOLTIP_INK } from '../../constants/theme'
import { useChartPalette } from '../../hooks/useChartPalette'
import type {
  OnboardingGardenRowVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganOnboardingVO,
} from '../../types/statistics'
import { escapeHtml, formatNumber, messageOf } from '../../utils/format'
import { useEChart, type EChartOption } from '../dashboard/echarts'
import AnimatedNumber from '../ui/AnimatedNumber'
import { EmptyBlock, KpiSkeleton, SkeletonRows } from '../ui/StateBlocks'
import '../../styles/cockpit.css'

type StageFilter = 'ALL' | OnboardingGardenRowVO['stageStatus']

const STAGE_META: Record<OnboardingGardenRowVO['stageStatus'], { label: string; color: string }> = {
  ACTIVATED: { label: '已激活达标', color: 'success' },
  IN_PROGRESS: { label: '正常推进中', color: 'processing' },
  LAGGING: { label: '激活滞后', color: 'warning' },
  STALLED: { label: '冷启动停滞', color: 'error' },
}

/** 新园 30 天冷启动激活看板入参 */
interface OnboardingViewProps {
  active?: boolean
  queryParams: OrganModuleStatsQuery
  /** 可选：当前已加载的园所矩阵列表，用于下钻时优先透传真实指标 */
  matrix?: OrganMatrixRowVO[]
  refreshKey?: number
  onRefresh?: () => void
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
  onSelectOrgan?: (organ: OrganMatrixRowVO) => void
}

function renderMilestoneFlag(done: boolean) {
  return done ? (
    <CheckCircleOutlined style={{ color: CSS_PALETTE.success }} aria-label="已完成" />
  ) : (
    <ClockCircleOutlined style={{ color: CSS_PALETTE.muted }} aria-label="未完成" />
  )
}

/** 新园 30 天冷启动激活看板：里程碑漏斗、新老留存对比与停滞预警明细 */
export default function OnboardingView({
  active = true,
  queryParams,
  matrix,
  refreshKey = 0,
  onRefresh,
  onLoadingChange,
  onLoaded,
  onSelectOrgan,
}: OnboardingViewProps) {
  const [windowDays, setWindowDays] = useState<number>(30)
  const [stageFilter, setStageFilter] = useState<StageFilter>('ALL')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(12)
  const [data, setData] = useState<OrganOnboardingVO | null>(null)
  const [loading, setLoading] = useState(active)
  const [error, setError] = useState<string | null>(null)
  const lastKeyRef = useRef('')
  const tablePanelRef = useRef<HTMLDivElement>(null)
  const { palette, tooltip } = useChartPalette()

  useEffect(() => {
    setPage(1)
  }, [stageFilter, windowDays])

  useEffect(() => {
    if (!active) return
    const scope: OrganModuleStatsQuery & { windowDays: number } = {
      salesperson: queryParams.salesperson,
      cityName: queryParams.cityName,
      organName: queryParams.organName,
      gardenName: queryParams.gardenName,
      organId: queryParams.organId,
      gardenId: queryParams.gardenId,
      windowDays,
    }
    const key = `${JSON.stringify(scope)}|${refreshKey}`
    if (lastKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    onLoadingChange?.(true)
    fetchOrganOnboarding(scope, { signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        lastKeyRef.current = key
        setData(res ?? null)
        setError(null)
        onLoaded?.()
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setData(null)
        setError(`新园冷启动数据加载失败：${messageOf(err)}`)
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
  }, [active, queryParams, windowDays, refreshKey, onLoadingChange, onLoaded])

  const retentionOption = useMemo<EChartOption | null>(() => {
    const list = data?.retentionCompare ?? []
    if (list.length === 0) return null
    return {
      tooltip: {
        ...tooltip,
        trigger: 'axis',
        formatter: (params: unknown) => {
          const items = (Array.isArray(params) ? params : [params]) as Array<{
            axisValue?: string
            marker?: string
            seriesName?: string
            value?: number
          }>
          const title = items[0]?.axisValue ?? ''
          return [
            `<div style="font-weight:600;color:${TOOLTIP_INK.title};margin-bottom:4px">${escapeHtml(title)}</div>`,
            ...items.map(
              (it) =>
                `<div style="color:${TOOLTIP_INK.body}">${it.marker ?? ''}${escapeHtml(it.seriesName)}：<b>${Number(it.value || 0).toFixed(1)}%</b></div>`,
            ),
          ].join('')
        },
      },
      legend: { top: 0, textStyle: { color: palette.slate, fontSize: 12 } },
      grid: { left: 10, right: 16, top: 34, bottom: 24, containLabel: true },
      xAxis: {
        type: 'category',
        data: list.map((p) => `D${p.dayOffset}`),
        axisLabel: { color: palette.slate, fontSize: 12 },
        axisLine: { lineStyle: { color: palette.line } },
      },
      yAxis: {
        type: 'value',
        max: 100,
        axisLabel: { color: palette.muted, fontSize: 11, formatter: '{value}%' },
        splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
      },
      series: [
        {
          name: '新开通园所留存',
          type: 'line',
          smooth: true,
          symbolSize: 7,
          itemStyle: { color: palette.brand },
          lineStyle: { width: 2.5, color: palette.brand },
          data: list.map((p) => p.newOrganRetention),
        },
        {
          name: '成熟园所基线',
          type: 'line',
          smooth: true,
          symbolSize: 6,
          itemStyle: { color: palette.teal },
          lineStyle: { width: 2, type: 'dashed', color: palette.teal },
          data: list.map((p) => p.matureOrganRetention),
        },
      ],
    }
  }, [data?.retentionCompare, palette, tooltip])

  const retentionRef = useEChart(retentionOption)

  const isInitialLoading = loading && !data

  const filteredGardens = useMemo(() => {
    const list = data?.gardens ?? []
    if (stageFilter === 'ALL') return list
    return list.filter((g) => g.stageStatus === stageFilter)
  }, [data?.gardens, stageFilter])

  const handleStageCardClick = (filter: StageFilter) => {
    setStageFilter(filter)
    tablePanelRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }

  const columns = useMemo<ColumnsType<OnboardingGardenRowVO>>(
    () => [
      {
        title: '新开园所',
        dataIndex: 'organName',
        width: 230,
        ellipsis: true,
        render: (name: string, r) => (
          <Tooltip title="查看该园全量使用明细">
            <Button
              type="link"
              size="small"
              className="table-link-btn"
              disabled={!onSelectOrgan}
              onClick={() => {
                if (!onSelectOrgan) return
                const matched = matrix?.find((m) => String(m.organId) === String(r.organId))
                if (matched) {
                  onSelectOrgan(matched)
                  return
                }
                onSelectOrgan({
                  organId: r.organId,
                  organName: name,
                  provinceName: r.province,
                  cityName: r.city,
                  areaName: '',
                  createByName: '',
                  salesperson: r.salesperson,
                  branchGardenQuantity: 1,
                  healthScore: 0,
                  healthTier: r.stageStatus === 'ACTIVATED' ? 'A' : r.stageStatus === 'STALLED' ? 'D' : 'C',
                  loginCount: 0,
                  zhjxCount: 0,
                  tysgRecordCount: 0,
                  tysgPhotoCount: 0,
                  tysgVideoCount: 0,
                  jncPageCount: 0,
                  jncAiCount: 0,
                  gcjlCount: 0,
                })
              }}
            >
              {name}
            </Button>
          </Tooltip>
        ),
      },
      { title: '城市', dataIndex: 'city', width: 100, render: (v?: string) => v || '—' },
      { title: '负责人', dataIndex: 'salesperson', width: 96, render: (v?: string) => v || '未分配' },
      {
        title: '开通日期 / 天数',
        key: 'opened',
        width: 145,
        sorter: (a, b) => a.openedDays - b.openedDays,
        render: (_, r) => (
          <span className="tabular-nums">
            {r.openedAt}（{r.openedDays}天）
          </span>
        ),
      },
      {
        title: 'D1 建班',
        dataIndex: 'classSetupDone',
        width: 82,
        align: 'center',
        render: (v: boolean) => renderMilestoneFlag(v),
      },
      {
        title: 'D7 绑家长',
        dataIndex: 'parentBindDone',
        width: 90,
        align: 'center',
        render: (v: boolean) => renderMilestoneFlag(v),
      },
      {
        title: 'D14 首内容',
        dataIndex: 'firstContentDone',
        width: 96,
        align: 'center',
        render: (v: boolean) => renderMilestoneFlag(v),
      },
      {
        title: 'D30 智慧教学',
        dataIndex: 'firstZhjxDone',
        width: 108,
        align: 'center',
        render: (v: boolean) => renderMilestoneFlag(v),
      },
      {
        title: '冷启动阶段',
        dataIndex: 'stageStatus',
        width: 118,
        align: 'center',
        render: (s: OnboardingGardenRowVO['stageStatus']) => (
          <Tag color={STAGE_META[s].color}>{STAGE_META[s].label}</Tag>
        ),
      },
    ],
    [matrix, onSelectOrgan],
  )

  return (
    <div className="cockpit-shell">
      <div className="view-intro-bar">
        <div className="view-intro-bar__text">
          <span className="view-intro-bar__desc">
            跟踪近 {windowDays} 天新开通园所建班、绑家长、首内容与首次智慧教学里程碑，及时干预停滞园所
          </span>
        </div>
        <div className="view-intro-bar__actions">
          <Segmented
            size="small"
            aria-label="新园开通观察窗口"
            value={windowDays}
            onChange={(val) => setWindowDays(Number(val))}
            options={[
              { label: '近 14 天', value: 14 },
              { label: '近 30 天', value: 30 },
              { label: '近 60 天', value: 60 },
              { label: '近 90 天', value: 90 },
            ]}
          />
        </div>
      </div>

      {error && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="新园冷启动数据加载异常"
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

      <div className="kpi-grid">
        <button
          type="button"
          className={`clean-kpi-card clean-kpi-card--interactive lux-card stagger-in${
            stageFilter === 'ALL' ? ' clean-kpi-card--selected' : ''
          }`}
          style={{ '--stagger-i': 0 } as CSSProperties}
          aria-pressed={stageFilter === 'ALL'}
          onClick={() => handleStageCardClick('ALL')}
        >
          <div className="clean-kpi-card__head">
            <span>窗口期新开园所</span>
            <span className="clean-kpi-card__hint">查看全部 ›</span>
          </div>
          <div className="clean-kpi-card__value tabular-nums">
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <AnimatedNumber value={data?.totalNewOrgans ?? 0} suffix=" 所" />
            )}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading
              ? '—'
              : `观察窗口：近 ${windowDays} 天${stageFilter === 'ALL' ? ' · 当前筛选：全部' : ''}`}
          </div>
        </button>
        <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 1 } as CSSProperties}>
          <div className="clean-kpi-card__head">D7 激活达标率</div>
          <div className="clean-kpi-card__value tabular-nums">
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <AnimatedNumber value={data?.day7ActivatedRate ?? 0} decimals={1} suffix="%" />
            )}
          </div>
          <div className="clean-kpi-card__sub">{isInitialLoading ? '—' : '开通满 7 天且完成建班与活跃'}</div>
        </div>
        <button
          type="button"
          className={`clean-kpi-card clean-kpi-card--interactive lux-card stagger-in${
            stageFilter === 'ACTIVATED' ? ' clean-kpi-card--selected' : ''
          }`}
          style={{ '--stagger-i': 2 } as CSSProperties}
          aria-pressed={stageFilter === 'ACTIVATED'}
          onClick={() => handleStageCardClick('ACTIVATED')}
        >
          <div className="clean-kpi-card__head">
            <span>全模块打通率</span>
            <span className="clean-kpi-card__hint">筛出名单 ›</span>
          </div>
          <div className="clean-kpi-card__value tabular-nums" style={{ color: CSS_PALETTE.success }}>
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <AnimatedNumber value={data?.day30FullModuleRate ?? 0} decimals={1} suffix="%" />
            )}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading
              ? '—'
              : `${stageFilter === 'ACTIVATED' ? '当前筛选：全模块达标 · ' : ''}完成建班/绑定/内容/智慧教学`}
          </div>
        </button>
        <button
          type="button"
          className={`clean-kpi-card clean-kpi-card--interactive lux-card stagger-in${
            stageFilter === 'STALLED' ? ' clean-kpi-card--selected' : ''
          }`}
          style={{ '--stagger-i': 3 } as CSSProperties}
          aria-pressed={stageFilter === 'STALLED'}
          onClick={() => handleStageCardClick('STALLED')}
        >
          <div className="clean-kpi-card__head">
            <span>冷启动停滞预警</span>
            <span className="clean-kpi-card__hint">筛出名单 ›</span>
          </div>
          <div
            className="clean-kpi-card__value tabular-nums"
            style={{
              color: (data?.stalledOrganCount ?? 0) > 0 ? CSS_PALETTE.danger : CSS_PALETTE.success,
            }}
          >
            {isInitialLoading ? (
              <KpiSkeleton />
            ) : (
              <AnimatedNumber value={data?.stalledOrganCount ?? 0} suffix=" 所" />
            )}
          </div>
          <div className="clean-kpi-card__sub">
            {isInitialLoading
              ? '—'
              : `${stageFilter === 'STALLED' ? '当前筛选：冷启动停滞 · ' : ''}超 7 天未建班或超 14 天零内容`}
          </div>
        </button>
      </div>

      <div className="analytics-split-grid analytics-split-grid--75">
        <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 1 } as CSSProperties}>
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">新园 vs 成熟园活跃留存对比</div>
              <div className="cockpit-panel__subtitle">对比 D1 / D3 / D7 / D14 / D21 / D30 活跃留存曲线</div>
            </div>
          </div>
          {loading && !data ? (
            <SkeletonRows rows={6} />
          ) : !retentionOption ? (
            <EmptyBlock title="暂无留存对比数据" compact />
          ) : (
            <div ref={retentionRef} className="chart-box--standard" />
          )}
        </div>

        <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 2 } as CSSProperties}>
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">5 步冷启动激活里程碑</div>
              <div className="cockpit-panel__subtitle">从建班导入到首次使用智慧教学的逐级达成率</div>
            </div>
          </div>
          {loading && !data ? (
            <SkeletonRows rows={5} />
          ) : (
            <div className="diag-list">
              {(data?.milestones ?? []).map((step) => (
                <div
                  key={step.stepKey}
                  className="diag-list__item"
                  style={{ flexDirection: 'column', alignItems: 'stretch' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                    <strong style={{ color: CSS_PALETTE.ink, fontSize: 13 }}>{step.stepLabel}</strong>
                    <span className="tabular-nums" style={{ color: CSS_PALETTE.slate, fontSize: 12 }}>
                      {formatNumber(step.reachedCount)} / {formatNumber(step.totalCount)}（
                      {Number(step.rate ?? 0).toFixed(1)}%）
                    </span>
                  </div>
                  <Progress
                    aria-label={step.stepLabel}
                    percent={Math.min(100, Math.round(step.rate))}
                    size="small"
                    showInfo={false}
                    strokeColor={step.rate >= 60 ? CSS_PALETTE.brand : CSS_PALETTE.warning}
                    trailColor={CSS_PALETTE.lineSoft}
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div
        className="cockpit-panel panel-stagger-in"
        style={{ '--stagger-i': 3 } as CSSProperties}
        ref={tablePanelRef}
      >
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">
              新开园所冷启动明细 ({formatNumber(filteredGardens.length)})
            </div>
            <div className="cockpit-panel__subtitle">点击园所名可打开详情抽屉查看完整数据</div>
          </div>
          <Segmented
            size="small"
            aria-label="按冷启动阶段筛选"
            value={stageFilter}
            onChange={(val) => setStageFilter(val as StageFilter)}
            options={[
              { label: '全部', value: 'ALL' },
              { label: '停滞预警', value: 'STALLED' },
              { label: '滞后', value: 'LAGGING' },
              { label: '推进中', value: 'IN_PROGRESS' },
              { label: '已达标', value: 'ACTIVATED' },
            ]}
          />
        </div>
        {loading && !data ? (
          <SkeletonRows rows={6} />
        ) : filteredGardens.length === 0 ? (
          <EmptyBlock title="当前观察窗口内暂无符合条件的新开园所" compact />
        ) : (
          <Table<OnboardingGardenRowVO>
            size="small"
            rowKey={(r) => `${r.organId}-${r.openedAt}-${r.organName}`}
            columns={columns}
            dataSource={filteredGardens}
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
            scroll={{ x: 960 }}
          />
        )}
      </div>
    </div>
  )
}
