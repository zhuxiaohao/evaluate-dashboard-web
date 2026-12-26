import { Alert, Button, Tag } from 'antd'
import type { CompareMetricRow } from '../../types/compare'
import { formatNumber } from '../../utils/format'
import { CSS_PALETTE } from '../../constants/theme'
import CompareKpiStrip from '../dashboard/compare/CompareKpiStrip'
import type { SemesterCard } from './helpers'

interface CompareKpiRowProps {
  items: CompareMetricRow[]
  semesterCards: SemesterCard[]
  semesterError: string | null
  onRetrySemester: () => void
}

export default function CompareKpiRow({
  items,
  semesterCards,
  semesterError,
  onRetrySemester,
}: CompareKpiRowProps) {
  return (
    <>
      <CompareKpiStrip items={items} />
      <div className="cockpit-panel" style={{ marginBottom: 14 }}>
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">内容生产与使用 · 学期同周窗口对比</div>
            <div className="cockpit-panel__subtitle">
              按开学第 N 周对齐对比上学期同期（独立于顶部日历区间，按学期口径统计）
            </div>
          </div>
        </div>
        {semesterError && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message={semesterError}
            action={
              <Button size="small" onClick={onRetrySemester}>
                重试
              </Button>
            }
          />
        )}
        <div className="compare-semester-grid">
          {semesterCards.map((c) => (
            <div key={c.title} className="cockpit-signal-card">
              <div className="cockpit-signal-card__head">
                <span className="cockpit-signal-card__label">
                  {c.title} · <span style={{ fontWeight: 400 }}>{c.label}</span>
                </span>
              </div>
              <div className="cockpit-signal-card__value tabular-nums">
                {formatNumber(c.curr)}
                <span className="cockpit-signal-card__unit">{c.unit}</span>
              </div>
              <div className="cockpit-signal-card__foot">
                <span>
                  上学期同期：{c.prev !== null && c.prev !== undefined ? formatNumber(c.prev) : '—'}
                </span>
                {c.delta !== null && c.delta !== undefined ? (
                  <Tag color={c.delta >= 0 ? 'success' : 'error'} bordered={false} className="tabular-nums">
                    {c.delta >= 0 ? '▲ +' : '▼ '}
                    {c.delta.toFixed(1)}%
                  </Tag>
                ) : (
                  <Tag bordered={false}>暂无同期</Tag>
                )}
              </div>
              <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>{c.extra}</div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
