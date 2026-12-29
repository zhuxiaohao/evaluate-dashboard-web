import { Fragment, type CSSProperties, type ReactNode } from 'react'
import { Tooltip } from 'antd'
import { CSS_PALETTE } from '../../constants/theme'
import { formatNumber } from '../../utils/format'
import { PanelZoomTrigger } from '../ui/usePanelZoom'

/** 四格指标：三卡的语义一一对应（总量 / 覆盖园所 / 覆盖班级 / 强度），便于横向比较 */
export interface InsightMetric {
  label: string
  value: string
  sub?: string | null
  /** 点击指标下钻（如覆盖园所明细） */
  onClick?: () => void
  clickHint?: string
}

/** 明细行：label + 比例轨 + 数值；三卡共用同一套列宽，横向扫视可对齐 */
export interface InsightRow {
  label: string
  value: string
  /** 0—100，null 表示该指标没有合适的分母，只显示数值（轨道画成虚线） */
  ratio?: number | null
  /** 比例条颜色，默认品牌色 */
  tone?: string
  /** 风险类指标（沉默园所、零档案班级）用警示色显示数值 */
  warn?: boolean
  /** 点击该行下钻（如沉默园所名单） */
  onClick?: () => void
  clickHint?: string
  /** 行首序号 / 占位符，仅风格卡使用 */
  index?: string
  /** 放大态附加说明（如「728 份 · 88 园」），摘要态不显示 */
  meta?: string
  /** 进度条悬浮说明：写具体数量（如「照片 1,234 张 / 素材 2,000 个」），不写百分比 */
  barTip?: string
}

interface ContentInsightCardProps {
  title: string
  /** 模块色，用于标题前的色块 */
  color: string
  /** 副标题：一行，超长省略 */
  sub: string
  /** 同比百分比；null/undefined 表示没有可比口径，不显示 chip */
  delta?: number | null
  deltaHint?: string
  /** chip 里百分数后面的小字，默认「较上学期」 */
  deltaLabel?: string
  metrics: InsightMetric[]
  /** 周度趋势：8 周窗口，无数据时整块不渲染 */
  trendTitle?: string
  weekly?: number[] | null
  prevWeekly?: number[] | null
  /** 数值单位，用于 title 提示，如「次」「页」 */
  unit?: string
  listTitle?: ReactNode
  /** 列表头右侧的口径切换（如份数/班级），放在它控制的那块列表上而不是标题行 */
  listActions?: ReactNode
  rows?: InsightRow[]
  /** 明细列表下方的一行补充说明（如累计口径提示） */
  note?: string
  /** 左下角脚注，通常是最近一次记录日期 */
  footLeft?: string
  /** 标题右侧的额外控件（如风格口径切换） */
  actions?: ReactNode
  onExpand?: () => void
  /** 放大态：柱顶标数值、明细显示 meta、不再提供放大入口 */
  expanded?: boolean
  /** 空态/加载态节点：有值时只渲染标题与该节点，跳过指标与明细 */
  empty?: ReactNode
}

const clamp = (value: number) => Math.min(100, Math.max(0, value))

/** 极小基数上的暴涨/暴跌（如 185262.5%）收敛成 >999%，完整数值交给 Tooltip */
function formatDeltaText(delta: number): string {
  const abs = Math.abs(delta)
  if (abs >= 999.5) return '>999%'
  return `${abs.toFixed(1)}%`
}

/**
 * 内容生产与使用三卡的共用骨架：标题 → 主 KPI + 紧凑指标 → 最近 8 周 → 明细列表 → 脚注。
 * 三卡结构一致是硬要求，横向对账时视线要能落在同一水平线上；脚注用 margin-top:auto 贴底，
 * 剩余空白因此落在明细下方而不是卡片正中。
 */
