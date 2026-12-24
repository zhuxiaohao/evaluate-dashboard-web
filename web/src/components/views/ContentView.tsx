import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Button } from 'antd'
import {
  fetchCockpitInsights,
  fetchJncStyleUsage,
  fetchModuleSemesterCoverage,
  fetchZhjxActivities,
  fetchZhjxCourses,
} from '../../api/statistics'
import type {
  CockpitInsightsVO,
  JncStyleUsageSummaryVO,
  ModuleSemesterCoverageVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  ZhjxActivityVO,
  ZhjxCourseVO,
} from '../../types/statistics'
import { messageOf } from '../../utils/format'
import CapabilityCityPulseRow from '../dashboard/CapabilityCityPulseRow'
import ContentInsightSection from '../dashboard/ContentInsightSection'
import { normalizeZhjxActivities, normalizeZhjxCourses } from './zhjxNormalizers'
import '../../styles/cockpit.css'

const ACTIVITY_FETCH_LIMIT = 200
const JNC_DEEP_PAGE_GT = 6

/** 模块与内容页入参 */
interface ContentViewProps {
  active?: boolean
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  loading: boolean
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
  onSelectCity?: (city: string) => void
}

/** 模块与内容视图：成长档案风格、学期覆盖、四模块能力雷达与热门课程活动 */
export default function ContentView({
  active = true,
  matrix,
  matrixTotal,
  loading,
  queryParams,
  refreshKey = 0,
  onRefresh,
  onSelectOrgan,
  onSelectCity,
}: ContentViewProps) {
  const [insights, setInsights] = useState<CockpitInsightsVO | null>(null)
  const [insightsLoading, setInsightsLoading] = useState(false)
  const [insightsError, setInsightsError] = useState<string | null>(null)
  const [activities, setActivities] = useState<ZhjxActivityVO[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(false)
  const [courses, setCourses] = useState<ZhjxCourseVO[]>([])
  const [coursesLoading, setCoursesLoading] = useState(false)
  const [coursesError, setCoursesError] = useState<string | null>(null)
  const [styleUsage, setStyleUsage] = useState<JncStyleUsageSummaryVO | null>(null)
  const [styleUsageLoading, setStyleUsageLoading] = useState(false)
  const [styleUsageError, setStyleUsageError] = useState<string | null>(null)
  const [archiveVersion, setArchiveVersion] = useState<0 | 1 | 2>(0)
  const [tysgCoverage, setTysgCoverage] = useState<ModuleSemesterCoverageVO | null>(null)
  const [tysgCoverageLoading, setTysgCoverageLoading] = useState(false)
  const [tysgCoverageError, setTysgCoverageError] = useState<string | null>(null)
  const [gcjlCoverage, setGcjlCoverage] = useState<ModuleSemesterCoverageVO | null>(null)
  const [gcjlCoverageLoading, setGcjlCoverageLoading] = useState(false)
  const [gcjlCoverageError, setGcjlCoverageError] = useState<string | null>(null)
  const [selectedProvince, setSelectedProvince] = useState<string | null>(null)
  const lastInsightsKeyRef = useRef('')
  const lastCoursesKeyRef = useRef('')
  const lastActivitiesKeyRef = useRef('')
  const lastStyleKeyRef = useRef('')
  const lastTysgKeyRef = useRef('')
  const lastGcjlKeyRef = useRef('')

  const semesterQueryParams = useMemo<OrganModuleStatsQuery>(
    () => ({
      organId: queryParams.organId,
      gardenId: queryParams.gardenId,
      salesperson: queryParams.salesperson,
      cityName: queryParams.cityName,
      organName: queryParams.organName,
      gardenName: queryParams.gardenName,
    }),
    [
      queryParams.organId,
      queryParams.gardenId,
      queryParams.salesperson,
      queryParams.cityName,
      queryParams.organName,
      queryParams.gardenName,
    ],
  )

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}`
    if (lastInsightsKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setInsightsLoading(true)
    fetchCockpitInsights(queryParams, { signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        lastInsightsKeyRef.current = key
        setInsights(res ?? null)
        setInsightsError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setInsights(null)
        setInsightsError(`全量聚合统计：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setInsightsLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setInsightsLoading(false)
    }
  }, [active, queryParams, refreshKey])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}`
    if (lastCoursesKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setCoursesLoading(true)
    fetchZhjxCourses(queryParams, { signal: controller.signal })
      .then((rows) => {
        if (cancelled) return
        lastCoursesKeyRef.current = key
        setCourses(Array.isArray(rows) ? normalizeZhjxCourses(rows) : [])
        setCoursesError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setCourses([])
        setCoursesError(`热门课程：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setCoursesLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setCoursesLoading(false)
    }
  }, [active, queryParams, refreshKey])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}`
    if (lastActivitiesKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setActivitiesLoading(true)
    fetchZhjxActivities(
      { ...queryParams, pageNum: 1, pageSize: ACTIVITY_FETCH_LIMIT },
      { signal: controller.signal },
    )
      .then((rows) => {
        if (cancelled) return
        lastActivitiesKeyRef.current = key
        setActivities(Array.isArray(rows) ? normalizeZhjxActivities(rows) : [])
      })
      .catch(() => {
        if (!cancelled) setActivities([])
      })
      .finally(() => {
        if (!cancelled) setActivitiesLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setActivitiesLoading(false)
    }
  }, [active, queryParams, refreshKey])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(semesterQueryParams)}|${refreshKey}|v${archiveVersion}`
    if (lastStyleKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setStyleUsageLoading(true)
    fetchJncStyleUsage(
      {
        ...semesterQueryParams,
        studentPageCountGt: JNC_DEEP_PAGE_GT,
        ...(archiveVersion ? { archiveVersion } : {}),
      },
      { signal: controller.signal },
    )
      .then((data) => {
        if (cancelled) return
        lastStyleKeyRef.current = key
        setStyleUsage(data ?? null)
        setStyleUsageError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setStyleUsage(null)
        setStyleUsageError(`成长档案风格使用率：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setStyleUsageLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setStyleUsageLoading(false)
    }
  }, [active, semesterQueryParams, refreshKey, archiveVersion])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(semesterQueryParams)}|${refreshKey}`
    if (lastTysgKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setTysgCoverageLoading(true)
    fetchModuleSemesterCoverage('TYSG', semesterQueryParams, { signal: controller.signal })
      .then((data) => {
        if (cancelled) return
        lastTysgKeyRef.current = key
        setTysgCoverage(data ?? null)
        setTysgCoverageError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setTysgCoverage(null)
        setTysgCoverageError(`童影拾光学期覆盖：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setTysgCoverageLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setTysgCoverageLoading(false)
    }
  }, [active, semesterQueryParams, refreshKey])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(semesterQueryParams)}|${refreshKey}`
    if (lastGcjlKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setGcjlCoverageLoading(true)
    fetchModuleSemesterCoverage('GCJL', semesterQueryParams, { signal: controller.signal })
      .then((data) => {
        if (cancelled) return
        lastGcjlKeyRef.current = key
        setGcjlCoverage(data ?? null)
        setGcjlCoverageError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setGcjlCoverage(null)
        setGcjlCoverageError(`观察记录学期覆盖：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setGcjlCoverageLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setGcjlCoverageLoading(false)
    }
  }, [active, semesterQueryParams, refreshKey])

  const effectiveTotal = Math.max(matrixTotal, insights?.sampleCount ?? 0, matrix.length)
  const mergedError =
    [insightsError, coursesError, styleUsageError, tysgCoverageError, gcjlCoverageError]
      .filter(Boolean)
      .join('；') || null

  return (
    <div className="cockpit-shell">
      {mergedError && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="部分内容统计加载异常"
          description={mergedError}
          action={
            onRefresh ? (
              <Button size="small" onClick={onRefresh}>
                重试
              </Button>
            ) : undefined
          }
        />
      )}
      <ContentInsightSection
        styleUsage={styleUsage}
        styleUsageLoading={styleUsageLoading}
        styleUsageError={styleUsageError}
        archiveVersion={archiveVersion}
        onArchiveVersionChange={setArchiveVersion}
        tysgCoverage={tysgCoverage}
        tysgCoverageLoading={tysgCoverageLoading}
        tysgCoverageError={tysgCoverageError}
        gcjlCoverage={gcjlCoverage}
        gcjlCoverageLoading={gcjlCoverageLoading}
        gcjlCoverageError={gcjlCoverageError}
        scope={semesterQueryParams}
        studentPageCountGt={JNC_DEEP_PAGE_GT}
      />
      <CapabilityCityPulseRow
        matrix={matrix}
        matrixTotal={effectiveTotal}
        insights={insights}
        activities={activities}
        courses={courses}
        loading={loading || insightsLoading}
        coursesLoading={coursesLoading}
        activitiesLoading={activitiesLoading}
        selectedProvince={selectedProvince}
        onSelectedProvinceChange={setSelectedProvince}
        onSelectCity={onSelectCity}
        queryParams={queryParams}
        onSelectOrgan={onSelectOrgan}
        showRegion={false}
        showZhjxHot={false}
      />
    </div>
  )
}
