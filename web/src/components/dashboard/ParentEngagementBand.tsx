import { useMemo } from 'react'
import { Progress, Tag, Tooltip } from 'antd'
import type { ParentEngagementVO, ParentEngagementTrendVO } from '../../types/statistics'
import { GROUP_COPY } from '../../constants/copy'
import { CHART_BAR_RADIUS, hexToRgba, CSS_PALETTE } from '../../constants/theme'
import { useChartPalette } from '../../hooks/useChartPalette'
import { formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import { useEChart, type EChartOption } from './echarts'

interface ParentEngagementBandProps {
  engagement: ParentEngagementVO | null
  trend: ParentEngagementTrendVO[]
  loading: boolean
  fallbackActiveParents?: number
}

const PENDING = 'PENDING_TRACKING'

export default function ParentEngagementBand({
  engagement,
  trend,
  loading,
  fallbackActiveParents = 0,
}: ParentEngagementBandProps) {
  const { palette, tooltip } = useChartPalette()
  const effectiveParentMau =
    (engagement?.parentMau ?? 0) > 0 ? (engagement?.parentMau ?? 0) : fallbackActiveParents
  /**
   * 统计周期内既没有家长端行为埋点、也没有家长日活：这是「范围内确实没人用家长端」，
   * 不是「埋点没接入」，文案不能说成待接入，否则会被读成功能没做完。
   */
  const pending = !engagement || (engagement.dataStatus === PENDING && effectiveParentMau <= 0)
  /** 家长端行为埋点未覆盖本园，活跃家长数来自网关日活口径，内容打开类指标不可信 */
  const dailyActiveOnly = !pending && engagement?.behaviorSource === 'DAILY_ACTIVE'
  const supplyTotal = (engagement?.parentVisibleRecordCount ?? 0) + (engagement?.publishedPageCount ?? 0)
  const sortedTrend = useMemo(
    () => [...trend].sort((a, b) => String(a.statPeriod).localeCompare(String(b.statPeriod))),
    [trend],
  )
  const trendOption = useMemo<EChartOption | null>(() => {
    if (!sortedTrend.length || supplyTotal <= 0) return null
    const periods = sortedTrend.map((t) => t.statPeriod)
    const homeShareData = sortedTrend.map((t) => t.homeShareCount ?? 0)
    const supplyData = sortedTrend.map((t) => (t.parentVisibleRecordCount ?? 0) + (t.publishedPageCount ?? 0))
    const activeData = sortedTrend.map((t) => t.parentActiveCount ?? 0)
    const viewData = sortedTrend.map((t) => t.contentViewCount ?? 0)
    const series: EChartOption['series'] = [
      {
        name: '内容供给(篇/页)',
        type: 'bar',
        yAxisIndex: 0,
        barMaxWidth: 20,
        itemStyle: { color: hexToRgba(palette.teal, 0.85), borderRadius: CHART_BAR_RADIUS.top },
        data: supplyData,
      },
      {
        name: '在家分享(条)',
        type: 'bar',
        yAxisIndex: 0,
        barMaxWidth: 16,
        itemStyle: { color: hexToRgba(palette.brand, 0.78), borderRadius: CHART_BAR_RADIUS.top },
        data: homeShareData,
      },
      ...(!pending && !dailyActiveOnly
        ? [
            {
              name: '活跃家长数',
              type: 'line' as const,
              yAxisIndex: 1,
              smooth: true,
              symbolSize: 5,
              lineStyle: { width: 2, color: palette.brand },
              itemStyle: { color: palette.brand },
              data: activeData,
            },
            {
              name: '内容打开次数',
              type: 'line' as const,
              yAxisIndex: 1,
              smooth: true,
              symbolSize: 5,
              lineStyle: { width: 2, color: palette.warning },
              itemStyle: { color: palette.warning },
              data: viewData,
            },
          ]
        : []),
    ]
    return {
      animationDuration: 300,
      tooltip: {
        ...tooltip,
        trigger: 'axis',
        axisPointer: { type: 'shadow' },
      },
      legend: {
        type: 'scroll',
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: palette.slate, fontSize: 11 },
      },
      grid: { left: 12, right: pending ? 16 : 18, top: 34, bottom: 24, containLabel: true },
      xAxis: {
        type: 'category',
        data: periods,
        axisLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontSize: 11, hideOverlap: true },
      },
      yAxis: pending
        ? [
            {
              type: 'value',
              minInterval: 1,
              splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
              axisLabel: { color: palette.muted, fontSize: 11 },
            },
          ]
        : [
            {
              type: 'value',
              minInterval: 1,
              splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
              axisLabel: { color: palette.muted, fontSize: 11 },
            },
            {
              type: 'value',
              minInterval: 1,
              splitLine: { show: false },
              axisLabel: { color: palette.brand, fontSize: 11 },
            },
          ],
      series,
    }
  }, [sortedTrend, supplyTotal, pending, dailyActiveOnly, palette, tooltip])
  const trendChartRef = useEChart(trendOption)

  const readyCards = [
    {
      label: '在园学生',
      value: formatNumber(engagement?.studentCount),
      unit: '人',
      hint: '统计范围内在园学生数',
    },
    {
      label: '家长绑定率',
      value: (engagement?.bindRate ?? 0).toFixed(1),
      unit: '%',
      hint: '绑定率 = 已绑定家长的学生数 / 在园学生数 × 100',
    },
    {
      label: '家长可见内容',
      value: formatNumber(engagement?.parentVisibleRecordCount),
      unit: '篇',
      hint: GROUP_COPY.parentVisibleHint,
    },
    {
      label: '成长档案发布页',
      value: formatNumber(engagement?.publishedPageCount),
      unit: '页',
      hint: '成长档案中已发布的页面数',
    },
    {
      label: '在家分享（家长上传）',
      value: formatNumber(engagement?.homeShareCount),
      unit: '篇',
      hint: '童影拾光中家长上传的在家分享篇数',
    },
  ]

  /**
   * 家长端行为四项：没有行为记录时也照常出这四张卡，值显示「—」并在下面补一行说明，
   * 让「哪些指标依赖家长端行为」这件事始终可见；直接把整块换成一句「待接入」会被读成功能缺失。
   */
  const behaviorCards = [
    {
      label: '活跃家长数',
      value: pending ? '—' : formatNumber(engagement?.parentMau),
      unit: pending ? '' : '人',
      hint: pending
        ? '统计周期内没有家长端登录或浏览记录'
        : dailyActiveOnly
          ? '统计周期内使用过家长端的家长数（网关日活口径，登录或浏览均计入）'
          : '统计周期内至少登录或浏览 1 次的家长数',
    },
    {
      label: '内容打开次数',
      value: pending || dailyActiveOnly ? '—' : formatNumber(engagement?.contentViewCount),
      unit: pending || dailyActiveOnly ? '' : '次',
      hint: pending
        ? '统计周期内没有家长浏览家园内容的记录'
        : dailyActiveOnly
          ? '家长端浏览埋点尚未覆盖本园，暂无打开明细'
          : '家长查看观察记录、成长档案、童影拾光详情的总次数',
    },
    {
      label: '内容打开率',
      value: pending || dailyActiveOnly ? '—' : (engagement?.viewRate ?? 0).toFixed(1),
      unit: pending || dailyActiveOnly ? '' : '%',
      hint: pending
        ? '统计周期内没有家长浏览家园内容的记录'
        : dailyActiveOnly
          ? '家长端浏览埋点尚未覆盖本园，暂无打开明细'
          : '打开率 = 产生浏览行为家长数 / 已绑定家长账号数 × 100',
    },
    {
      label: '人均浏览篇数',
      value:
        pending || dailyActiveOnly
          ? '—'
          : (engagement?.parentMau ?? 0) > 0
            ? ((engagement?.contentViewCount ?? 0) / (engagement?.parentMau ?? 1)).toFixed(1)
            : '0.0',
      unit: pending || dailyActiveOnly ? '' : '篇/人',
      hint: pending
        ? '统计周期内没有家长浏览家园内容的记录'
        : dailyActiveOnly
          ? '家长端浏览埋点尚未覆盖本园，暂无打开明细'
          : '人均浏览 = 内容打开次数 / 活跃家长数',
    },
  ]

  return (
    <div className="cockpit-panel lux-card">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">家长参与度</div>
          <Tooltip
            placement="bottom"
            title="绑定率、家长可见内容、档案发布页与在家分享取业务库实时统计；家长行为四项取家长端登录与内容浏览埋点，埋点缺位时用网关家长日活（登录即计活跃）兜底，此时打开明细不展示。"
          >
            <div className="cockpit-panel__subtitle">
              家园共育内容与触达 ·{' '}
              {pending
                ? '统计周期内无家长端行为'
                : dailyActiveOnly
                  ? '活跃取自家长登录日活'
                  : '家长端行为已接入'}{' '}
              ⓘ
            </div>
          </Tooltip>
        </div>
        <div className="cockpit-panel__actions">
          <Tooltip
            placement="bottom"
            title={
              pending
                ? '统计周期内既没有家长端登录/浏览埋点，也没有家长日活记录，四项行为指标显示「—」；家长端产生访问后自动出数。'
                : dailyActiveOnly
                  ? '家长端浏览埋点未覆盖本园，仅活跃家长数可用，打开次数与打开率暂不展示。'
                  : '家长端登录与内容浏览埋点均有数据。'
            }
          >
            <Tag color={pending ? 'default' : dailyActiveOnly ? 'warning' : 'success'}>
              {pending ? '暂无家长端行为' : dailyActiveOnly ? '日活口径' : '已接入'}
            </Tag>
          </Tooltip>
        </div>
      </div>

      {loading && !engagement ? (
        <SkeletonRows rows={2} />
      ) : !engagement ? (
        <EmptyBlock title="暂无家长参与数据" description="当前筛选范围内没有可统计的学生与内容供给" compact />
      ) : (
        <>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
              gap: 12,
            }}
          >
            {readyCards.map((card) => (
              <Tooltip title={card.hint} placement="bottom" key={card.label}>
                <div className="cockpit-signal-card">
                  <div className="cockpit-signal-card__head">
                    <span className="cockpit-signal-card__label">{card.label}</span>
                  </div>
                  <div className="cockpit-signal-card__value tabular-nums">
                    {card.value}
                    <span className="cockpit-signal-card__unit">{card.unit}</span>
                  </div>
                </div>
              </Tooltip>
            ))}
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
              gap: 12,
              marginTop: 12,
            }}
          >
            {behaviorCards.map((card) => (
              <Tooltip title={card.hint} key={card.label}>
                <div className="cockpit-signal-card">
                  <div className="cockpit-signal-card__head">
                    <span className="cockpit-signal-card__label">{card.label}</span>
                  </div>
                  <div
                    className="cockpit-signal-card__value tabular-nums"
                    style={{ color: card.value === '—' ? CSS_PALETTE.muted : CSS_PALETTE.teal }}
                  >
                    {card.value}
                    <span className="cockpit-signal-card__unit">{card.unit}</span>
                  </div>
                </div>
              </Tooltip>
            ))}
          </div>

          {pending ? (
            <div style={{ marginTop: 8, fontSize: 12.5, lineHeight: 1.5, color: CSS_PALETTE.muted }}>
              这四项只统计家长端产生的登录与内容浏览记录（含网关家长日活兜底）。统计周期内一条都没有，
              因此显示「—」而不是 0；家长下次登录或打开家园内容后会自动出数，绑定率与内容供给不受影响。
            </div>
          ) : null}

          <div
            className="pe-funnel-box"
            style={{
              marginTop: 12,
              padding: '10px 12px',
              borderRadius: 'var(--radius-control)',
              border: `1px solid ${CSS_PALETTE.line}`,
              background: CSS_PALETTE.surface,
            }}
          >
            <div style={{ fontSize: 12, fontWeight: 600, color: CSS_PALETTE.ink, marginBottom: 8 }}>
              家园共育四段转化漏斗（绑定 → 激活 → 浏览 → 互动）
            </div>
            <div className="pe-funnel">
              {[
                {
                  label: '1. 家长绑定率（占全园学生）',
                  pct: Math.min(100, engagement?.bindRate ?? 0),
                  desc: `${formatNumber(engagement?.boundStudentCount)} / ${formatNumber(engagement?.studentCount)} 生`,
                  color: CSS_PALETTE.brand,
                },
                {
                  label: '2. 家长激活率（占绑定家长）',
                  pct: pending
                    ? 0
                    : Math.min(
                        100,
                        effectiveParentMau > 0 && (engagement?.boundParentCount ?? 0) > 0
                          ? (effectiveParentMau / (engagement?.boundParentCount || 1)) * 100
                          : 0,
                      ),
                  desc: pending
                    ? '周期内无家长登录'
                    : (engagement?.boundParentCount ?? 0) > 0
                      ? `${formatNumber(effectiveParentMau)} / ${formatNumber(engagement?.boundParentCount)} 位家长`
                      : `${formatNumber(effectiveParentMau)} 活跃家长`,
                  color: CSS_PALETTE.info,
                },
                {
                  label: '3. 内容打开率',
                  pct: pending || dailyActiveOnly ? 0 : Math.min(100, engagement?.viewRate ?? 0),
                  desc: pending
                    ? '周期内无打开记录'
                    : dailyActiveOnly
                      ? '浏览埋点未覆盖本园'
                      : `打开 ${formatNumber(engagement?.contentViewCount)} 次`,
                  color: CSS_PALETTE.teal,
                },
                {
                  label: '4. 家长在家分享（占全园学生）',
                  pct: Math.min(
                    100,
                    (engagement?.studentCount ?? 0) > 0
                      ? Math.min(
                          100,
                          ((engagement?.homeShareCount ?? 0) / Math.max(1, engagement?.studentCount ?? 1)) *
                            100,
                        )
                      : 0,
                  ),
                  desc: `${formatNumber(engagement?.homeShareCount)} 篇分享`,
                  color: CSS_PALETTE.success,
                },
              ].map((step) => (
                <div key={step.label}>
                  <div className="pe-funnel__head">
                    <span className="pe-funnel__label" style={{ color: CSS_PALETTE.slate }}>
                      {step.label}
                    </span>
                    <span className="pe-funnel__value tabular-nums" style={{ color: CSS_PALETTE.ink }}>
                      {step.desc}
                    </span>
                  </div>
                  <Progress
                    aria-label={step.label}
                    percent={Number(step.pct.toFixed(1))}
                    showInfo={false}
                    strokeColor={step.color}
                    size="small"
                  />
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 12 }}>
            <div className="cockpit-panel__subtitle">内容供给与家长浏览双轴趋势</div>
            {!trendOption ? (
              <EmptyBlock title="暂无内容发布趋势" description="当前筛选范围内没有已发布内容" compact />
            ) : (
              <div ref={trendChartRef} className="pe-trend-chart" style={{ marginTop: 6 }} />
            )}
            <div style={{ fontSize: 12, color: CSS_PALETTE.muted, marginTop: 4 }}>
              家长可见内容合计 {formatNumber(supplyTotal)} · 家长在家分享{' '}
              {formatNumber(engagement?.homeShareCount)} 篇
              {pending
                ? ' · 周期内无家长登录或浏览记录，打开类指标显示「—」'
                : dailyActiveOnly
                  ? ' · 浏览埋点未覆盖本园，暂只统计活跃家长'
                  : ` · 累计打开 ${formatNumber(engagement?.contentViewCount)} 次`}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
