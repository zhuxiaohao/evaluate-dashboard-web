import { MODULES, MODULE_KEYS } from '../constants/modules'

export default function AppFooter() {
  return (
    <footer className="app-footer">
      <span>
        汇总 / 趋势 / 漏斗：截至 T-1；用户活跃/DAU：当日实时；家长参与度与明细：直查业务表。日 / 月 /
        年粒度只影响趋势和明细，汇总指标为所选区间累计值。
      </span>
      <div className="app-footer__legend">
        {MODULE_KEYS.map((key) => (
          <span key={key} className="app-footer__legend-item">
            <i style={{ background: MODULES[key].cssColor }} aria-hidden="true" />
            {MODULES[key].label}
          </span>
        ))}
      </div>
    </footer>
  )
}
