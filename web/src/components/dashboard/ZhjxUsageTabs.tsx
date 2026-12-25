import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Col,
  Input,
  Modal,
  Progress,
  Row,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tabs,
  Tooltip,
  message,
} from 'antd'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'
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
} from '../../api/statistics'
import { getAuthToken } from '../../api/http'
import { trackFeatureView } from '../../hooks/useActivityTracker'
import UserTrajectoryDrawer from './UserTrajectoryDrawer'
import { PALETTE } from '../../constants/theme'
import {
  buildZhjxContentColumns,
  buildZhjxGardenColumns,
  buildZhjxHourlyOption,
  buildZhjxRecordColumns,
  buildZhjxTeacherColumns,
  formatDurationSeconds,
} from './zhjx/zhjxHelpers'

export { formatDurationSeconds }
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
} from '../../types/statistics'
import { asNumber, formatNumber, messageOf } from '../../utils/format'
import { BIZ_TYPE_LABELS } from '../../constants/modules'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import { useEChart, type EChartOption } from './echarts'

export type ZhjxUsageTabKey = 'content' | 'gardens' | 'teachers' | 'hourly' | 'records'
type HourlyViewMode = 'all' | 'workdayWeekend' | 'heatmap'

interface ZhjxUsageTabsProps {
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

/** 年段学期展示文案：小班上 / 中班下 / 未分年段 */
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
      .catch(() => {
        // 计数接口失败时不阻塞当前 Tab 列表自身加载的 total
      })
    fetchZhjxOverview(baseScopedQuery, { signal: metaController.signal }, authOnly)
      .then((res) => {
        if (!metaController.signal.aborted) setOverview(res || null)
      })
      .catch(() => {
        if (!metaController.signal.aborted) setOverview(null)
      })
      .finally(() => {
        if (!metaController.signal.aborted) setOverviewLoading(false)
      })
    return () => {
      metaController.abort()
    }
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

