import { useEffect, useMemo, useRef, useState } from 'react'
import { Input, Modal, Segmented, Select, Space, Switch, Tabs, message } from 'antd'
import { getAuthToken } from '../../../api/http'
import {
  addOrganFollowUp,
  fetchZhjxContentTree,
  fetchZhjxCourseGardens,
  fetchZhjxCourseTeachers,
  fetchZhjxHourlyHeatmap,
  fetchZhjxHourlyStats,
  fetchZhjxOverview,
  fetchZhjxTabCounts,
  fetchZhjxUsageRecords,
} from '../../../api/statistics'
import { BIZ_TYPE_LABELS } from '../../../constants/modules'
import { CSS_PALETTE } from '../../../constants/theme'
import { trackFeatureView } from '../../../hooks/useActivityTracker'
import { useChartPalette } from '../../../hooks/useChartPalette'
import { useIsSmallScreen } from '../../../hooks/useMediaQuery'
import type {
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  ZhjxContentNodeVO,
  ZhjxCourseGardenVO,
  ZhjxCourseTeacherVO,
  ZhjxHourlyHeatmapVO,
  ZhjxHourlyVO,
  ZhjxOverviewVO,
  ZhjxUsageRecordVO,
} from '../../../types/statistics'
import { asNumber, formatNumber, isAbortLikeError, messageOf } from '../../../utils/format'
import UserTrajectoryDrawer from '../UserTrajectoryDrawer'
import type { EChartOption } from '../echarts'
import {
  buildZhjxContentColumns,
  buildZhjxGardenColumns,
  buildZhjxHourlyOption,
  buildZhjxRecordColumns,
  buildZhjxTeacherColumns,
  formatDurationSeconds,
} from './columns'
import DetailTab from './DetailTab'
import OverviewTab from './OverviewTab'
import RankTab from './RankTab'

export { formatDurationSeconds }
export type ZhjxUsageTabKey = 'content' | 'gardens' | 'teachers' | 'hourly' | 'records'
type HourlyViewMode = 'all' | 'workdayWeekend' | 'heatmap'

export interface ZhjxUsageTabsProps {
  queryParams: OrganModuleStatsQuery
  courseId?: number
  activityId?: number
  active?: boolean
  defaultTab?: ZhjxUsageTabKey
  onSelectOrgan?: (organ: OrganMatrixRowVO) => void
  onSelectTeacher?: (teacher: { teacherId: number; teacherName: string; gardenName?: string }) => void
}

const GRADE_OPTIONS = [
  { label: '托班', value: 0 },
  { label: '小班', value: 1 },
  { label: '中班', value: 2 },
  { label: '大班', value: 3 },
  { label: '混龄班', value: 4 },
]
const SEMESTER_OPTIONS = [
  { label: '上学期', value: 1 },
  { label: '下学期', value: 2 },
]

