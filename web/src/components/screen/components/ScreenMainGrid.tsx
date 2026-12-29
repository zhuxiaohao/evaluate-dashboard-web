import type { CSSProperties } from 'react'
import { Segmented } from 'antd'
import { MODULES, MODULE_KEYS } from '../../../constants/modules'
import { FUNNEL_STEP_COLORS_DARK, SCREEN, hexToRgba } from '../../../constants/theme'
import type { OrganMatrixRowVO } from '../../../types/statistics'
import { asNumber, formatNumber } from '../../../utils/format'
import type { EChartOption } from '../../dashboard/echarts'
import type { FunnelStepDiag } from '../../dashboard/metrics'
import { ScreenChart, ScreenPanel } from '../ScreenPrimitives'
import type { ScreenCarouselPanel } from '../hooks/useScreenAutoRefresh'

interface ScreenTierStatItem {
  key: 'A' | 'B' | 'C' | 'D'
  label: string
  count: number
  ratio: number
  color: string
}

interface ScreenHealthSummary {
  globalHealthAvg: number
  l3Rate: number
  l5Rate: number
  tierTotal: number
  tiers: ScreenTierStatItem[]
}

interface ScreenMainGridProps {
  trendView: 'content' | 'dual'
  onTrendViewChange: (val: 'content' | 'dual') => void
  trendCount: number
  peakPeriod: string
  trendOption: EChartOption | null
  totalZhjx: number
  modulePieOption: EChartOption | null
  totalCityCount: number
  cityMetric: 'deliverables' | 'perOrgan' | 'activeRate' | 'health'
  onCityMetricChange: (val: 'deliverables' | 'perOrgan' | 'activeRate' | 'health') => void
  cityOption: EChartOption | null
  onCityClick: (name: string) => void
  rightTitle: string
  rightMeta: string
  rightMode: 'benchmark' | 'risk'
  onRightModeChange: (val: 'benchmark' | 'risk') => void
  rightRows: OrganMatrixRowVO[]
  cityName?: string
  showFunnelHealth?: boolean
  funnelSteps: FunnelStepDiag[]
  healthSummary: ScreenHealthSummary
  carouselPanel: ScreenCarouselPanel
  onStopCarousel: () => void
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
}

