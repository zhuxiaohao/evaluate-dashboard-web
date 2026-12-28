import { Col, Row, Tooltip, Progress } from 'antd'
import { CSS_PALETTE } from '../../../constants/theme'
import type { ZhjxOverviewVO } from '../../../types/statistics'
import { asNumber, formatNumber } from '../../../utils/format'
import { formatDurationSeconds } from '../zhjx/zhjxHelpers'

interface OverviewTabProps {
  overview: ZhjxOverviewVO | null
  overviewLoading: boolean
  isMobile: boolean
  isActivityScoped: boolean
}

/** 智慧教学顶部诊断总览条与转化漏斗 */
export default function OverviewTab({
  overview,
  overviewLoading,
  isMobile,
  isActivityScoped,
}: OverviewTabProps) {
  const hasDurationData =
    asNumber(overview?.totalDurationSeconds) > 0 || asNumber(overview?.funnel?.validDurationUsers) > 0
  const f = overview?.funnel
  const base = Math.max(1, asNumber(f?.courseViews), asNumber(overview?.totalClicks))
  const activitySteps = [
    {
      label: '活动详情',
      value: asNumber(f?.activityViews),
      pct: Math.min(100, Math.round((asNumber(f?.activityViews) * 100) / base)),
      na: false,
      tip: '',
    },
    {
      label: '打开课件',
      value: asNumber(f?.coursewareViews),
      pct: Math.min(100, Math.round((asNumber(f?.coursewareViews) * 100) / base)),
      na: false,
      tip: '',
    },
    {
      label: '有效停留(>30s)',
      labelTip: '停留超过 30 秒的人数',
      value: asNumber(f?.validDurationUsers),
      pct: Math.min(
        100,
        Math.round((asNumber(f?.validDurationUsers) * 100) / Math.max(1, asNumber(overview?.activeTeachers))),
      ),
      na: !hasDurationData,
      tip: '需智慧教学播放端接入停留心跳，当前仅统计打开次数',
    },
  ]
  const funnelSteps = isActivityScoped
    ? activitySteps
    : [
        {
          label: '课程浏览',
          value: asNumber(f?.courseViews),
          pct: Math.min(100, Math.round((asNumber(f?.courseViews) * 100) / base)),
          na: false,
          tip: '',
        },
        {
          label: '主题进入',
          value: asNumber(f?.themeViews),
          pct: Math.min(100, Math.round((asNumber(f?.themeViews) * 100) / base)),
          na: false,
          tip: '',
        },
        ...activitySteps,
      ]

  return (
    <div
      style={{
        marginBottom: 14,
        padding: isMobile ? 10 : 12,
        borderRadius: 'var(--radius-control)',
        background: CSS_PALETTE.canvas,
        border: `1px solid ${CSS_PALETTE.lineSoft}`,
      }}
    >
      <Row gutter={[10, 10]}>
        <Col xs={12} sm={12} md={6}>
          <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>覆盖园所 / 渗透率</div>
          <div
            style={{ fontSize: 'clamp(15px, 3.8vw, 17px)', fontWeight: 700, color: CSS_PALETTE.ink }}
            className="tabular-nums"
          >
            {overviewLoading && !overview ? '—' : `${formatNumber(overview?.coveredGardens)} 园`}
            <span style={{ fontSize: 12, fontWeight: 500, color: CSS_PALETTE.brand, marginLeft: 6 }}>
              {asNumber(overview?.gardenPenetrationRate).toFixed(1)}%
            </span>
          </div>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>活跃老师 / 园均</div>
          <div
            style={{ fontSize: 'clamp(15px, 3.8vw, 17px)', fontWeight: 700, color: CSS_PALETTE.ink }}
            className="tabular-nums"
          >
            {overviewLoading && !overview ? '—' : `${formatNumber(overview?.activeTeachers)} 人`}
            <span style={{ fontSize: 12, fontWeight: 500, color: CSS_PALETTE.slate, marginLeft: 6 }}>
              {asNumber(overview?.avgTeachersPerGarden).toFixed(1)} 人/园
            </span>
          </div>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>总点击 / 课件打开率</div>
          <div
            style={{ fontSize: 'clamp(15px, 3.8vw, 17px)', fontWeight: 700, color: CSS_PALETTE.ink }}
            className="tabular-nums"
          >
            {overviewLoading && !overview ? '—' : formatNumber(overview?.totalClicks)}
            <span style={{ fontSize: 12, fontWeight: 500, color: CSS_PALETTE.success, marginLeft: 6 }}>
              课件 {asNumber(overview?.coursewareRate).toFixed(1)}%
            </span>
          </div>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>累计停留 / 人均单次</div>
          <div
            style={{ fontSize: 'clamp(15px, 3.8vw, 17px)', fontWeight: 700, color: CSS_PALETTE.ink }}
            className="tabular-nums"
          >
            {overviewLoading && !overview ? (
              '—'
            ) : hasDurationData ? (
              <>
                {formatDurationSeconds(overview?.totalDurationSeconds)}
                <span style={{ fontSize: 12, fontWeight: 500, color: CSS_PALETTE.violet, marginLeft: 6 }}>
                  均 {formatDurationSeconds(overview?.avgDurationSeconds)}
                </span>
              </>
            ) : (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <span style={{ fontSize: 14, color: CSS_PALETTE.muted }}>—（待采集）</span>
                <Tooltip
                  trigger={['hover', 'focus', 'click']}
                  title="需智慧教学播放端接入停留心跳，当前仅统计打开次数"
                >
                  <button
                    type="button"
                    aria-label="查看停留时长采集说明"
                    style={{
                      border: 'none',
                      background: 'transparent',
                      padding: 0,
                      cursor: 'pointer',
                      fontSize: 12,
                      lineHeight: 1,
                      color: CSS_PALETTE.muted,
                      minWidth: 20,
                      minHeight: 20,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    ⓘ
                  </button>
                </Tooltip>
              </span>
            )}
          </div>
        </Col>
      </Row>
      <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${CSS_PALETTE.line}` }}>
        <Row gutter={[8, 8]}>
          {funnelSteps.map((step) => (
            <Col
              key={step.label}
              xs={12}
              sm={8}
              md={4}
              style={{
                flex: isMobile ? undefined : '1 1 0%',
                minWidth: 0,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  gap: 6,
                  fontSize: 12,
                  color: CSS_PALETTE.slate,
                }}
              >
                <span
                  title={'labelTip' in step ? step.labelTip : undefined}
                  style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                >
                  {step.label}
                </span>
                {step.na ? (
                  <Tooltip trigger={['hover', 'focus', 'click']} title={step.tip}>
                    <span
                      tabIndex={0}
                      style={{
                        color: CSS_PALETTE.muted,
                        cursor: 'help',
                        whiteSpace: 'nowrap',
                        flexShrink: 0,
                      }}
                    >
                      —
                    </span>
                  </Tooltip>
                ) : (
                  <strong className="tabular-nums" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                    {formatNumber(step.value)}
                  </strong>
                )}
              </div>
              <Progress
                aria-label={`${step.label}完成率`}
                percent={step.na ? 0 : step.pct}
                size="small"
                showInfo={false}
                strokeColor={CSS_PALETTE.brand}
              />
            </Col>
          ))}
        </Row>
        {isActivityScoped && (
          <div style={{ marginTop: 6, fontSize: 12, color: CSS_PALETTE.muted }}>
            单活动口径仅统计活动级行为；课程浏览、主题进入请从「热门课程」维度查看
          </div>
        )}
      </div>
    </div>
  )
}
