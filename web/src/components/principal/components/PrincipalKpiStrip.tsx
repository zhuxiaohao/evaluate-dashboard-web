import { Progress, Tag } from 'antd'
import {
  ApartmentOutlined,
  ClockCircleOutlined,
  DashboardOutlined,
  RiseOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import { CSS_PALETTE } from '../../../constants/theme'
import type {
  ClassSummaryVO,
  OrganMatrixRowVO,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
} from '../../../types/statistics'
import { formatNumber } from '../../../utils/format'
import KpiCard from '../../ui/KpiCard'
import { computeHealthMeta } from '../utils/principalMetrics'

interface PrincipalKpiStripProps {
  loading: boolean
  organRow: OrganMatrixRowVO | null
  classRows: ClassSummaryVO[]
  onlineCount: number
  activitySummary: UserActivitySummaryVO | null
  retention: UserActivityRetentionVO | null
  totalOutput: number
  teacherActiveRate: number
  parentBindRate: number
}

/** 园长工作台健康分主卡片与 6 项核心 KPI 指标带 */
export default function PrincipalKpiStrip({
  loading,
  organRow,
  classRows,
  onlineCount,
  activitySummary,
  retention,
  totalOutput,
  teacherActiveRate,
  parentBindRate,
}: PrincipalKpiStripProps) {
  const healthScore = organRow?.healthScore ?? 0
  const { level: healthLevel, hint: healthHint } = computeHealthMeta(healthScore)
  const studentSum = classRows.reduce((s, r) => s + (r.studentCount || 0), 0)
  const avgClassSize = classRows.length > 0 ? Math.round(studentSum / classRows.length) : 0

  return (
    <>
      <section className={`principal-health-hero${loading ? ' ui-refetching' : ''}`} aria-busy={loading}>
        <div className="principal-health-hero__score-block">
          <div className="principal-health-hero__label">园所数字化健康分</div>
          <div className="principal-health-hero__value-row">
            <span className="principal-health-hero__value tabular-nums" style={{ color: healthLevel.stroke }}>
              {healthScore}
            </span>
            <span className="principal-health-hero__unit">分</span>
            <Tag color={healthLevel.color} style={{ marginInlineEnd: 0 }}>
              {healthLevel.label}
            </Tag>
          </div>
        </div>
        <div className="principal-health-hero__detail">
          <Progress
            aria-label="本园健康分"
            percent={healthScore}
            showInfo={false}
            size="small"
            strokeColor={healthLevel.stroke}
          />
          <div className="principal-health-hero__hint">{healthHint}</div>
        </div>
      </section>

      <div className={`principal-kpi-grid${loading ? ' ui-refetching' : ''}`} aria-busy={loading}>
        <KpiCard
          label="全园班级与班额"
          value={`${formatNumber(classRows.length)} 个班`}
          numericValue={classRows.length}
          unit=" 个班"
          staggerIndex={0}
          caption={`在班幼儿 ${formatNumber(studentSum)} 人 · 均班 ${avgClassSize} 人`}
          icon={<ApartmentOutlined />}
          accent={CSS_PALETTE.brand}
        />
        <KpiCard
          label="在职教师与活跃率"
          value={`${formatNumber(organRow?.activeTeachers ?? 0)} / ${formatNumber(organRow?.teacherCount ?? 0)}`}
          staggerIndex={1}
          caption={`教师活跃率 ${teacherActiveRate}%`}
          icon={<TeamOutlined />}
          accent={CSS_PALETTE.brand}
        />
        <KpiCard
          label="家长绑定与活跃"
          value={`${parentBindRate}%`}
          numericValue={parentBindRate}
          unit="%"
          staggerIndex={2}
          caption={`已绑定 ${formatNumber(organRow?.boundStudentCount ?? 0)} / ${formatNumber(organRow?.studentCount ?? 0)} 名幼儿`}
          icon={<UserOutlined />}
          accent={CSS_PALETTE.teal}
        />
        <KpiCard
          label="当前在线 / 日活"
          value={`${formatNumber(onlineCount)} / ${formatNumber(activitySummary?.dau ?? 0)}`}
          staggerIndex={3}
          caption={`近 7 日活跃 ${formatNumber(activitySummary?.wau ?? 0)} 人`}
          icon={<DashboardOutlined />}
          accent={CSS_PALETTE.info}
        />
        <KpiCard
          label="实测人均活跃时长"
          value={`${(activitySummary?.avgDurationMinutes ?? 0).toFixed(1)} 分钟`}
          numericValue={activitySummary?.avgDurationMinutes ?? 0}
          decimals={1}
          unit=" 分钟"
          staggerIndex={4}
          caption={`次日留存 ${retention ? `${retention.nextDayRate.toFixed(1)}%` : '—'}`}
          icon={<ClockCircleOutlined />}
          accent={CSS_PALETTE.success}
        />
        <KpiCard
          label="保教核心产出总量"
          value={formatNumber(totalOutput)}
          numericValue={totalOutput}
          staggerIndex={5}
          caption={`拾光 ${formatNumber(organRow?.tysgRecordCount ?? 0)} · 档案 ${formatNumber(organRow?.jncPageCount ?? 0)}`}
          icon={<RiseOutlined />}
          accent={CSS_PALETTE.brandStrong}
        />
      </div>
    </>
  )
}
