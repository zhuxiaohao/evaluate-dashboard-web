import { useEffect, useRef, useState } from 'react'
import { Alert, Button } from 'antd'
import { fetchCockpitInsights, fetchHealthDelta } from '../../api/statistics'
import type {
  CockpitInsightsVO,
  OrganHealthDeltaVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  SalespersonSummaryVO,
} from '../../types/statistics'
import { isAbortLikeError, messageOf } from '../../utils/format'
import RiskAlertPanel from '../RiskAlertPanel'
import QuadrantActionRow from '../dashboard/QuadrantActionRow'
import '../../styles/cockpit.css'

/** 预警与跟进页入参 */
interface RiskViewProps {
  active?: boolean
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  spList: SalespersonSummaryVO[]
  loading: boolean
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  isLoggedIn?: boolean
  onRefresh?: () => void
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
  onPriorityView: () => void
}

/** 预警与跟进独立视图：整合预警规则/Webhook推送与象限行动工作台 */
export default function RiskView({
  active = true,
  matrix,
  matrixTotal,
  spList,
  loading,
  queryParams,
  refreshKey = 0,
  isLoggedIn = false,
  onRefresh,
  onSelectOrgan,
  onPriorityView,
}: RiskViewProps) {
  const [insights, setInsights] = useState<CockpitInsightsVO | null>(null)
  const [healthDelta, setHealthDelta] = useState<OrganHealthDeltaVO[]>([])
  const [insightsLoading, setInsightsLoading] = useState(false)
  const [deltaLoading, setDeltaLoading] = useState(false)
  const [insightsError, setInsightsError] = useState<string | null>(null)
  const [deltaError, setDeltaError] = useState<string | null>(null)
  const error = [insightsError, deltaError].filter(Boolean).join('；') || null
  const lastInsightsKeyRef = useRef('')
  const lastDeltaKeyRef = useRef('')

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
        if (cancelled || controller.signal.aborted || isAbortLikeError(err)) return
        setInsights(null)
        setInsightsError(`全量洞察统计：${messageOf(err)}`)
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
    if (lastDeltaKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setDeltaLoading(true)
    fetchHealthDelta(queryParams, { signal: controller.signal })
      .then((rows) => {
        if (cancelled) return
        lastDeltaKeyRef.current = key
        setHealthDelta(Array.isArray(rows) ? rows : [])
        setDeltaError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted || isAbortLikeError(err)) return
        setHealthDelta([])
        setDeltaError(`健康分环比异动：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setDeltaLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setDeltaLoading(false)
    }
  }, [active, queryParams, refreshKey])

  const effectiveTotal = Math.max(matrixTotal, insights?.sampleCount ?? 0, matrix.length)

  return (
    <div className="cockpit-shell">
      {error && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="部分预警数据加载异常"
          description={error}
          action={
            onRefresh ? (
              <Button size="small" onClick={onRefresh}>
                重试
              </Button>
            ) : undefined
          }
        />
      )}
      <RiskAlertPanel
        matrix={matrix}
        loading={loading}
        queryParams={queryParams}
        isLoggedIn={isLoggedIn}
        onSelectOrgan={onSelectOrgan}
        onPriorityView={onPriorityView}
      />
      <QuadrantActionRow
        matrix={matrix}
        matrixTotal={effectiveTotal}
        insights={insights}
        healthDelta={healthDelta}
        spList={spList}
        loading={loading || insightsLoading}
        deltaLoading={deltaLoading}
        onSelectOrgan={onSelectOrgan}
      />
    </div>
  )
}
