import { useEffect } from 'react'
import { Drawer, Tag, Tooltip } from 'antd'
import { PALETTE } from '../../constants/theme'
import type { OrganMatrixRowVO, OrganModuleStatsQuery } from '../../types/statistics'
import { formatNumber } from '../../utils/format'
import { trackFeatureView } from '../../hooks/useActivityTracker'
import ZhjxUsageTabs, { formatDurationSeconds } from './ZhjxUsageTabs'

export interface ZhjxDrawerTarget {
  kind: 'course' | 'activity' | 'all'
  courseId?: number
  activityId?: number
  name: string
  clicks?: number
  users?: number
  gardens?: number
  durationSeconds?: number
  meta?: string
}

interface ZhjxUsageDrawerProps {
  target: ZhjxDrawerTarget | null
  queryParams: OrganModuleStatsQuery
  onClose: () => void
  onSelectOrgan?: (organ: OrganMatrixRowVO) => void
}

/** 智慧教学课程/活动多维使用明细抽屉 */
export default function ZhjxUsageDrawer({
  target,
  queryParams,
  onClose,
  onSelectOrgan,
}: ZhjxUsageDrawerProps) {
  useEffect(() => {
    if (target) {
      const label =
        target.kind === 'course'
          ? `课程明细 · ${target.name}`
          : target.kind === 'activity'
            ? `活动明细 · ${target.name}`
            : '智慧教学全平台明细'
      trackFeatureView(
        `drawer:zhjx:${target.kind}:${target.courseId ?? target.activityId ?? 'all'}`,
        `智慧教学 · ${label}`,
        '智慧教学',
      )
    }
  }, [target])

  const title =
    target?.kind === 'course'
      ? `课程使用明细：${target.name}`
      : target?.kind === 'activity'
        ? `活动使用明细：${target.name}`
        : '智慧教学全平台使用明细'

  return (
    <Drawer
      title={title}
      open={Boolean(target)}
      onClose={onClose}
      width="min(920px, calc(100vw - 24px))"
      destroyOnClose
    >
      {target && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            {target.kind !== 'all' &&
              (target.clicks !== undefined ||
                target.users !== undefined ||
                (target.gardens !== undefined && target.gardens > 0)) && (
                <Tooltip
                  trigger={['hover', 'focus', 'click']}
                  title="榜单行按单一时间切片与单一行为类型统计；下方总览为整个筛选周期全量聚合，因此总览数值通常 ≥ 榜单单行"
                >
                  <span tabIndex={0} style={{ fontSize: 12, color: PALETTE.muted, cursor: 'help' }}>
                    榜单单期：
                  </span>
                </Tooltip>
              )}
            {target.clicks !== undefined && <Tag color="blue">点击 {formatNumber(target.clicks)} 次</Tag>}
            {target.users !== undefined && <Tag color="green">使用 {formatNumber(target.users)} 人次</Tag>}
            {target.gardens !== undefined && target.gardens > 0 && (
              <Tag color="cyan">覆盖 {formatNumber(target.gardens)} 园</Tag>
            )}
            {target.durationSeconds !== undefined && target.durationSeconds > 0 && (
              <Tag color="purple">累计 {formatDurationSeconds(target.durationSeconds)}</Tag>
            )}
            {target.meta && <span style={{ fontSize: 12, color: PALETTE.slate }}>{target.meta}</span>}
          </div>

          <ZhjxUsageTabs
            queryParams={queryParams}
            courseId={target.courseId}
            activityId={target.activityId}
            active={Boolean(target)}
            onSelectOrgan={onSelectOrgan}
          />
        </div>
      )}
    </Drawer>
  )
}
