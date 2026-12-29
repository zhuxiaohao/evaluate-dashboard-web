import { useEffect, useMemo, useState, type CSSProperties, type UIEvent } from 'react'
import { Button, Segmented } from 'antd'
import { BIZ_TYPE_LABELS } from '../../../constants/modules'
import type { ZhjxActivityVO, ZhjxCourseVO } from '../../../types/statistics'
import { formatNumber } from '../../../utils/format'
import { EmptyBlock, SkeletonRows } from '../../ui/StateBlocks'
import { usePanelZoom } from '../../ui/usePanelZoom'
import ZhjxUsageDrawer, { type ZhjxDrawerTarget } from '../ZhjxUsageDrawer'
import type { OrganMatrixRowVO, OrganModuleStatsQuery } from '../../../types/statistics'
import { COURSE_PAGE_SIZE, aggregateActivities, aggregateCourses } from './helpers'

interface Props {
  activities: ZhjxActivityVO[]
  courses: ZhjxCourseVO[]
  loading: boolean
  coursesLoading?: boolean
  activitiesLoading?: boolean
  queryParams?: OrganModuleStatsQuery
  onSelectOrgan?: (organ: OrganMatrixRowVO) => void
}

export default function ZhjxHotRankCard({
  activities,
  courses,
  loading,
  coursesLoading = false,
  activitiesLoading = false,
  queryParams,
  onSelectOrgan,
}: Props) {
  const [hotRankMode, setHotRankMode] = useState<'activity' | 'course'>('activity')
  const [courseVisibleCount, setCourseVisibleCount] = useState(COURSE_PAGE_SIZE)
  const [drawerTarget, setDrawerTarget] = useState<ZhjxDrawerTarget | null>(null)
  const activityZoom = usePanelZoom('智慧教学热榜')

  useEffect(() => {
    setCourseVisibleCount(COURSE_PAGE_SIZE)
  }, [courses])

  const sortedActivities = useMemo(() => aggregateActivities(activities), [activities])
  const maxActivityClicks = Math.max(...sortedActivities.map((a) => a.clicks), 1)
  const sortedCourses = useMemo(() => aggregateCourses(courses), [courses])
  const maxCourseClicks = Math.max(...sortedCourses.map((c) => c.clicks), 1)
  const visibleCourses = sortedCourses.slice(0, courseVisibleCount)
  const hasMoreCourses = courseVisibleCount < sortedCourses.length
  // 热门排行骨架：活动/课程排行接口都可能有秒级延迟，各自叠加独立 loading，避免先显示"暂无数据"再突然填充。
  const hotRankLoading = hotRankMode === 'activity' ? loading || activitiesLoading : loading || coursesLoading
  const hotRankCount = hotRankMode === 'activity' ? sortedActivities.length : sortedCourses.length

  const handleRankScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    if (el.scrollTop + el.clientHeight < el.scrollHeight - 24) return
    if (hotRankMode === 'course' && hasMoreCourses) {
      setCourseVisibleCount((prev) => Math.min(prev + COURSE_PAGE_SIZE, sortedCourses.length))
    }
  }

  return (
    <>
      {activityZoom.wrap(() => (
        <div className="cockpit-panel">
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">智慧教学热榜</div>
              <div className="cockpit-panel__subtitle">
                {hotRankMode === 'activity'
                  ? '热门活动点击排行（全量展示）'
                  : '全平台课程访问汇总（含课程浏览与下属活动）'}
              </div>
            </div>
            <div className="cockpit-panel__actions">
              <Segmented
                size="small"
                value={hotRankMode}
                onChange={(val) => setHotRankMode(val as 'activity' | 'course')}
                options={[
                  { label: '热门活动', value: 'activity' },
                  { label: '热门课程', value: 'course' },
                ]}
              />
              <span className="cockpit-chip cockpit-chip--indigo tabular-nums">
                {hotRankMode === 'activity'
                  ? `${sortedActivities.length} 项活动`
                  : `${sortedCourses.length} 门课程`}
              </span>
              <Button
                size="small"
                type="link"
                style={{ padding: '0 4px' }}
                onClick={() => setDrawerTarget({ kind: 'all', name: '全平台' })}
              >
                全部明细
              </Button>
              {activityZoom.zoomButton}
            </div>
          </div>

          {hotRankLoading && !hotRankCount ? (
            <SkeletonRows rows={3} />
          ) : hotRankMode === 'activity' ? (
            !sortedActivities.length ? (
              <EmptyBlock
                title="当前条件暂无活动点击明细"
                description="可切换筛选周期或查看其它模块"
                compact
              />
            ) : (
              <div className="cockpit-activity-list" onScroll={handleRankScroll}>
                {sortedActivities.map((item, idx) => {
                  const widthPct = (item.clicks / maxActivityClicks) * 100
                  const bizText = BIZ_TYPE_LABELS[item.bizType] ?? (item.bizType || '教学访问')
                  return (
                    <button
                      type="button"
                      key={`${item.name}-${idx}`}
                      className="cockpit-activity-item"
                      onClick={() => {
                        const extraMeta = [
                          `行为类型：${bizText}`,
                          item.courseName ? `所属课程：${item.courseName}` : '',
                          item.themeName ? `所属主题：${item.themeName}` : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')
                        setDrawerTarget({
                          kind: 'activity',
                          activityId: item.activityId,
                          name: item.name,
                          clicks: item.clicks,
                          users: item.users,
                          gardens: item.gardens,
                          durationSeconds: item.durationSeconds,
                          meta: extraMeta,
                        })
                      }}
                    >
                      <div className="cockpit-activity-item__head">
                        <span className="cockpit-activity-item__name" title={item.name}>
                          <span className="cockpit-rank-dot">{idx + 1}</span>
                          {item.name}
                        </span>
                        <span className="cockpit-activity-item__val tabular-nums">
                          {formatNumber(item.clicks)} 次 · {formatNumber(item.users)} 人{' '}
                          <span className="ui-drill-arrow">›</span>
                        </span>
                      </div>
                      <div className="cockpit-activity-bar-bg">
                        <div
                          className="cockpit-activity-bar-fill funnel-fill"
                          style={{ width: `${widthPct}%`, '--stagger-i': idx } as CSSProperties}
                        />
                      </div>
                      <div className="cockpit-activity-item__meta">{bizText}</div>
                    </button>
                  )
                })}
                <div className="cockpit-activity-more">
                  <span>已展示全部 {sortedActivities.length} 项活动</span>
                </div>
              </div>
            )
          ) : !sortedCourses.length ? (
            <EmptyBlock title="当前条件暂无课程访问明细" description="可切换筛选周期或查看热门活动" compact />
          ) : (
            <div className="cockpit-activity-list" onScroll={handleRankScroll}>
              {visibleCourses.map((item, idx) => {
                const widthPct = (item.clicks / maxCourseClicks) * 100
                const convertRate =
                  item.courseViews > 0 ? ((item.activityClicks / item.courseViews) * 100).toFixed(1) : '—'
                return (
                  <button
                    type="button"
                    key={`${item.name}-${idx}`}
                    className="cockpit-activity-item"
                    onClick={() =>
                      setDrawerTarget({
                        kind: 'course',
                        courseId: item.courseId,
                        name: item.name,
                        clicks: item.clicks,
                        users: item.users,
                        gardens: item.gardens,
                        durationSeconds: item.durationSeconds,
                        meta: `课程/主题 ${formatNumber(item.courseViews)} 次 · 活动/课件 ${formatNumber(item.activityClicks)} 次 · 浏览→课件转化 ${convertRate}%`,
                      })
                    }
                  >
                    <div className="cockpit-activity-item__head">
                      <span className="cockpit-activity-item__name" title={item.name}>
                        <span className="cockpit-rank-dot">{idx + 1}</span>
                        {item.name}
                      </span>
                      <span className="cockpit-activity-item__val tabular-nums">
                        {formatNumber(item.clicks)} 次 · {formatNumber(item.users)} 人{' '}
                        <span className="ui-drill-arrow">›</span>
                      </span>
                    </div>
                    <div className="cockpit-activity-bar-bg">
                      <div
                        className="cockpit-activity-bar-fill funnel-fill"
                        style={{ width: `${widthPct}%`, '--stagger-i': idx } as CSSProperties}
                      />
                    </div>
                    <div className="cockpit-activity-item__meta">
                      课程/主题 {formatNumber(item.courseViews)} 次 · 活动/课件{' '}
                      {formatNumber(item.activityClicks)} 次 · 转化{' '}
                      {convertRate === '—' ? '—' : `${convertRate}%`}
                    </div>
                  </button>
                )
              })}
              <div className="cockpit-activity-more">
                {hasMoreCourses ? (
                  <Button
                    type="link"
                    size="small"
                    onClick={() =>
                      setCourseVisibleCount((prev) => Math.min(prev + COURSE_PAGE_SIZE, sortedCourses.length))
                    }
                  >
                    加载更多（已展示 {visibleCourses.length} / {sortedCourses.length} 门）
                  </Button>
                ) : (
                  <span>已展示全部 {sortedCourses.length} 门课程</span>
                )}
              </div>
            </div>
          )}
        </div>
      ))}
      <ZhjxUsageDrawer
        target={drawerTarget}
        queryParams={queryParams || {}}
        onClose={() => setDrawerTarget(null)}
        onSelectOrgan={onSelectOrgan}
      />
    </>
  )
}
