import { useState } from 'react'
import { Tag, Tooltip } from 'antd'
import type {
  ActiveUserRange,
  HourlyActivityVO,
  MinuteOnlineVO,
  ModuleBehaviorHotVO,
  SdkHealthVO,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
} from '../../../types/statistics'
import { SkeletonRows } from '../../ui/StateBlocks'
import OnlineUsersDrawer from '../OnlineUsersDrawer'
import ActiveUsersDrawer, { type ActiveUsersScope } from '../ActiveUsersDrawer'
import HourlyUsersDrawer from '../HourlyUsersDrawer'
import RetentionCard, { type RetentionRole } from './RetentionCard'
import HourlyHeatmapCard from './HourlyHeatmapCard'
import OnlinePulseCard from './OnlinePulseCard'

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

export type { RetentionRole }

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
  const [onlineDrawerOpen, setOnlineDrawerOpen] = useState(false)
  const [activeRange, setActiveRange] = useState<ActiveUserRange>('DAY')
  const [activeOpen, setActiveOpen] = useState(false)
  const [hourlyDrawerOpen, setHourlyDrawerOpen] = useState(false)
  const [selectedHour, setSelectedHour] = useState(() => String(new Date().getHours()).padStart(2, '0'))
  const hasSummary = Boolean(summary?.statDate)

  return (
    <div className="cockpit-panel">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">用户活跃与留存</div>
          <Tooltip
            placement="bottom"
            title="日活/周活/月活（DAU/WAU/MAU，分别统计结束日当日、近 7 天、近 30 天去重）与分时图以结束日（默认今日）为基准；留存率取历史基准日；模块与页面热度随所选统计周期统计。"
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
          <RetentionCard
            summary={summary}
            retention={retention}
            moduleHot={moduleHot}
            pageHot={pageHot}
            hasSummary={hasSummary}
            retentionDays={retentionDays}
            onRetentionDaysChange={onRetentionDaysChange}
            retentionRole={retentionRole}
            onRetentionRoleChange={onRetentionRoleChange}
            onOpenOnlineDrawer={() => setOnlineDrawerOpen(true)}
            onOpenActiveDrawer={(range) => {
              setActiveRange(range)
              setActiveOpen(true)
            }}
          />

          <div className="activity-split-grid--charts">
            <HourlyHeatmapCard
              hourlyActivity={hourlyActivity}
              prevHourlyActivity={prevHourlyActivity}
              compareYesterday={compareYesterday}
              onCompareYesterdayChange={onCompareYesterdayChange}
              summary={summary}
              statDateLabel={statDateLabel}
              onHourClick={(hour) => {
                setSelectedHour(hour)
                setHourlyDrawerOpen(true)
              }}
              onOpenDrawer={() => setHourlyDrawerOpen(true)}
            />
            <OnlinePulseCard
              minuteOnline={minuteOnline}
              onlineMinutes={onlineMinutes}
              onOnlineMinutesChange={onOnlineMinutesChange}
              onOpenDrawer={() => setOnlineDrawerOpen(true)}
            />
          </div>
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
