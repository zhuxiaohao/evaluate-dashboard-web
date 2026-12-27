import type { CSSProperties, ReactNode } from 'react'
import { Skeleton } from 'antd'
import type { DeltaMetric } from '../../components/dashboard/metrics'
import Sparkline from './Sparkline'
import { KpiSkeleton } from './StateBlocks'

interface KpiCardProps {
  label: string
  value: string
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
  // 软底走 CSS 的 --kpi-tint 中性令牌：强调色只上文字/图形，避免同色叠加压低对比度
  const style = { '--kpi-accent': accent } as CSSProperties
  const arrow = delta?.dir === 'up' ? '▲' : delta?.dir === 'down' ? '▼' : '—'

  return (
    <div
      className={`kpi-card${onClick ? ' kpi-card--clickable' : ''}`}
      style={style}
      onClick={onClick}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={onClick ? `${label}：${loading ? '加载中' : `${value}${unit ?? ''}`}` : undefined}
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
        {loading ? (
          <KpiSkeleton />
        ) : (
          <>
            {value}
            {unit && <span className="kpi-unit">{unit}</span>}
          </>
        )}
      </div>

      <div className="kpi-card__bottom">
        <div className="kpi-caption">
          {loading ? <Skeleton.Input active size="small" style={{ width: 132, height: 12 }} /> : caption}
        </div>
        {!loading && delta && delta.dir !== 'flat' && (
          <span className={deltaClass(delta)} title={delta.text}>
            <span>{arrow}</span>
            <span className="tabular-nums">{delta.text.replace(/^较上期\s*/, '')}</span>
          </span>
        )}
      </div>

      {!loading &&
        (footer ??
          (series && series.length > 0 ? <Sparkline values={series} color={accent} height={34} /> : null))}
    </div>
  )
}
