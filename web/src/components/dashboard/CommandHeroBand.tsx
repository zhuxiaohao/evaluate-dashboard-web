import { Tooltip } from 'antd'
import type { CSSProperties } from 'react'
import type { CockpitSignals, DeltaMetric } from './metrics'
import { TIER_LABELS } from '../../constants/copy'
import { TIER_HEX } from '../../constants/theme'
import { useCountUp } from '../../hooks/useCountUp'
import { formatNumber } from '../../utils/format'
import { SkeletonRows } from '../ui/StateBlocks'

interface CommandHeroBandProps {
  signals: CockpitSignals
  loading?: boolean
  onSelectTier?: (tier: 'A' | 'B' | 'C' | 'D') => void
}

function renderDeltaPill(delta: DeltaMetric) {
  const cls =
    delta.dir === 'up'
      ? 'cockpit-delta cockpit-delta--up'
      : delta.dir === 'down'
        ? 'cockpit-delta cockpit-delta--down'
        : 'cockpit-delta cockpit-delta--flat'
  const arrow = delta.dir === 'up' ? '▲' : delta.dir === 'down' ? '▼' : '—'
  return (
    <span className={cls}>
      <span>{arrow}</span>
      <span className="tabular-nums">{delta.text}</span>
    </span>
  )
}

