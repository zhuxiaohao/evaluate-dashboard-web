import { useMemo, useState } from 'react'
import { Col, Progress, Row, Segmented, Select, Switch, Tag, Tooltip } from 'antd'
import type {
  ActiveUserRange,
  HourlyActivityVO,
  MinuteOnlineVO,
  ModuleBehaviorHotVO,
  SdkHealthVO,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
} from '../../types/statistics'
import { APP_LABEL_MAP } from '../../constants/modules'
import { PALETTE } from '../../constants/theme'
import { buildHourlyActivityOption, buildMinuteOnlineOption } from './activity/activityChartOptions'
import { asNumber, formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import { useEChart, type EChartOption } from './echarts'
import OnlineUsersDrawer from './OnlineUsersDrawer'
import ActiveUsersDrawer, { type ActiveUsersScope } from './ActiveUsersDrawer'
import HourlyUsersDrawer from './HourlyUsersDrawer'

interface UserActivityBandProps {
  summary: UserActivitySummaryVO | null
  retention: UserActivityRetentionVO | null
  moduleHot: ModuleBehaviorHotVO[]
  pageHot?: ModuleBehaviorHotVO[]
  hourlyActivity?: HourlyActivityVO[]
  prevHourlyActivity?: HourlyActivityVO[]
  compareYesterday?: boolean
  onCompareYesterdayChange?: (checked: boolean) => void
  minuteOnline?: MinuteOnlineVO[]
  onlineMinutes?: number
  onOnlineMinutesChange?: (minutes: number) => void
  gardenId?: number
  gardenName?: string
  retentionDays?: number
  onRetentionDaysChange?: (days: number) => void
  /** 留存率角色口径：ALL 全部 / TEACHER 教师 / PARENT 家长 */
  retentionRole?: RetentionRole
  onRetentionRoleChange?: (role: RetentionRole) => void
  sdkDateOffset?: number
  onSdkDateOffsetChange?: (offset: number) => void
  sdkHealth?: SdkHealthVO[]
  statDateLabel?: string
  /** 统计日（yyyy-MM-dd），用于日活/周活/月活明细的窗口终点 */
  statDate?: string
  /** 顶部筛选范围，明细名单与汇总保持同一口径 */
  activityScope?: ActiveUsersScope
  loading: boolean
}

/** 留存率可切换的角色口径 */
export type RetentionRole = 'ALL' | 'TEACHER' | 'PARENT'

/** 渲染用户活跃度汇总、留存率与功能模块热度面板 */
export default function UserActivityBand({
  summary,
  retention,
  moduleHot,
  pageHot = [],
  hourlyActivity = [],
  prevHourlyActivity = [],
  compareYesterday = false,
  onCompareYesterdayChange,
  minuteOnline = [],
  onlineMinutes = 60,
  onOnlineMinutesChange,
  gardenId,
  gardenName,
  retentionDays = 30,
  onRetentionDaysChange,
  retentionRole = 'ALL',
  onRetentionRoleChange,
  sdkDateOffset: _sdkDateOffset = 0,
  onSdkDateOffsetChange: _onSdkDateOffsetChange,
  sdkHealth: _sdkHealth = [],
  statDateLabel = '今日',
  statDate,
  activityScope,
  loading,
}: UserActivityBandProps) {
  const [hotTab, setHotTab] = useState<'app' | 'page'>('app')
  const [onlineDrawerOpen, setOnlineDrawerOpen] = useState(false)
  const [activeRange, setActiveRange] = useState<ActiveUserRange>('DAY')
  const [activeOpen, setActiveOpen] = useState(false)
  const [hourlyDrawerOpen, setHourlyDrawerOpen] = useState(false)
  const [selectedHour, setSelectedHour] = useState(() => String(new Date().getHours()).padStart(2, '0'))
  const hasSummary = Boolean(summary?.statDate)
  const activeHotList = hotTab === 'app' ? moduleHot : pageHot
  const maxPv = Math.max(1, ...activeHotList.map((item) => item.pv ?? 0))

  const hourlyTotals = useMemo(() => {
    let activeUsers = 0
    let loginUsers = 0
    let loginCount = 0
    let activeTeachers = 0
    let activeParents = 0
    let teacherLoginUsers = 0
    let parentLoginUsers = 0
    let teacherLoginCount = 0
    let parentLoginCount = 0
    for (const h of hourlyActivity) {
      activeUsers += asNumber(h.activeUsers)
      loginUsers += asNumber(h.loginUsers)
      loginCount += asNumber(h.loginCount)
      activeTeachers += asNumber(h.activeTeachers ?? h.activeUsers)
      activeParents += asNumber(h.activeParents)
      teacherLoginUsers += asNumber(h.teacherLoginUsers ?? h.loginUsers)
      parentLoginUsers += asNumber(h.parentLoginUsers)
      teacherLoginCount += asNumber(h.teacherLoginCount ?? h.loginCount)
      parentLoginCount += asNumber(h.parentLoginCount)
    }
    return {
      activeUsers,
      loginUsers,
      loginCount,
      activeTeachers,
      activeParents,
      teacherLoginUsers,
      parentLoginUsers,
      teacherLoginCount,
      parentLoginCount,
    }
  }, [hourlyActivity])

  const hourlyOption = useMemo<EChartOption | null>(
    () => buildHourlyActivityOption(hourlyActivity, prevHourlyActivity, compareYesterday),
    [hourlyActivity, prevHourlyActivity, compareYesterday],
  )

  // 角色拆分采集是本次新增的 Redis 集合，上线前入库的分钟桶只有合计值；此时退回单条总量柱，避免画出两条恒 0 的角色线
  const minuteRoleSplitReady = useMemo(
    () => minuteOnline.some((m) => asNumber(m.teacherOnline) + asNumber(m.parentOnline) > 0),
    [minuteOnline],
  )

  const minuteOption = useMemo<EChartOption | null>(
    () => buildMinuteOnlineOption(minuteOnline, minuteRoleSplitReady),
    [minuteOnline, minuteRoleSplitReady],
  )

  const hourlyChartRef = useEChart(hourlyOption, (params) => {
    const idx = typeof params.dataIndex === 'number' ? params.dataIndex : -1
    const matched = idx >= 0 ? hourlyActivity[idx]?.hour : undefined
    const nameMatch =
      typeof params.name === 'string' ? params.name.replace(/时$/, '').padStart(2, '0') : undefined
    const targetHour = matched || (nameMatch && /^\d{2}$/.test(nameMatch) ? nameMatch : undefined)
    if (!targetHour) return
    setSelectedHour(targetHour)
    setHourlyDrawerOpen(true)
  })
  const minuteChartRef = useEChart(minuteOption)

  const elapsedDays = (() => {
    if (!retention?.baseDate) return 0
    const base = new Date(`${retention.baseDate}T00:00:00`)
    if (Number.isNaN(base.getTime())) return 0
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    return Math.floor((today.getTime() - base.getTime()) / (24 * 60 * 60 * 1000))
  })()

  // 教师 / 家长两组的固定配色：和上下两张图（青=教师、紫=家长）保持一致
  const teacherDot = PALETTE.teal
  const parentDot = PALETTE.violet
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
        onAction: () => {
          setActiveRange('DAY')
          setActiveOpen(true)
        },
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
        onAction: () => {
          setActiveRange('WEEK')
          setActiveOpen(true)
        },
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
        onAction: () => {
          setActiveRange('MONTH')
          setActiveOpen(true)
        },
      },
      {
        label: '教师活跃率',
        value: (summary?.teacherActiveRate ?? 0).toFixed(1),
        unit: '%',
        hint: `活跃教师 ${formatNumber(summary?.activeTeachers)} / 在职教师 ${formatNumber(summary?.totalTeachers)}`,
        split: [
          { label: '活跃', value: `${formatNumber(summary?.activeTeachers)} 人`, color: teacherDot },
          { label: '在职', value: `${formatNumber(summary?.totalTeachers)} 人`, color: PALETTE.muted },
        ],
      },
      {
        label: '家长活跃率',
        value: (summary?.parentActiveRate ?? 0).toFixed(1),
        unit: '%',
        hint: `活跃家长 ${formatNumber(summary?.activeParents)} / 已绑定家长 ${formatNumber(summary?.totalParents)}`,
        split: [
          { label: '活跃', value: `${formatNumber(summary?.activeParents)} 人`, color: parentDot },
          { label: '已绑定', value: `${formatNumber(summary?.totalParents)} 人`, color: PALETTE.muted },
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
        onAction: () => setOnlineDrawerOpen(true),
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
      color: PALETTE.info,
    },
    {
      label: '7 日留存率',
      rate: retention?.day7Rate ?? 0,
      retained: retention?.day7Retained ?? 0,
      daysNeeded: 7,
      color: PALETTE.teal,
    },
    {
      label: '30 日留存率',
      rate: retention?.day30Rate ?? 0,
      retained: retention?.day30Retained ?? 0,
      daysNeeded: 30,
      color: PALETTE.brand,
    },
  ]

  return (
    <div className="cockpit-panel">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">用户活跃与留存</div>
          <Tooltip
            placement="bottom"
            title="DAU/WAU/MAU（分别统计结束日当日、近7天、近30天去重）与分时图以结束日（默认今日）为基准；留存率取历史基准日；模块与页面热度随所选统计周期统计。"
          >
            <div className="cockpit-panel__subtitle">
              日活 / 周活 / 月活（教师·家长）· 活跃率 · 留存与功能热度 ⓘ
            </div>
          </Tooltip>
        </div>
        <Tag color={hasSummary ? 'processing' : 'default'}>
          {hasSummary ? `统计日 ${summary?.statDate || '-'}` : '暂无数据'}
        </Tag>
      </div>

      {loading && !summary ? (
        <SkeletonRows rows={3} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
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
                    <span className="activity-kpi-card__val tabular-nums">
                      {hasSummary ? card.value : '—'}
                    </span>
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

          <Row gutter={[14, 14]}>
            <Col xs={24} xl={10}>
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: `1px solid ${PALETTE.line}`,
                  background: PALETTE.surface,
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
                  <span style={{ fontSize: 13, fontWeight: 600, color: PALETTE.ink, whiteSpace: 'nowrap' }}>
                    用户留存率
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 12, color: PALETTE.muted }}>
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
                          <span style={{ color: PALETTE.slate }}>{item.label}</span>
                          <span className="tabular-nums" style={{ color: PALETTE.ink, fontWeight: 600 }}>
                            {elapsedDays < item.daysNeeded
                              ? '周期不足暂无'
                              : `${item.rate.toFixed(1)}%（${formatNumber(item.retained)} 人）`}
                          </span>
                        </div>
                        <Progress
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
            </Col>

            <Col xs={24} xl={14}>
              <div
                style={{
                  padding: 12,
                  borderRadius: 10,
                  border: `1px solid ${PALETTE.line}`,
                  background: PALETTE.surface,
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
                    <span style={{ fontSize: 12, color: PALETTE.muted }}>共 {activeHotList.length} 项</span>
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
                                color: PALETTE.ink,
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
                              <span className="tabular-nums" style={{ color: PALETTE.slate, flexShrink: 0 }}>
                                {formatNumber(item.pv)} 次 · {formatNumber(item.uv)} 人（{depth}次/人）
                              </span>
                            </Tooltip>
                          </div>
                          <Progress percent={pct} showInfo={false} strokeColor={PALETTE.brand} size="small" />
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </Col>
          </Row>

          <Row gutter={[14, 14]}>
            <Col xs={24} lg={13}>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: `1px solid ${PALETTE.line}`,
                  background: PALETTE.surface,
                }}
              >
                <div className="activity-hourly-head">
                  <div>
                    <div className="activity-hourly-head__title">
                      每小时活跃与登录人数（{statDateLabel} · 00–23 时）
                    </div>
                    <div className="activity-hourly-head__sub">点击柱条查看对应小时的用户活跃明细</div>
                  </div>
                  <div className="activity-hourly-head__acts">
                    {onCompareYesterdayChange && (
                      <span className="activity-hourly-head__switch">
                        <Switch
                          size="small"
                          aria-label="对比前一日"
                          checked={compareYesterday}
                          onChange={onCompareYesterdayChange}
                        />
                        <span>对比前一日</span>
                      </span>
                    )}
                    <button
                      type="button"
                      className="activity-link-btn ui-press"
                      onClick={() => setHourlyDrawerOpen(true)}
                    >
                      查看分时明细 <span className="ui-drill-arrow">›</span>
                    </button>
                  </div>
                </div>
                <Tooltip title="活跃/登录人数为当日全天去重：教师取登录日志口径，家长取家长端登录口径；登录人次为当日累计登录次数">
                  <div className="activity-hourly-summary tabular-nums">
                    <span>
                      当日去重：活跃教师{' '}
                      <strong style={{ color: PALETTE.ink }}>
                        {formatNumber(summary?.activeTeachers ?? hourlyTotals.activeTeachers)}
                      </strong>{' '}
                      · 活跃家长{' '}
                      <strong style={{ color: PALETTE.ink }}>
                        {formatNumber(summary?.activeParents ?? hourlyTotals.activeParents)}
                      </strong>{' '}
                      ｜ 登录教师{' '}
                      <strong style={{ color: PALETTE.ink }}>
                        {formatNumber(
                          summary?.dailyLoginUsers != null &&
                            (summary.dailyLoginUsers > 0 || hourlyTotals.teacherLoginUsers === 0)
                            ? summary.dailyLoginUsers
                            : hourlyTotals.teacherLoginUsers,
                        )}
                      </strong>{' '}
                      · 登录家长{' '}
                      <strong style={{ color: PALETTE.ink }}>
                        {formatNumber(summary?.dailyParentLoginUsers || hourlyTotals.parentLoginUsers)}
                      </strong>
                    </span>
                    <span>
                      登录人次 教师{' '}
                      <strong style={{ color: PALETTE.ink }}>
                        {formatNumber(hourlyTotals.teacherLoginCount)}
                      </strong>{' '}
                      · 家长{' '}
                      <strong style={{ color: PALETTE.ink }}>
                        {formatNumber(hourlyTotals.parentLoginCount)}
                      </strong>
                    </span>
                  </div>
                </Tooltip>
                {hourlyActivity.length === 0 ||
                  hourlyActivity.every(
                    (h) => (h.activeUsers ?? 0) === 0 && (h.loginUsers ?? 0) === 0 && (h.loginCount ?? 0) === 0,
                  ) ? (
                  <EmptyBlock
                    title="暂无分时统计数据"
                    description="当前日期暂未产生分时活跃记录，可切换其他日期或稍后重试"
                    compact
                  />
                ) : (
                  <div ref={hourlyChartRef} style={{ width: '100%', height: 220 }} />
                )}
              </div>
            </Col>
            <Col xs={24} lg={11}>
              <div
                className="uv-minute-card"
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  border: `1px solid ${PALETTE.line}`,
                  background: PALETTE.surface,
                }}
              >
                <div className="uv-minute-head">
                  <span
                    className="uv-minute-title"
                    style={{ fontSize: 13, fontWeight: 600, color: PALETTE.ink }}
                  >
                    近 {onlineMinutes} 分钟实时在线人数走势
                  </span>
                  <div className="uv-minute-acts">
                    {onOnlineMinutesChange && (
                      <Segmented
                        size="small"
                        value={onlineMinutes}
                        onChange={(v) => onOnlineMinutesChange(Number(v))}
                        options={[
                          { label: '15 分钟', value: 15 },
                          { label: '30 分钟', value: 30 },
                          { label: '60 分钟', value: 60 },
                          { label: '120 分钟', value: 120 },
                        ]}
                      />
                    )}
                    <span className="uv-minute-hint" style={{ fontSize: 12.5, color: PALETTE.muted }}>
                      {minuteRoleSplitReady ? '每分钟心跳去重 · 堆叠为教师/家长' : '每分钟心跳去重'}
                    </span>
                    <button
                      type="button"
                      className="uv-minute-link activity-link-btn ui-press"
                      onClick={() => setOnlineDrawerOpen(true)}
                    >
                      查看在线明细 <span className="ui-drill-arrow">›</span>
                    </button>
                  </div>
                </div>
                {minuteOnline.length === 0 || minuteOnline.every((m) => asNumber(m.onlineUsers) === 0) ? (
                  <EmptyBlock
                    title="暂无分钟级在线走势"
                    description="等待前端/小程序心跳上报后自动形成曲线"
                    compact
                  />
                ) : (
                  <div ref={minuteChartRef} style={{ width: '100%', height: 220 }} />
                )}
              </div>
            </Col>
          </Row>
        </div>
      )}

      <OnlineUsersDrawer
        open={onlineDrawerOpen}
        onClose={() => setOnlineDrawerOpen(false)}
        gardenId={gardenId}
        gardenName={gardenName}
      />

      <ActiveUsersDrawer
        open={activeOpen}
        onClose={() => setActiveOpen(false)}
        range={activeRange}
        statDate={statDate}
        scope={activityScope}
        scopeLabel={gardenName || activityScope?.cityName || activityScope?.organName}
      />

      <HourlyUsersDrawer
        open={hourlyDrawerOpen}
        onClose={() => setHourlyDrawerOpen(false)}
        statDate={statDate}
        hour={selectedHour}
        onHourChange={setSelectedHour}
        scope={activityScope}
        scopeLabel={gardenName || activityScope?.cityName || activityScope?.organName}
      />
    </div>
  )
}
