import { Tooltip } from 'antd'
import type { CSSProperties } from 'react'
import { ArrowUpRightOutlined } from './iconShim'
import type { CockpitSignals } from './metrics'
import { HEALTH_SCORE_FORMULA_TEXT, TIER_LABELS } from '../../constants/copy'
import { CSS_PALETTE, TIER_HEX } from '../../constants/theme'
import { useCountUp } from '../../hooks/useCountUp'
import { asNumber, formatNumber } from '../../utils/format'
import { SkeletonRows } from '../ui/StateBlocks'

interface CommandHeroBandProps {
  signals: CockpitSignals
  loading?: boolean
  dau?: number | null
  onlineUsers?: number | null
  onSelectTier?: (tier: 'A' | 'B' | 'C' | 'D') => void
  onOpenGardens?: () => void
  onOpenActiveUsers?: () => void
}

/** 运营总览首屏 4 列等宽极简 KPI 卡（覆盖园所 / DAU / 四模块总使用量 / 全盘综合健康分） */
export default function CommandHeroBand({
  signals,
  loading,
  dau,
  onlineUsers,
  onSelectTier,
  onOpenGardens,
  onOpenActiveUsers,
}: CommandHeroBandProps) {
  const animTotalOrgans = useCountUp(signals.totalOrgans)
  const animHealth = useCountUp(signals.globalHealthAvg)
  const animDeliverables = useCountUp(signals.totalDeliverables)
  const animDau = useCountUp(asNumber(dau))
  const abRatio =
    signals.tierTotal > 0 ? ((signals.tierA + signals.tierB) / Math.max(signals.tierTotal, 1)) * 100 : 0

  if (loading && signals.totalOrgans === 0) {
    return (
      <div className="kpi-grid cockpit-hero-grid" aria-busy="true">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="clean-kpi-card lux-card">
            <SkeletonRows rows={2} />
          </div>
        ))}
      </div>
    )
  }

  const tiers = [
    { key: 'A' as const, label: TIER_LABELS.A, count: signals.tierA, color: TIER_HEX.A },
    { key: 'B' as const, label: TIER_LABELS.B, count: signals.tierB, color: TIER_HEX.B },
    { key: 'C' as const, label: TIER_LABELS.C, count: signals.tierC, color: TIER_HEX.C },
    { key: 'D' as const, label: TIER_LABELS.D, count: signals.tierD, color: TIER_HEX.D },
  ]

  const hasDau = dau !== null && dau !== undefined
  const riskCount = signals.tierC + signals.tierD

  return (
    <div className="kpi-grid cockpit-hero-grid">
      <button
        type="button"
        className="clean-kpi-card clean-kpi-card--interactive lux-card stagger-in"
        style={{ '--stagger-i': 0 } as CSSProperties}
        title="查看园所明细列表"
        onClick={onOpenGardens}
      >
        <div className="clean-kpi-card__head">
          <span>覆盖在营园所</span>
          {onOpenGardens && (
            <span className="clean-kpi-card__hint">
              查看园所明细 <ArrowUpRightOutlined />
            </span>
          )}
        </div>
        <div className="clean-kpi-card__value tabular-nums">
          {formatNumber(Math.round(animTotalOrgans))}
          <span className="clean-kpi-card__unit">所</span>
        </div>
        <div className="clean-kpi-card__sub tabular-nums">
          有产出 {formatNumber(signals.activeOrgans)} 所 · 登录覆盖 {signals.l3Rate.toFixed(1)}%
        </div>
      </button>

      <button
        type="button"
        className="clean-kpi-card clean-kpi-card--interactive lux-card stagger-in"
        style={{ '--stagger-i': 1 } as CSSProperties}
        onClick={onOpenActiveUsers}
      >
        <div className="clean-kpi-card__head">
          <Tooltip title="平台日均活跃人数 (DAU)">
            <span>平台日活人数</span>
          </Tooltip>
          {onOpenActiveUsers && <ArrowUpRightOutlined />}
        </div>
        <div className="clean-kpi-card__value tabular-nums">
          {hasDau ? formatNumber(Math.round(animDau)) : formatNumber(signals.totalActiveTeachers)}
          <span className="clean-kpi-card__unit">{hasDau ? '人' : '人次'}</span>
        </div>
        <div className="clean-kpi-card__sub tabular-nums">
          {hasDau
            ? `实时在线 ${formatNumber(onlineUsers)} 人 · 点击查活跃明细`
            : `累计登录 ${formatNumber(signals.totalLogins)} 次`}
        </div>
      </button>

      <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 2 } as CSSProperties}>
        <div className="clean-kpi-card__head">
          <Tooltip title="四模块操作量合计（混合口径）= 智慧教学次数 + 童影拾光动态数 + 成长档案页数 + 观察记录篇数">
            <span>四模块总使用量 ⓘ</span>
          </Tooltip>
          <span
            className="clean-kpi-card__delta tabular-nums"
            style={{
              color:
                signals.deltaDeliverables.dir === 'up'
                  ? CSS_PALETTE.success
                  : signals.deltaDeliverables.dir === 'down'
                    ? CSS_PALETTE.danger
                    : CSS_PALETTE.muted,
            }}
          >
            {signals.deltaDeliverables.text}
          </span>
        </div>
        <div className="clean-kpi-card__value tabular-nums">
          {formatNumber(Math.round(animDeliverables))}
          <span className="clean-kpi-card__unit">次</span>
        </div>
        <div className="clean-kpi-card__sub tabular-nums">
          AI 调用 {formatNumber(signals.totalAiUse)} 次 · 峰值 {signals.peakPeriod}
        </div>
      </div>

      <div className="clean-kpi-card lux-card stagger-in" style={{ '--stagger-i': 3 } as CSSProperties}>
        <div className="clean-kpi-card__head">
          <Tooltip title={HEALTH_SCORE_FORMULA_TEXT}>
            <span>全盘综合健康分 ⓘ</span>
          </Tooltip>
          {onSelectTier && <ArrowUpRightOutlined />}
        </div>
        <div className="clean-kpi-card__value tabular-nums">
          {animHealth.toFixed(1)}
          <span className="clean-kpi-card__unit">/ 100</span>
        </div>
        <div className="clean-kpi-card__sub cockpit-tier-legend--compact tabular-nums">
          <span>
            优良 {abRatio.toFixed(1)}% · 预警 {formatNumber(riskCount)} 所
          </span>
          <span className="cockpit-tier-mini-group" role="group" aria-label="健康等级下钻">
            {tiers.map((tier) =>
              onSelectTier ? (
                <button
                  key={tier.key}
                  type="button"
                  className="cockpit-tier-legend-btn"
                  title={`查看 ${tier.label}（${tier.count} 所）`}
                  onClick={() => onSelectTier(tier.key)}
                >
                  <span className="cockpit-tier-dot" style={{ background: tier.color }} />
                  {tier.key}
                  <strong>{formatNumber(tier.count)}</strong>
                </button>
              ) : (
                <span key={tier.key} className="cockpit-tier-legend-item">
                  <span className="cockpit-tier-dot" style={{ background: tier.color }} />
                  {tier.key}
                </span>
              ),
            )}
          </span>
        </div>
      </div>
    </div>
  )
}
