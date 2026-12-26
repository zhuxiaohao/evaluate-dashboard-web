import { Space, Tooltip } from 'antd'
import { HEALTH_SCORE_FORMULA_TEXT } from '../constants/copy'
import { PALETTE, TIER_HEX, TIER_TEXT_HEX, CSS_PALETTE, CSS_TIER_TEXT } from '../constants/theme'
import type { ModuleKey, OrganMatrixRowVO, SalespersonSummaryVO } from '../types/statistics'
import { asNumber, formatNumber } from '../utils/format'

export const MODULE_CELL_VALUE: Record<ModuleKey, (row: OrganMatrixRowVO) => number> = {
  zhjx: (row) => asNumber(row.zhjxCount),
  tysg: (row) => asNumber(row.tysgRecordCount),
  jnc: (row) => asNumber(row.jncPageCount),
  gcjl: (row) => asNumber(row.gcjlCount),
}

export const MODULE_CELL_DETAIL: Record<ModuleKey, (row: OrganMatrixRowVO) => string> = {
  zhjx: (row) => `${formatNumber(row.zhjxCount)} 次操作`,
  tysg: (row) =>
    `${formatNumber(row.tysgRecordCount)} 条记录 · ${formatNumber(row.tysgPhotoCount)} 张图片 · ${formatNumber(row.tysgVideoCount)} 个视频`,
  jnc: (row) => `${formatNumber(row.jncPageCount)} 页档案 · 智能辅教 ${formatNumber(row.jncAiCount)} 次`,
  gcjl: (row) => `${formatNumber(row.gcjlCount)} 条观察记录`,
}

export function renderHealthDistribution(row: SalespersonSummaryVO) {
  const counts = [row.tierA, row.tierB, row.tierC, row.tierD].map((v) => asNumber(v))
  const total = Math.max(
    1,
    counts.reduce((sum, value) => sum + value, 0),
  )
  const labels = ['A', 'B', 'C', 'D'] as const
  return (
    <div style={{ minWidth: 0, width: '100%', maxWidth: 220 }}>
      <div className="mini-stack">
        {counts.map((count, index) => (
          <span
            key={labels[index]}
            className="mini-stack__seg"
            style={{
              width: `${(count / total) * 100}%`,
              background: TIER_HEX[labels[index]],
              borderRight: index < labels.length - 1 ? `1px solid ${CSS_PALETTE.surface}` : undefined,
            }}
          />
        ))}
      </div>
      <Space size={10} className="mini-stack-legend tabular-nums" style={{ marginTop: 4 }}>
        {counts.map((count, index) => (
          <span key={labels[index]} style={{ color: CSS_TIER_TEXT[labels[index]] }}>
            {labels[index]}:{count}
          </span>
        ))}
      </Space>
    </div>
  )
}

export function HealthBar({ score, tier }: { score: number; tier: string }) {
  const safeTier = tier === 'A' || tier === 'B' || tier === 'C' || tier === 'D' ? tier : 'D'
  const barColor = TIER_HEX[safeTier] ?? PALETTE.faint
  const textColor = TIER_TEXT_HEX[safeTier] ?? PALETTE.faint
  const pct = Math.max(0, Math.min(100, asNumber(score)))
  return (
    <Tooltip title={HEALTH_SCORE_FORMULA_TEXT}>
      <div className="health-score">
        <span className="health-score__track">
          <span className="health-score__fill" style={{ width: `${pct}%`, background: barColor }} />
        </span>
        <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, color: textColor }}>
          {formatNumber(score)} · {safeTier}
        </span>
      </div>
    </Tooltip>
  )
}
