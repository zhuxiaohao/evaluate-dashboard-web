import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Button,
  Drawer,
  Input,
  Segmented,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
  Tooltip,
  message,
} from 'antd'
import { DownloadOutlined, FileTextOutlined } from '@ant-design/icons'
import { trackFeatureView } from '../hooks/useActivityTracker'
import { registerCacheClearHandler } from '../api/queryCache'
import { getAuthToken } from '../api/http'
import { exportTeacherDailyStats } from '../api/statistics'
import { downloadBlob, exportFilename } from '../utils/download'
import {
  fetchHourlyActivity,
  fetchModuleDetail,
  fetchOnlineUserCount,
  fetchOrganBenchmark,
  fetchOrganFollowUps,
  fetchOrganMatrix,
  fetchParentEngagement,
  fetchParentEngagementTrend,
  fetchTeacherDailyStats,
  fetchTeacherTimeline,
  fetchUserActivitySummary,
  fetchZhjxActivities,
} from '../api/statistics'
import { TIER_LABELS } from '../constants/copy'
import { BIZ_TYPE_LABELS, MODULES, MODULE_KEYS } from '../constants/modules'
import { PALETTE, TIER_HEX, TIER_TEXT_HEX, hexToRgba } from '../constants/theme'
import type {
  HourlyActivityVO,
  ModuleKey,
  OrganBenchmarkVO,
  OrganFollowUpVO,
  OrganMatrixRowVO,
  ParentEngagementTrendVO,
  ParentEngagementVO,
  TeacherDailyStatVO,
  TeacherTimelineItemVO,
  TimeUnit,
  UserActivitySummaryVO,
} from '../types/statistics'
import { asNumber, displayName, displayText, formatNumber, messageOf, type DetailRow } from '../utils/format'
import OrganBriefModal from './organ-drawer/OrganBriefModal'
import TeacherTimelineDrawer from './organ-drawer/TeacherTimelineDrawer'
import OrganActivityTab from './organ-drawer/OrganActivityTab'
import OrganFollowUpTab from './organ-drawer/OrganFollowUpTab'
import OrganParentTab from './organ-drawer/OrganParentTab'
import { EmptyBlock, SkeletonRows } from './ui/StateBlocks'
import ZhjxUsageTabs from './dashboard/ZhjxUsageTabs'
import '../styles/cockpit.css'

type DrawerTabKey = ModuleKey | 'teachers' | 'activity' | 'parent' | 'followUp'

interface OrganDetailDrawerProps {
  organ: OrganMatrixRowVO | null
  timeUnit: TimeUnit
  startDate?: string
  endDate?: string
  refreshKey?: number
  onClose: () => void
  onSwitchGarden?: (row: OrganMatrixRowVO) => void
  onFollowUpSubmitted?: (created: OrganFollowUpVO) => void
}

function setBoundedCache<T>(cache: Map<string, T>, key: string, value: T, maxSize = 50): void {
  if (cache.has(key)) {
    cache.delete(key)
  } else if (cache.size >= maxSize) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) cache.delete(oldestKey)
  }
  cache.set(key, value)
}

function numColumn(title: string, key: string) {
  return {
    title,
    align: 'right' as const,
    render: (_: unknown, row: DetailRow) => formatNumber(row[key]),
  }
}