/** 大屏三栏主内容网格与底部状态栏 */
export default function ScreenMainGrid({
  trendView,
  onTrendViewChange,
  trendCount,
  peakPeriod,
  trendOption,
  totalZhjx,
  modulePieOption,
  totalCityCount,
  cityMetric,
  onCityMetricChange,
  cityOption,
  onCityClick,
  rightTitle,
  rightMeta,
  rightMode,
  onRightModeChange,
  rightRows,
  cityName,
  showFunnelHealth = false,
  funnelSteps,
  healthSummary,
  carouselPanel,
  onStopCarousel,
  onSelectOrgan,
}: ScreenMainGridProps) {
  const focusProps = (key: Exclude<ScreenCarouselPanel, null>) => ({
    externalFocused: carouselPanel ? carouselPanel === key : undefined,
    onFocusedChange: (next: boolean) => {
      if (!next && carouselPanel === key) onStopCarousel()
    },
  })

  return (
    <>
      <section className="screen-body">
        <div className="screen-col">
          <ScreenPanel
            title={trendView === 'dual' ? '保教产出与智慧教学趋势（双轴）' : '深度保教产出趋势'}
            meta={`共 ${trendCount} 期有数据（宽表截至 T-1） · 峰值 ${peakPeriod}`}
            {...focusProps('trend')}
            extra={
              <Segmented
                size="small"
                value={trendView}
                onChange={(v) => onTrendViewChange(v as 'content' | 'dual')}
                options={[
                  { label: '保教产出', value: 'content' },
                  { label: '含智慧教学', value: 'dual' },
                ]}
              />
            }
          >
            <ScreenChart option={trendOption} />
          </ScreenPanel>
          <ScreenPanel
            title="深度保教成果构成"
            meta={`不含智慧教学访问（${formatNumber(totalZhjx)} 次）`}
            {...focusProps('pie')}
          >
            <ScreenChart option={modulePieOption} />
          </ScreenPanel>
        </div>

        <div className="screen-col">
          <ScreenPanel
            title="服务版图"
            meta={
              totalCityCount > 0 ? `覆盖 ${totalCityCount} 城 · 产出 Top 8 点击下钻` : '产出 Top 8 点击下钻'
            }
            {...focusProps('city')}
            extra={
              <Segmented
                size="small"
                value={cityMetric}
                onChange={(v) =>
                  onCityMetricChange(v as 'deliverables' | 'perOrgan' | 'activeRate' | 'health')
                }
                options={[
                  { label: '总量', value: 'deliverables' },
                  { label: '园均', value: 'perOrgan' },
                  { label: '活跃率', value: 'activeRate' },
                  { label: '健康分', value: 'health' },
                ]}
              />
            }
          >
            <ScreenChart
              option={cityOption}
              onClick={(params) => {
                const rawName = typeof params.name === 'string' ? params.name.trim() : ''
                const name = rawName.replace(/^\d{2}\s+/, '')
                if (!name || name === '未标注区域' || name === '未标注城市' || name === '未标注地市') return
                onCityClick(name)
              }}
            />
          </ScreenPanel>
        </div>

        <div className="screen-col">
          <ScreenPanel
            title={rightTitle}
            meta={rightMeta}
            className="screen-panel--rank"
            {...focusProps('benchmark')}
            extra={
              !cityName ? (
                <Segmented
                  size="small"
                  value={rightMode}
                  onChange={(v) => onRightModeChange(v as 'benchmark' | 'risk')}
                  options={[
                    { label: '标杆风采', value: 'benchmark' },
                    { label: '高危预警', value: 'risk' },
                  ]}
                />
              ) : undefined
            }
          >
            <div className="screen-rank-list">
              {rightRows.length ? (
                rightRows.map((row, idx) => {
                  const organProd =
                    asNumber(row.zhjxCount) +
                    asNumber(row.tysgRecordCount) +
                    asNumber(row.jncPageCount) +
                    asNumber(row.gcjlCount)
                  const isRisk = rightMode === 'risk' && !cityName
                  const badgeColor = isRisk ? SCREEN.red : SCREEN.green
                  return (
                    <button
                      type="button"
                      key={`${row.organId}-${row.gardenId ?? 0}`}
                      className="screen-rank-item"
                      onClick={() => onSelectOrgan(row)}
                    >
                      <span className="screen-rank-item__idx tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <span
                        className="screen-rank-item__name"
                        title={`${row.gardenName || row.organName}（${row.cityName || '未标注城市'}）`}
                      >
                        {row.gardenName || row.organName}
                        {row.cityName ? ` · ${row.cityName}` : ''}
                      </span>
                      <span
                        className="screen-rank-item__tag"
                        style={{
                          color: badgeColor,
                          borderColor: hexToRgba(badgeColor, 0.35),
                          background: hexToRgba(badgeColor, 0.12),
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 6,
                        }}
                      >
                        <i
                          style={{
                            width: 6,
                            height: 6,
                            borderRadius: '50%',
                            background: badgeColor,
                            flexShrink: 0,
                          }}
                        />
                        {isRisk ? '预警' : '标杆'}
                      </span>
                      <span className="screen-rank-item__num tabular-nums">
                        {Math.round(row.healthScore ?? 0)}分 · {formatNumber(organProd)} 次产出
                      </span>
                    </button>
                  )
                })
              ) : (
                <div className="screen-empty">
                  {rightMode === 'risk' ? '当前范围暂无高危预警' : '标杆数据积累中'}
                </div>
              )}
            </div>
          </ScreenPanel>
        </div>

        {showFunnelHealth && (
          <div className="screen-col">
            <ScreenPanel title="转化漏斗与健康分层" meta="L1–L5 生命周期转化与 A/B/C/D 等级分布">
              <div className="screen-fh">
                <div className="screen-fh__section">
                  {funnelSteps.length ? (
                    <div className="screen-funnel-list">
                      {funnelSteps.map((step, idx) => (
                        <div key={step.key} className="screen-funnel-row">
                          <div className="screen-funnel-row__head">
                            <span className="screen-funnel-row__label">
                              <em className="tabular-nums">{step.key}</em>
                              {step.label}
                            </span>
                            <span className="screen-funnel-row__val tabular-nums">
                              <strong>{formatNumber(step.count)}</strong>
                              <span>{step.overallRate.toFixed(1)}%</span>
                            </span>
                          </div>
                          <div className="screen-funnel-row__track">
                            <i
                              className="funnel-fill"
                              style={
                                {
                                  '--stagger-i': idx,
                                  width: `${Math.max(step.count > 0 ? 3 : 0, Math.min(100, step.overallRate))}%`,
                                  background: FUNNEL_STEP_COLORS_DARK[idx] ?? FUNNEL_STEP_COLORS_DARK[0],
                                } as CSSProperties
                              }
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="screen-empty">暂无漏斗转化数据</div>
                  )}
                </div>

                <div className="screen-fh__divider" />

                <div className="screen-fh__section">
                  <div className="screen-fh__summary">
                    <span>
                      健康均分{' '}
                      <strong className="tabular-nums">{healthSummary.globalHealthAvg.toFixed(1)}</strong> 分
                    </span>
                    <span className="tabular-nums">
                      登录覆盖 {healthSummary.l3Rate.toFixed(1)}% · 深度使用 {healthSummary.l5Rate.toFixed(1)}
                      %
                    </span>
                  </div>
                  <div className="screen-tier-bar" aria-label="健康等级分布条">
                    {healthSummary.tiers.map((tier) => (
                      <i
                        key={tier.key}
                        style={{
                          width: `${tier.ratio}%`,
                          background: tier.color,
                        }}
                      />
                    ))}
                  </div>
                  <div className="screen-tier-grid">
                    {healthSummary.tiers.map((tier) => (
                      <div key={tier.key} className="screen-tier-tile">
                        <span className="screen-tier-tile__label">
                          <i style={{ background: tier.color }} />
                          {tier.label}
                        </span>
                        <strong className="tabular-nums">{formatNumber(tier.count)}</strong>
                        <span className="screen-tier-tile__pct tabular-nums">{tier.ratio.toFixed(1)}%</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </ScreenPanel>
          </div>
        )}
      </section>

      <footer className="screen-footer">
        <span>
          <i className="screen-live-dot" /> 日汇总截至 T-1 · 活跃/DAU 为当日实时 ·
          园所明细查汇总表（部分直查）
        </span>
        <span>{MODULE_KEYS.map((key) => MODULES[key].label).join('　·　')}</span>
        <span>点击右侧园所可查看明细</span>
      </footer>
    </>
  )
}
