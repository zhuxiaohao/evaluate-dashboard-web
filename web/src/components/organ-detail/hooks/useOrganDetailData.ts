import { useEffect, useRef, useState } from 'react'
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
} from '../../../api/statistics'
import { trackFeatureView } from '../../../hooks/useActivityTracker'
import type {
  HourlyActivityVO,
  OrganBenchmarkVO,
  OrganFollowUpVO,
  OrganMatrixRowVO,
  ParentEngagementTrendVO,
  ParentEngagementVO,
  TeacherDailyStatVO,
  TeacherTimelineItemVO,
  TimeUnit,
  UserActivitySummaryVO,
} from '../../../types/statistics'
import { asNumber, isAbortLikeError, messageOf, type DetailRow } from '../../../utils/format'
import type { DrawerTabKey } from '../types'
import { setBoundedCache, useOrganDetailCache } from './useOrganDetailCache'

interface UseOrganDetailDataParams {
  organ: OrganMatrixRowVO | null
  timeUnit: TimeUnit
  startDate?: string
  endDate?: string
  refreshKey: number
}

/** 收口园所详情抽屉全部异步数据拉取、缓存与竞态取消 */
export function useOrganDetailData({
  organ,
  timeUnit,
  startDate,
  endDate,
  refreshKey,
}: UseOrganDetailDataParams) {
  const [detailTab, setDetailTab] = useState<DrawerTabKey>('zhjx')
  const [zhjxSubMode, setZhjxSubMode] = useState<'rank' | 'detail'>('rank')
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
  const [parentEngagement, setParentEngagement] = useState<ParentEngagementVO | null>(null)
  const [parentTrend, setParentTrend] = useState<ParentEngagementTrendVO[]>([])
  const [parentLoading, setParentLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [headerError, setHeaderError] = useState<string | null>(null)
  const [tabError, setTabError] = useState<string | null>(null)
  const [headerRetryKey, setHeaderRetryKey] = useState(0)
  const [tabRetryKey, setTabRetryKey] = useState(0)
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

  const { cacheRef, parentCacheRef } = useOrganDetailCache(refreshKey)
  const timelineTokenRef = useRef(0)
  const timelineAbortRef = useRef<AbortController | null>(null)

  const organId = organ?.organId
  const gardenId = organ?.gardenId
  const organKey = organ ? `${organ.organId}|${organ.gardenId ?? 0}` : ''
  const [prevOrganKey, setPrevOrganKey] = useState(organKey)
  const teacherResetKey = `${organKey}|${timeUnit}|${startDate ?? ''}|${endDate ?? ''}|${refreshKey}`
  const [prevTeacherResetKey, setPrevTeacherResetKey] = useState(teacherResetKey)

  useEffect(() => {
    if (organ) {
      trackFeatureView(
        `drawer:organ:${organ.gardenId ?? organ.organId}`,
        `园所详情 · ${organ.gardenName || organ.organName || '机构'}`,
        '园所诊断',
      )
    }
  }, [organ])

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
    setHeaderError(null)
    setTabError(null)
  }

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
    if (!organ?.organId) {
      setBenchmark(null)
      setOrganOnlineCount(null)
      setSiblingGardens([])
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setHeaderError(null)
    void fetchOrganBenchmark(
      { organId: organ.organId, gardenId: organ.gardenId, startDate, endDate },
      { signal: controller.signal },
    )
      .then((res) => {
        if (!cancelled) setBenchmark(res ?? null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted || isAbortLikeError(err)) return
        setBenchmark(null)
        setHeaderError(`对标基准加载失败：${messageOf(err)}`)
      })

    if (organ.gardenId) {
      void fetchOnlineUserCount(organ.gardenId, { signal: controller.signal })
        .then((count) => {
          if (!cancelled) setOrganOnlineCount(asNumber(count))
        })
        .catch((err: unknown) => {
          if (cancelled || controller.signal.aborted || isAbortLikeError(err)) return
          setOrganOnlineCount(null)
        })
    } else {
      setOrganOnlineCount(null)
    }

    if ((organ.branchGardenQuantity ?? 1) > 1) {
      void fetchOrganMatrix(
        { organId: organ.organId, pageNum: 1, pageSize: 20, startDate, endDate },
        { signal: controller.signal },
      )
        .then((res) => {
          if (!cancelled) setSiblingGardens(Array.isArray(res?.rows) ? res.rows : [])
        })
        .catch((err: unknown) => {
          if (cancelled || controller.signal.aborted || isAbortLikeError(err)) return
          setSiblingGardens([])
          setHeaderError((prev) => prev || `分园列表加载失败：${messageOf(err)}`)
        })
    } else {
      setSiblingGardens([])
    }

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [
    organ?.organId,
    organ?.gardenId,
    organ?.branchGardenQuantity,
    startDate,
    endDate,
    refreshKey,
    headerRetryKey,
  ])

  useEffect(() => {
    return () => {
      timelineAbortRef.current?.abort()
    }
  }, [organKey])

  useEffect(() => {
    if (!organId) return
    const controller = new AbortController()
    let cancelled = false
    setTabError(null)

    if (detailTab === 'followUp') {
      setLoading(false)
      setParentLoading(false)
      setTeacherLoading(false)
      setFollowUpError(null)
      setFollowUpLoading(true)
      void fetchOrganFollowUps(organId, gardenId, { signal: controller.signal })
        .then((rows) => {
          if (!cancelled) setFollowUpList(Array.isArray(rows) ? rows : [])
        })
        .catch((err) => {
          if (!cancelled && !controller.signal.aborted) {
            const msg = `加载跟进记录失败：${messageOf(err)}`
            setFollowUpList([])
            setFollowUpError(msg)
            setTabError(msg)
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
    }

    if (detailTab === 'activity') {
      setLoading(false)
      setParentLoading(false)
      setTeacherLoading(false)
      setFollowUpLoading(false)
      setOrganActLoading(true)
      const scope = { organId, ...(gardenId ? { gardenId } : {}), statDate: endDate || undefined }
      void Promise.allSettled([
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
          if (failures.length) setTabError(failures.join('；'))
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
      setLoading(false)
      setParentLoading(false)
      setFollowUpLoading(false)
      setOrganActLoading(false)
      setTeacherLoading(true)
      void fetchTeacherDailyStats(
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
            setTabError(messageOf(err))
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
        return
      }
      setParentLoading(true)
      setParentEngagement(null)
      setParentTrend([])
      const query = { organId, ...(gardenId ? { gardenId } : {}), timeUnit, startDate, endDate }
      void Promise.allSettled([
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
          if (failures.length) setTabError(failures.join('；'))
          else setBoundedCache(parentCacheRef.current, parentKey, { engagement: eng, trend: tr })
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

    setParentLoading(false)
    setTeacherLoading(false)
    setFollowUpLoading(false)
    const cacheKey = `${organId}|${gardenId ?? 0}|${detailTab}|${timeUnit}|${startDate ?? ''}|${endDate ?? ''}|${detailTab === 'jnc' ? `v${jncArchiveVersion}` : ''}`
    const cached = cacheRef.current.get(cacheKey)
    if (cached) {
      setLoading(false)
      setDetailRows(cached.rows)
      setActivityRows(cached.acts)
      return
    }
    setDetailRows([])
    setActivityRows([])
    setLoading(true)
    const query = {
      organId,
      ...(gardenId ? { gardenId } : {}),
      timeUnit,
      startDate,
      endDate,
      ...(detailTab === 'jnc'
        ? { studentPageCountGt: 6, ...(jncArchiveVersion ? { archiveVersion: jncArchiveVersion } : {}) }
        : {}),
    }
    const mapRow = (item: Record<string, unknown>, idx: number, prefix: string) => ({
      ...item,
      _rowKey: `${prefix}-${String(item.statPeriod ?? '')}-${String(item.courseName ?? item.className ?? item.activityName ?? item.classId ?? item.activityId ?? '')}-${idx}`,
    })
    const task =
      detailTab === 'zhjx'
        ? Promise.allSettled([
            fetchModuleDetail('zhjx', query, { signal: controller.signal }),
            fetchZhjxActivities(query, { signal: controller.signal }),
          ]).then(([rows, acts]) => {
            if (cancelled) return
            const r = (rows.status === 'fulfilled' && Array.isArray(rows.value) ? rows.value : []).map(
              (it, i) => mapRow(it, i, 'det'),
            )
            const a = (acts.status === 'fulfilled' && Array.isArray(acts.value) ? acts.value : []).map(
              (it, i) => mapRow(it, i, 'act'),
            )
            setDetailRows(r)
            setActivityRows(a)
            const failures: string[] = []
            if (rows.status === 'rejected') failures.push(`模块明细：${messageOf(rows.reason)}`)
            if (acts.status === 'rejected') failures.push(`课程活动排行：${messageOf(acts.reason)}`)
            if (failures.length) setTabError(failures.join('；'))
            else setBoundedCache(cacheRef.current, cacheKey, { rows: r, acts: a })
          })
        : fetchModuleDetail(detailTab, query, { signal: controller.signal }).then((rows) => {
            if (!cancelled) {
              const r = (Array.isArray(rows) ? rows : []).map((it, i) => mapRow(it, i, 'det'))
              setBoundedCache(cacheRef.current, cacheKey, { rows: r, acts: [] })
              setDetailRows(r)
            }
          })

    void task
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setDetailRows([])
        setActivityRows([])
        setTabError(messageOf(err))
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
    tabRetryKey,
    cacheRef,
    parentCacheRef,
  ])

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
    const now = new Date()
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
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
    void fetchTeacherTimeline(teacher.teacherId, resolvedStart, resolvedEnd, { signal: controller.signal })
      .then((items) => {
        if (token === timelineTokenRef.current) setTimelineItems(items || [])
      })
      .catch((err: unknown) => {
        if (token !== timelineTokenRef.current || controller.signal.aborted) return
        setTimelineItems([])
        setTimelineError(messageOf(err))
      })
      .finally(() => {
        if (token === timelineTokenRef.current) setTimelineLoading(false)
      })
  }

  const resetOnClose = () => {
    timelineAbortRef.current?.abort()
    timelineAbortRef.current = null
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
    setHeaderError(null)
    setTabError(null)
  }

  const retryHeader = () => setHeaderRetryKey((k) => k + 1)
  const retryTab = () => setTabRetryKey((k) => k + 1)

  const closeTimeline = () => {
    timelineAbortRef.current?.abort()
    timelineAbortRef.current = null
    timelineTokenRef.current += 1
    setSelectedTeacher(null)
  }

  return {
    organKey,
    detailTab,
    setDetailTab,
    zhjxSubMode,
    setZhjxSubMode,
    jncArchiveVersion,
    setJncArchiveVersion,
    detailRows,
    activityRows,
    teacherRows,
    teacherTotal,
    teacherPageNum,
    setTeacherPageNum,
    teacherLoading,
    selectedTeacher,
    timelineItems,
    timelineRange,
    timelineLoading,
    timelineError,
    parentEngagement,
    parentTrend,
    parentLoading,
    loading,
    headerError,
    tabError,
    retryHeader,
    retryTab,
    followUpList,
    setFollowUpList,
    followUpLoading,
    followUpError,
    teacherSearchInput,
    setTeacherSearchInput,
    teacherSearchName,
    setTeacherSearchName,
    organOnlineCount,
    organActLoading,
    organActSummary,
    organHourly,
    siblingGardens,
    benchmark,
    handleOpenTimeline,
    closeTimeline,
    resetOnClose,
  }
}
