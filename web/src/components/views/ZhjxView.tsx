import { useEffect, useMemo, useRef, useState } from 'react'
import { Alert, Button } from 'antd'
import { ArrowLeftOutlined } from '@ant-design/icons'
import { fetchCockpitInsights, fetchZhjxActivities, fetchZhjxCourses } from '../../api/statistics'
import type {
  CockpitInsightsVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  ZhjxActivityVO,
  ZhjxCourseVO,
} from '../../types/statistics'
import { isAbortLikeError, messageOf } from '../../utils/format'
import CapabilityCityPulseRow from '../dashboard/CapabilityCityPulseRow'
import ZhjxInsightPanel from '../dashboard/ZhjxInsightPanel'
import { normalizeZhjxActivities, normalizeZhjxCourses } from './zhjxNormalizers'
import '../../styles/cockpit.css'

const ACTIVITY_FETCH_LIMIT = 200

/** 智慧教学分析独立页入参 */
interface ZhjxViewProps {
  active?: boolean
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  loading: boolean
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
  onSelectCity?: (city: string) => void
  onNavigateView?: (mode: 'content' | 'crossModule') => void
}

/** 智慧教学深度分析独立视图：承接课程/主题/活动下钻、热榜与六维能力雷达 */
export default function ZhjxView({
  active = true,
  matrix,
  matrixTotal,
  loading,
  queryParams,
  refreshKey = 0,
  onSelectOrgan,
  onSelectCity,
  onNavigateView,
}: ZhjxViewProps) {
  const [insights, setInsights] = useState<CockpitInsightsVO | null>(null)
  const [insightsLoading, setInsightsLoading] = useState(false)
  const [insightsError, setInsightsError] = useState<string | null>(null)
  const [activities, setActivities] = useState<ZhjxActivityVO[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(false)
  const [courses, setCourses] = useState<ZhjxCourseVO[]>([])
  const [coursesLoading, setCoursesLoading] = useState(false)
  const [coursesError, setCoursesError] = useState<string | null>(null)
  const [selectedProvince, setSelectedProvince] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const lastInsightsKeyRef = useRef('')
  const lastCoursesKeyRef = useRef('')
  const lastActivitiesKeyRef = useRef('')

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}|${reloadKey}`
    if (lastInsightsKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setInsightsLoading(true)
    fetchCockpitInsights({ ...queryParams, includeScatter: false }, { signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        lastInsightsKeyRef.current = key
        setInsights(res ?? null)
        setInsightsError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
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
  }, [active, queryParams, refreshKey, reloadKey])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}|${reloadKey}`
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
  }, [active, queryParams, refreshKey, reloadKey])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}|${reloadKey}`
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
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted || isAbortLikeError(err)) return
        setCoursesError((prev) => prev || `教研活动加载失败：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setActivitiesLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setActivitiesLoading(false)
    }
  }, [active, queryParams, refreshKey, reloadKey])

  const effectiveTotal = useMemo(
    () => Math.max(matrixTotal, insights?.sampleCount ?? 0, matrix.length),
    [matrixTotal, insights?.sampleCount, matrix.length],
  )
  const mergedError = [insightsError, coursesError].filter(Boolean).join('；') || null

  return (
    <div className="cockpit-shell">
      <div className="view-intro-bar">
        <div className="view-intro-bar__text">
          <span className="view-intro-bar__desc">
            跟随顶部时间区间分析智慧教学课程、活动下钻明细、热门排行与园所六维能力均衡度
          </span>
        </div>
        {onNavigateView && (
          <div className="view-intro-bar__actions">
            <Button size="small" icon={<ArrowLeftOutlined />} onClick={() => onNavigateView('content')}>
              四模块全景
            </Button>
            <Button size="small" onClick={() => onNavigateView('crossModule')}>
              四模块交叉渗透
            </Button>
          </div>
        )}
      </div>

      {mergedError && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="部分智慧教学数据加载异常"
          description={mergedError}
          action={
            <Button
              size="small"
              onClick={() => {
                if (insightsError) lastInsightsKeyRef.current = ''
                if (coursesError) {
                  lastCoursesKeyRef.current = ''
                  lastActivitiesKeyRef.current = ''
                }
                setReloadKey((k) => k + 1)
              }}
            >
              重试
            </Button>
          }
        />
      )}

      <ZhjxInsightPanel queryParams={queryParams} onSelectOrgan={onSelectOrgan} />

      <div className="analytics-split-grid analytics-split-grid--even">
        <CapabilityCityPulseRow
          matrix={[]}
          matrixTotal={0}
          activities={activities}
          courses={courses}
          loading={false}
          coursesLoading={coursesLoading}
          activitiesLoading={activitiesLoading}
          queryParams={queryParams}
          onSelectOrgan={onSelectOrgan}
          showRadar={false}
          showRegion={false}
          showZhjxHot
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
    </div>
  )
}
