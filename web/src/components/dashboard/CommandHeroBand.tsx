import { Col, Row, Tooltip } from 'antd'
import type { CockpitSignals, DeltaMetric } from './metrics'
import { TIER_LABELS } from '../../constants/copy'
import { PALETTE, TIER_HEX } from '../../constants/theme'
import { formatNumber } from '../../utils/format'
import { SkeletonRows } from '../ui/StateBlocks'

interface CommandHeroBandProps {
  signals: CockpitSignals
  loading?: boolean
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

export default function CommandHeroBand({ signals, loading }: CommandHeroBandProps) {
  if (loading && signals.totalOrgans === 0) {
    return (
      <div className="cockpit-panel">
        <SkeletonRows rows={3} />
      </div>
    )
  }
  const tierBase = Math.max(signals.tierTotal, 1)
  const tiers = [
    { key: 'A', label: TIER_LABELS.A, count: signals.tierA, color: TIER_HEX.A },
    { key: 'B', label: TIER_LABELS.B, count: signals.tierB, color: TIER_HEX.B },
    { key: 'C', label: TIER_LABELS.C, count: signals.tierC, color: TIER_HEX.C },
    { key: 'D', label: TIER_LABELS.D, count: signals.tierD, color: TIER_HEX.D },
  ]

  const sampleScopeLabel = signals.sampleIsFull
    ? `全盘 ${formatNumber(signals.sampleCount)} 所园所（含分园）`
    : `前 ${formatNumber(signals.sampleCount)} 所园所样本`

  return (
    <Row gutter={[14, 14]} align="stretch">
      <Col xs={24} xl={8}>
        <div className="cockpit-hero-anchor">
          <div className="cockpit-hero-anchor__top">
            <div>
              <Tooltip title="规则指数（满分 100，非考核分）：登录 25 + 模块产出 35 + 活跃 20 + 家长 10 + AI 10">
                <div className="cockpit-hero-anchor__title">园所健康分 ⓘ</div>
              </Tooltip>
              <div className="cockpit-hero-anchor__sub">
                全盘机构（去重） {formatNumber(signals.totalOrgans)} 所 · 有产出{' '}
                {formatNumber(signals.activeOrgans)} 所
              </div>
            </div>
            <span className="cockpit-hero-badge">{sampleScopeLabel}</span>
          </div>

          <div className="cockpit-hero-anchor__scores">
            <div className="cockpit-hero-score-main">
              <div className="cockpit-hero-score-value tabular-nums">
                {signals.globalHealthAvg.toFixed(1)}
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
                {signals.tierTotal > 0
                  ? `${(((signals.tierA + signals.tierB) / tierBase) * 100).toFixed(1)}%`
                  : '0.0%'}
              </div>
              <div className="cockpit-hero-ab-label">优良健康占比</div>
            </div>
          </div>

          <div>
            <div className="cockpit-tier-bar" role="img" aria-label="健康等级 A/B/C/D 占比条">
              {tiers.map((tier) => {
                const widthPct = (tier.count / tierBase) * 100
                if (widthPct <= 0) return null
                return (
                  <div
                    key={tier.key}
                    style={{
                      width: `${Math.max(widthPct, 2)}%`,
                      background: tier.color,
                      height: '100%',
                    }}
                    title={`${tier.label}：${tier.count} 所 (${widthPct.toFixed(1)}%)`}
                  />
                )
              })}
            </div>
            <div className="cockpit-tier-legend">
              {tiers.map((tier) => (
                <div key={tier.key} className="cockpit-tier-legend-item">
                  <span className="cockpit-tier-dot" style={{ background: tier.color }} />
                  <span>{tier.key}</span>
                  <strong className="tabular-nums">{formatNumber(tier.count)}</strong>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Col>

      <Col xs={24} xl={16}>
        <Row gutter={[12, 12]} style={{ height: '100%' }}>
          <Col xs={24} sm={12}>
            <div className="cockpit-signal-card">
              <div className="cockpit-signal-card__head">
                <span className="cockpit-signal-card__label">机构登录覆盖率</span>
                <span className="cockpit-chip cockpit-chip--slate tabular-nums">
                  多模块深度率（机构） {signals.l5Rate.toFixed(1)}%
                </span>
              </div>
              <div className="cockpit-signal-card__value tabular-nums">
                {signals.l3Rate.toFixed(1)}
                <span className="cockpit-signal-card__unit">%</span>
              </div>
              <div className="cockpit-signal-card__foot">
                <span>已授权未登录</span>
                <strong className="tabular-nums" style={{ color: PALETTE.danger }}>
                  {formatNumber(signals.authDropCount)} 所
                </strong>
              </div>
            </div>
          </Col>

          <Col xs={24} sm={12}>
            <div className="cockpit-signal-card">
              <div className="cockpit-signal-card__head">
                <span className="cockpit-signal-card__label">教师活跃人次</span>
                {renderDeltaPill(signals.deltaActiveTeachers)}
              </div>
              <div className="cockpit-signal-card__value tabular-nums">
                {formatNumber(signals.totalActiveTeachers)}
                <span className="cockpit-signal-card__unit">人次</span>
              </div>
              <div className="cockpit-signal-card__foot">
                <span>登录总次数：{formatNumber(signals.totalLogins)} 次</span>
                <Tooltip title="日均人均登录 = 周期内累计登录次数 ÷ 各日活跃教师人次的累计和（非去重教师人数），反映活跃日人均登录频次">
                  <span className="cockpit-chip cockpit-chip--slate tabular-nums">
                    日均人均登录 {signals.loginPerTeacher.toFixed(2)} 次/人·日
                  </span>
                </Tooltip>
              </div>
            </div>
          </Col>

          <Col xs={24} sm={12}>
            <div className="cockpit-signal-card">
              <div className="cockpit-signal-card__head">
                <span className="cockpit-signal-card__label">AI 辅教调用量</span>
                {renderDeltaPill(signals.deltaAi)}
              </div>
              <div className="cockpit-signal-card__value tabular-nums">
                {formatNumber(signals.totalAiUse)}
                <span className="cockpit-signal-card__unit">次</span>
              </div>
              <div className="cockpit-signal-card__foot">
                <Tooltip title="AI 调用强度（次/百次操作）= AI 辅教调用次数 ÷ 四模块操作量合计 × 100，反映调用强度，非用户覆盖率">
                  <span>调用强度 ⓘ</span>
                </Tooltip>
                <span className="cockpit-chip cockpit-chip--slate tabular-nums">
                  {signals.aiCallRate.toFixed(1)} 次/百次操作
                </span>
              </div>
            </div>
          </Col>

          <Col xs={24} sm={12}>
            <div className="cockpit-signal-card">
              <div className="cockpit-signal-card__head">
                <Tooltip title="四模块操作量合计（混合口径）= 智慧教学次数 + 童影拾光动态数 + 成长档案页数 + 观察记录篇数。四类量纲不同，仅用于观察趋势，不可作为同质总量对外引用">
                  <span className="cockpit-signal-card__label">四模块操作量合计（混合口径） ⓘ</span>
                </Tooltip>
                {renderDeltaPill(signals.deltaDeliverables)}
              </div>
              <div className="cockpit-signal-card__value tabular-nums">
                {formatNumber(signals.totalDeliverables)}
                <span className="cockpit-signal-card__unit">次操作</span>
              </div>
              <div className="cockpit-signal-card__foot">
                <Tooltip
                  title={`全盘拾光照片 ${formatNumber(signals.totalTysgPhoto)} 张 · 视频 ${formatNumber(signals.totalTysgVideo)} 条`}
                >
                  <span>
                    峰值：<strong className="tabular-nums">{signals.peakPeriod}</strong> · 照片{' '}
                    {formatNumber(signals.totalTysgPhoto)} · 视频 {formatNumber(signals.totalTysgVideo)}
                  </span>
                </Tooltip>
                <span className="cockpit-chip cockpit-chip--slate tabular-nums">
                  峰值操作 {formatNumber(signals.peakValue)} 次
                </span>
              </div>
            </div>
          </Col>
        </Row>
      </Col>
    </Row>
  )
}