/** 智慧教学多维明细页签编排器 */
export default function ZhjxUsageTabs({
  queryParams,
  courseId,
  activityId,
  active = true,
  defaultTab = 'gardens',
  onSelectOrgan,
  onSelectTeacher,
}: ZhjxUsageTabsProps) {
  const [tab, setTab] = useState<ZhjxUsageTabKey>(defaultTab)
  const [teacherKeyword, setTeacherKeyword] = useState('')
  const [bizTypeFilter, setBizTypeFilter] = useState<string | undefined>(undefined)
  const [depthFilter, setDepthFilter] = useState<string | undefined>(undefined)
  const [onlyValidDuration, setOnlyValidDuration] = useState(false)
  const [hourlyViewMode, setHourlyViewMode] = useState<HourlyViewMode>('all')
  const [gradeFilter, setGradeFilter] = useState<number | undefined>(undefined)
  const [semesterFilter, setSemesterFilter] = useState<number | undefined>(undefined)
  const [trajectoryTarget, setTrajectoryTarget] = useState<{ userId: number; userName?: string } | null>(null)
  const isMobile = useIsSmallScreen()
  const { palette, tooltip } = useChartPalette()

  const [overview, setOverview] = useState<ZhjxOverviewVO | null>(null)
  const [overviewLoading, setOverviewLoading] = useState(false)
  const [contentTree, setContentTree] = useState<ZhjxContentNodeVO[]>([])
  const [contentLoading, setContentLoading] = useState(false)
  const [contentError, setContentError] = useState<string | null>(null)
  const [followTarget, setFollowTarget] = useState<ZhjxCourseGardenVO | null>(null)
  const [followContent, setFollowContent] = useState('')
  const [followSubmitting, setFollowSubmitting] = useState(false)
  const [gardenPage, setGardenPage] = useState(1)
  const [gardens, setGardens] = useState<ZhjxCourseGardenVO[]>([])
  const [gardensTotal, setGardensTotal] = useState(0)
  const [gardensLoading, setGardensLoading] = useState(false)
  const [gardensError, setGardensError] = useState<string | null>(null)
  const [teacherPage, setTeacherPage] = useState(1)
  const [teachers, setTeachers] = useState<ZhjxCourseTeacherVO[]>([])
  const [teachersTotal, setTeachersTotal] = useState(0)
  const [teachersLoading, setTeachersLoading] = useState(false)
  const [teachersError, setTeachersError] = useState<string | null>(null)
  const [hourly, setHourly] = useState<ZhjxHourlyVO[]>([])
  const [hourlyHeatmap, setHourlyHeatmap] = useState<ZhjxHourlyHeatmapVO | null>(null)
  const [hourlyLoading, setHourlyLoading] = useState(false)
  const [hourlyError, setHourlyError] = useState<string | null>(null)
  const [recordPage, setRecordPage] = useState(1)
  const [records, setRecords] = useState<ZhjxUsageRecordVO[]>([])
  const [recordsTotal, setRecordsTotal] = useState(0)
  const [recordsLoading, setRecordsLoading] = useState(false)
  const [recordsError, setRecordsError] = useState<string | null>(null)

  const abortRef = useRef<AbortController | null>(null)
  const prevQueryKeyRef = useRef<string>('')

  const baseScopedQuery = useMemo<OrganModuleStatsQuery>(
    () => ({
      ...queryParams,
      ...(courseId && !activityId ? { courseId } : {}),
      ...(activityId ? { activityId } : {}),
      ...(gradeFilter !== undefined ? { gradeCode: gradeFilter } : {}),
      ...(semesterFilter !== undefined ? { semester: semesterFilter } : {}),
    }),
    [queryParams, courseId, activityId, gradeFilter, semesterFilter],
  )
  const baseScopedQueryKey = useMemo(() => JSON.stringify(baseScopedQuery), [baseScopedQuery])

  const scopedQuery = useMemo<OrganModuleStatsQuery>(
    () => ({
      ...baseScopedQuery,
      ...(teacherKeyword.trim() ? { teacherName: teacherKeyword.trim() } : {}),
      ...(bizTypeFilter ? { bizType: bizTypeFilter } : {}),
      ...(depthFilter ? { depthLabel: depthFilter } : {}),
      ...(onlyValidDuration ? { onlyValidDuration: true } : {}),
    }),
    [baseScopedQuery, teacherKeyword, bizTypeFilter, depthFilter, onlyValidDuration],
  )
  const scopedQueryKey = useMemo(() => JSON.stringify(scopedQuery), [scopedQuery])

  useEffect(() => {
    if (!active) return
    const authOnly = Boolean(getAuthToken())
    const metaController = new AbortController()
    setOverviewLoading(true)
    fetchZhjxTabCounts(baseScopedQuery, { signal: metaController.signal }, authOnly)
      .then((res) => {
        if (metaController.signal.aborted) return
        setGardensTotal(asNumber(res?.gardenTotal))
        setTeachersTotal(asNumber(res?.teacherTotal))
        setRecordsTotal(asNumber(res?.recordTotal))
      })
      .catch((err: unknown) => {
        if (metaController.signal.aborted || isAbortLikeError(err)) return
        setGardensTotal(0)
        setTeachersTotal(0)
        setRecordsTotal(0)
      })
    fetchZhjxOverview(baseScopedQuery, { signal: metaController.signal }, authOnly)
      .then((res) => {
        if (!metaController.signal.aborted) setOverview(res || null)
      })
      .catch((err: unknown) => {
        if (metaController.signal.aborted || isAbortLikeError(err)) return
        setOverview(null)
      })
      .finally(() => {
        if (!metaController.signal.aborted) setOverviewLoading(false)
      })
    return () => metaController.abort()
  }, [active, baseScopedQuery, baseScopedQueryKey])

  useEffect(() => {
    if (!active) return
    const queryChanged = prevQueryKeyRef.current !== '' && prevQueryKeyRef.current !== scopedQueryKey
    prevQueryKeyRef.current = scopedQueryKey
    const effGardenPage = queryChanged ? 1 : gardenPage
    const effTeacherPage = queryChanged ? 1 : teacherPage
    const effRecordPage = queryChanged ? 1 : recordPage
    if (queryChanged) {
      if (gardenPage !== 1) setGardenPage(1)
      if (teacherPage !== 1) setTeacherPage(1)
      if (recordPage !== 1) setRecordPage(1)
    }
    const authOnly = Boolean(getAuthToken())
    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    const cfg = { signal: controller.signal }

    if (tab === 'content') {
      setContentLoading(true)
      setContentError(null)
      fetchZhjxContentTree(scopedQuery, cfg, authOnly)
        .then((rows) => setContentTree(Array.isArray(rows) ? rows : []))
        .catch((err) => {
          if (!controller.signal.aborted) setContentError(messageOf(err))
        })
        .finally(() => {
          if (!controller.signal.aborted) setContentLoading(false)
        })
    } else if (tab === 'gardens') {
      setGardensLoading(true)
      setGardensError(null)
      fetchZhjxCourseGardens({ ...scopedQuery, pageNum: effGardenPage, pageSize: 10 }, cfg, authOnly)
        .then((res) => {
          setGardens(res.rows || [])
          setGardensTotal(asNumber(res.total))
        })
        .catch((err) => {
          if (!controller.signal.aborted) setGardensError(messageOf(err))
        })
        .finally(() => {
          if (!controller.signal.aborted) setGardensLoading(false)
        })
    } else if (tab === 'teachers') {
      setTeachersLoading(true)
      setTeachersError(null)
      fetchZhjxCourseTeachers({ ...scopedQuery, pageNum: effTeacherPage, pageSize: 10 }, cfg, authOnly)
        .then((res) => {
          setTeachers(res.rows || [])
          setTeachersTotal(asNumber(res.total))
        })
        .catch((err) => {
          if (!controller.signal.aborted) setTeachersError(messageOf(err))
        })
        .finally(() => {
          if (!controller.signal.aborted) setTeachersLoading(false)
        })
    } else if (tab === 'hourly') {
      setHourlyLoading(true)
      setHourlyError(null)
      if (hourlyViewMode === 'all') {
        fetchZhjxHourlyStats(scopedQuery, cfg)
          .then((rows) => {
            const map = new Map<number, ZhjxHourlyVO>()
            for (const r of rows || [])
              map.set(asNumber(r.hour), {
                hour: asNumber(r.hour),
                clickCount: asNumber(r.clickCount),
                activeTeachers: asNumber(r.activeTeachers),
                durationSeconds: asNumber(r.durationSeconds),
              })
            setHourly(
              Array.from(
                { length: 24 },
                (_, h) => map.get(h) ?? { hour: h, clickCount: 0, activeTeachers: 0, durationSeconds: 0 },
              ),
            )
          })
          .catch((err) => {
            if (!controller.signal.aborted) setHourlyError(messageOf(err))
          })
          .finally(() => {
            if (!controller.signal.aborted) setHourlyLoading(false)
          })
      } else {
        fetchZhjxHourlyHeatmap(scopedQuery, cfg, authOnly)
          .then((res) => setHourlyHeatmap(res || null))
          .catch((err) => {
            if (!controller.signal.aborted) setHourlyError(messageOf(err))
          })
          .finally(() => {
            if (!controller.signal.aborted) setHourlyLoading(false)
          })
      }
    } else {
      setRecordsLoading(true)
      setRecordsError(null)
      fetchZhjxUsageRecords({ ...scopedQuery, pageNum: effRecordPage, pageSize: 15 }, cfg, authOnly)
        .then((res) => {
          setRecords(res.rows || [])
          setRecordsTotal(asNumber(res.total))
        })
        .catch((err) => {
          if (!controller.signal.aborted) setRecordsError(messageOf(err))
        })
        .finally(() => {
          if (!controller.signal.aborted) setRecordsLoading(false)
        })
    }
    return () => controller.abort()
  }, [active, tab, hourlyViewMode, scopedQuery, scopedQueryKey, gardenPage, teacherPage, recordPage])

  const hourlyChartOption = useMemo<EChartOption>(
    () => buildZhjxHourlyOption({ hourly, hourlyHeatmap, hourlyViewMode, isMobile, palette, tooltip }),
    [hourly, hourlyHeatmap, hourlyViewMode, isMobile, palette, tooltip],
  )
  const contentColumns = useMemo(() => buildZhjxContentColumns(isMobile), [isMobile])
  const gardenColumns = useMemo(
    () => buildZhjxGardenColumns({ isMobile, onSelectOrgan, setFollowTarget, setFollowContent }),
    [isMobile, onSelectOrgan],
  )
  const teacherColumns = useMemo(
    () => buildZhjxTeacherColumns({ onSelectTeacher, setTrajectoryTarget }),
    [onSelectTeacher],
  )
  const recordColumns = useMemo(() => buildZhjxRecordColumns(), [])

  const submitFollowUp = async () => {
    if (!followTarget?.organId || !followContent.trim()) {
      message.warning('请填写跟进内容')
      return
    }
    if (!getAuthToken()) {
      message.warning('请先登录后再登记运营跟进')
      return
    }
    setFollowSubmitting(true)
    try {
      await addOrganFollowUp({
        organId: asNumber(followTarget.organId),
        gardenId: followTarget.gardenId,
        status: 'PENDING_TRAIN',
        remark: followContent.trim(),
      })
      message.success('跟进记录已保存')
      setFollowTarget(null)
    } catch (err) {
      message.error(messageOf(err))
    } finally {
      setFollowSubmitting(false)
    }
  }

  return (
    <div>
      <OverviewTab
        overview={overview}
        overviewLoading={overviewLoading}
        isMobile={isMobile}
        isActivityScoped={Boolean(activityId)}
      />
      <div className="zhjx-filter-grid" style={{ marginBottom: 12 }}>
        <Select
          allowClear
          size="small"
          style={{ width: isMobile ? '100%' : 120 }}
          placeholder="全部年段"
          value={gradeFilter}
          onChange={(val) => {
            setGradeFilter(val)
            trackFeatureView(`zhjx:grade:${val ?? 'all'}`, '智慧教学 · 年段筛选', '智慧教学')
          }}
          options={GRADE_OPTIONS}
        />
        <Select
          allowClear
          size="small"
          style={{ width: isMobile ? '100%' : 120 }}
          placeholder="全部学期"
          value={semesterFilter}
          onChange={(val) => {
            setSemesterFilter(val)
            trackFeatureView(`zhjx:semester:${val ?? 'all'}`, '智慧教学 · 学期筛选', '智慧教学')
          }}
          options={SEMESTER_OPTIONS}
        />
        {tab === 'gardens' && (
          <Select
            allowClear
            size="small"
            style={{ width: isMobile ? '100%' : 140 }}
            placeholder="使用深度筛选"
            value={depthFilter}
            onChange={setDepthFilter}
            options={[
              { label: '深度高频', value: '深度高频' },
              { label: '浅层浏览', value: '浅层浏览' },
              { label: '偶发尝试', value: '偶发尝试' },
            ]}
          />
        )}
        {(tab === 'teachers' || tab === 'records') && (
          <Input.Search
            className="zhjx-filter-grid__full"
            allowClear
            size="small"
            style={{ width: isMobile ? '100%' : 190 }}
            placeholder="搜索教师姓名…"
            onSearch={setTeacherKeyword}
            onChange={(e) => {
              if (!e.target.value) setTeacherKeyword('')
            }}
          />
        )}
        {tab === 'records' && (
          <>
            <Select
              allowClear
              size="small"
              style={{ width: isMobile ? '100%' : 140 }}
              placeholder="全部行为类型"
              value={bizTypeFilter}
              onChange={setBizTypeFilter}
              options={[
                'COURSE_VIEW',
                'GRADE_SELECT',
                'THEME_VIEW',
                'MODULE_VIEW',
                'ACTIVITY_VIEW',
                'COURSEWARE_VIEW',
                'COURSEWARE_DOWNLOAD',
                'ACTIVITY_FAVORITE',
                'ACTIVITY_PREPARE',
                'ZHJX_DURATION',
              ].map((value) => ({ label: BIZ_TYPE_LABELS[value] ?? value, value }))}
            />
            <Space size={6}>
              <Switch size="small" checked={onlyValidDuration} onChange={setOnlyValidDuration} />
              <span style={{ fontSize: 12, color: CSS_PALETTE.slate }}>仅看有效停留</span>
            </Space>
          </>
        )}
        {tab === 'hourly' && (
          <Segmented
            size="small"
            value={hourlyViewMode}
            onChange={(val) => setHourlyViewMode(val as HourlyViewMode)}
            options={[
              { label: '全量时段', value: 'all' },
              { label: '工作日 vs 周末', value: 'workdayWeekend' },
              { label: '星期×小时热力', value: 'heatmap' },
            ]}
          />
        )}
      </div>
      <Tabs
        activeKey={tab}
        size="small"
        onChange={(k) => {
          const next = k as ZhjxUsageTabKey
          setTab(next)
          const labels: Record<ZhjxUsageTabKey, string> = {
            content: '内容结构',
            gardens: '使用园所',
            teachers: '使用老师',
            hourly: '使用时段分布',
            records: '访问流水',
          }
          trackFeatureView(`zhjx:${next}`, `智慧教学 · ${labels[next]}`, '智慧教学')
        }}
        items={[
          {
            key: 'content',
            label: '内容结构',
            children: (
              <RankTab
                mode="content"
                contentTree={contentTree}
                contentLoading={contentLoading}
                contentError={contentError}
                contentColumns={contentColumns}
                gardens={gardens}
                gardensTotal={gardensTotal}
                gardenPage={gardenPage}
                gardensLoading={gardensLoading}
                gardensError={gardensError}
                gardenColumns={gardenColumns}
                onGardenPageChange={setGardenPage}
                teachers={teachers}
                teachersTotal={teachersTotal}
                teacherPage={teacherPage}
                teachersLoading={teachersLoading}
                teachersError={teachersError}
                teacherColumns={teacherColumns}
                onTeacherPageChange={setTeacherPage}
              />
            ),
          },
          {
            key: 'gardens',
            label: `使用园所 (${formatNumber(gardensTotal)})`,
            children: (
              <RankTab
                mode="gardens"
                contentTree={contentTree}
                contentLoading={contentLoading}
                contentError={contentError}
                contentColumns={contentColumns}
                gardens={gardens}
                gardensTotal={gardensTotal}
                gardenPage={gardenPage}
                gardensLoading={gardensLoading}
                gardensError={gardensError}
                gardenColumns={gardenColumns}
                onGardenPageChange={setGardenPage}
                teachers={teachers}
                teachersTotal={teachersTotal}
                teacherPage={teacherPage}
                teachersLoading={teachersLoading}
                teachersError={teachersError}
                teacherColumns={teacherColumns}
                onTeacherPageChange={setTeacherPage}
              />
            ),
          },
          {
            key: 'teachers',
            label: `使用老师 (${formatNumber(teachersTotal)})`,
            children: (
              <RankTab
                mode="teachers"
                contentTree={contentTree}
                contentLoading={contentLoading}
                contentError={contentError}
                contentColumns={contentColumns}
                gardens={gardens}
                gardensTotal={gardensTotal}
                gardenPage={gardenPage}
                gardensLoading={gardensLoading}
                gardensError={gardensError}
                gardenColumns={gardenColumns}
                onGardenPageChange={setGardenPage}
                teachers={teachers}
                teachersTotal={teachersTotal}
                teacherPage={teacherPage}
                teachersLoading={teachersLoading}
                teachersError={teachersError}
                teacherColumns={teacherColumns}
                onTeacherPageChange={setTeacherPage}
              />
            ),
          },
          {
            key: 'hourly',
            label: '使用时段分布',
            children: (
              <DetailTab
                mode="hourly"
                isMobile={isMobile}
                hourly={hourly}
                hourlyHeatmap={hourlyHeatmap}
                hourlyViewMode={hourlyViewMode}
                hourlyLoading={hourlyLoading}
                hourlyError={hourlyError}
                hourlyChartOption={hourlyChartOption}
                records={records}
                recordsTotal={recordsTotal}
                recordPage={recordPage}
                recordsLoading={recordsLoading}
                recordsError={recordsError}
                recordColumns={recordColumns}
                onRecordPageChange={setRecordPage}
              />
            ),
          },
          {
            key: 'records',
            label: `访问流水 (${formatNumber(recordsTotal)})`,
            children: (
              <DetailTab
                mode="records"
                isMobile={isMobile}
                hourly={hourly}
                hourlyHeatmap={hourlyHeatmap}
                hourlyViewMode={hourlyViewMode}
                hourlyLoading={hourlyLoading}
                hourlyError={hourlyError}
                hourlyChartOption={hourlyChartOption}
                records={records}
                recordsTotal={recordsTotal}
                recordPage={recordPage}
                recordsLoading={recordsLoading}
                recordsError={recordsError}
                recordColumns={recordColumns}
                onRecordPageChange={setRecordPage}
              />
            ),
          },
        ]}
      />
      <Modal
        open={Boolean(followTarget)}
        title={`登记运营跟进 · ${followTarget?.gardenName || followTarget?.organName || ''}`}
        okText="提交"
        cancelText="取消"
        confirmLoading={followSubmitting}
        onCancel={() => setFollowTarget(null)}
        onOk={submitFollowUp}
      >
        <Input.TextArea
          rows={4}
          placeholder="记录该园所智慧教学使用沟通情况或后续跟进计划…"
          value={followContent}
          onChange={(e) => setFollowContent(e.target.value)}
        />
      </Modal>
      <UserTrajectoryDrawer
        open={Boolean(trajectoryTarget)}
        userId={trajectoryTarget?.userId ?? null}
        userName={trajectoryTarget?.userName}
        onClose={() => setTrajectoryTarget(null)}
      />
    </div>
  )
}
