import { useMemo } from 'react'
import { Switch, Tooltip } from 'antd'
import { CSS_PALETTE } from '../../../constants/theme'
import { useChartPalette } from '../../../hooks/useChartPalette'
import type { HourlyActivityVO, UserActivitySummaryVO } from '../../../types/statistics'
import { asNumber, formatNumber } from '../../../utils/format'
import { EmptyBlock } from '../../ui/StateBlocks'
import { buildHourlyActivityOption } from '../activity/activityChartOptions'
import { useEChart, type EChartOption } from '../echarts'

interface Props {
  hourlyActivity: HourlyActivityVO[]
  prevHourlyActivity: HourlyActivityVO[]
  compareYesterday: boolean
  onCompareYesterdayChange?: (checked: boolean) => void
  summary: UserActivitySummaryVO | null
  statDateLabel: string
  onHourClick: (hour: string) => void
  onOpenDrawer: () => void
}

export default function HourlyHeatmapCard({
  hourlyActivity,
  prevHourlyActivity,
  compareYesterday,
  onCompareYesterdayChange,
  summary,
  statDateLabel,
  onHourClick,
  onOpenDrawer,
}: Props) {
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

  const { palette, tooltip } = useChartPalette()
  const hourlyOption = useMemo<EChartOption | null>(
    () =>
      buildHourlyActivityOption(hourlyActivity, prevHourlyActivity, compareYesterday, { palette, tooltip }),
    [hourlyActivity, prevHourlyActivity, compareYesterday, palette, tooltip],
  )

  const hourlyChartRef = useEChart(hourlyOption, (params) => {
    const idx = typeof params.dataIndex === 'number' ? params.dataIndex : -1
    const matched = idx >= 0 ? hourlyActivity[idx]?.hour : undefined
    const nameMatch =
      typeof params.name === 'string' ? params.name.replace(/时$/, '').padStart(2, '0') : undefined
    const targetHour = matched || (nameMatch && /^\d{2}$/.test(nameMatch) ? nameMatch : undefined)
    if (!targetHour) return
    onHourClick(targetHour)
  })

  return (
    <div>
      <div
        style={{
          padding: '12px 14px',
          borderRadius: 'var(--radius-control)',
          border: `1px solid ${CSS_PALETTE.line}`,
          background: CSS_PALETTE.surface,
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
            <button type="button" className="activity-link-btn ui-press" onClick={onOpenDrawer}>
              查看分时明细 <span className="ui-drill-arrow">›</span>
            </button>
          </div>
        </div>
        <Tooltip title="活跃/登录人数为当日全天去重：教师取登录日志口径，家长取家长端登录口径；登录人次为当日累计登录次数">
          <div className="activity-hourly-summary tabular-nums">
            <span>
              当日去重：活跃教师{' '}
              <strong style={{ color: CSS_PALETTE.ink }}>
                {formatNumber(summary?.activeTeachers ?? hourlyTotals.activeTeachers)}
              </strong>{' '}
              · 活跃家长{' '}
              <strong style={{ color: CSS_PALETTE.ink }}>
                {formatNumber(summary?.activeParents ?? hourlyTotals.activeParents)}
              </strong>{' '}
              ｜ 登录教师{' '}
              <strong style={{ color: CSS_PALETTE.ink }}>
                {formatNumber(
                  summary?.dailyLoginUsers != null &&
                    (summary.dailyLoginUsers > 0 || hourlyTotals.teacherLoginUsers === 0)
                    ? summary.dailyLoginUsers
                    : hourlyTotals.teacherLoginUsers,
                )}
              </strong>{' '}
              · 登录家长{' '}
              <strong style={{ color: CSS_PALETTE.ink }}>
                {formatNumber(summary?.dailyParentLoginUsers || hourlyTotals.parentLoginUsers)}
              </strong>
            </span>
            <span>
              登录人次 教师{' '}
              <strong style={{ color: CSS_PALETTE.ink }}>
                {formatNumber(hourlyTotals.teacherLoginCount)}
              </strong>{' '}
              · 家长{' '}
              <strong style={{ color: CSS_PALETTE.ink }}>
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
          <div ref={hourlyChartRef} className="activity-chart-box" />
        )}
      </div>
    </div>
  )
}
