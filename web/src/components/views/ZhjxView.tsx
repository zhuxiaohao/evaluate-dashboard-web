import { useEffect, useRef, useState } from 'react'
import { Col, Row } from 'antd'
import { fetchZhjxActivities, fetchZhjxCourses } from '../../api/statistics'
import type {
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  ZhjxActivityVO,
  ZhjxCourseVO,
} from '../../types/statistics'
import CapabilityCityPulseRow from '../dashboard/CapabilityCityPulseRow'
import ZhjxInsightPanel from '../dashboard/ZhjxInsightPanel'
import { normalizeZhjxActivities, normalizeZhjxCourses } from './zhjxNormalizers'
import '../../styles/cockpit.css'

const ACTIVITY_FETCH_LIMIT = 200

/** 智慧教学页入参 */
interface ZhjxViewProps {
  queryParams: OrganModuleStatsQuery
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
}

/** 智慧教学独立视图：课程、园所、教师使用明细、热力图、热门榜与访问流水 */
export default function ZhjxView({ queryParams, onSelectOrgan }: ZhjxViewProps) {
  const [activities, setActivities] = useState<ZhjxActivityVO[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(false)
  const [courses, setCourses] = useState<ZhjxCourseVO[]>([])
  const [coursesLoading, setCoursesLoading] = useState(false)
  const lastCoursesKeyRef = useRef('')
  const lastActivitiesKeyRef = useRef('')

  useEffect(() => {
    const key = JSON.stringify(queryParams)
    if (lastCoursesKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setCoursesLoading(true)
    fetchZhjxCourses(queryParams, { signal: controller.signal })
      .then((rows) => {
        if (cancelled) return
        lastCoursesKeyRef.current = key
        setCourses(Array.isArray(rows) ? normalizeZhjxCourses(rows) : [])
      })
      .catch(() => {
        if (!cancelled) setCourses([])
      })
      .finally(() => {
        if (!cancelled) setCoursesLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setCoursesLoading(false)
    }
  }, [queryParams])

  useEffect(() => {
    const key = JSON.stringify(queryParams)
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
  }, [queryParams])

  return (
    <div className="cockpit-shell">
      <Row gutter={[16, 16]} align="stretch">
        <Col xs={24} xl={16}>
          <ZhjxInsightPanel queryParams={queryParams} onSelectOrgan={onSelectOrgan} />
        </Col>
        <Col xs={24} xl={8}>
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
        </Col>
      </Row>
    </div>
  )
}