export default function OrganDetailDrawer({
  organ,
  timeUnit,
  startDate,
  endDate,
  refreshKey = 0,
  onClose,
  onSwitchGarden,
  onFollowUpSubmitted,
}: OrganDetailDrawerProps) {
  useEffect(() => {
    if (organ) {
      trackFeatureView(
        `drawer:organ:${organ.gardenId ?? organ.organId}`,
        `园所详情 · ${organ.gardenName || organ.organName || '机构'}`,
        '园所诊断',
      )
    }
  }, [organ])
  const [detailTab, setDetailTab] = useState<DrawerTabKey>('zhjx')
  const [zhjxSubMode, setZhjxSubMode] = useState<'rank' | 'detail'>('rank')
  /** 成长档案版本筛选：0全部/1自定义/2智能；仅 jnc 页签生效 */
  const [jncArchiveVersion, setJncArchiveVersion] = useState<0 | 1 | 2>(0)
  const [detailRows, setDetailRows] = useState<DetailRow[]>([])
  const [activityRows, setActivityRows] = useState<DetailRow[]>([])
  const [teacherRows, setTeacherRows] = useState<TeacherDailyStatVO[]>([])
  const [teacherTotal, setTeacherTotal] = useState(0)
  const [teacherPageNum, setTeacherPageNum] = useState(1)
  const [teacherLoading, setTeacherLoading] = useState(false)
  const [selectedTeacher, setSelectedTeacher] = useState<TeacherDailyStatVO | null>(null)
  const [timelineItems, setTimelineItems] = useState<TeacherTimelineItemVO[]>([])
  const [timelineRange, setTimelineRange] = useState<[string, string] | null>(null)
  const [timelineLoading, setTimelineLoading] = useState(false)
  const [timelineError, setTimelineError] = useState<string | null>(null)
  const [teacherExporting, setTeacherExporting] = useState(false)
  const [parentEngagement, setParentEngagement] = useState<ParentEngagementVO | null>(null)
  const [parentTrend, setParentTrend] = useState<ParentEngagementTrendVO[]>([])
  const [parentLoading, setParentLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [briefOpen, setBriefOpen] = useState(false)
  const [followUpList, setFollowUpList] = useState<OrganFollowUpVO[]>([])
  const [followUpLoading, setFollowUpLoading] = useState(false)
  const [followUpError, setFollowUpError] = useState<string | null>(null)
  const [teacherSearchInput, setTeacherSearchInput] = useState('')
  const [teacherSearchName, setTeacherSearchName] = useState('')
  const [organOnlineCount, setOrganOnlineCount] = useState<number | null>(null)
  const [organActLoading, setOrganActLoading] = useState(false)
  const [organActSummary, setOrganActSummary] = useState<UserActivitySummaryVO | null>(null)
  const [organHourly, setOrganHourly] = useState<HourlyActivityVO[]>([])
  const [siblingGardens, setSiblingGardens] = useState<OrganMatrixRowVO[]>([])
  const [benchmark, setBenchmark] = useState<OrganBenchmarkVO | null>(null)
  const cacheRef = useRef(new Map<string, { rows: DetailRow[]; acts: DetailRow[] }>())
  const parentCacheRef = useRef(
    new Map<string, { engagement: ParentEngagementVO | null; trend: ParentEngagementTrendVO[] }>(),
  )
  // 登出/401 时同步清空抽屉私有缓存，避免跨账号数据残留（issues/125 S-01）
  useEffect(
    () =>
      registerCacheClearHandler(() => {
        cacheRef.current.clear()
        parentCacheRef.current.clear()
      }),
    [],
  )
  // 行为流水的请求令牌与取消控制器：连续点不同教师时，中止旧请求并只允许最后一次写入状态
  const timelineTokenRef = useRef(0)
  const timelineAbortRef = useRef<AbortController | null>(null)
  const organId = organ?.organId
  const gardenId = organ?.gardenId
  const organKey = organ ? `${organ.organId}|${organ.gardenId ?? 0}` : ''
  const [prevOrganKey, setPrevOrganKey] = useState(organKey)

  const teacherResetKey = `${organKey}|${timeUnit}|${startDate ?? ''}|${endDate ?? ''}|${refreshKey}`
  const [prevTeacherResetKey, setPrevTeacherResetKey] = useState(teacherResetKey)

  if (organKey !== prevOrganKey) {
    setPrevOrganKey(organKey)
    timelineTokenRef.current += 1
    setDetailTab('zhjx')
    setLoading(false)
    setParentLoading(false)
    setTeacherLoading(false)
    setTeacherPageNum(1)
    setTeacherTotal(0)
    setTeacherRows([])
    setTeacherSearchInput('')
    setTeacherSearchName('')
    setOrganOnlineCount(null)
    setOrganActLoading(false)
    setOrganActSummary(null)
    setOrganHourly([])
    setSelectedTeacher(null)
    setTimelineItems([])
    setTimelineRange(null)
    setTimelineLoading(false)
    setTimelineError(null)
    setDetailRows([])
    setActivityRows([])
    setParentEngagement(null)
    setParentTrend([])
    setFollowUpList([])
    setFollowUpLoading(false)
    setFollowUpError(null)
    setBenchmark(null)
    setBriefOpen(false)
    setError(null)
  }

  useEffect(() => {
    if (!organ?.organId) {
      setBenchmark(null)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    void fetchOrganBenchmark(
      { organId: organ.organId, gardenId: organ.gardenId, startDate, endDate },
      { signal: controller.signal },
    )
      .then((res) => {
        if (!cancelled) setBenchmark(res ?? null)
      })
      .catch(() => {
        if (!cancelled) setBenchmark(null)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [organ?.organId, organ?.gardenId, startDate, endDate, refreshKey])

  useEffect(() => {
    if (!organ?.gardenId) {
      setOrganOnlineCount(null)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    void fetchOnlineUserCount(organ.gardenId, { signal: controller.signal })
      .then((count) => {
        if (!cancelled) setOrganOnlineCount(asNumber(count))
      })
      .catch(() => {
        if (!cancelled) setOrganOnlineCount(null)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [organ?.gardenId, refreshKey])

  if (teacherResetKey !== prevTeacherResetKey) {
    setPrevTeacherResetKey(teacherResetKey)
    timelineTokenRef.current += 1
    setTeacherPageNum(1)
    setSelectedTeacher(null)
    setTimelineItems([])
    setTimelineRange(null)
    setTimelineLoading(false)
    setTimelineError(null)
  }

  useEffect(() => {
    cacheRef.current.clear()
    parentCacheRef.current.clear()
  }, [refreshKey])

  useEffect(() => {
    document.documentElement.classList.toggle('printing-brief', briefOpen)
    return () => document.documentElement.classList.remove('printing-brief')
  }, [briefOpen])

  useEffect(() => {
    return () => {
      timelineAbortRef.current?.abort()
    }
  }, [organKey])

  useEffect(() => {
    if (!organId || detailTab !== 'followUp') return
    const controller = new AbortController()
    let cancelled = false
    setLoading(false)
    setParentLoading(false)
    setTeacherLoading(false)
    setError(null)
    setFollowUpError(null)
    setFollowUpLoading(true)
    void fetchOrganFollowUps(organId, gardenId, { signal: controller.signal })
      .then((rows) => {
        if (!cancelled) {
          setFollowUpList(Array.isArray(rows) ? rows : [])
          setFollowUpError(null)
        }
      })
      .catch((err) => {
        if (!cancelled && !controller.signal.aborted) {
          const msg = `加载跟进记录失败：${messageOf(err)}`
          setFollowUpList([])
          setFollowUpError(msg)
          message.error(msg)
        }
      })
      .finally(() => {
        if (!cancelled) setFollowUpLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setFollowUpLoading(false)
    }
  }, [organId, gardenId, detailTab, refreshKey])

  useEffect(() => {
    if (!organ?.organId || (organ.branchGardenQuantity ?? 1) <= 1) {
      setSiblingGardens([])
      return
    }
    const controller = new AbortController()
    let cancelled = false
    void fetchOrganMatrix(
      { organId: organ.organId, pageNum: 1, pageSize: 20, startDate, endDate },
      { signal: controller.signal },
    )
      .then((res) => {
        if (!cancelled) setSiblingGardens(Array.isArray(res?.rows) ? res.rows : [])
      })
      .catch(() => {
        if (!cancelled) setSiblingGardens([])
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [organ?.organId, organ?.gardenId, organ?.branchGardenQuantity, startDate, endDate])

  useEffect(() => {
    if (!organId) return
    if (detailTab === 'activity') {
      const controller = new AbortController()
      let cancelled = false
      setLoading(false)
      setParentLoading(false)
      setTeacherLoading(false)
      setFollowUpLoading(false)
      setOrganActLoading(true)
      setError(null)
      const scope = {
        organId,
        ...(gardenId ? { gardenId } : {}),
        statDate: endDate || undefined,
      }
      Promise.allSettled([
        fetchUserActivitySummary(scope, { signal: controller.signal }),
        fetchHourlyActivity(scope, { signal: controller.signal }),
      ])
        .then(([sumRes, hourRes]) => {
          if (cancelled) return
          setOrganActSummary(sumRes.status === 'fulfilled' ? (sumRes.value ?? null) : null)
          setOrganHourly(hourRes.status === 'fulfilled' && Array.isArray(hourRes.value) ? hourRes.value : [])
          const failures: string[] = []
          if (sumRes.status === 'rejected') failures.push(`活跃汇总：${messageOf(sumRes.reason)}`)
          if (hourRes.status === 'rejected') failures.push(`分时分布：${messageOf(hourRes.reason)}`)
          if (failures.length) setError(failures.join('；'))
        })
        .finally(() => {
          if (!cancelled) setOrganActLoading(false)
        })
      return () => {
        cancelled = true
        controller.abort()
        setOrganActLoading(false)
      }
    }
    if (detailTab === 'teachers') {
      const controller = new AbortController()
      let cancelled = false
      setLoading(false)
      setParentLoading(false)
      setFollowUpLoading(false)
      setOrganActLoading(false)
      setTeacherLoading(true)
      setTeacherRows([])
      setError(null)
      fetchTeacherDailyStats(
        {
          organId,
          ...(gardenId ? { gardenId } : {}),
          ...(teacherSearchName ? { teacherName: teacherSearchName } : {}),
          startDate,
          endDate,
          pageNum: teacherPageNum,
          pageSize: 10,
        },
        { signal: controller.signal },
      )
        .then((res) => {
          if (!cancelled) {
            setTeacherRows(res.rows || [])
            setTeacherTotal(res.total || 0)
          }
        })
        .catch((err: unknown) => {
          if (!cancelled && !controller.signal.aborted) {
            setTeacherRows([])
            setTeacherTotal(0)
            setError(messageOf(err))
          }
        })
        .finally(() => {
          if (!cancelled) setTeacherLoading(false)
        })
      return () => {
        cancelled = true
        controller.abort()
        setTeacherLoading(false)
      }
    }

    if (detailTab === 'parent') {
      setLoading(false)
      setTeacherLoading(false)
      setFollowUpLoading(false)
      const parentKey = `${organId}|${gardenId ?? 0}|${timeUnit}|${startDate ?? ''}|${endDate ?? ''}`
      const cachedParent = parentCacheRef.current.get(parentKey)
      if (cachedParent) {
        setParentLoading(false)
        setParentEngagement(cachedParent.engagement)
        setParentTrend(cachedParent.trend)
        setError(null)
        return
      }
      const controller = new AbortController()
      let cancelled = false
      setParentLoading(true)
      setParentEngagement(null)
      setParentTrend([])
      setError(null)
      const query = {
        organId,
        ...(gardenId ? { gardenId } : {}),
        timeUnit,
        startDate,
        endDate,
      }
      Promise.allSettled([
        fetchParentEngagement(query, { signal: controller.signal }),
        fetchParentEngagementTrend(query, { signal: controller.signal }),
      ])
        .then(([engRes, trendRes]) => {
          if (cancelled) return
          const eng = engRes.status === 'fulfilled' ? (engRes.value ?? null) : null
          const tr = trendRes.status === 'fulfilled' && Array.isArray(trendRes.value) ? trendRes.value : []
          setParentEngagement(eng)
          setParentTrend(tr)
          const failures: string[] = []
          if (engRes.status === 'rejected') failures.push(`家长参与汇总：${messageOf(engRes.reason)}`)
          if (trendRes.status === 'rejected') failures.push(`家长供给趋势：${messageOf(trendRes.reason)}`)
          if (failures.length) {
            setError(failures.join('；'))
          } else {
            setBoundedCache(parentCacheRef.current, parentKey, { engagement: eng, trend: tr })
          }
        })
        .finally(() => {
          if (!cancelled) setParentLoading(false)
        })
      return () => {
        cancelled = true
        controller.abort()
        setParentLoading(false)
      }
    }

    if (detailTab === 'followUp') {
      setError(null)
      return
    }

    setParentLoading(false)
    setTeacherLoading(false)
    setFollowUpLoading(false)

    const cacheKey = `${organId}|${gardenId ?? 0}|${detailTab}|${timeUnit}|${startDate ?? ''}|${endDate ?? ''}|${detailTab === 'jnc' ? `v${jncArchiveVersion}` : ''}`
    const cached = cacheRef.current.get(cacheKey)
    if (cached) {
      setLoading(false)
      setDetailRows(cached.rows)
      setActivityRows(cached.acts)
      setError(null)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setDetailRows([])
    setActivityRows([])
    setError(null)
    setLoading(true)

    const query = {
      organId,
      ...(gardenId ? { gardenId } : {}),
      timeUnit,
      startDate,
      endDate,
      // 成长档案页签固定按深度使用口径（有孩子正文页 > 6），叠加版本筛选
      ...(detailTab === 'jnc'
        ? {
            studentPageCountGt: 6,
            ...(jncArchiveVersion ? { archiveVersion: jncArchiveVersion } : {}),
          }
        : {}),
    }
    // 明细与活动排行独立成功/失败：排行接口异常不应拖垮模块明细。
    const task =
      detailTab === 'zhjx'
        ? Promise.allSettled([
            fetchModuleDetail('zhjx', query, { signal: controller.signal }),
            fetchZhjxActivities(query, { signal: controller.signal }),
          ]).then(([rows, acts]) => {
            if (cancelled) return
            const r = (rows.status === 'fulfilled' && Array.isArray(rows.value) ? rows.value : []).map(
              (item, idx) => ({
                ...item,
                _rowKey: `det-${String(item.statPeriod ?? '')}-${String(item.courseName ?? item.className ?? item.activityName ?? item.classId ?? '')}-${idx}`,
              }),
            )
            const a = (acts.status === 'fulfilled' && Array.isArray(acts.value) ? acts.value : []).map(
              (item, idx) => ({
                ...item,
                _rowKey: `act-${String(item.statPeriod ?? '')}-${String(item.activityId ?? '')}-${String(item.bizType ?? '')}-${idx}`,
              }),
            )
            setDetailRows(r)
            setActivityRows(a)
            const failures: string[] = []
            if (rows.status === 'rejected') failures.push(`模块明细：${messageOf(rows.reason)}`)
            if (acts.status === 'rejected') failures.push(`课程活动排行：${messageOf(acts.reason)}`)
            if (failures.length) {
              setError(failures.join('；'))
            } else {
              setBoundedCache(cacheRef.current, cacheKey, { rows: r, acts: a })
            }
          })
        : fetchModuleDetail(detailTab, query, { signal: controller.signal }).then((rows) => {
            if (!cancelled) {
              const r = (Array.isArray(rows) ? rows : []).map((item, idx) => ({
                ...item,
                _rowKey: `det-${String(item.statPeriod ?? '')}-${String(item.courseName ?? item.className ?? item.activityName ?? item.classId ?? '')}-${idx}`,
              }))
              setBoundedCache(cacheRef.current, cacheKey, { rows: r, acts: [] })
              setDetailRows(r)
            }
          })

    task
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setDetailRows([])
        setActivityRows([])
        setError(messageOf(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [
    organId,
    gardenId,
    detailTab,
    timeUnit,
    startDate,
    endDate,
    teacherPageNum,
    teacherSearchName,
    refreshKey,
    jncArchiveVersion,
  ])

  const detailColumns = useMemo(() => {
    const period = { title: '周期', dataIndex: 'statPeriod', render: (v: unknown) => displayText(v) }
    const name = {
      title: detailTab === 'zhjx' ? '课程/活动' : '班级',
      render: (_: unknown, row: DetailRow) => displayName(row),
    }
    switch (detailTab) {
      case 'zhjx':
        return [
          period,
          {
            title: '类型',
            render: (_: unknown, row: DetailRow) =>
              displayText(row.bizTypeLabel ?? BIZ_TYPE_LABELS[String(row.bizType ?? '')] ?? row.bizType),
          },
          name,
          numColumn('点击', 'clickCount'),
          numColumn('活跃教师', 'activeTeachers'),
        ]
      case 'tysg':
        return [
          period,
          name,
          numColumn('记录数', 'recordCount'),
          numColumn('在园分享', 'gardenShareCount'),
          numColumn('在家分享', 'homeShareCount'),
          numColumn('照片', 'photoCount'),
          numColumn('视频', 'videoCount'),
          numColumn('素材数', 'totalMediaCount'),
        ]
      case 'jnc':
        return [
          period,
          name,
          {
            title: '版本',
            dataIndex: 'archiveVersion',
            width: 100,
            render: (v: unknown) => {
              const version = Number(v ?? 1)
              const isAuto = version === 2
              return (
                <Tag color={isAuto ? 'blue' : 'processing'} style={{ marginInlineEnd: 0 }}>
                  {isAuto ? '智能模式' : '自定义模式'}
                </Tag>
              )
            },
          },
          numColumn('页数', 'totalPages'),
          numColumn('已编辑', 'editedPages'),
          numColumn('照片', 'photoCount'),
          numColumn('视频', 'videoCount'),
          numColumn('发布批次', 'publishBatches'),
          numColumn('智能次数', 'aiUseCount'),
        ]
      case 'gcjl':
        return [
          period,
          name,
          numColumn('明细数', 'detailCount'),
          numColumn('覆盖学生', 'coveredStudents'),
          numColumn('照片', 'photoCount'),
          numColumn('视频', 'videoCount'),
          numColumn('家长可见', 'parentVisibleCount'),
          numColumn('智能次数', 'aiUseCount'),
        ]
      default:
        return []
    }
  }, [detailTab])

  const activityColumns = useMemo(
    () => [
      { title: '周期', dataIndex: 'statPeriod', render: (v: unknown) => displayText(v) },
      { title: '所属课程', render: (_: unknown, r: DetailRow) => displayText(r.courseName) },
      { title: '所属主题', render: (_: unknown, r: DetailRow) => displayText(r.themeName) },
      { title: '活动名称', render: (_: unknown, r: DetailRow) => displayText(r.activityName) },
      {
        title: '类型',
        render: (_: unknown, r: DetailRow) =>
          displayText(BIZ_TYPE_LABELS[String(r.bizType ?? '')] ?? r.bizType),
      },
      numColumn('点击', 'clickCount'),
      numColumn('活跃人数', 'activeUsers'),
    ],
    [],
  )

  const handleOpenTimeline = (teacher: TeacherDailyStatVO, quickDays?: 7 | 30) => {
    timelineAbortRef.current?.abort()
    timelineAbortRef.current = null
    setSelectedTeacher(teacher)
    setTimelineItems([])
    setTimelineRange(null)
    setTimelineError(null)
    const token = ++timelineTokenRef.current
    if (!teacher.teacherId) {
      setTimelineLoading(false)
      return
    }
    setTimelineLoading(true)
    const shiftDays = (dateStr: string, days: number): string => {
      const d = new Date(`${dateStr}T00:00:00`)
      if (Number.isNaN(d.getTime())) return dateStr
      d.setDate(d.getDate() + days)
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    }
    const todayStr = (() => {
      const now = new Date()
      return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    })()
    const candidateEnd =
      typeof teacher.lastActiveTime === 'string' && /^\d{4}-\d{2}-\d{2}/.test(teacher.lastActiveTime)
        ? teacher.lastActiveTime.slice(0, 10)
        : todayStr
    const fallbackEnd = Number.isNaN(new Date(`${candidateEnd}T00:00:00`).getTime()) ? todayStr : candidateEnd
    const resolvedEnd = quickDays ? todayStr : endDate || startDate || fallbackEnd
    const resolvedStart = quickDays
      ? shiftDays(resolvedEnd, -quickDays)
      : startDate || shiftDays(resolvedEnd, -30)
    setTimelineRange([resolvedStart, resolvedEnd])
    const controller = new AbortController()
    timelineAbortRef.current = controller
    fetchTeacherTimeline(teacher.teacherId, resolvedStart, resolvedEnd, { signal: controller.signal })
      .then((items) => {
        if (token !== timelineTokenRef.current) return
        setTimelineItems(items || [])
      })
      .catch((err: unknown) => {
        if (token !== timelineTokenRef.current || controller.signal.aborted) return
        setTimelineItems([])
        setTimelineError(messageOf(err))
      })
      .finally(() => {
        if (token !== timelineTokenRef.current) return
        setTimelineLoading(false)
      })
  }

  const openTimelineRef = useRef(handleOpenTimeline)
  openTimelineRef.current = handleOpenTimeline

  const teacherColumns = useMemo(
    () => [
      {
        title: '教师姓名',
        dataIndex: 'teacherName',
        width: 112,
        fixed: 'left' as const,
        render: (v: unknown, row: TeacherDailyStatVO) => (
          <div>
            <strong style={{ color: PALETTE.ink }}>{displayText(v)}</strong>
            {row.gardenName && (
              <div style={{ fontSize: 12, color: PALETTE.muted }}>{displayText(row.gardenName)}</div>
            )}
          </div>
        ),
      },
      {
        title: '登录次数',
        dataIndex: 'loginCount',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.loginCount) - asNumber(b.loginCount),
        render: (v: unknown) => (
          <span style={{ color: PALETTE.info, fontWeight: 600 }}>{formatNumber(v)} 次</span>
        ),
      },
      {
        title: (
          <Tooltip title="基于前端与小程序真实交互心跳及页面停留实测累计，未统计到历史数据记为 0 分钟">
            <span style={{ whiteSpace: 'nowrap' }}>实测活跃时长 ⓘ</span>
          </Tooltip>
        ),
        dataIndex: 'realActiveMinutes',
        width: 132,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.realActiveMinutes) - asNumber(b.realActiveMinutes),
        render: (v: unknown, row: TeacherDailyStatVO) => {
          const m = asNumber(v)
          return (
            <Tooltip title={`经验估算参考：${formatNumber(row.estimatedActiveMinutes)} 分钟`}>
              <Tag color={m >= 30 ? 'success' : m > 0 ? 'blue' : 'default'}>{m} 分钟</Tag>
            </Tooltip>
          )
        },
      },
      {
        title: '操作合计',
        dataIndex: 'totalOps',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) => asNumber(a.totalOps) - asNumber(b.totalOps),
        render: (v: unknown) => <strong>{formatNumber(v)}</strong>,
      },
      {
        title: '观察记录',
        dataIndex: 'gcjlCount',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.gcjlCount) - asNumber(b.gcjlCount),
        render: (v: unknown) => formatNumber(v),
      },
      {
        title: '童影拾光',
        dataIndex: 'tysgRecordCount',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.tysgRecordCount) - asNumber(b.tysgRecordCount),
        render: (v: unknown, row: TeacherDailyStatVO) => (
          <Tooltip
            title={`照片 ${formatNumber(row.tysgPhotoCount)} · 视频 ${formatNumber(row.tysgVideoCount)}`}
          >
            <span>{formatNumber(v)}</span>
          </Tooltip>
        ),
      },
      {
        title: '成长档案',
        dataIndex: 'jncPageCount',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.jncPageCount) - asNumber(b.jncPageCount),
        render: (v: unknown) => formatNumber(v),
      },
      {
        title: '智慧教学',
        dataIndex: 'zhjxCount',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.zhjxCount) - asNumber(b.zhjxCount),
        render: (v: unknown) => formatNumber(v),
      },
      {
        title: '智能辅教',
        dataIndex: 'aiUseCount',
        width: 84,
        align: 'right' as const,
        render: (v: unknown) => formatNumber(v),
      },
      {
        title: '最近活跃',
        dataIndex: 'lastActiveTime',
        width: 102,
        render: (v: unknown) => (
          <span style={{ fontSize: 12.5, color: PALETTE.slate }}>
            {typeof v === 'string' && v ? v.slice(0, 10) : '-'}
          </span>
        ),
      },
      {
        title: '主要操作',
        dataIndex: 'primaryAction',
        width: 116,
        render: (v: unknown) => {
          const text = displayText(v)
          const isDoc = text.includes('观察')
          const isTysg = text.includes('童影拾光') || text.includes('手工')
          return isDoc ? (
            <Tag className="tag--teal">{text}</Tag>
          ) : (
            <Tag color={isTysg ? 'geekblue' : 'default'}>{text}</Tag>
          )
        },
      },
      {
        title: '操作',
        width: 86,
        fixed: 'right' as const,
        align: 'center' as const,
        render: (_: unknown, row: TeacherDailyStatVO) => (
          <Button size="small" type="link" onClick={() => openTimelineRef.current(row)}>
            行为流水
          </Button>
        ),
      },
    ],
    [],
  )

  const drawerTitle = organ
    ? (() => {
        const organLabel = displayText(organ.organName)
        const gardenRaw = organ.gardenName || organ.gardenNames
        const gardenLabel = gardenRaw ? displayText(gardenRaw) : ''
        return gardenLabel && gardenLabel !== '-' && gardenLabel !== organLabel
          ? `[#${organ.organId}] ${organLabel} - ${gardenLabel}`
          : `[#${organ.organId}] ${organLabel}`
      })()
    : ''

  const drawerStats = organ
    ? [
        {
          label: '健康评分',
          value: `${formatNumber(organ.healthScore)} 分`,
          color: TIER_TEXT_HEX[organ.healthTier ?? 'D'],
        },
        { label: '在职教师', value: `${formatNumber(organ.teacherCount)} 人`, color: PALETTE.info },
        { label: '教师登录', value: `${formatNumber(organ.loginCount)} 次`, color: PALETTE.brand },
        {
          label: '智能辅教',
          value: `${formatNumber(asNumber(organ.aiUseCount ?? organ.jncAiCount))} 次`,
          color: PALETTE.teal,
        },
      ]
    : []

  return (
    <Drawer
      width="min(860px, 100vw)"
      open={!!organ}
      title={drawerTitle}
      // 高于子模块放大层（遮罩 1000 / 面板 1001），避免放大态下抽屉被盖住
      zIndex={1220}
      onClose={() => {
        timelineTokenRef.current += 1
        setLoading(false)
        setParentLoading(false)
        setTeacherLoading(false)
        setDetailRows([])
        setActivityRows([])
        setTeacherRows([])
        setSelectedTeacher(null)
        setParentEngagement(null)
        setParentTrend([])
        setFollowUpList([])
        setFollowUpLoading(false)
        setBriefOpen(false)
        setError(null)
        onClose()
      }}
    >
      {organ && (
        <div className="drawer-hero">
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: 12,
            }}
          >
            <div style={{ minWidth: 0, flex: '1 1 200px' }}>
              <div className="drawer-hero__eyebrow">
                园所档案 · 编号 {organ.organId}
                {organ.gardenId ? ` / 园所 ${organ.gardenId}` : ''}
              </div>
              <div className="drawer-hero__title">
                {displayText(organ.organName)}
                {organ.gardenName && organ.gardenName !== organ.organName ? ` · ${organ.gardenName}` : ''}
              </div>
            </div>
            <Button size="small" icon={<FileTextOutlined />} onClick={() => setBriefOpen(true)}>
              运营简报
            </Button>
          </div>
          <div className="drawer-hero__meta">
            <Tag
              bordered={false}
              className="drawer-hero__tag"
              style={{
                color: TIER_TEXT_HEX[organ.healthTier ?? 'D'],
                background: hexToRgba(TIER_HEX[organ.healthTier ?? 'D'], 0.1),
              }}
            >
              {TIER_LABELS[organ.healthTier ?? 'D']}
            </Tag>
            <span className="drawer-hero__meta-text">
              {[organ.provinceName, organ.cityName, organ.areaName].filter(Boolean).join(' / ') || '—'} ·
              负责人 {displayText(organ.salesperson)}
            </span>
            {onSwitchGarden && siblingGardens.length > 1 && (
              <Select
                size="small"
                aria-label="切换分园"
                value={organ.gardenId ?? 0}
                className="drawer-hero__garden-select"
                onChange={(gid) => {
                  const target = siblingGardens.find((g) => (g.gardenId ?? 0) === gid)
                  if (target) onSwitchGarden(target)
                }}
                options={siblingGardens.map((g) => ({
                  label: g.gardenName || `分园#${g.gardenId ?? 0}`,
                  value: g.gardenId ?? 0,
                }))}
              />
            )}
          </div>
          <div className="drawer-hero__benchmarks">
            <span className="drawer-hero__bench-item tabular-nums">
              健康对标 {organ.healthScore} / 60 分标杆线（
              {organ.healthScore >= 60 ? `+${organ.healthScore - 60}` : `${organ.healthScore - 60}`}）
            </span>
            {typeof benchmark?.cityAvgHealth === 'number' && Number.isFinite(benchmark.cityAvgHealth) && (
              <span className="drawer-hero__bench-item tabular-nums">
                同城均分 {benchmark.cityAvgHealth.toFixed(1)}（同城 {benchmark.citySampleSize ?? 0} 所）
              </span>
            )}
            {typeof benchmark?.scaleAvgHealth === 'number' && Number.isFinite(benchmark.scaleAvgHealth) && (
              <span className="drawer-hero__bench-item tabular-nums">
                {benchmark.scaleLabel || '同规模'}均分 {benchmark.scaleAvgHealth.toFixed(1)}
                （同规模 {benchmark.scaleSampleSize ?? 0} 所）
              </span>
            )}
            {organOnlineCount !== null && (
              <Tag
                color={organOnlineCount > 0 ? 'processing' : 'default'}
                className="drawer-hero__tag drawer-hero__online"
              >
                实时在线 {formatNumber(organOnlineCount)} 人
              </Tag>
            )}
          </div>
          <div className="drawer-stat-grid">
            {drawerStats.map((stat) => (
              <div className="drawer-stat" key={stat.label}>
                <div className="drawer-stat__label">{stat.label}</div>
                <div className="drawer-stat__value tabular-nums" style={{ color: stat.color }}>
                  {stat.value}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <Tabs
        className="drawer-tabs"
        activeKey={detailTab}
        onChange={(key) => setDetailTab(key as DrawerTabKey)}
        items={[
          ...MODULE_KEYS.map((key) => ({ key, label: MODULES[key].label })),
          { key: 'teachers', label: '教师活跃与行为明细' },
          { key: 'activity', label: '实测活跃与分时' },
          { key: 'parent', label: '家长参与' },
          { key: 'followUp', label: '跟进记录' },
        ]}
      />
      {error && <Alert type="error" showIcon message={error} style={{ marginBottom: 12 }} />}
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        {detailTab === 'followUp' ? (
          <OrganFollowUpTab
            key={organKey}
            organId={organ?.organId ?? 0}
            gardenId={organ?.gardenId}
            followUpLoading={followUpLoading}
            followUpError={followUpError}
            followUpList={followUpList}
            setFollowUpList={setFollowUpList}
            onFollowUpSubmitted={onFollowUpSubmitted}
          />
        ) : detailTab === 'parent' ? (
          <OrganParentTab
            parentLoading={parentLoading}
            parentEngagement={parentEngagement}
            parentTrend={parentTrend}
            error={error}
          />
        ) : detailTab === 'activity' ? (
          <OrganActivityTab
            organActLoading={organActLoading}
            organActSummary={organActSummary}
            organHourly={organHourly}
            endDate={endDate}
          />
        ) : detailTab === 'teachers' ? (
          <div>
            <div
              style={{
                fontSize: 13,
                fontWeight: 600,
                color: PALETTE.ink,
                marginBottom: 8,
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 8,
              }}
            >
              <span>
                全园教师多模块操作与时长明细{' '}
                <span style={{ fontSize: 12, fontWeight: 400, color: PALETTE.muted }}>
                  （共 {formatNumber(teacherTotal)} 名教师）
                </span>
              </span>
              <Space size={6} wrap>
                <Input.Search
                  allowClear
                  size="small"
                  placeholder="搜索教师姓名"
                  value={teacherSearchInput}
                  onChange={(e) => {
                    const val = e.target.value
                    setTeacherSearchInput(val)
                    if (!val) {
                      setTeacherSearchName('')
                      setTeacherPageNum(1)
                    }
                  }}
                  onSearch={(val) => {
                    setTeacherSearchName(val.trim())
                    setTeacherPageNum(1)
                  }}
                  style={{ width: '100%', maxWidth: 180 }}
                />
                <Button
                  size="small"
                  icon={<DownloadOutlined />}
                  loading={teacherExporting}
                  onClick={() => {
                    if (!getAuthToken()) {
                      message.warning('导出教师行为明细需登录平台账号')
                      return
                    }
                    setTeacherExporting(true)
                    void exportTeacherDailyStats({
                      organId,
                      gardenId,
                      startDate,
                      endDate,
                      timeUnit,
                      teacherName: teacherSearchName || undefined,
                    })
                      .then((blob) =>
                        downloadBlob(
                          blob,
                          exportFilename(
                            `${organ?.gardenName || organ?.organName || '园所'}-教师行为明细`,
                            'xlsx',
                          ),
                        ),
                      )
                      .then(() => message.success('教师行为明细导出已开始下载'))
                      .catch((err: unknown) => message.error(messageOf(err) || '导出教师明细失败'))
                      .finally(() => setTeacherExporting(false))
                  }}
                >
                  导出 Excel
                </Button>
              </Space>
            </div>
            {teacherLoading && teacherRows.length === 0 ? (
              <SkeletonRows rows={4} live />
            ) : (
              <Table
                size="small"
                rowKey={(row, idx) => `${row.teacherId ?? 't'}-${idx}`}
                loading={teacherLoading}
                pagination={{
                  current: teacherPageNum,
                  pageSize: 10,
                  total: teacherTotal,
                  showSizeChanger: false,
                  onChange: (page) => setTeacherPageNum(page),
                }}
                scroll={{ x: 1220 }}
                dataSource={teacherRows}
                columns={teacherColumns}
                locale={{
                  emptyText: (
                    <EmptyBlock
                      title={error ? '教师明细加载失败' : '暂无教师活跃明细'}
                      description={
                        error
                          ? '无法获取该周期的教师数据，请切换页签或稍后重试'
                          : '选定周期内该园所暂无教师产生操作流水'
                      }
                      compact
                    />
                  ),
                }}
              />
            )}
          </div>
        ) : (
          <>
            {detailTab === 'jnc' && (
              <div className="drawer-jnc-filter">
                <span className="drawer-jnc-filter__label">版本</span>
                <Select<0 | 1 | 2>
                  size="small"
                  value={jncArchiveVersion}
                  onChange={setJncArchiveVersion}
                  style={{ width: 120 }}
                  aria-label="成长档案版本筛选"
                  options={[
                    { label: '全部版本', value: 0 },
                    { label: '自定义模式', value: 1 },
                    { label: '智能模式', value: 2 },
                  ]}
                />
                <Tooltip title="仅统计存在孩子正文页超过 6 页的档案，排除只有初始 6 页、未继续使用的档案">
                  <Tag color="processing" style={{ marginInlineEnd: 0 }}>
                    深度使用（&gt;6 页）
                  </Tag>
                </Tooltip>
              </div>
            )}
            {detailTab !== 'zhjx' && detailRows.length > 1 && (
              <div style={{ padding: 10, borderRadius: 10, border: `1px solid ${PALETTE.line}` }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: PALETTE.ink, marginBottom: 6 }}>
                  班级维度产出 Top 6 横评
                </div>
                {(() => {
                  const ranked = detailRows
                    .map((row) => {
                      const val =
                        detailTab === 'tysg'
                          ? asNumber(row.recordCount)
                          : detailTab === 'jnc'
                            ? asNumber(row.totalPages ?? row.pageCount)
                            : asNumber(row.detailCount ?? row.recordCount)
                      return { name: displayName(row), val }
                    })
                    .sort((a, b) => b.val - a.val)
                    .slice(0, 6)
                  const maxVal = Math.max(1, ...ranked.map((r) => r.val))
                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                      {ranked.map((item, idx) => (
                        <div
                          key={`${item.name}-${idx}`}
                          style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}
                        >
                          <span className="drawer-rank-name" title={item.name}>
                            {item.name}
                          </span>
                          <div
                            style={{
                              flex: 1,
                              height: 7,
                              borderRadius: 99,
                              background: PALETTE.lineSoft,
                              overflow: 'hidden',
                            }}
                          >
                            <div
                              style={{
                                width: `${(item.val / maxVal) * 100}%`,
                                height: '100%',
                                background: MODULES[detailTab].color,
                              }}
                            />
                          </div>
                          <strong
                            className="tabular-nums"
                            style={{ width: 48, textAlign: 'right', color: PALETTE.ink }}
                          >
                            {formatNumber(item.val)}
                          </strong>
                        </div>
                      ))}
                    </div>
                  )
                })()}
              </div>
            )}
            {loading && detailRows.length === 0 ? (
              <SkeletonRows rows={4} live />
            ) : (
              <Table
                size="small"
                rowKey="_rowKey"
                loading={loading}
                pagination={{ pageSize: 10, showSizeChanger: false }}
                scroll={{ x: 680 }}
                dataSource={detailRows}
                columns={detailColumns}
                locale={{
                  emptyText: (
                    <EmptyBlock
                      title={error ? '明细加载失败' : '暂无明细数据'}
                      description={
                        error ? '无法获取当前模块数据，请稍后重试' : '当前模块在该周期内没有可展示的记录'
                      }
                      compact
                    />
                  ),
                }}
              />
            )}

            {detailTab === 'zhjx' && (
              <div>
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
                  <div style={{ fontSize: 13, fontWeight: 600, color: PALETTE.ink }}>
                    {zhjxSubMode === 'rank' ? '热门课程活动排行' : '智慧教学教师/时段/流水明细'}{' '}
                    <span style={{ fontSize: 12, fontWeight: 400, color: PALETTE.muted }}>
                      {zhjxSubMode === 'rank' ? '（按点击量排序）' : '（当前园所范围）'}
                    </span>
                  </div>
                  <Segmented
                    size="small"
                    value={zhjxSubMode}
                    onChange={(val) => setZhjxSubMode(val as 'rank' | 'detail')}
                    options={[
                      { label: '课程活动排行', value: 'rank' },
                      { label: '教师/时段/流水', value: 'detail' },
                    ]}
                  />
                </div>
                {zhjxSubMode === 'rank' ? (
                  <Table
                    size="small"
                    rowKey="_rowKey"
                    loading={loading}
                    pagination={{ pageSize: 10, showSizeChanger: false }}
                    scroll={{ x: 680 }}
                    dataSource={activityRows}
                    columns={activityColumns}
                    locale={{
                      emptyText: (
                        <EmptyBlock
                          title={error ? '活动排行加载失败' : '暂无课程活动访问记录'}
                          description="切换筛选周期或查看其它模块"
                          compact
                        />
                      ),
                    }}
                  />
                ) : (
                  <ZhjxUsageTabs
                    active={detailTab === 'zhjx' && zhjxSubMode === 'detail'}
                    defaultTab="teachers"
                    queryParams={{
                      organId: organ?.organId,
                      gardenId: organ?.gardenId,
                      startDate,
                      endDate,
                    }}
                    onSelectTeacher={(t) =>
                      handleOpenTimeline({
                        teacherId: t.teacherId,
                        teacherName: t.teacherName,
                        gardenName: t.gardenName,
                      })
                    }
                  />
                )}
              </div>
            )}
          </>
        )}
      </Space>

      <TeacherTimelineDrawer
        teacher={selectedTeacher}
        items={timelineItems}
        range={timelineRange}
        loading={timelineLoading}
        error={timelineError}
        hasGlobalDate={Boolean(startDate || endDate)}
        onClose={() => {
          timelineAbortRef.current?.abort()
          timelineAbortRef.current = null
          timelineTokenRef.current++
          setSelectedTeacher(null)
        }}
        onQuickRange={(days) => {
          if (selectedTeacher) handleOpenTimeline(selectedTeacher, days)
        }}
      />

      <OrganBriefModal
        organ={organ}
        timeUnit={timeUnit}
        startDate={startDate}
        endDate={endDate}
        open={briefOpen}
        onClose={() => setBriefOpen(false)}
      />
    </Drawer>
  )
}
