import { useMemo, type CSSProperties } from 'react'
import { Tooltip } from 'antd'
import type { OrganFunnelVO } from '../../types/statistics'
import { FUNNEL_STEP_COLORS_LIGHT, FUNNEL_STEP_TEXT_LIGHT } from '../../constants/theme'
import { GROUP_COPY } from '../../constants/copy'
import { formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import { usePanelZoom } from '../ui/usePanelZoom'
import { buildFunnelDiagnostics } from './metrics'

interface FunnelDiagnosisCardProps {
  funnel: OrganFunnelVO | null
  loading: boolean
  onDrillStep?: (stepKey: string) => void
}

// 五级漏斗用同一品牌色的实体明度阶梯，避免五种色相抢注意力与透明叠色发灰
const STEP_COLORS = FUNNEL_STEP_COLORS_LIGHT

export default function FunnelDiagnosisCard({ funnel, loading, onDrillStep }: FunnelDiagnosisCardProps) {
  const steps = useMemo(() => buildFunnelDiagnostics(funnel), [funnel])
  const zoom = usePanelZoom('使用转化漏斗', { fill: false })

  const bottleneck = useMemo(() => {
    const transitions = steps.slice(1)
    if (!transitions.length) return null
    return transitions.reduce((worst, cur) => (cur.dropFromPrev > worst.dropFromPrev ? cur : worst))
  }, [steps])

  const l1ToL5Rate = useMemo(() => {
    if (steps.length < 5 || steps[0].count <= 0) return 0
    return (steps[4].count / steps[0].count) * 100
  }, [steps])

  return zoom.wrap((expanded) => (
    <div
      className={`cockpit-panel lux-card${expanded ? '' : ' panel-stagger-in'}`}
      style={{ '--stagger-i': 2 } as CSSProperties}
    >
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">使用转化漏斗</div>
          <Tooltip title="口径：L1 建档机构（当前存量）、L2 已开通应用授权（当前存量，不代表账号可用）；L3 周期内有登录、L4 周期内有核心业务产出、L5 周期内有≥2个模块产出。L2→L3 流失含『已授权但未激活』与账号不可用两类">
            <div className="cockpit-panel__subtitle">
              L1/L2 存量 · L3-L5 周期 ⓘ · 多模块深度率{' '}
              <strong className="tabular-nums">{l1ToL5Rate.toFixed(1)}%</strong>
            </div>
          </Tooltip>
        </div>
        <div className="cockpit-panel__actions">{zoom.zoomButton}</div>
      </div>

      {loading && !steps.length ? (
        <SkeletonRows rows={5} />
      ) : !steps.length || steps.every((step) => step.count <= 0) ? (
        <EmptyBlock title="暂无漏斗统计" description="当前筛选范围内没有转化数据" compact />
      ) : (
        <div className="cockpit-funnel-list">
          {steps.map((step, idx) => (
            <div
              key={step.key}
              className={`cockpit-funnel-step${onDrillStep ? ' cockpit-funnel-step--clickable' : ''}`}
              onClick={onDrillStep ? () => onDrillStep(step.key) : undefined}
              title={onDrillStep ? `点击下钻查看 ${step.label} 相关园所` : undefined}
            >
              <div className="cockpit-funnel-step__head">
                <div className="cockpit-funnel-step__title">
                  <span
                    className="cockpit-funnel-step__tag"
                    style={{ background: STEP_COLORS[idx], color: FUNNEL_STEP_TEXT_LIGHT[idx] }}
                  >
                    {step.key}
                  </span>
                  <span>{step.label}</span>
                </div>
                <div className="cockpit-funnel-step__nums tabular-nums">
                  <strong>{formatNumber(step.count)}</strong>
                  <span className="cockpit-funnel-step__pct">总占比 {step.overallRate.toFixed(1)}%</span>
                </div>
              </div>

              <div className="cockpit-funnel-track">
                <div
                  className={`cockpit-funnel-fill${expanded ? '' : ' funnel-fill'}`}
                  style={
                    {
                      width: `${Math.max(step.overallRate, step.count > 0 ? 4 : 0)}%`,
                      background: STEP_COLORS[idx],
                      '--stagger-i': idx,
                    } as CSSProperties
                  }
                />
              </div>

              {idx > 0 && (
                <div className="cockpit-funnel-transition tabular-nums">
                  <span>
                    较上层转化{' '}
                    <strong
                      className={(step.prevStepRate ?? 0) >= 60 ? 'funnel-rate--good' : 'funnel-rate--warn'}
                    >
                      {step.prevStepRate !== null ? `${step.prevStepRate.toFixed(1)}%` : '0.0%'}
                    </strong>
                  </span>
                  <span>
                    减少{' '}
                    <strong className={step.dropFromPrev > 0 ? 'funnel-drop--danger' : 'funnel-drop--muted'}>
                      {formatNumber(step.dropFromPrev)}
                    </strong>{' '}
                    家
                  </span>
                </div>
              )}
            </div>
          ))}

          {bottleneck && (
            <div className="cockpit-bottleneck-box">
              <div className="cockpit-bottleneck-box__title">{GROUP_COPY.funnelLossTitle}</div>
              <div className="cockpit-bottleneck-box__body">
                最大落差发生在{' '}
                <strong className="tabular-nums">
                  {bottleneck.key}（{bottleneck.label}）
                </strong>
                ，较上层{GROUP_COPY.funnelLossPrefix}{' '}
                <strong className="tabular-nums cockpit-bottleneck-box__num">
                  {formatNumber(bottleneck.dropFromPrev)} 家
                </strong>
                （上层转化率{' '}
                <strong className="tabular-nums">{(bottleneck.prevStepRate ?? 0).toFixed(1)}%</strong>）。
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  ))
}