    if (tab === 'content') {
      setContentLoading(true)
      setContentError(null)
      fetchZhjxContentTree(scopedQuery, { signal: controller.signal }, authOnly)
        .then((rows) => {
          setContentTree(Array.isArray(rows) ? rows : [])
        })
        .catch((err) => {
          if (!controller.signal.aborted) setContentError(messageOf(err))
        })
        .finally(() => {
          if (!controller.signal.aborted) setContentLoading(false)
        })
    } else if (tab === 'gardens') {
      setGardensLoading(true)
      setGardensError(null)
      fetchZhjxCourseGardens(
        { ...scopedQuery, pageNum: effGardenPage, pageSize: 10 },
        { signal: controller.signal },
        authOnly,
      )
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
      fetchZhjxCourseTeachers(
        { ...scopedQuery, pageNum: effTeacherPage, pageSize: 10 },
        { signal: controller.signal },
        authOnly,
      )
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
        fetchZhjxHourlyStats(scopedQuery, { signal: controller.signal })
          .then((rows) => {
            const map = new Map<number, ZhjxHourlyVO>()
            for (const r of rows || []) {
              map.set(asNumber(r.hour), {
                hour: asNumber(r.hour),
                clickCount: asNumber(r.clickCount),
                activeTeachers: asNumber(r.activeTeachers),
                durationSeconds: asNumber(r.durationSeconds),
              })
            }
            const full: ZhjxHourlyVO[] = []
            for (let h = 0; h < 24; h++) {
              full.push(map.get(h) ?? { hour: h, clickCount: 0, activeTeachers: 0, durationSeconds: 0 })
            }
            setHourly(full)
          })
          .catch((err) => {
            if (!controller.signal.aborted) setHourlyError(messageOf(err))
          })
          .finally(() => {
            if (!controller.signal.aborted) setHourlyLoading(false)
          })
      } else {
        fetchZhjxHourlyHeatmap(scopedQuery, { signal: controller.signal }, authOnly)
          .then((res) => {
            setHourlyHeatmap(res || null)
          })
          .catch((err) => {
            if (!controller.signal.aborted) setHourlyError(messageOf(err))
          })
          .finally(() => {
            if (!controller.signal.aborted) setHourlyLoading(false)
          })
      }
    } else if (tab === 'records') {
      setRecordsLoading(true)
      setRecordsError(null)
      fetchZhjxUsageRecords(
        { ...scopedQuery, pageNum: effRecordPage, pageSize: 15 },
        { signal: controller.signal },
        authOnly,
      )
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

    return () => {
      controller.abort()
    }
  }, [active, tab, hourlyViewMode, scopedQuery, scopedQueryKey, gardenPage, teacherPage, recordPage])

  const hourlyChartOption = useMemo<EChartOption>(
    () => buildZhjxHourlyOption({ hourly, hourlyHeatmap, hourlyViewMode, isMobile }),
    [hourly, hourlyHeatmap, hourlyViewMode, isMobile],
  )

  const hourlyChartRef = useEChart(hourlyChartOption)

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

  const hasDurationData =
    asNumber(overview?.totalDurationSeconds) > 0 || asNumber(overview?.funnel?.validDurationUsers) > 0
  const isActivityScoped = Boolean(activityId)

  const funnelSteps = useMemo(() => {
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
          Math.round(
            (asNumber(f?.validDurationUsers) * 100) / Math.max(1, asNumber(overview?.activeTeachers)),
          ),
        ),
        na: !hasDurationData,
        tip: '需智慧教学播放端接入停留心跳，当前仅统计打开次数',
      },
    ]
    if (isActivityScoped) {
      return activitySteps
    }
    return [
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
  }, [overview, isActivityScoped, hasDurationData])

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
      {/* 顶部诊断总览条 + 四步转化漏斗 */}
      <div
        style={{
          marginBottom: 14,
          padding: isMobile ? 10 : 12,
          borderRadius: 10,
          background: PALETTE.canvas,
          border: `1px solid ${PALETTE.lineSoft}`,
        }}
      >
        <Row gutter={[10, 10]}>
          <Col xs={12} sm={12} md={6}>
            <div style={{ fontSize: 12, color: PALETTE.muted }}>覆盖园所 / 渗透率</div>
            <div style={{ fontSize: 'clamp(15px, 3.8vw, 17px)', fontWeight: 700, color: PALETTE.ink }} className="tabular-nums">
              {overviewLoading && !overview ? '—' : `${formatNumber(overview?.coveredGardens)} 园`}
              <span style={{ fontSize: 12, fontWeight: 500, color: PALETTE.brand, marginLeft: 6 }}>
                {asNumber(overview?.gardenPenetrationRate).toFixed(1)}%
              </span>
            </div>
          </Col>
          <Col xs={12} sm={12} md={6}>
            <div style={{ fontSize: 12, color: PALETTE.muted }}>活跃老师 / 园均</div>
            <div style={{ fontSize: 'clamp(15px, 3.8vw, 17px)', fontWeight: 700, color: PALETTE.ink }} className="tabular-nums">
              {overviewLoading && !overview ? '—' : `${formatNumber(overview?.activeTeachers)} 人`}
              <span style={{ fontSize: 12, fontWeight: 500, color: PALETTE.slate, marginLeft: 6 }}>
                {asNumber(overview?.avgTeachersPerGarden).toFixed(1)} 人/园
              </span>
            </div>
          </Col>
          <Col xs={12} sm={12} md={6}>
            <div style={{ fontSize: 12, color: PALETTE.muted }}>总点击 / 课件打开率</div>
            <div style={{ fontSize: 'clamp(15px, 3.8vw, 17px)', fontWeight: 700, color: PALETTE.ink }} className="tabular-nums">
              {overviewLoading && !overview ? '—' : formatNumber(overview?.totalClicks)}
              <span style={{ fontSize: 12, fontWeight: 500, color: PALETTE.success, marginLeft: 6 }}>
                课件 {asNumber(overview?.coursewareRate).toFixed(1)}%
              </span>
            </div>
          </Col>
          <Col xs={12} sm={12} md={6}>
            <div style={{ fontSize: 12, color: PALETTE.muted }}>累计停留 / 人均单次</div>
            <div style={{ fontSize: 'clamp(15px, 3.8vw, 17px)', fontWeight: 700, color: PALETTE.ink }} className="tabular-nums">
              {overviewLoading && !overview ? (
                '—'
              ) : hasDurationData ? (
                <>
                  {formatDurationSeconds(overview?.totalDurationSeconds)}
                  <span style={{ fontSize: 12, fontWeight: 500, color: PALETTE.violet, marginLeft: 6 }}>
                    均 {formatDurationSeconds(overview?.avgDurationSeconds)}
                  </span>
                </>
              ) : (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <span style={{ fontSize: 14, color: PALETTE.muted }}>—（待采集）</span>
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
                        color: PALETTE.muted,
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

        <div style={{ marginTop: 10, paddingTop: 10, borderTop: `1px dashed ${PALETTE.line}` }}>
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
                    color: PALETTE.slate,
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
                        style={{ color: PALETTE.muted, cursor: 'help', whiteSpace: 'nowrap', flexShrink: 0 }}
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
                  percent={step.na ? 0 : step.pct}
                  size="small"
                  showInfo={false}
                  strokeColor={PALETTE.brand}
                />
              </Col>
            ))}
          </Row>
          {isActivityScoped && (
            <div style={{ marginTop: 6, fontSize: 12, color: PALETTE.muted }}>
              单活动口径仅统计活动级行为；课程浏览、主题进入请从「热门课程」维度查看
            </div>
          )}
        </div>
      </div>

      <div className="zhjx-filter-grid" style={{ marginBottom: 12 }}>
        <Select
          allowClear
          size="small"
          style={{ width: isMobile ? '100%' : 120 }}
          placeholder="全部年段"
          value={gradeFilter}
          onChange={(val) => {
            setGradeFilter(val)
            trackFeatureView(`zhjx:grade:${val ?? 'all'}`, `智慧教学 · 年段筛选`, '智慧教学')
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
            trackFeatureView(`zhjx:semester:${val ?? 'all'}`, `智慧教学 · 学期筛选`, '智慧教学')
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
            onChange={(val) => setDepthFilter(val)}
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
            onSearch={(val) => setTeacherKeyword(val)}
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
              onChange={(val) => setBizTypeFilter(val)}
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
              <span style={{ fontSize: 12, color: PALETTE.slate }}>仅看有效停留</span>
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
        size="small"
        items={[
          {
            key: 'content',
            label: '内容结构',
            children: contentError ? (
              <Alert type="error" showIcon message={contentError} />
            ) : (
              <Table<ZhjxContentNodeVO>
                size="small"
                rowKey="rowKey"
                loading={contentLoading}
                dataSource={contentTree}
                columns={contentColumns}
                scroll={{ x: 760 }}
                pagination={{ pageSize: 10, showSizeChanger: false }}
              />
            ),
          },
          {
            key: 'gardens',
            label: `使用园所 (${formatNumber(gardensTotal)})`,
            children: gardensError ? (
              <Alert type="error" showIcon message={gardensError} />
            ) : (
              <Table
                size="small"
                rowKey={(r) => `${r.organId ?? 0}-${r.gardenId ?? 0}`}
                loading={gardensLoading}
                dataSource={gardens}
                columns={gardenColumns}
                scroll={{ x: 960 }}
                pagination={{
                  current: gardenPage,
                  pageSize: 10,
                  total: gardensTotal,
                  showSizeChanger: false,
                  onChange: (p) => setGardenPage(p),
                }}
              />
            ),
          },
          {
            key: 'teachers',
            label: `使用老师 (${formatNumber(teachersTotal)})`,
            children: teachersError ? (
              <Alert type="error" showIcon message={teachersError} />
            ) : (
              <Table
                size="small"
                rowKey={(r) => `${r.userId ?? 0}`}
                loading={teachersLoading}
                dataSource={teachers}
                columns={teacherColumns}
                scroll={{ x: 980 }}
                pagination={{
                  current: teacherPage,
                  pageSize: 10,
                  total: teachersTotal,
                  showSizeChanger: false,
                  onChange: (p) => setTeacherPage(p),
                }}
              />
            ),
          },
          {
            key: 'hourly',
            label: '使用时段分布',
            children: hourlyError ? (
              <Alert type="error" showIcon message={hourlyError} />
            ) : hourlyLoading ? (
              <SkeletonRows rows={4} />
            ) : hourlyViewMode === 'all' && !hourly.some((h) => h.clickCount > 0 || h.durationSeconds > 0) ? (
              <EmptyBlock title="暂无时段分布数据" description="当前筛选范围内暂无智慧教学访问记录" compact />
            ) : hourlyViewMode !== 'all' &&
              (!hourlyHeatmap ||
                !(hourlyHeatmap.heatmap || []).some((h) => h.clickCount > 0 || h.durationSeconds > 0)) ? (
              <EmptyBlock title="暂无时段分布数据" description="当前筛选范围内暂无智慧教学访问记录" compact />
            ) : (
              <div ref={hourlyChartRef} style={{ width: '100%', height: isMobile ? 240 : 280 }} />
            ),
          },
          {
            key: 'records',
            label: `访问流水 (${formatNumber(recordsTotal)})`,
            children: recordsError ? (
              <Alert type="error" showIcon message={recordsError} />
            ) : (
              <Table
                size="small"
                rowKey={(r) => `${r.id ?? r.behaviorTime ?? Math.random()}`}
                loading={recordsLoading}
                dataSource={records}
                columns={recordColumns}
                scroll={{ x: 700 }}
                pagination={{
                  current: recordPage,
                  pageSize: 15,
                  total: recordsTotal,
                  showSizeChanger: false,
                  onChange: (p) => setRecordPage(p),
                }}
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
