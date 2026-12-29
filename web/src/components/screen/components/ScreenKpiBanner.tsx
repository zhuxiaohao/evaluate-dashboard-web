import type { CSSProperties } from 'react'
import AnimatedNumber from '../../ui/AnimatedNumber'

export interface ScreenKpiItem {
  label: string
  value: string
  numericValue?: number
  decimals?: number
  unit: string
  sub: string
  color: string
  hint?: string
}

function parseDisplayNumber(item: ScreenKpiItem): number | null {
  if (typeof item.numericValue === 'number' && Number.isFinite(item.numericValue)) {
    return item.numericValue
  }
  const cleaned = item.value.replace(/,/g, '').trim()
  if (!/^-?\d+(?:\.\d+)?$/.test(cleaned)) return null
  const num = Number(cleaned)
  return Number.isFinite(num) ? num : null
}

/** 大屏顶部 KPI 指标卡片带 */
export default function ScreenKpiBanner({ items }: { items: ScreenKpiItem[] }) {
  return (
    <section className="screen-kpis">
      {items.map((item, idx) => {
        const numeric = parseDisplayNumber(item)
        const inferredDecimals =
          item.decimals ?? (item.value.includes('.') ? (item.value.split('.')[1]?.length ?? 0) : 0)
        return (
          <div
            key={item.label}
            className="screen-kpi"
            style={{ '--kpi-color': item.color } as CSSProperties}
            title={item.hint}
          >
            <div className="screen-kpi__label">{item.label}</div>
            <div className="screen-kpi__value tabular-nums">
              {numeric !== null ? <AnimatedNumber value={numeric} decimals={inferredDecimals} /> : item.value}
              <span>{item.unit}</span>
            </div>
            <div className="screen-kpi__sub tabular-nums">{item.sub}</div>
            <div className="screen-kpi__bar">
              <i className="funnel-fill" style={{ '--stagger-i': idx } as CSSProperties} />
            </div>
          </div>
        )
      })}
    </section>
  )
}
