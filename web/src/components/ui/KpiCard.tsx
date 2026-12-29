import { useRef, type CSSProperties, type ReactNode } from 'react'
import { Skeleton } from 'antd'
import type { DeltaMetric } from '../../components/dashboard/metrics'
import AnimatedNumber from './AnimatedNumber'
import Sparkline from './Sparkline'
import { KpiSkeleton } from './StateBlocks'

interface KpiCardProps {
  label: string
  value: string
  /** 传入数值时启用数字滚动填充动画（优先于 value 文本渲染） */
  numericValue?: number
  decimals?: number
  /** 传入错峰序号时挂载 stagger-in 与 --stagger-i */
  staggerIndex?: number
  unit?: string
  caption: string
  icon: ReactNode
  accent: string
  tag?: string
  series?: number[]
  footer?: ReactNode
  delta?: DeltaMetric
  loading?: boolean
  onClick?: () => void
}

function deltaClass(delta?: DeltaMetric): string {
  if (!delta || delta.dir === 'flat') return 'kpi-delta kpi-delta--flat'
  return delta.dir === 'up' ? 'kpi-delta kpi-delta--up' : 'kpi-delta kpi-delta--down'
}

export default function KpiCard({
  label,
  value,
  numericValue,
  decimals,
  staggerIndex,
  unit,
  caption,
  icon,
  accent,
  tag,
  series,
  footer,
  delta,
  loading = false,
  onClick,
}: KpiCardProps) {
  const prevLoadingRef = useRef(loading)
  const hasRealData =
    (typeof numericValue === 'number' && Number.isFinite(numericValue) && numericValue !== 0) ||
    (numericValue === undefined && Boolean(value && value !== '—' && value !== '0'))
  const hasLoadedRef = useRef(!loading && hasRealData)
  if ((prevLoadingRef.current && !loading) || (!loading && hasRealData)) {
    hasLoadedRef.current = true
  }
  prevLoadingRef.current = loading
  const showSkeleton = loading && !hasLoadedRef.current
  // 软底走 CSS 的 --kpi-tint 中性令牌：强调色只上文字/图形，避免同色叠加压低对比度
  const style: CSSProperties =
    staggerIndex !== undefined
      ? ({ '--kpi-accent': accent, '--stagger-i': staggerIndex } as CSSProperties)
      : ({ '--kpi-accent': accent } as CSSProperties)
  const arrow = delta?.dir === 'up' ? '▲' : delta?.dir === 'down' ? '▼' : '—'

  return (
    <div
      className={`kpi-card${onClick ? ' kpi-card--clickable' : ''}${staggerIndex !== undefined ? ' stagger-in' : ''}`}
      style={style}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `${label}：${showSkeleton ? '加载中' : `${value}${unit ?? ''}`}` : undefined}
      onKeyDown={
        onClick
          ? (event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onClick()
              }
            }
          : undefined
      }
    >
      <div className="kpi-card__top">
        <span className="kpi-icon" aria-hidden="true">
          {icon}
        </span>
        <span className="kpi-label">{label}</span>
        {tag && <span className="kpi-tag">{tag}</span>}
      </div>

      <div className="kpi-card__value tabular-nums">
        {showSkeleton ? (
          <KpiSkeleton />
        ) : (
          <span className="kpi-card__content">
            {numericValue !== undefined ? <AnimatedNumber value={numericValue} decimals={decimals} /> : value}
            {unit && <span className="kpi-unit">{unit}</span>}
          </span>
        )}
      </div>

      <div className="kpi-card__bottom">
        <div className="kpi-caption">
          {showSkeleton ? <Skeleton.Input active size="small" style={{ width: 132, height: 12 }} /> : caption}
        </div>
        {!showSkeleton && delta && delta.dir !== 'flat' && (
          <span className={deltaClass(delta)} title={delta.text}>
            <span>{arrow}</span>
            <span className="tabular-nums">{delta.text.replace(/^较上期\s*/, '')}</span>
          </span>
        )}
      </div>

      {!showSkeleton &&
        (footer ??
          (series && series.length > 0 ? <Sparkline values={series} color={accent} height={34} /> : null))}
    </div>
  )
}
