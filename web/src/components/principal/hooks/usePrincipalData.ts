import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
} from '../../../api/statistics'
import type {
  ClassSummaryVO,
  HourlyActivityVO,
  OrganMatrixRowVO,
  OrganModuleTrendVO,
  ParentEngagementTrendVO,
  ParentEngagementVO,
  PrincipalGardenCompareVO,
  PrincipalModuleBoardVO,
  PrincipalScopeVO,
  TeacherDailyStatVO,
  TeacherTimelineItemVO,
  TimeUnit,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
  UserActivityTrendVO,
} from '../../../types/statistics'
import { messageOf } from '../../../utils/format'
import { getPresetRange, type PrincipalPreset } from '../utils/principalMetrics'

/** 统一管理园长工作台作用域、多接口并行拉取与教师行为流水状态 */
export function usePrincipalData() {
  const [scope, setScope] = useState<PrincipalScopeVO | null>(null)
  const [scopeLoading, setScopeLoading] = useState(true)
  const [scopeError, setScopeError] = useState<string | null>(null)
  const [selectedGardenId, setSelectedGardenId] = useState<number | undefined>(undefined)

  const [preset, setPreset] = useState<PrincipalPreset>('30d')
  const [dateRange, setDateRange] = useState<[string, string]>(() => getPresetRange('30d'))
  const [timeUnit, setTimeUnit] = useState<TimeUnit>('DAY')
  const [refreshKey, setRefreshKey] = useState(0)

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
  const [teacherReloadKey, setTeacherReloadKey] = useState(0)

  useEffect(() => () => timelineAbortRef.current?.abort(), [])

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false
    setScopeLoading(true)
    setScopeError(null)
    void fetchPrincipalScope({ signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        setScope(res)
        setSelectedGardenId((prev) => {
          if (prev != null && res.gardens.some((g) => g.gardenId === prev)) {
            return prev
          }
          return res.defaultGardenId ?? res.gardens[0]?.gardenId
        })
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
        if (rowR.status === 'fulfilled') setOrganRow(rowR.value)
        if (trendR.status === 'fulfilled') setTrend(trendR.value)
        if (actTrendR.status === 'fulfilled') setActivityTrend(actTrendR.value)
        if (sumR.status === 'fulfilled') setActivitySummary(sumR.value)
        if (retR.status === 'fulfilled') setRetention(retR.value)
        if (hourR.status === 'fulfilled') setHourly(hourR.value)
        if (onlineR.status === 'fulfilled') setOnlineCount(onlineR.value)
        if (peR.status === 'fulfilled') setParentEngagement(peR.value)
        if (ptR.status === 'fulfilled') setParentTrend(ptR.value)
        if (clsR.status === 'fulfilled') setClassRows(clsR.value)
        if (boardR.status === 'fulfilled') setModuleBoard(boardR.value)
        if (cmpR.status === 'fulfilled' && Array.isArray(cmpR.value)) setGardenCompareRows(cmpR.value)
        const failed = results.filter(
          (r): r is PromiseRejectedResult =>
            r.status === 'rejected' &&
            !controller.signal.aborted &&
            (r.reason as { name?: string } | null)?.name !== 'AbortError',
        )
        if (failed.length > 0) {
          const firstMsg = messageOf(failed[0].reason)
          setLoadError(
            failed.length > 1
              ? `有 ${failed.length} 项本园数据加载失败（${firstMsg || '请稍后重试'}），其余模块已保留展示`
              : firstMsg || '部分本园数据加载失败',
          )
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
      })
      .catch((err: unknown) => {
        if (!cancelled && !controller.signal.aborted) {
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
    teacherReloadKey,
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
          if (!controller.signal.aborted) setTimelineItems(Array.isArray(items) ? items : [])
        })
        .catch((err) => {
          if (!controller.signal.aborted) {
            setTimelineItems([])
            setTimelineError(messageOf(err) || '加载操作流水失败')
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) setTimelineLoading(false)
        })
    },
    [dateRange],
  )

  const closeTimeline = useCallback(() => {
    timelineAbortRef.current?.abort()
    setTimelineTeacher(null)
    setTimelineItems([])
    setTimelineError(null)
  }, [])

  const switchGarden = useCallback((gardenId: number) => {
    setSelectedGardenId(gardenId)
    setTeacherSearchInput('')
    setTeacherSearch('')
    setTeacherPage(1)
  }, [])

  return {
    scope,
    scopeLoading,
    scopeError,
    selectedGardenId,
    activeGardenName,
    preset,
    setPreset,
    dateRange,
    setDateRange,
    timeUnit,
    setTimeUnit,
    refreshKey,
    refresh: () => setRefreshKey((k) => k + 1),
    retryTeachers: () => setTeacherReloadKey((k) => k + 1),
    queryParams,
    loading,
    loadError,
    organRow,
    trend,
    activityTrend,
    activitySummary,
    retention,
    hourly,
    onlineCount,
    parentEngagement,
    parentTrend,
    classRows,
    gardenCompareRows,
    moduleBoard,
    teacherSearchInput,
    setTeacherSearchInput,
    teacherSearch,
    setTeacherSearch,
    teacherPage,
    setTeacherPage,
    teacherRows,
    teacherTotal,
    teacherLoading,
    teacherError,
    timelineTeacher,
    timelineItems,
    timelineLoading,
    timelineError,
    timelineRange,
    openTimeline,
    closeTimeline,
    switchGarden,
  }
}
