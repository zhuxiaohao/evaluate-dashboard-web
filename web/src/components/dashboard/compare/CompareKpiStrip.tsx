import { Col, Row, Tooltip } from 'antd'
import { PALETTE } from '../../../constants/theme'
import type { CompareMetricRow } from '../../../types/compare'
import { formatNumber } from '../../../utils/format'

interface CompareKpiStripProps {
  items: CompareMetricRow[]
}

function formatMetricValue(row: CompareMetricRow, val: number): string {
  if (row.kind === 'rate') {
    return `${val.toFixed(1)}%`
  }
  if (row.kind === 'avg') {
    return val.toFixed(1)
  }
  return formatNumber(Math.round(val))
}

export default function CompareKpiStrip({ items }: CompareKpiStripProps) {
  if (!items.length) return null

  return (
    <Row gutter={[12, 12]} style={{ marginBottom: 14 }}>
      {items.map((item) => {
        const isGood = item.inverse ? item.dir === 'down' : item.dir === 'up'
        const isBad = item.inverse ? item.dir === 'up' : item.dir === 'down'
        const pillClass = isGood
          ? 'cockpit-delta cockpit-delta--up'
          : isBad
            ? 'cockpit-delta cockpit-delta--down'
            : 'cockpit-delta cockpit-delta--flat'
        const arrow = item.dir === 'up' ? '▲' : item.dir === 'down' ? '▼' : '—'

        return (
          <Col key={item.key} xs={12} sm={12} md={8} lg={6}>
            <div className="cockpit-signal-card">
              <div className="cockpit-signal-card__head">
                <span className="cockpit-signal-card__label">{item.name}</span>
                {item.trackingHint && (
                  <Tooltip title={item.trackingHint}>
                    <span style={{ fontSize: 12, color: PALETTE.warning }}>口径提示 ⓘ</span>
                  </Tooltip>
                )}
              </div>
              <div className="cockpit-signal-card__value tabular-nums">
                {formatMetricValue(item, item.curr)}
                <span className="cockpit-signal-card__unit">{item.kind === 'rate' ? '' : item.unit}</span>
              </div>
              <div className="cockpit-signal-card__foot">
                <span className="tabular-nums">对比期 {formatMetricValue(item, item.prev)}</span>
                <span className={pillClass}>
                  <span>{arrow}</span>
                  <span className="tabular-nums">{item.pctText}</span>
                </span>
              </div>
            </div>
          </Col>
        )
      })}
    </Row>
  )
}
