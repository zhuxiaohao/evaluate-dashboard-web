import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Button,
  DatePicker,
  Drawer,
  Dropdown,
  Input,
  Modal,
  Progress,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Timeline,
  Tooltip,
  Typography,
  message,
  type MenuProps,
} from 'antd'
import type { ColumnsType } from 'antd/es/table'
import {
  ApartmentOutlined,
  BookOutlined,
  CameraOutlined,
  ClockCircleOutlined,
  DashboardOutlined,
  LogoutOutlined,
  MoreOutlined,
  ReloadOutlined,
  RiseOutlined,
  SwapOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import {
  fetchClassSummary,
  fetchHourlyActivity,
  fetchModuleTrend,
  fetchOnlineUserCount,
  fetchOrganMatrixRow,
  fetchParentEngagement,
  fetchParentEngagementTrend,
  fetchPrincipalGardenCompare,
  fetchPrincipalModuleBoard,
  fetchPrincipalScope,
  fetchTeacherDailyStats,
  fetchTeacherTimeline,
  fetchUserActivityRetention,
  fetchUserActivitySummary,
  fetchUserActivityTrend,
} from '../api/statistics'
import { clearAuthToken } from '../api/http'
import '../styles/cockpit.css'
import type {
  ClassSummaryVO,
  HourlyActivityVO,
  OrganMatrixRowVO,
  OrganModuleTrendVO,
  ParentEngagementTrendVO,
  ParentEngagementVO,
  PrincipalModuleBoardVO,
  PrincipalScopeVO,
  PrincipalGardenCompareVO,
  TeacherDailyStatVO,
  TeacherTimelineItemVO,
  TimeUnit,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
  UserActivityTrendVO,
} from '../types/statistics'
import { PALETTE } from '../constants/theme'
import { PRINCIPAL_GLOSSARY_ITEMS } from '../constants/principalGlossary'
import { formatNumber, messageOf } from '../utils/format'
import { captureElementAsPng } from '../utils/screenshot'
import { useIsSmallScreen } from '../hooks/useMediaQuery'
import { EmptyBlock, SkeletonRows } from './ui/StateBlocks'
import KpiCard from './ui/KpiCard'
import TrendWorkbenchCard from './dashboard/TrendWorkbenchCard'
import ParentEngagementBand from './dashboard/ParentEngagementBand'
import { ClassComparisonCard } from './dashboard/ClassComparisonCard'
import { PrincipalModuleBoards } from './dashboard/PrincipalModuleBoards'
import { ClassStudentDrawer } from './dashboard/ClassStudentDrawer'

const { RangePicker } = DatePicker
const { Text } = Typography

interface PrincipalDashboardViewProps {
  onLogout: () => void
  onSwitchPlatform?: () => void
}

function getPresetRange(preset: 'today' | '7d' | '30d' | 'month'): [string, string] {
  const today = dayjs()
  if (preset === 'today') {
    const d = today.format('YYYY-MM-DD')
    return [d, d]
  }
  if (preset === '7d') {
    return [today.subtract(6, 'day').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')]
  }
  if (preset === 'month') {
    return [today.startOf('month').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')]
  }
  return [today.subtract(29, 'day').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')]
}

/** 园长视角专属数据看板（严格隔离本园权限与口语化保教指标） */
export function PrincipalDashboardView({ onLogout, onSwitchPlatform }: PrincipalDashboardViewProps) {
  const [scope, setScope] = useState<PrincipalScopeVO | null>(null)
  const [scopeLoading, setScopeLoading] = useState(true)
  const [scopeError, setScopeError] = useState<string | null>(null)
  const [selectedGardenId, setSelectedGardenId] = useState<number | undefined>(undefined)

  const [preset, setPreset] = useState<'today' | '7d' | '30d' | 'month' | 'custom'>('30d')
  const [dateRange, setDateRange] = useState<[string, string]>(() => getPresetRange('30d'))
  const [timeUnit, setTimeUnit] = useState<TimeUnit>('DAY')
  const [refreshKey, setRefreshKey] = useState(0)
  const [capturing, setCapturing] = useState(false)
  const isSmallScreen = useIsSmallScreen()
  const [glossaryOpen, setGlossaryOpen] = useState(false)

  const [loading, setLoading] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [organRow, setOrganRow] = useState<OrganMatrixRowVO | null>(null)
  const [trend, setTrend] = useState<OrganModuleTrendVO[]>([])
  const [activityTrend, setActivityTrend] = useState<UserActivityTrendVO[]>([])
  const [activitySummary, setActivitySummary] = useState<UserActivitySummaryVO | null>(null)
  const [retention, setRetention] = useState<UserActivityRetentionVO | null>(null)
  const [hourly, setHourly] = useState<HourlyActivityVO[]>([])
  const [onlineCount, setOnlineCount] = useState<number>(0)
  const [parentEngagement, setParentEngagement] = useState<ParentEngagementVO | null>(null)
  const [parentTrend, setParentTrend] = useState<ParentEngagementTrendVO[]>([])
  const [classRows, setClassRows] = useState<ClassSummaryVO[]>([])
  const [gardenCompareRows, setGardenCompareRows] = useState<PrincipalGardenCompareVO[]>([])
  const gardenCompareAvg = useMemo(() => {
    const count = Math.max(gardenCompareRows.length, 1)
    return {
      health: gardenCompareRows.reduce((s, g) => s + Number(g.healthScore || 0), 0) / count,
      bind: gardenCompareRows.reduce((s, g) => s + Number(g.bindRate || 0), 0) / count,
    }
  }, [gardenCompareRows])
  const [moduleBoard, setModuleBoard] = useState<PrincipalModuleBoardVO | null>(null)

  const [teacherSearchInput, setTeacherSearchInput] = useState('')
  const [teacherSearch, setTeacherSearch] = useState('')
  const [teacherPage, setTeacherPage] = useState(1)
  const [teacherRows, setTeacherRows] = useState<TeacherDailyStatVO[]>([])
  const [teacherTotal, setTeacherTotal] = useState(0)
  const [teacherLoading, setTeacherLoading] = useState(false)
  const [teacherError, setTeacherError] = useState<string | null>(null)

  const [timelineTeacher, setTimelineTeacher] = useState<TeacherDailyStatVO | null>(null)
  const [timelineItems, setTimelineItems] = useState<TeacherTimelineItemVO[]>([])
  const [timelineLoading, setTimelineLoading] = useState(false)
  const [timelineError, setTimelineError] = useState<string | null>(null)
  const [timelineRange, setTimelineRange] = useState<[string, string]>(() => getPresetRange('30d'))
  const timelineAbortRef = useRef<AbortController | null>(null)
  const [selectedClass, setSelectedClass] = useState<ClassSummaryVO | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false
    setScopeLoading(true)
    setScopeError(null)
    void fetchPrincipalScope({ signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        setScope(res)
        setSelectedGardenId(res.defaultGardenId ?? res.gardens[0]?.gardenId)
      })
      .catch((err) => {
        if (!cancelled) setScopeError(messageOf(err) || '获取园所权限范围失败')
      })
      .finally(() => {
        if (!cancelled) setScopeLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [refreshKey])

  const activeGardenName = useMemo(() => {
    const found = scope?.gardens.find((g) => g.gardenId === selectedGardenId)
    return found?.gardenName || scope?.defaultGardenName || scope?.organName || '本园'
  }, [scope, selectedGardenId])

  const queryParams = useMemo(
    () => ({
      organId: scope?.organId,
      gardenId: selectedGardenId,
      startDate: dateRange[0],
      endDate: dateRange[1],
      timeUnit,
    }),
    [scope?.organId, selectedGardenId, dateRange, timeUnit],
  )

  useEffect(() => {
    if (!scope || (!scope.organId && !selectedGardenId)) return
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setLoadError(null)
    const cfg = { signal: controller.signal }
    const actScope = { organId: scope.organId, gardenId: selectedGardenId }

    void Promise.allSettled([
      fetchOrganMatrixRow(queryParams, cfg, true),
      fetchModuleTrend(queryParams, cfg, true),
      fetchUserActivityTrend(
        { ...actScope, startDate: dateRange[0], endDate: dateRange[1], timeUnit },
        cfg,
        true,
      ),
      fetchUserActivitySummary({ ...actScope, statDate: dateRange[1] }, cfg, true),
      fetchUserActivityRetention({ ...actScope, baseDate: dateRange[0] }, cfg, true),
      fetchHourlyActivity({ ...actScope, statDate: dateRange[1] }, cfg, true),
      fetchOnlineUserCount(selectedGardenId, cfg, true),
      fetchParentEngagement(queryParams, cfg, true),
      fetchParentEngagementTrend(queryParams, cfg, true),
      fetchClassSummary(queryParams, cfg, true),
      fetchPrincipalModuleBoard(queryParams, cfg),
      scope.canSwitchGarden && scope.gardens.length > 1
        ? fetchPrincipalGardenCompare(
            { organId: scope.organId, startDate: dateRange[0], endDate: dateRange[1] },
            cfg,
          )
        : Promise.resolve([] as PrincipalGardenCompareVO[]),
    ])
      .then((results) => {
        if (cancelled) return
        const [rowR, trendR, actTrendR, sumR, retR, hourR, onlineR, peR, ptR, clsR, boardR, cmpR] = results
        setOrganRow(rowR.status === 'fulfilled' ? rowR.value : null)
        setTrend(trendR.status === 'fulfilled' ? trendR.value : [])
        setActivityTrend(actTrendR.status === 'fulfilled' ? actTrendR.value : [])
        setActivitySummary(sumR.status === 'fulfilled' ? sumR.value : null)
        setRetention(retR.status === 'fulfilled' ? retR.value : null)
        setHourly(hourR.status === 'fulfilled' ? hourR.value : [])
        setOnlineCount(onlineR.status === 'fulfilled' ? onlineR.value : 0)
        setParentEngagement(peR.status === 'fulfilled' ? peR.value : null)
        setParentTrend(ptR.status === 'fulfilled' ? ptR.value : [])
        setClassRows(clsR.status === 'fulfilled' ? clsR.value : [])
        setModuleBoard(boardR.status === 'fulfilled' ? boardR.value : null)
        setGardenCompareRows(cmpR.status === 'fulfilled' && Array.isArray(cmpR.value) ? cmpR.value : [])
        const firstErr = results.find((r) => r.status === 'rejected')
        if (firstErr && firstErr.status === 'rejected') {
          setLoadError(messageOf(firstErr.reason) || '部分本园数据加载失败')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [scope, selectedGardenId, queryParams, dateRange, timeUnit, refreshKey])

  useEffect(() => {
    if (!scope || (!scope.organId && !selectedGardenId)) return
    const controller = new AbortController()
    let cancelled = false
    setTeacherLoading(true)
    setTeacherError(null)
    void fetchTeacherDailyStats(
      {
        organId: queryParams.organId,
        gardenId: queryParams.gardenId,
        startDate: dateRange[0],
        endDate: dateRange[1],
        pageNum: teacherPage,
        pageSize: 10,
        teacherName: teacherSearch.trim() || undefined,
      },
      { signal: controller.signal },
      true,
    )
      .then((res) => {
        if (cancelled) return
        setTeacherRows(res.rows)
        setTeacherTotal(res.total)
        setTeacherError(null)
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setTeacherRows([])
          setTeacherTotal(0)
          setTeacherError(messageOf(err) || '教师明细加载失败，请稍后重试')
        }
      })
      .finally(() => {
        if (!cancelled) setTeacherLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [
    scope,
    selectedGardenId,
    queryParams.organId,
    queryParams.gardenId,
    dateRange,
    teacherPage,
    teacherSearch,
    refreshKey,
  ])

  const openTimeline = useCallback(
    (teacher: TeacherDailyStatVO, customRange?: [string, string]) => {
      if (!teacher.teacherId) return
      timelineAbortRef.current?.abort()
      const controller = new AbortController()
      timelineAbortRef.current = controller
      const range = customRange ?? dateRange
      setTimelineTeacher(teacher)
      setTimelineRange(range)
      setTimelineItems([])
      setTimelineError(null)
      setTimelineLoading(true)
      void fetchTeacherTimeline(teacher.teacherId, range[0], range[1], { signal: controller.signal }, true)
        .then((items) => {
          if (!controller.signal.aborted) {
            setTimelineItems(Array.isArray(items) ? items : [])
          }
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setTimelineItems([])
            setTimelineError(messageOf(err) || '加载操作流水失败')
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setTimelineLoading(false)
          }
        })
    },
    [dateRange],
  )

  const handleLogout = () => {
    clearAuthToken()
    onLogout()
  }

  const totalOutput = useMemo(() => {
    if (!organRow) return 0
    return (
      (organRow.zhjxCount || 0) +
      (organRow.tysgRecordCount || 0) +
      (organRow.jncPageCount || 0) +
      (organRow.gcjlCount || 0)
    )
  }, [organRow])

  const teacherActiveRate = useMemo(() => {
    if (!organRow || !organRow.teacherCount) return 0
    return Math.min(100, Math.round(((organRow.activeTeachers || 0) / organRow.teacherCount) * 100))
  }, [organRow])

  const parentBindRate = useMemo(() => {
    if (!organRow || !organRow.studentCount) return 0
    return Math.min(100, Math.round(((organRow.boundStudentCount || 0) / organRow.studentCount) * 100))
  }, [organRow])

  const peakHourLabel = useMemo(() => {
    if (!hourly.length) return '暂无分时高峰'
    const top = [...hourly].sort((a, b) => (b.activeUsers || 0) - (a.activeUsers || 0))[0]
    return top ? `${top.hour}（${formatNumber(top.activeUsers)} 人活跃）` : '暂无分时高峰'
  }, [hourly])

  const teacherColumns = useMemo<ColumnsType<TeacherDailyStatVO>>(
    () => [
      {
        title: '教师姓名',
        dataIndex: 'teacherName',
        key: 'teacherName',
        width: 120,
        fixed: 'left',
        render: (val: string) => <Text strong>{val || '未命名教师'}</Text>,
      },
      {
        title: '所带班级',
        dataIndex: 'classNames',
        key: 'classNames',
        width: 150,
        ellipsis: true,
        render: (v: string) => (
          <Tooltip title={v || undefined}>
            <Text type="secondary">{v || '—'}</Text>
          </Tooltip>
        ),
      },
      {
        title: '登录次数',
        dataIndex: 'loginCount',
        key: 'loginCount',
        width: 96,
        align: 'right',
        sorter: (a, b) => (a.loginCount ?? 0) - (b.loginCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '实测活跃时长',
        dataIndex: 'realActiveMinutes',
        key: 'realActiveMinutes',
        width: 120,
        align: 'right',
        sorter: (a, b) => (a.realActiveMinutes ?? 0) - (b.realActiveMinutes ?? 0),
        render: (v: number) => {
          const minutes = Number(v || 0)
          return (
            <span className="tabular-nums" style={{ color: minutes > 0 ? PALETTE.ink : PALETTE.muted }}>
              {minutes.toFixed(1)} 分钟
            </span>
          )
        },
      },
      {
        title: '操作合计',
        dataIndex: 'totalOps',
        key: 'totalOps',
        width: 96,
        align: 'right',
        sorter: (a, b) => (a.totalOps ?? 0) - (b.totalOps ?? 0),
        render: (v: number) => (
          <Text strong className="tabular-nums">
            {formatNumber(v)}
          </Text>
        ),
      },
      {
        title: '智慧教学',
        dataIndex: 'zhjxCount',
        key: 'zhjxCount',
        width: 92,
        align: 'right',
        sorter: (a, b) => (a.zhjxCount ?? 0) - (b.zhjxCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '童影拾光',
        dataIndex: 'tysgRecordCount',
        key: 'tysgRecordCount',
        width: 92,
        align: 'right',
        sorter: (a, b) => (a.tysgRecordCount ?? 0) - (b.tysgRecordCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '成长档案',
        dataIndex: 'jncPageCount',
        key: 'jncPageCount',
        width: 92,
        align: 'right',
        sorter: (a, b) => (a.jncPageCount ?? 0) - (b.jncPageCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '观察记录',
        dataIndex: 'gcjlCount',
        key: 'gcjlCount',
        width: 92,
        align: 'right',
        sorter: (a, b) => (a.gcjlCount ?? 0) - (b.gcjlCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: 'AI 辅教',
        dataIndex: 'aiUseCount',
        key: 'aiUseCount',
        width: 86,
        align: 'right',
        sorter: (a, b) => (a.aiUseCount ?? 0) - (b.aiUseCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v ?? 0)}</span>,
      },
      {
        title: '高频操作',
        dataIndex: 'primaryAction',
        key: 'primaryAction',
        width: 120,
        ellipsis: true,
        render: (v: string) => (
          <Tooltip title={v || undefined}>
            <Text type="secondary">{v || '—'}</Text>
          </Tooltip>
        ),
      },
      {
        title: '首次登录',
        dataIndex: 'firstLoginTime',
        key: 'firstLoginTime',
        width: 110,
        render: (v: string) => <Text type="secondary">{v || '—'}</Text>,
      },
      {
        title: '最近活跃',
        dataIndex: 'lastActiveTime',
        key: 'lastActiveTime',
        width: 110,
        render: (v: string) => <Text type="secondary">{v || '—'}</Text>,
      },
      {
        title: '操作',
        key: 'action',
        width: 90,
        fixed: 'right',
        render: (_, record) => (
          <Button size="small" type="link" onClick={() => openTimeline(record)}>
            查看行为明细
          </Button>
        ),
      },
    ],
    [openTimeline],
  )

  if (scopeLoading) {
    return (
      <div className="app-shell">
        <div className="app-main">
          <SkeletonRows rows={6} />
        </div>
      </div>
    )
  }

  if (scopeError) {
    return (
      <div className="app-shell principal-shell">
        <div className="app-main">
          <Alert
            type="error"
            showIcon
            message="无法进入园长数据工作台"
            description={scopeError}
            action={
              <Space>
                <Button onClick={() => setRefreshKey((k) => k + 1)}>重试</Button>
                <Button type="primary" onClick={handleLogout}>
                  重新登录
                </Button>
              </Space>
            }
          />
        </div>
      </div>
    )
  }

  const healthScore = organRow?.healthScore ?? 0
  const healthLevel =
    healthScore >= 80
      ? { label: '示范标杆', color: 'success' as const, stroke: PALETTE.success }
      : healthScore >= 60
        ? { label: '运营良好', color: 'processing' as const, stroke: PALETTE.info }
        : { label: '待提升', color: 'warning' as const, stroke: PALETTE.warning }
  const healthHint =
    healthScore >= 80
      ? '常态化教研应用优秀，可树为示范标杆'
      : healthScore >= 60
        ? `距示范线(80分)差 ${80 - healthScore} 分，可鼓励教师丰富图文观察与家校互动`
        : `距良好线(60分)差 ${60 - healthScore} 分，建议抓教师备课、发动态与家长绑定`

  const handleSaveScreenshot = async () => {
    if (capturing) return
    setCapturing(true)
    const hide = message.loading('正在生成页面截图…', 0)
    try {
      const target = document.querySelector<HTMLElement>('.principal-shell')
      const ok = await captureElementAsPng(target, `${activeGardenName}-园长数据工作台`, PALETTE.canvas)
      hide()
      if (ok) message.success('已保存当前页面截图')
      else message.warning('未找到可截图的页面区域')
    } catch (err) {
      console.error('[screenshot] capture failed:', err)
      hide()
      message.error('截图生成失败，请重试')
    } finally {
      setCapturing(false)
    }
  }

  return (
    <div className="app-shell principal-shell">
      <a className="skip-link" href="#principal-main">
        跳到主内容
      </a>
      <header className="principal-header">
        <div className="principal-header__inner">
          <div className="principal-header__left">
            <TeamOutlined aria-hidden="true" style={{ fontSize: 22, color: PALETTE.brand }} />
            <div>
              <h1 className="principal-header__title">
                {activeGardenName} · 园长数据工作台
                {scope?.roleLabel && <Tag color="processing">{scope.roleLabel}</Tag>}
              </h1>
              <div className="principal-header__sub">
                统计周期：{dateRange[0]} 至 {dateRange[1]} ·{' '}
                {dateRange[1] === dayjs().format('YYYY-MM-DD') ? '今日活跃峰值' : `${dateRange[1]} 活跃峰值`}
                ：{peakHourLabel}
              </div>
            </div>
          </div>
          <div className="principal-header__right">
            {scope?.canSwitchGarden && scope.gardens.length > 1 && (
              <Select
                aria-label="切换分园"
                value={selectedGardenId}
                style={{ minWidth: 0, maxWidth: '100%' }}
                onChange={(val) => {
                  setSelectedGardenId(val)
                  setTeacherSearchInput('')
                  setTeacherSearch('')
                  setTeacherPage(1)
                }}
                options={scope.gardens.map((g) => ({
                  label: g.cityName ? `${g.gardenName}（${g.cityName}）` : g.gardenName,
                  value: g.gardenId,
                }))}
              />
            )}
            {isSmallScreen ? (
              <>
                <Button
                  icon={<ReloadOutlined />}
                  onClick={() => setRefreshKey((k) => k + 1)}
                  aria-label="刷新"
                />
                <Dropdown
                  trigger={['click']}
                  menu={{
                    items: [
                      {
                        key: 'screenshot',
                        icon: <CameraOutlined />,
                        label: capturing ? '正在生成截图…' : '保存截图',
                        disabled: capturing,
                        onClick: () => void handleSaveScreenshot(),
                      },
                      {
                        key: 'glossary',
                        icon: <BookOutlined />,
                        label: '指标口径',
                        onClick: () => setGlossaryOpen(true),
                      },
                      ...(onSwitchPlatform && scope?.roleLabel === '平台预览'
                        ? [
                            {
                              key: 'platform',
                              icon: <SwapOutlined />,
                              label: '返回运营中心',
                              onClick: onSwitchPlatform,
                            },
                          ]
                        : []),
                      { type: 'divider' as const },
                      {
                        key: 'logout',
                        icon: <LogoutOutlined />,
                        label: '退出登录',
                        danger: true,
                        onClick: handleLogout,
                      },
                    ] satisfies MenuProps['items'],
                  }}
                >
                  <Button icon={<MoreOutlined />} aria-label="更多操作" />
                </Dropdown>
              </>
            ) : (
              <>
                <Button
                  icon={<CameraOutlined />}
                  loading={capturing}
                  data-screenshot-ignore="true"
                  onClick={() => void handleSaveScreenshot()}
                >
                  保存截图
                </Button>
                <Button icon={<ReloadOutlined />} onClick={() => setRefreshKey((k) => k + 1)}>
                  刷新
                </Button>
                <Button icon={<BookOutlined />} onClick={() => setGlossaryOpen(true)}>
                  指标口径
                </Button>
                {onSwitchPlatform && scope?.roleLabel === '平台预览' && (
                  <Button icon={<SwapOutlined />} onClick={onSwitchPlatform}>
                    返回运营中心
                  </Button>
                )}
                <span className="principal-header__divider" aria-hidden="true" />
                <Button danger icon={<LogoutOutlined />} onClick={handleLogout}>
                  退出登录
                </Button>
              </>
            )}
          </div>
        </div>
      </header>

      <main id="principal-main" className="app-main" tabIndex={-1}>
        <div className="cockpit-panel principal-filter-bar">
          <div className="principal-filter-bar__group">
            <Segmented
              aria-label="统计周期快捷切换"
              block={isSmallScreen}
              value={preset}
              onChange={(v) => {
                const next = v as 'today' | '7d' | '30d' | 'month'
                setPreset(next)
                setDateRange(getPresetRange(next))
                setTeacherPage(1)
              }}
              options={[
                { label: '今日', value: 'today' },
                { label: '近 7 天', value: '7d' },
                { label: '近 30 天', value: '30d' },
                { label: '本月', value: 'month' },
              ]}
            />
            <RangePicker
              aria-label="统计周期日期范围"
              value={[dayjs(dateRange[0]), dayjs(dateRange[1])]}
              allowClear={false}
              onChange={(dates) => {
                if (dates && dates[0] && dates[1]) {
                  setPreset('custom')
                  setDateRange([dates[0].format('YYYY-MM-DD'), dates[1].format('YYYY-MM-DD')])
                  setTeacherPage(1)
                }
              }}
            />
          </div>
          <Segmented
            aria-label="趋势粒度"
            block={isSmallScreen}
            value={timeUnit}
            onChange={(v) => setTimeUnit(v as TimeUnit)}
            options={[
              { label: '按日', value: 'DAY' },
              { label: '按月', value: 'MONTH' },
              { label: '按年', value: 'YEAR' },
            ]}
          />
        </div>

        {loadError && (
          <Alert
            type="warning"
            showIcon
            closable
            message={loadError}
            action={
              <Button size="small" onClick={() => setRefreshKey((k) => k + 1)}>
                重试
              </Button>
            }
          />
        )}

        <section className={`principal-health-hero${loading ? ' ui-refetching' : ''}`} aria-busy={loading}>
          <div className="principal-health-hero__score-block">
            <div className="principal-health-hero__label">园所数字化健康分</div>
            <div className="principal-health-hero__value-row">
              <span
                className="principal-health-hero__value tabular-nums"
                style={{ color: healthLevel.stroke }}
              >
                {healthScore}
              </span>
              <span className="principal-health-hero__unit">分</span>
              <Tag color={healthLevel.color} style={{ marginInlineEnd: 0 }}>
                {healthLevel.label}
              </Tag>
            </div>
          </div>
          <div className="principal-health-hero__detail">
            <Progress percent={healthScore} showInfo={false} size="small" strokeColor={healthLevel.stroke} />
            <div className="principal-health-hero__hint">{healthHint}</div>
          </div>
        </section>

        <div className={`principal-kpi-grid${loading ? ' ui-refetching' : ''}`} aria-busy={loading}>
          <KpiCard
            label="全园班级与班额"
            value={`${formatNumber(classRows.length)} 个班`}
            caption={`在班幼儿 ${formatNumber(classRows.reduce((s, r) => s + (r.studentCount || 0), 0))} 人 · 均班 ${classRows.length > 0 ? Math.round(classRows.reduce((s, r) => s + (r.studentCount || 0), 0) / classRows.length) : 0} 人`}
            icon={<ApartmentOutlined />}
            accent={PALETTE.brand}
          />
          <KpiCard
            label="在职教师与活跃率"
            value={`${formatNumber(organRow?.activeTeachers ?? 0)} / ${formatNumber(organRow?.teacherCount ?? 0)}`}
            caption={`教师活跃率 ${teacherActiveRate}%`}
            icon={<TeamOutlined />}
            accent={PALETTE.brand}
          />
          <KpiCard
            label="家长绑定与活跃"
            value={`${parentBindRate}%`}
            caption={`已绑定 ${formatNumber(organRow?.boundStudentCount ?? 0)} / ${formatNumber(organRow?.studentCount ?? 0)} 名幼儿`}
            icon={<UserOutlined />}
            accent={PALETTE.teal}
          />
          <KpiCard
            label="当前在线 / 日活"
            value={`${formatNumber(onlineCount)} / ${formatNumber(activitySummary?.dau ?? 0)}`}
            caption={`近 7 日活跃 ${formatNumber(activitySummary?.wau ?? 0)} 人`}
            icon={<DashboardOutlined />}
            accent={PALETTE.info}
          />
          <KpiCard
            label="实测人均活跃时长"
            value={`${(activitySummary?.avgDurationMinutes ?? 0).toFixed(1)} 分钟`}
            caption={`次日留存 ${retention ? `${retention.nextDayRate.toFixed(1)}%` : '—'}`}
            icon={<ClockCircleOutlined />}
            accent={PALETTE.success}
          />
          <KpiCard
            label="保教核心产出总量"
            value={formatNumber(totalOutput)}
            caption={`拾光 ${formatNumber(organRow?.tysgRecordCount ?? 0)} · 档案 ${formatNumber(organRow?.jncPageCount ?? 0)}`}
            icon={<RiseOutlined />}
            accent={PALETTE.brandStrong}
          />
        </div>

        {scope?.canSwitchGarden && gardenCompareRows.length > 1 && (
          <div className="cockpit-panel">
            <div className="cockpit-panel__header">
              <div>
                <div className="cockpit-panel__title">旗下分园横向对比</div>
                <div className="cockpit-panel__subtitle">
                  共 {gardenCompareRows.length} 所分园 · 点击分园行可直接切换当前查看视角
                  {gardenCompareRows[0]?.compareHint
                    ? ` · 环比口径：${gardenCompareRows[0].compareHint}`
                    : ''}
                </div>
              </div>
            </div>
            <Table<PrincipalGardenCompareVO>
              rowKey={(r) => String(r.gardenId)}
              size="small"
              pagination={false}
              dataSource={gardenCompareRows}
              scroll={{ x: 860 }}
              rowClassName={(r) => (r.gardenId === selectedGardenId ? 'ui-row-selected' : '')}
              onRow={(r) => ({
                style: { cursor: 'pointer' },
                onClick: () => {
                  setSelectedGardenId(r.gardenId)
                  setTeacherSearchInput('')
                  setTeacherSearch('')
                  setTeacherPage(1)
                },
              })}
              columns={[
                {
                  title: '分园名称',
                  dataIndex: 'gardenName',
                  render: (v: string, r) => (
                    <Space size={6}>
                      <Text strong>{v}</Text>
                      {r.gardenId === selectedGardenId && <Tag color="processing">当前</Tag>}
                    </Space>
                  ),
                },
                { title: '城市', dataIndex: 'cityName', render: (v: string) => v || '—' },
                { title: '班级数', dataIndex: 'classCount', align: 'right' },
                {
                  title: '活跃/总教师',
                  align: 'right',
                  render: (_, r) => `${formatNumber(r.activeTeacherCount)} / ${formatNumber(r.teacherCount)}`,
                },
                {
                  title: '家长绑定率',
                  dataIndex: 'bindRate',
                  align: 'right',
                  render: (v: number) => `${Number(v || 0).toFixed(1)}%`,
                },
                {
                  title: '健康分',
                  dataIndex: 'healthScore',
                  align: 'right',
                  render: (v: number, r) => (
                    <Space size={4}>
                      <Tag color={(v ?? 0) >= 60 ? 'success' : 'warning'}>{formatNumber(v)} 分</Tag>
                      {r.healthDelta != null && r.healthDelta !== 0 ? (
                        <Tag color={r.healthDelta > 0 ? 'success' : 'error'} style={{ marginInlineEnd: 0 }}>
                          {r.healthDelta > 0 ? '+' : ''}
                          {r.healthDelta}
                        </Tag>
                      ) : null}
                    </Space>
                  ),
                },
                {
                  title: '保教产出',
                  dataIndex: 'totalOutput',
                  align: 'right',
                  render: (v: number, r) => (
                    <Space size={4}>
                      <Text strong>{formatNumber(v)}</Text>
                      {r.outputDeltaPct != null && r.outputDeltaPct !== 0 ? (
                        <Tag
                          color={r.outputDeltaPct > 0 ? 'success' : 'error'}
                          style={{ marginInlineEnd: 0 }}
                        >
                          {r.outputDeltaPct > 0 ? '+' : ''}
                          {r.outputDeltaPct.toFixed(1)}%
                        </Tag>
                      ) : null}
                    </Space>
                  ),
                },
                {
                  // NF-06 异常放大器：相对全园均值的偏离，快速定位薄弱分园
                  title: '异常提示',
                  align: 'left',
                  render: (_: unknown, r) => {
                    const flags: string[] = []
                    if (Number(r.healthScore || 0) < gardenCompareAvg.health - 8) flags.push('健康分偏低')
                    if (Number(r.bindRate || 0) < gardenCompareAvg.bind - 10) flags.push('家长绑定偏弱')
                    const teacherRate =
                      Number(r.teacherCount || 0) > 0
                        ? (Number(r.activeTeacherCount || 0) / Number(r.teacherCount)) * 100
                        : 0
                    if (teacherRate < 50) flags.push('教师活跃不足')
                    return flags.length ? (
                      <Space size={2} wrap>
                        {flags.map((f) => (
                          <Tag key={f} color="warning" style={{ marginInlineEnd: 0 }}>
                            {f}
                          </Tag>
                        ))}
                      </Space>
                    ) : (
                      <Text type="secondary">正常</Text>
                    )
                  },
                },
                {
                  title: '操作',
                  key: 'switchGarden',
                  width: 96,
                  align: 'center',
                  render: (_: unknown, r) => (
                    <Button
                      size="small"
                      type={r.gardenId === selectedGardenId ? 'text' : 'link'}
                      disabled={r.gardenId === selectedGardenId}
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedGardenId(r.gardenId)
                        setTeacherSearchInput('')
                        setTeacherSearch('')
                        setTeacherPage(1)
                      }}
                    >
                      {r.gardenId === selectedGardenId ? '当前分园' : '切换查看'}
                    </Button>
                  ),
                },
              ]}
            />
          </div>
        )}

        <TrendWorkbenchCard
          trend={trend}
          activityTrend={activityTrend}
          queryParams={queryParams}
          refreshKey={refreshKey}
          timeUnit={timeUnit}
          loading={loading}
          authOnly
          onRefresh={() => setRefreshKey((k) => k + 1)}
        />

        <ClassComparisonCard
          rows={classRows}
          loading={loading}
          onSelectTeacher={(teacherId, teacherName) =>
            openTimeline({ teacherId, teacherName } as TeacherDailyStatVO)
          }
          onSelectClass={setSelectedClass}
        />

        <PrincipalModuleBoards
          classRows={classRows}
          board={moduleBoard}
          loading={loading}
          onSelectClass={setSelectedClass}
        />

        <div className="cockpit-panel">
          <div className="cockpit-panel__header">
            <div>
              <div className="cockpit-panel__title">教师工作量与实测活跃明细</div>
              <div className="cockpit-panel__subtitle">
                共 {teacherTotal} 名教师 · 点击“行为明细”可查看每日操作流水
              </div>
            </div>
            <Input.Search
              aria-label="搜索教师姓名"
              allowClear
              placeholder="搜索教师姓名"
              value={teacherSearchInput}
              onChange={(e) => {
                setTeacherSearchInput(e.target.value)
                if (!e.target.value) {
                  setTeacherSearch('')
                  setTeacherPage(1)
                }
              }}
              onSearch={(val) => {
                setTeacherSearch(val.trim())
                setTeacherPage(1)
              }}
              style={{ width: '100%', maxWidth: 220 }}
            />
          </div>
          {teacherError ? (
            <Alert
              type="error"
              showIcon
              message={teacherError}
              action={
                <Button size="small" onClick={() => setRefreshKey((k) => k + 1)}>
                  重试
                </Button>
              }
            />
          ) : teacherLoading ? (
            <SkeletonRows rows={5} />
          ) : teacherRows.length === 0 ? (
            <EmptyBlock
              title={teacherSearch.trim() ? `未找到匹配“${teacherSearch.trim()}”的教师` : '暂无教师使用明细'}
              description={
                teacherSearch.trim() ? '可清空搜索词后查看全部教师' : '选定周期内暂无教师产生操作记录'
              }
              compact
              action={
                teacherSearch.trim() ? (
                  <Button
                    size="small"
                    onClick={() => {
                      setTeacherSearchInput('')
                      setTeacherSearch('')
                      setTeacherPage(1)
                    }}
                  >
                    清空搜索
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <Table<TeacherDailyStatVO>
              rowKey={(r) => `${r.teacherId}-${r.gardenId ?? 0}`}
              size="small"
              columns={teacherColumns}
              dataSource={teacherRows}
              scroll={{ x: 1020 }}
              pagination={{
                current: teacherPage,
                pageSize: 10,
                total: teacherTotal,
                showSizeChanger: false,
                onChange: (p) => setTeacherPage(p),
              }}
            />
          )}
        </div>

        <ParentEngagementBand
          engagement={parentEngagement}
          trend={parentTrend}
          loading={loading}
          fallbackActiveParents={activitySummary?.activeParents ?? 0}
        />
      </main>

      <Drawer
        title="指标口径（园长版）"
        open={glossaryOpen}
        onClose={() => setGlossaryOpen(false)}
        width="min(480px, 100vw)"
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {PRINCIPAL_GLOSSARY_ITEMS.map((item) => (
            <div key={item.term} className="principal-glossary-item">
              <Text strong>{item.term}</Text>
              <div style={{ marginTop: 4, color: PALETTE.slate }}>{item.plainMeaning}</div>
              {item.formula && (
                <div style={{ marginTop: 4, fontSize: 12, color: PALETTE.brand }}>公式：{item.formula}</div>
              )}
              <div style={{ marginTop: 2, fontSize: 12.5, color: PALETTE.muted }}>来源：{item.source}</div>
            </div>
          ))}
        </Space>
      </Drawer>

      <Modal
        title={timelineTeacher ? `${timelineTeacher.teacherName} · 周期操作流水` : '操作流水'}
        open={Boolean(timelineTeacher)}
        destroyOnHidden
        onCancel={() => {
          timelineAbortRef.current?.abort()
          setTimelineTeacher(null)
          setTimelineItems([])
          setTimelineError(null)
        }}
        footer={null}
        width="min(680px, calc(100vw - 24px))"
        styles={{ body: { maxHeight: '65vh', overflowY: 'auto', paddingTop: 12 } }}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12.5 }}>
              查询区间：{timelineRange[0]} 至 {timelineRange[1]} · 共 {timelineItems.length} 条
            </Text>
            {timelineTeacher && (
              <Space size={6}>
                <Button size="small" onClick={() => openTimeline(timelineTeacher, getPresetRange('7d'))}>
                  近 7 天
                </Button>
                <Button size="small" onClick={() => openTimeline(timelineTeacher, getPresetRange('30d'))}>
                  近 30 天
                </Button>
              </Space>
            )}
          </Space>
          {timelineError ? (
            <Alert
              type="error"
              showIcon
              message={timelineError}
              action={
                timelineTeacher ? (
                  <Button size="small" onClick={() => openTimeline(timelineTeacher, timelineRange)}>
                    重试
                  </Button>
                ) : undefined
              }
            />
          ) : timelineLoading ? (
            <SkeletonRows rows={4} />
          ) : timelineItems.length === 0 ? (
            <EmptyBlock
              title="该教师选定周期内暂无操作记录"
              description="可切换为「近 30 天」扩大查询范围"
              compact
            />
          ) : (
            <Timeline
              items={timelineItems.slice(0, 80).map((item, idx) => ({
                key: `${item.actionTime ?? ''}-${idx}`,
                children: (
                  <div>
                    <Space size="small" wrap>
                      <Tag color="processing">{item.moduleName || '系统'}</Tag>
                      <Text strong>{item.actionType}</Text>
                      <Tooltip title={item.actionTime}>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {item.actionTime}
                        </Text>
                      </Tooltip>
                    </Space>
                    {(item.title || item.detail) && (
                      <div
                        style={{
                          fontSize: 12.5,
                          color: PALETTE.slate,
                          marginTop: 2,
                          wordBreak: 'break-word',
                        }}
                      >
                        {item.title || item.detail}
                      </div>
                    )}
                  </div>
                ),
              }))}
            />
          )}
        </Space>
      </Modal>
      <ClassStudentDrawer
        cls={selectedClass}
        organId={scope?.organId}
        gardenId={selectedGardenId}
        startDate={dateRange[0]}
        endDate={dateRange[1]}
        authOnly
        onClose={() => setSelectedClass(null)}
      />
    </div>
  )
}
