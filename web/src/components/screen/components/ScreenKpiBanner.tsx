import type { CSSProperties } from 'react'

export interface ScreenKpiItem {
  label: string
  value: string
  unit: string
  sub: string
  color: string
  hint?: string
}

/** 大屏顶部 KPI 指标卡片带 */
export default function ScreenKpiBanner({ items }: { items: ScreenKpiItem[] }) {
  return (
    <section className="screen-kpis">
      {items.map((item) => (
        <div
          key={item.label}
          className="screen-kpi"
          style={{ '--kpi-color': item.color } as CSSProperties}
          title={item.hint}
        >
          <div className="screen-kpi__label">{item.label}</div>
          <div className="screen-kpi__value tabular-nums">
            {item.value}
            <span>{item.unit}</span>
          </div>
          <div className="screen-kpi__sub tabular-nums">{item.sub}</div>
          <div className="screen-kpi__bar">
            <i />
          </div>
        </div>
      ))}
    </section>
  )
}
