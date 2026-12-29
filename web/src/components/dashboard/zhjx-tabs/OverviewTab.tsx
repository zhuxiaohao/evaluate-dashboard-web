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
    <div className="zhjx-overview-panel">
      <Row gutter={[10, 10]}>
        <Col xs={12} sm={12} md={6}>
          <div className="fs-label text-muted">覆盖园所 / 渗透率</div>
          <div className="zhjx-overview-value tabular-nums">
            {overviewLoading && !overview ? '—' : `${formatNumber(overview?.coveredGardens)} 所`}
            <span className="zhjx-overview-sub text-brand">
              {asNumber(overview?.gardenPenetrationRate).toFixed(1)}%
            </span>
          </div>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <div className="fs-label text-muted">活跃老师 / 园均</div>
          <div className="zhjx-overview-value tabular-nums">
            {overviewLoading && !overview ? '—' : `${formatNumber(overview?.activeTeachers)} 人`}
            <span className="zhjx-overview-sub text-slate">
              {asNumber(overview?.avgTeachersPerGarden).toFixed(1)} 人/园
            </span>
          </div>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <div className="fs-label text-muted">总点击 / 课件打开率</div>
          <div className="zhjx-overview-value tabular-nums">
            {overviewLoading && !overview ? '—' : formatNumber(overview?.totalClicks)}
            <span className="zhjx-overview-sub text-success">
              课件 {asNumber(overview?.coursewareRate).toFixed(1)}%
            </span>
          </div>
        </Col>
        <Col xs={12} sm={12} md={6}>
          <div className="fs-label text-muted">累计停留 / 人均单次</div>
          <div className="zhjx-overview-value tabular-nums">
            {overviewLoading && !overview ? (
              '—'
            ) : hasDurationData ? (
              <>
                {formatDurationSeconds(overview?.totalDurationSeconds)}
                <span className="zhjx-overview-sub text-violet">
                  均 {formatDurationSeconds(overview?.avgDurationSeconds)}
                </span>
              </>
            ) : (
              <span className="flex-row-center">
                <span className="fs-body text-muted">—（待采集）</span>
                <Tooltip
                  trigger={['hover', 'focus', 'click']}
                  title="需智慧教学播放端接入停留心跳，当前仅统计打开次数"
                >
                  <button type="button" aria-label="查看停留时长采集说明" className="zhjx-info-btn">
                    ⓘ
                  </button>
                </Tooltip>
              </span>
            )}
          </div>
        </Col>
      </Row>
      <div className="zhjx-overview-funnel">
        <Row gutter={[8, 8]}>
          {funnelSteps.map((step) => (
            <Col
              key={step.label}
              xs={12}
              sm={8}
              md={4}
              style={isMobile ? undefined : { flex: '1 1 0%', minWidth: 0 }}
            >
              <div className="flex-between fs-label text-slate">
                <span title={'labelTip' in step ? step.labelTip : undefined} className="text-ellipsis">
                  {step.label}
                </span>
                {step.na ? (
                  <Tooltip trigger={['hover', 'focus', 'click']} title={step.tip}>
                    <span tabIndex={0} className="text-muted cursor-help nowrap shrink-0">
                      —
                    </span>
                  </Tooltip>
                ) : (
                  <strong className="tabular-nums nowrap shrink-0">{formatNumber(step.value)}</strong>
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
          <div className="mt-8 fs-label text-muted">
            单活动口径仅统计活动级行为；课程浏览、主题进入请从「热门课程」维度查看
          </div>
        )}
      </div>
    </div>
  )
}
