import { useState } from 'react'
import { Progress, Segmented, Select, Tooltip } from 'antd'
import { APP_LABEL_MAP } from '../../../constants/modules'
import { CSS_PALETTE } from '../../../constants/theme'
import type {
  ModuleBehaviorHotVO,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
} from '../../../types/statistics'
import { formatNumber } from '../../../utils/format'
import { EmptyBlock } from '../../ui/StateBlocks'
import type { ActiveUserRange } from '../../../types/statistics'

export type RetentionRole = 'ALL' | 'TEACHER' | 'PARENT'

interface Props {
  summary: UserActivitySummaryVO | null
  retention: UserActivityRetentionVO | null
  moduleHot: ModuleBehaviorHotVO[]
  pageHot: ModuleBehaviorHotVO[]
  hasSummary: boolean
  retentionDays: number
  onRetentionDaysChange?: (days: number) => void
  retentionRole: RetentionRole
  onRetentionRoleChange?: (role: RetentionRole) => void
  onOpenOnlineDrawer: () => void
  onOpenActiveDrawer: (range: ActiveUserRange) => void
}

export default function RetentionCard({
  summary,
  retention,
  moduleHot,
  pageHot,
  hasSummary,
  retentionDays,
  onRetentionDaysChange,
  retentionRole,
  onRetentionRoleChange,
  onOpenOnlineDrawer,
  onOpenActiveDrawer,
}: Props) {
  const [hotTab, setHotTab] = useState<'app' | 'page'>('app')
  const activeHotList = hotTab === 'app' ? moduleHot : pageHot
  const maxPv = Math.max(1, ...activeHotList.map((item) => item.pv ?? 0))

  const elapsedDays = (() => {
    if (!retention?.baseDate) return 0
    const base = new Date(`${retention.baseDate}T00:00:00`)
    if (Number.isNaN(base.getTime())) return 0
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return Math.floor((today.getTime() - base.getTime()) / (24 * 60 * 60 * 1000))
  })()

  // 教师 / 家长两组的固定配色：和上下两张图（青=教师、紫=家长）保持一致
  const teacherDot = CSS_PALETTE.teal
  const parentDot = CSS_PALETTE.violet
  const perTeacherMin =
    (summary?.activeTeachers ?? 0) > 0
      ? (summary?.teacherDurationMinutes ?? 0) / (summary?.activeTeachers ?? 1)
      : null
  const perParentMin =
    (summary?.activeParents ?? 0) > 0
      ? (summary?.parentDurationMinutes ?? 0) / (summary?.activeParents ?? 1)
      : null

  const kpiCards: Array<{
    label: string
    value: string
    unit: string
    hint: string
    split?: Array<{ label: string; value: string; color: string }>
    onAction?: () => void
  }> = [
    {
      label: '日活跃用户',
      value: formatNumber(summary?.dau),
      unit: '人',
      hint: '统计日去重后的活跃用户数（教师 + 家长），点击查看明细，含每人登录次数',
      split: [
        { label: '教师', value: formatNumber(summary?.activeTeachers), color: teacherDot },
        { label: '家长', value: formatNumber(summary?.activeParents), color: parentDot },
      ],
      onAction: () => onOpenActiveDrawer('DAY'),
    },
    {
      label: '周活跃用户',
      value: formatNumber(summary?.wau),
      unit: '人',
      hint: '近7日去重活跃用户数（教师 + 家长），点击查看明细，含每人登录次数',
      split: [
        { label: '教师', value: formatNumber(summary?.wauTeachers), color: teacherDot },
        { label: '家长', value: formatNumber(summary?.wauParents), color: parentDot },
      ],
      onAction: () => onOpenActiveDrawer('WEEK'),
    },
    {
      label: '月活跃用户',
      value: formatNumber(summary?.mau),
      unit: '人',
      hint: '近30日去重活跃用户数（教师 + 家长），点击查看明细，含每人登录次数',
      split: [
        { label: '教师', value: formatNumber(summary?.mauTeachers), color: teacherDot },
        { label: '家长', value: formatNumber(summary?.mauParents), color: parentDot },
      ],
      onAction: () => onOpenActiveDrawer('MONTH'),
    },
    {
      label: '教师活跃率',
      value: (summary?.teacherActiveRate ?? 0).toFixed(1),
      unit: '%',
      hint: `活跃教师 ${formatNumber(summary?.activeTeachers)} / 在职教师 ${formatNumber(summary?.totalTeachers)}`,
      split: [
        { label: '活跃', value: `${formatNumber(summary?.activeTeachers)} 人`, color: teacherDot },
        { label: '在职', value: `${formatNumber(summary?.totalTeachers)} 人`, color: CSS_PALETTE.muted },
      ],
    },
    {
      label: '家长活跃率',
      value: (summary?.parentActiveRate ?? 0).toFixed(1),
      unit: '%',
      hint: `活跃家长 ${formatNumber(summary?.activeParents)} / 已绑定家长 ${formatNumber(summary?.totalParents)}`,
      split: [
        { label: '活跃', value: `${formatNumber(summary?.activeParents)} 人`, color: parentDot },
        { label: '已绑定', value: `${formatNumber(summary?.totalParents)} 人`, color: CSS_PALETTE.muted },
      ],
    },
    {
      label: '实时在线人数',
      value: formatNumber(summary?.onlineUserCount),
      unit: '人',
      hint: '最近 90 秒内活跃的用户数（教师按心跳、家长按带登录态的请求计，仅统计日为今天时有效），点击查看在线明细',
      split: [
        { label: '教师', value: formatNumber(summary?.onlineTeacherCount), color: teacherDot },
        { label: '家长', value: formatNumber(summary?.onlineParentCount), color: parentDot },
      ],
      onAction: onOpenOnlineDrawer,
    },
    {
      label: '实测人均活跃时长',
      value: (summary?.avgDurationMinutes ?? 0).toFixed(1),
      unit: '分钟',
      hint: `统计日累计有效时长 ${formatNumber(summary?.totalDurationMinutes)} 分钟 ÷ DAU（来自心跳/停留实测）`,
      split: [
        {
          label: '教师',
          value: perTeacherMin == null ? '—' : `${perTeacherMin.toFixed(1)} 分钟`,
          color: teacherDot,
        },
        {
          label: '家长',
          value: perParentMin == null ? '—' : `${perParentMin.toFixed(1)} 分钟`,
          color: parentDot,
        },
      ],
    },
  ]

  const retentionItems = [
    {
      label: '次日留存率',
      rate: retention?.nextDayRate ?? 0,
      retained: retention?.nextDayRetained ?? 0,
      daysNeeded: 1,
      color: CSS_PALETTE.info,
    },
    {
      label: '7 日留存率',
      rate: retention?.day7Rate ?? 0,
      retained: retention?.day7Retained ?? 0,
      daysNeeded: 7,
      color: CSS_PALETTE.teal,
    },
    {
      label: '30 日留存率',
      rate: retention?.day30Rate ?? 0,
      retained: retention?.day30Retained ?? 0,
      daysNeeded: 30,
      color: CSS_PALETTE.brand,
    },
  ]

  return (
    <>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))',
          gap: 10,
        }}
      >
        {kpiCards.map((card) => {
          const inner = (
            <>
              <div className="activity-kpi-card__head">
                <span className="activity-kpi-card__label">{card.label}</span>
                {card.onAction && <span className="activity-kpi-card__link ui-drill-arrow">明细 ›</span>}
              </div>
              <div className="activity-kpi-card__val-row">
                <span className="activity-kpi-card__val tabular-nums">{hasSummary ? card.value : '—'}</span>
                {hasSummary && <span className="activity-kpi-card__unit">{card.unit}</span>}
              </div>
              {hasSummary && card.split ? (
                <div className="activity-kpi-card__split tabular-nums">
                  {card.split.map((part) => (
                    <span key={part.label} className="activity-kpi-card__part">
                      <span
                        aria-hidden="true"
                        className="activity-kpi-card__dot"
                        style={{ background: part.color }}
                      />
                      <span>{part.label}</span>
                      <strong>{part.value}</strong>
                    </span>
                  ))}
                </div>
              ) : null}
            </>
          )
          return (
            <div key={card.label}>
              <Tooltip title={card.hint}>
                {card.onAction ? (
                  <button
                    type="button"
                    className="activity-kpi-card activity-kpi-card--interactive"
                    onClick={card.onAction}
                  >
                    {inner}
                  </button>
                ) : (
                  <div className="activity-kpi-card">{inner}</div>
                )}
              </Tooltip>
            </div>
          )
        })}
      </div>

      <div className="activity-split-grid--retention">
        <div>
          <div
            style={{
              padding: 12,
              borderRadius: 'var(--radius-control)',
              border: `1px solid ${CSS_PALETTE.line}`,
              background: CSS_PALETTE.surface,
              height: '100%',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
                marginBottom: 10,
              }}
            >
              <span style={{ fontSize: 13, fontWeight: 600, color: CSS_PALETTE.ink, whiteSpace: 'nowrap' }}>
                用户留存率
              </span>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: CSS_PALETTE.muted }}>
                  基准日 {retention?.baseDate || '-'}（{formatNumber(retention?.baseUsers)} 人）
                </span>
                {onRetentionRoleChange && (
                  <Segmented
                    size="small"
                    value={retentionRole}
                    onChange={(val) => onRetentionRoleChange(val as RetentionRole)}
                    options={[
                      { label: '全部', value: 'ALL' },
                      { label: '教师', value: 'TEACHER' },
                      { label: '家长', value: 'PARENT' },
                    ]}
                  />
                )}
                {onRetentionDaysChange && (
                  <Select
                    size="small"
                    value={retentionDays}
                    onChange={onRetentionDaysChange}
                    style={{ width: 92 }}
                    options={[
                      { label: '7 天前', value: 7 },
                      { label: '14 天前', value: 14 },
                      { label: '30 天前', value: 30 },
                    ]}
                  />
                )}
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {(retention?.baseUsers ?? 0) === 0 ? (
                <EmptyBlock
                  title="暂无可用留存基准日"
                  description="日活埋点刚上线或筛选范围内近30天尚无连续两天活跃数据，次日将自动生成留存率"
                  compact
                />
              ) : (
                retentionItems.map((item) => (
                  <div key={item.label}>
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        fontSize: 12,
                        marginBottom: 2,
                      }}
                    >
                      <span style={{ color: CSS_PALETTE.slate }}>{item.label}</span>
                      <span className="tabular-nums" style={{ color: CSS_PALETTE.ink, fontWeight: 600 }}>
                        {elapsedDays < item.daysNeeded
                          ? '周期不足暂无'
                          : `${item.rate.toFixed(1)}%（${formatNumber(item.retained)} 人）`}
                      </span>
                    </div>
                    <Progress
                      aria-label={`${item.label || `${item.daysNeeded} 日`}留存率`}
                      percent={
                        elapsedDays < item.daysNeeded ? 0 : Math.min(100, Number(item.rate.toFixed(1)))
                      }
                      showInfo={false}
                      strokeColor={item.color}
                      size="small"
                    />
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div>
          <div
            style={{
              padding: 12,
              borderRadius: 'var(--radius-control)',
              border: `1px solid ${CSS_PALETTE.line}`,
              background: CSS_PALETTE.surface,
              height: '100%',
            }}
          >
            <div className="panel-head-row">
              <Tooltip title="访问次数指模块/页面被打开或操作的总次数，使用人数指统计期内去重后的独立使用人数。">
                <span className="panel-head-row__title" style={{ cursor: 'help' }}>
                  {hotTab === 'app' ? '各应用使用热度' : '热门页面访问排行'}（访问次数 / 使用人数）ⓘ
                </span>
              </Tooltip>
              <div className="panel-head-row__acts">
                <Segmented
                  size="small"
                  value={hotTab}
                  onChange={(val) => setHotTab(val as 'app' | 'page')}
                  options={[
                    { label: '应用热度', value: 'app' },
                    { label: '热门页面', value: 'page' },
                  ]}
                />
                <span style={{ fontSize: 12, color: CSS_PALETTE.muted }}>共 {activeHotList.length} 项</span>
              </div>
            </div>
            {activeHotList.length === 0 ? (
              <EmptyBlock
                title={hotTab === 'app' ? '暂无行为埋点数据' : '暂无页面访问数据'}
                description={
                  hotTab === 'app' ? '待业务接口触发后自动累计' : '业务端接入新版 SDK 路由采集后自动累计'
                }
                compact
              />
            ) : (
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  maxHeight: 252,
                  overflowY: 'auto',
                  paddingRight: 4,
                }}
              >
                {activeHotList.map((item, idx) => {
                  const appLabel =
                    hotTab === 'app'
                      ? (APP_LABEL_MAP[item.appCode] ?? `模块 ${item.appCode}`)
                      : item.bizName || APP_LABEL_MAP[item.appCode] || `页面 ${idx + 1}`
                  const pct = Math.round(((item.pv ?? 0) / maxPv) * 100)
                  const depth = (item.uv ?? 0) > 0 ? ((item.pv ?? 0) / (item.uv ?? 1)).toFixed(1) : '0.0'
                  return (
                    <div
                      key={
                        hotTab === 'app'
                          ? `${item.appCode ?? '0'}-${item.bizType ?? ''}-${idx}`
                          : `${item.appCode}-${item.bizName}-${idx}`
                      }
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: 8,
                          fontSize: 12,
                          marginBottom: 2,
                        }}
                      >
                        <span
                          title={appLabel}
                          style={{
                            color: CSS_PALETTE.ink,
                            fontWeight: 600,
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          {appLabel}
                        </span>
                        <Tooltip
                          title={`PV ${formatNumber(item.pv)}（总访问/操作次数） / UV ${formatNumber(item.uv)}（去重人数） · 访问深度 ${depth} 次/人`}
                        >
                          <span className="tabular-nums" style={{ color: CSS_PALETTE.slate, flexShrink: 0 }}>
                            {formatNumber(item.pv)} 次 · {formatNumber(item.uv)} 人（{depth}次/人）
                          </span>
                        </Tooltip>
                      </div>
                      <Progress
                        aria-label={`${item.bizName || item.bizType || '页面'}访问深度`}
                        percent={pct}
                        showInfo={false}
                        strokeColor={CSS_PALETTE.brand}
                        size="small"
                      />
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