export default function CommandHeroBand({ signals, loading, onSelectTier }: CommandHeroBandProps) {
  const animHealth = useCountUp(signals.globalHealthAvg)
  const abRatioTarget =
    signals.tierTotal > 0 ? ((signals.tierA + signals.tierB) / Math.max(signals.tierTotal, 1)) * 100 : 0
  const animAbRatio = useCountUp(abRatioTarget)
  const animL3Rate = useCountUp(signals.l3Rate)
  const animTeachers = useCountUp(signals.totalActiveTeachers)
  const animAiUse = useCountUp(signals.totalAiUse)
  const animDeliverables = useCountUp(signals.totalDeliverables)

  if (loading && signals.totalOrgans === 0) {
    return (
      <div className="cockpit-panel">
        <SkeletonRows rows={3} />
      </div>
    )
  }
  const tierBase = Math.max(signals.tierTotal, 1)
  const tiers = [
    { key: 'A' as const, label: TIER_LABELS.A, count: signals.tierA, color: TIER_HEX.A },
    { key: 'B' as const, label: TIER_LABELS.B, count: signals.tierB, color: TIER_HEX.B },
    { key: 'C' as const, label: TIER_LABELS.C, count: signals.tierC, color: TIER_HEX.C },
    { key: 'D' as const, label: TIER_LABELS.D, count: signals.tierD, color: TIER_HEX.D },
  ]

  const sampleScopeLabel = `全盘 ${formatNumber(signals.sampleCount)} 园`
  const sampleScopeTooltip = signals.sampleIsFull
    ? `全盘 ${formatNumber(signals.sampleCount)} 所园所（含分园）`
    : `前 ${formatNumber(signals.sampleCount)} 所园所样本`

  return (
    <div className="cockpit-hero-grid">
      <div className="cockpit-hero-anchor lux-card stagger-in" style={{ '--stagger-i': 0 } as CSSProperties}>
        <div className="cockpit-hero-anchor__top">
          <div>
            <Tooltip title="规则指数（满分 100，非考核分）：登录 25 + 模块产出 35 + 活跃 20 + 家长 10 + AI 10">
              <div className="cockpit-hero-anchor__title">园所健康分 ⓘ</div>
            </Tooltip>
            <div className="cockpit-hero-anchor__sub">
              全盘机构 {formatNumber(signals.totalOrgans)} 所 · 有产出 {formatNumber(signals.activeOrgans)} 所
            </div>
          </div>
          <Tooltip title={sampleScopeTooltip}>
            <span className="cockpit-hero-badge tabular-nums">
              {signals.sampleIsFull ? sampleScopeLabel : `前 ${formatNumber(signals.sampleCount)} 园`}
            </span>
          </Tooltip>
        </div>

        <div className="cockpit-hero-anchor__scores">
          <div className="cockpit-hero-score-main">
            <div className="cockpit-hero-score-value tabular-nums">
              {animHealth.toFixed(1)}
              <span className="cockpit-hero-score-unit">/ 100</span>
            </div>
            <div className="cockpit-hero-score-caption">
              {signals.activeHealthAvg > 0
                ? `平均健康分（已激活均分 ${signals.activeHealthAvg.toFixed(1)}）`
                : '平均健康分（含未激活园所）'}
            </div>
          </div>
          <div className="cockpit-hero-ab-pill">
            <div className="cockpit-hero-ab-num tabular-nums">
              {signals.tierTotal > 0 ? `${animAbRatio.toFixed(1)}%` : '0.0%'}
            </div>
            <div className="cockpit-hero-ab-label">优良健康占比</div>
          </div>
        </div>

        <div>
          <div className="cockpit-tier-bar" role="group" aria-label="健康等级 A/B/C/D 分布下钻条">
            {tiers.map((tier, idx) => {
              const widthPct = (tier.count / tierBase) * 100
              if (widthPct <= 0) return null
              const titleText = `${tier.label}：${tier.count} 所 (${widthPct.toFixed(1)}%)${onSelectTier ? '，点击查看明细' : ''}`
              return onSelectTier ? (
                <button
                  key={tier.key}
                  type="button"
                  className="cockpit-tier-bar-btn funnel-fill"
                  style={
                    {
                      width: `${Math.max(widthPct, 2)}%`,
                      background: tier.color,
                      '--stagger-i': idx + 1,
                    } as CSSProperties
                  }
                  aria-label={titleText}
                  title={titleText}
                  onClick={() => onSelectTier(tier.key)}
                />
              ) : (
                <div
                  key={tier.key}
                  className="funnel-fill"
                  style={
                    {
                      width: `${Math.max(widthPct, 2)}%`,
                      background: tier.color,
                      height: '100%',
                      '--stagger-i': idx + 1,
                    } as CSSProperties
                  }
                  title={titleText}
                />
              )
            })}
          </div>
          <div className="cockpit-tier-legend">
            {tiers.map((tier) =>
              onSelectTier ? (
                <button
                  key={tier.key}
                  type="button"
                  className="cockpit-tier-legend-item cockpit-tier-legend-btn"
                  title={`点击下钻查看 ${tier.label} 园所`}
                  onClick={() => onSelectTier(tier.key)}
                >
                  <span className="cockpit-tier-dot" style={{ background: tier.color }} />
                  <span>{tier.key}</span>
                  <strong className="tabular-nums">{formatNumber(tier.count)}</strong>
                </button>
              ) : (
                <div key={tier.key} className="cockpit-tier-legend-item">
                  <span className="cockpit-tier-dot" style={{ background: tier.color }} />
                  <span>{tier.key}</span>
                  <strong className="tabular-nums">{formatNumber(tier.count)}</strong>
                </div>
              ),
            )}
          </div>
        </div>
      </div>

      <div className="cockpit-hero-kpis">
        <div
          className="cockpit-signal-card lux-card stagger-in"
          style={{ '--stagger-i': 1 } as CSSProperties}
        >
          <div className="cockpit-signal-card__head">
            <span className="cockpit-signal-card__label">机构登录覆盖率</span>
          </div>
          <div className="cockpit-signal-card__value tabular-nums">
            {animL3Rate.toFixed(1)}
            <span className="cockpit-signal-card__unit">%</span>
          </div>
          <div className="cockpit-signal-card__foot tabular-nums">
            <span className="cockpit-signal-card__foot-meta">多模块深度率 {signals.l5Rate.toFixed(1)}%</span>
            <strong className="cockpit-signal-card__foot-end ui-text-danger">
              未登录 {formatNumber(signals.authDropCount)} 所
            </strong>
          </div>
        </div>

        <div
          className="cockpit-signal-card lux-card stagger-in"
          style={{ '--stagger-i': 2 } as CSSProperties}
        >
          <div className="cockpit-signal-card__head">
            <span className="cockpit-signal-card__label">教师活跃人次</span>
            {renderDeltaPill(signals.deltaActiveTeachers)}
          </div>
          <div className="cockpit-signal-card__value tabular-nums">
            {formatNumber(Math.round(animTeachers))}
            <span className="cockpit-signal-card__unit">人次</span>
          </div>
          <div className="cockpit-signal-card__foot tabular-nums">
            <span className="cockpit-signal-card__foot-meta">
              累计登录 {formatNumber(signals.totalLogins)} 次
            </span>
            <Tooltip title="日均人均登录 = 周期内累计登录次数 ÷ 各日活跃教师人次的累计和（非去重教师人数），反映活跃日人均登录频次">
              <strong className="cockpit-signal-card__foot-end ui-text-ink">
                人均 {signals.loginPerTeacher.toFixed(2)} 次/日
              </strong>
            </Tooltip>
          </div>
        </div>

        <div
          className="cockpit-signal-card lux-card stagger-in"
          style={{ '--stagger-i': 3 } as CSSProperties}
        >
          <div className="cockpit-signal-card__head">
            <span className="cockpit-signal-card__label">AI 辅教调用量</span>
            {renderDeltaPill(signals.deltaAi)}
          </div>
          <div className="cockpit-signal-card__value tabular-nums">
            {formatNumber(Math.round(animAiUse))}
            <span className="cockpit-signal-card__unit">次</span>
          </div>
          <div className="cockpit-signal-card__foot tabular-nums">
            <Tooltip title="AI 调用强度（次/百次操作）= AI 辅教调用次数 ÷ 四模块操作量合计 × 100，反映调用强度，非用户覆盖率">
              <span className="cockpit-signal-card__foot-meta">调用强度 ⓘ</span>
            </Tooltip>
            <strong className="cockpit-signal-card__foot-end ui-text-ink">
              {signals.aiCallRate.toFixed(1)} 次/百次
            </strong>
          </div>
        </div>

        <div
          className="cockpit-signal-card lux-card stagger-in"
          style={{ '--stagger-i': 4 } as CSSProperties}
        >
          <div className="cockpit-signal-card__head">
            <Tooltip title="四模块操作量合计（混合口径）= 智慧教学次数 + 童影拾光动态数 + 成长档案页数 + 观察记录篇数。四类量纲不同，仅用于观察趋势，不可作为同质总量对外引用">
              <span className="cockpit-signal-card__label">四模块操作量 ⓘ</span>
            </Tooltip>
            {renderDeltaPill(signals.deltaDeliverables)}
          </div>
          <div className="cockpit-signal-card__value tabular-nums">
            {formatNumber(Math.round(animDeliverables))}
            <span className="cockpit-signal-card__unit">次操作</span>
          </div>
          <Tooltip
            title={`全盘拾光照片 ${formatNumber(signals.totalTysgPhoto)} 张 · 视频 ${formatNumber(signals.totalTysgVideo)} 条`}
          >
            <div className="cockpit-signal-card__foot tabular-nums">
              <span className="cockpit-signal-card__foot-meta">峰值 {signals.peakPeriod}</span>
              <strong className="cockpit-signal-card__foot-end ui-text-ink">
                {formatNumber(signals.peakValue)} 次
              </strong>
            </div>
          </Tooltip>
        </div>
      </div>
    </div>
  )
}