export default function ContentInsightCard({
  title,
  color,
  sub,
  delta,
  deltaHint,
  deltaLabel = '较上学期',
  metrics,
  trendTitle,
  weekly,
  prevWeekly,
  unit = '次',
  listTitle,
  listActions,
  rows,
  note,
  footLeft,
  actions,
  onExpand,
  expanded,
  empty,
}: ContentInsightCardProps) {
  const weeks = weekly ?? []
  const hasTrend = weeks.length > 0
  const hasPrev = Boolean(prevWeekly && prevWeekly.length > 0)
  const max = Math.max(...weeks, ...(prevWeekly ?? []), 1)
  const hasDelta = delta !== null && delta !== undefined
  const deltaUp = (delta ?? 0) >= 0

  const heroMetrics = metrics.length >= 6 ? metrics.slice(0, 2) : []
  const subMetrics = metrics.length >= 6 ? metrics.slice(2) : metrics

  const renderMetricCell = (item: InsightMetric, isHero: boolean) => (
    <div
      className={`insight-metric${isHero ? ' insight-metric--hero' : ''}${item.onClick ? ' insight-metric--clickable' : ''}`}
      key={item.label}
      role={item.onClick ? 'button' : undefined}
      tabIndex={item.onClick ? 0 : undefined}
      title={item.onClick ? (item.clickHint ?? '点击查看明细') : undefined}
      onClick={item.onClick}
      onKeyDown={
        item.onClick
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                item.onClick?.()
              }
            }
          : undefined
      }
    >
      <span className="insight-metric__k">
        {item.label}
        {item.onClick ? <span className="insight-metric__hint">明细 ›</span> : null}
      </span>
      <span className="insight-metric__v tabular-nums">{item.value}</span>
      <Tooltip title={item.sub || undefined} mouseEnterDelay={0.2}>
        <span className="insight-metric__s tabular-nums">{item.sub || '\u00A0'}</span>
      </Tooltip>
    </div>
  )

  const allRows = rows ?? []
  const ratioRows = allRows.filter((row) => row.ratio != null)
  const summaryRows = allRows.filter((row) => row.ratio == null)
  const listRows = expanded ? allRows : ratioRows

  return (
    <div className={`cockpit-panel insight-card${expanded ? ' insight-card--plain' : ''}`}>
      <div className="insight-card__top">
        <div className="insight-card__name" title={title}>
          <span className="insight-card__dot" style={{ background: color }} />
          {title}
        </div>
        <div className="insight-card__acts">
          {hasDelta ? (
            <Tooltip
              title={
                deltaHint ||
                `${deltaUp ? '增长' : '下降'} ${Math.abs(delta ?? 0).toFixed(1)}%（${deltaLabel}）`
              }
            >
              <span
                className="insight-delta"
                style={{ color: deltaUp ? CSS_PALETTE.success : CSS_PALETTE.dangerStrong }}
              >
                {deltaUp ? '↑' : '↓'}
                {formatDeltaText(delta ?? 0)}
                <small>{deltaLabel}</small>
              </span>
            </Tooltip>
          ) : null}
          {actions}
          {expanded || !onExpand ? null : <PanelZoomTrigger onOpen={onExpand} label={title} />}
        </div>
        <div className="insight-card__sub" title={sub}>
          {sub}
        </div>
      </div>

      {empty ?? (
        <>
          <div className="insight-metrics">
            {heroMetrics.length > 0 ? (
              <div className="insight-metrics__hero">
                {heroMetrics.map((item) => renderMetricCell(item, true))}
              </div>
            ) : null}
            <div className="insight-metrics__subgrid">
              {subMetrics.map((item) => renderMetricCell(item, false))}
            </div>
          </div>

          {hasTrend ? (
            <div className="insight-block">
              <div className="insight-block__head insight-trend-head">
                <span className="insight-trend-head__title">{trendTitle}</span>
                <span className="insight-trend-head__peak" style={{ color: CSS_PALETTE.faint }}>
                  峰值 {formatNumber(Math.max(...weeks, 0))}
                </span>
                <span className="insight-legend">
                  <span className="insight-legend__item">
                    <i style={{ background: CSS_PALETTE.brand }} />
                    本学期
                  </span>
                  {hasPrev ? (
                    <span className="insight-legend__item">
                      <i style={{ background: CSS_PALETTE.lineStrong }} />
                      上学期同期
                    </span>
                  ) : null}
                </span>
              </div>
              <div className="insight-bars">
                {weeks.map((value, index) => {
                  const prev = prevWeekly?.[index] ?? 0
                  return (
                    <div
                      className="insight-bar"
                      key={`week-${index}`}
                      title={`本学期 ${formatNumber(value)} ${unit}${hasPrev ? ` · 上学期同期 ${formatNumber(prev)} ${unit}` : ''}`}
                    >
                      {expanded ? (
                        <span className="insight-bar__v tabular-nums">{formatNumber(value)}</span>
                      ) : null}
                      <div className="insight-bar__pair">
                        {hasPrev ? (
                          <span
                            className="insight-bar__col"
                            style={{
                              height: `${Math.max(4, (prev / max) * 100)}%`,
                              background: CSS_PALETTE.lineStrong,
                            }}
                          />
                        ) : null}
                        <span
                          className="insight-bar__col"
                          style={{
                            height: `${Math.max(4, (value / max) * 100)}%`,
                            background: CSS_PALETTE.brand,
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
              <div className="insight-bars__axis">
                <span>{weeks.length > 1 ? `${weeks.length - 1} 周前` : '本周'}</span>
                <span>最近一周</span>
              </div>
            </div>
          ) : null}

          {allRows.length > 0 ? (
            <div className="insight-block">
              <div className="insight-block__head">
                <span>{listTitle}</span>
                {listActions ? <span className="insight-block__acts">{listActions}</span> : null}
              </div>
              {listRows.length > 0 ? (
                <div
                  className="insight-rows"
                  style={{ ['--insight-rows' as string]: Math.ceil(listRows.length / 2) }}
                >
                  {listRows.map((row, index) => {
                    const node = (
                      <div
                        className={`insight-r${index === Math.ceil(listRows.length / 2) ? ' insight-r--col-start' : ''}${row.onClick ? ' insight-r--clickable' : ''}`}
                        onClick={row.onClick}
                        onKeyDown={
                          row.onClick
                            ? (event) => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                  event.preventDefault()
                                  row.onClick?.()
                                }
                              }
                            : undefined
                        }
                        role={row.onClick ? 'button' : undefined}
                        tabIndex={row.onClick ? 0 : undefined}
                        title={row.onClick ? (row.clickHint ?? row.label) : undefined}
                      >
                        <span className="insight-r__rank">{row.index ?? ''}</span>
                        <span className="insight-r__k" title={row.barTip ? undefined : row.label}>
                          {row.label}
                        </span>
                        <span
                          className={`insight-r__track${row.ratio == null ? ' insight-r__track--none' : ''}`}
                        >
                          {row.ratio == null ? null : (
                            <span
                              className="insight-r__fill funnel-fill"
                              style={
                                {
                                  width: `${clamp(row.ratio)}%`,
                                  background: row.tone ?? CSS_PALETTE.brand,
                                  '--stagger-i': index,
                                } as CSSProperties
                              }
                            />
                          )}
                        </span>
                        <span
                          className="insight-r__v tabular-nums"
                          style={row.warn ? { color: CSS_PALETTE.warningStrong } : undefined}
                        >
                          {row.value}
                          {expanded && row.meta ? <small>{row.meta}</small> : null}
                        </span>
                      </div>
                    )
                    const key = `${row.index ?? ''}-${row.label}`
                    // 悬浮整行而不是只有 5px 的色条：进度条太细，指针几乎落不上去；提示里只给基数，百分比已在行尾
                    return row.barTip ? (
                      <Tooltip key={key} title={row.barTip} mouseEnterDelay={0.15}>
                        {node}
                      </Tooltip>
                    ) : (
                      <Fragment key={key}>{node}</Fragment>
                    )
                  })}
                </div>
              ) : null}
              {!expanded && summaryRows.length > 0 ? (
                <div className="insight-summary-pills">
                  {summaryRows.map((row) => (
                    <div
                      key={`${row.index ?? ''}-${row.label}`}
                      className={`insight-pill${row.warn ? ' insight-pill--warn' : ''}${row.onClick ? ' insight-pill--clickable' : ''}`}
                      role={row.onClick ? 'button' : undefined}
                      tabIndex={row.onClick ? 0 : undefined}
                      title={row.barTip || row.clickHint || row.label}
                      onClick={row.onClick}
                      onKeyDown={
                        row.onClick
                          ? (event) => {
                              if (event.key === 'Enter' || event.key === ' ') {
                                event.preventDefault()
                                row.onClick?.()
                              }
                            }
                          : undefined
                      }
                    >
                      <span className="insight-pill__k">{row.label}</span>
                      <span className="insight-pill__v tabular-nums">{row.value}</span>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}

          {note ? <div className="insight-note">{note}</div> : null}

          <div className="insight-card__foot">
            <Tooltip title={footLeft} mouseEnterDelay={0.2}>
              <span className="insight-card__foot-date">{footLeft}</span>
            </Tooltip>
            {!expanded && onExpand ? (
              <button type="button" className="insight-card__foot-more" onClick={onExpand}>
                查看全量 ↗
              </button>
            ) : null}
          </div>
        </>
      )}
    </div>
  )
}
