import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { message } from 'antd'
import { clearQueryCache } from '../../api/queryCache'
import {
  exportExecutivePack,
  fetchModuleTrend,
  fetchOrganFunnel,
  fetchOrganMatrix,
  fetchOrganMatrixRow,
  fetchSalespersonSummary,
} from '../../api/statistics'
import type { ViewMode } from '../../constants/nav'
import type {
  OrganFollowUpVO,
  OrganFunnelVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
} from '../../types/statistics'
import { downloadBlob, exportFilename } from '../../utils/download'
import { asNumber, isAbortLikeError, messageOf } from '../../utils/format'
import type { PortalMode } from './useAuthSession'
import type { SortBy } from './useUrlFilterSync'

interface UseDashboardCoreDataParams {
  portalMode: PortalMode
  hasToken: boolean
  /** 是否具备登录管理权限 */
  canManage: boolean
  viewMode: ViewMode
  queryParams: OrganModuleStatsQuery
  startDate?: string
  endDate?: string
  pageNum: number
  pageSize: number
  sortBy: SortBy
  effectiveHealthTier?: 'A' | 'B' | 'C' | 'D'
  onlyUnfollowed: boolean
  onlyMultiGarden: boolean
  onlyStarred: boolean
  starredOrgans: string[]
  setPageNum: (page: number) => void
}

/** 聚合主驾驶舱汇总、漏斗、矩阵数据拉取、抽屉详情补全与综合汇报包导出 */
export function useDashboardCoreData({
  portalMode,
  hasToken,
  canManage,
  viewMode,
  queryParams,
  startDate,
  endDate,
  pageNum,
  pageSize,
  sortBy,
  effectiveHealthTier,
  onlyUnfollowed,
  onlyMultiGarden,
  onlyStarred,
  starredOrgans,
  setPageNum,
}: UseDashboardCoreDataParams) {
  const [spList, setSpList] = useState<SalespersonSummaryVO[]>([])
  const [salespersonDirectory, setSalespersonDirectory] = useState<string[]>([])
  const [funnel, setFunnel] = useState<OrganFunnelVO | null>(null)
  const [trend, setTrend] = useState<OrganModuleTrendVO[]>([])
  const [matrix, setMatrix] = useState<OrganMatrixRowVO[]>([])
  const [matrixTotal, setMatrixTotal] = useState(0)
  const [summaryLoading, setSummaryLoading] = useState(true)
  const [funnelLoading, setFunnelLoading] = useState(false)
  const [matrixLoading, setMatrixLoading] = useState(true)
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [funnelError, setFunnelError] = useState<string | null>(null)
  const [matrixError, setMatrixError] = useState<string | null>(null)
  const [errorHidden, setErrorHidden] = useState(false)
  const [drawerOrgan, setDrawerOrgan] = useState<OrganMatrixRowVO | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)
  const [exportingPack, setExportingPack] = useState(false)

  const needSummary =
    viewMode === 'overview' || viewMode === 'detail' || viewMode === 'risk' || viewMode === 'screen'
  const needFunnel = viewMode === 'overview' || viewMode === 'screen'
  const needMatrix =
    viewMode === 'overview' ||
    viewMode === 'content' ||
    viewMode === 'detail' ||
    viewMode === 'risk' ||
    viewMode === 'screen' ||
    viewMode === 'zhjx' ||
    viewMode === 'onboarding'

  const loading =
    (needSummary && summaryLoading) || (needMatrix && matrixLoading) || (needFunnel && funnelLoading)
  const error = [summaryError, funnelError, matrixError].filter(Boolean).join('；') || null

  useEffect(() => {
    if (error) setErrorHidden(false)
  }, [error, refreshKey])

  const funnelLoadedKeyRef = useRef<string | null>(null)
  const funnelRequestKey = `${JSON.stringify(queryParams)}|${refreshKey}`
  const salespersonDirectoryInitRef = useRef(false)

  // 负责人下拉目录与视图筛选解耦：直达独立视图时也用一次轻量无筛选请求填充
  useEffect(() => {
    if (portalMode !== 'platform' || !hasToken) {
      salespersonDirectoryInitRef.current = false
      setSalespersonDirectory([])
      setSpList([])
      setFunnel(null)
      setTrend([])
      setMatrix([])
      setMatrixTotal(0)
      setDrawerOrgan(null)
      return
    }
    if (salespersonDirectoryInitRef.current || salespersonDirectory.length > 0) return
    const controller = new AbortController()
    fetchSalespersonSummary({}, { signal: controller.signal })
      .then((rows) => {
        if (controller.signal.aborted) return
        salespersonDirectoryInitRef.current = true
        const nextDir = Array.from(
          new Set((Array.isArray(rows) ? rows : []).map((s) => s.salesperson).filter(Boolean)),
        )
        if (nextDir.length > 0) {
          setSalespersonDirectory((prev) => (prev.length === 0 ? nextDir : prev))
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortLikeError(err)) return
        // 失败时不置完成标记，后续有账号态变化时可重试
      })
    return () => {
      controller.abort()
    }
  }, [portalMode, hasToken, salespersonDirectory.length])

  useEffect(() => {
    if (portalMode !== 'platform' || !hasToken || !needSummary) {
      setSummaryLoading(false)
      return
    }
    const controller = new AbortController()
    const reqCfg = { signal: controller.signal }
    let cancelled = false
    setSummaryLoading(true)
    setSummaryError(null)
    setErrorHidden(false)
    funnelLoadedKeyRef.current = null
    Promise.allSettled([fetchSalespersonSummary(queryParams, reqCfg), fetchModuleTrend(queryParams, reqCfg)])
      .then(([sp, tr]) => {
        if (cancelled) return
        const failures: string[] = []
        let anySuccess = false
        if (sp.status === 'fulfilled') {
          anySuccess = true
          const rows = Array.isArray(sp.value) ? sp.value : []
          setSpList(rows)
          const nextDir = Array.from(new Set(rows.map((s) => s.salesperson).filter(Boolean)))
          if (
            !queryParams.salesperson &&
            !queryParams.cityName &&
            !queryParams.organName &&
            !queryParams.gardenName
          ) {
            setSalespersonDirectory(nextDir)
          } else if (rows.length > 0) {
            setSalespersonDirectory((prev) => (prev.length === 0 ? nextDir : prev))
          }
        } else {
          setSpList([])
          failures.push(`负责人汇总：${messageOf(sp.reason)}`)
        }
        if (tr.status === 'fulfilled') {
          anySuccess = true
          setTrend(Array.isArray(tr.value) ? tr.value : [])
        } else {
          setTrend([])
          failures.push(`模块趋势：${messageOf(tr.reason)}`)
        }
        if (anySuccess) setUpdatedAt(new Date())
        if (failures.length) setSummaryError(failures.join('；'))
      })
      .finally(() => {
        if (!cancelled) setSummaryLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [portalMode, hasToken, needSummary, queryParams, refreshKey])

  useEffect(() => {
    if (portalMode !== 'platform' || !hasToken || !needFunnel) {
      if (funnelLoadedKeyRef.current !== funnelRequestKey) setFunnel(null)
      setFunnelLoading(false)
      setFunnelError(null)
      return
    }
    if (funnelLoadedKeyRef.current === funnelRequestKey) return
    const controller = new AbortController()
    let cancelled = false
    setFunnelLoading(true)
    setFunnelError(null)
    fetchOrganFunnel(queryParams, { signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        funnelLoadedKeyRef.current = funnelRequestKey
        setFunnel(res ?? null)
        setFunnelError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setFunnel(null)
        setFunnelError(`生命周期漏斗：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setFunnelLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [portalMode, hasToken, needFunnel, queryParams, funnelRequestKey])

  const matrixPageNum = viewMode === 'detail' ? pageNum : 1
  const matrixPageSize = viewMode === 'detail' ? pageSize : 20
  const matrixSortBy = viewMode === 'detail' ? sortBy : 'activeDesc'

  useEffect(() => {
    if (portalMode !== 'platform' || !hasToken || !needMatrix) {
      setMatrixLoading(false)
      return
    }
    if (viewMode === 'detail' && onlyStarred && starredOrgans.length === 0) {
      setMatrix([])
      setMatrixTotal(0)
      setMatrixError(null)
      setMatrixLoading(false)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setMatrixLoading(true)
    setMatrixError(null)
    fetchOrganMatrix(
      {
        ...queryParams,
        pageNum: matrixPageNum,
        pageSize: matrixPageSize,
        sortBy: matrixSortBy,
        healthTier: effectiveHealthTier,
        unfollowedOnly: viewMode === 'detail' && onlyUnfollowed ? true : undefined,
        onlyMultiGarden: viewMode === 'detail' && onlyMultiGarden ? true : undefined,
        organGardenKeys: viewMode === 'detail' && onlyStarred ? starredOrgans : undefined,
      },
      { signal: controller.signal },
    )
      .then((response) => {
        if (cancelled) return
        const rows = Array.isArray(response?.rows) ? response.rows : []
        if (matrixPageNum > 1 && rows.length === 0) {
          setPageNum(1)
          return
        }
        setUpdatedAt(new Date())
        setMatrix(rows)
        setMatrixTotal(asNumber(response?.total))
        setMatrixLoading(false)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setMatrix([])
        setMatrixTotal(0)
        setMatrixError(`园所明细：${messageOf(err)}`)
        setMatrixLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [
    portalMode,
    hasToken,
    needMatrix,
    queryParams,
    matrixPageNum,
    matrixPageSize,
    matrixSortBy,
    effectiveHealthTier,
    onlyUnfollowed,
    onlyMultiGarden,
    onlyStarred,
    starredOrgans,
    viewMode,
    refreshKey,
    setPageNum,
  ])

  const selectOrganAbortRef = useRef<AbortController | null>(null)
  useEffect(() => () => selectOrganAbortRef.current?.abort(), [])
  const handleSelectOrgan = useCallback(
    (row: OrganMatrixRowVO) => {
      selectOrganAbortRef.current?.abort()
      setDrawerOrgan(row)
      if (row.studentCount === undefined && row.organId) {
        const controller = new AbortController()
        selectOrganAbortRef.current = controller
        void fetchOrganMatrixRow(
          { organId: row.organId, gardenId: row.gardenId, startDate, endDate },
          { signal: controller.signal },
        )
          .then((full) => {
            if (controller.signal.aborted) return
            if (!full) {
              setDrawerOrgan((prev) =>
                prev && prev.organId === row.organId && (prev.gardenId ?? 0) === (row.gardenId ?? 0)
                  ? { ...prev, _unaggregated: true }
                  : prev,
              )
              return
            }
            setDrawerOrgan((prev) =>
              prev && prev.organId === full.organId && (prev.gardenId ?? 0) === (full.gardenId ?? 0)
                ? full
                : prev,
            )
          })
          .catch((err: unknown) => {
            if (!controller.signal.aborted) message.warning(`园所详情补全失败：${messageOf(err)}`)
          })
      }
    },
    [startDate, endDate],
  )

  useEffect(() => {
    setDrawerOrgan((prev) => {
      if (!prev) return prev
      const matched = matrix.find(
        (row) => row.organId === prev.organId && (row.gardenId ?? 0) === (prev.gardenId ?? 0),
      )
      return matched ?? prev
    })
  }, [matrix])

  const applyFollowUpUpdate = useCallback((created: OrganFollowUpVO) => {
    const patch = (row: OrganMatrixRowVO) =>
      row.organId === created.organId && (row.gardenId ?? 0) === (created.gardenId ?? 0)
        ? {
            ...row,
            latestFollowUpStatus: created.status,
            latestFollowUpTime: created.createTime,
            latestFollowUpOperator: created.operator,
          }
        : row
    setMatrix((prev) => prev.map(patch))
    setDrawerOrgan((prev) => (prev ? patch(prev) : prev))
  }, [])

  const triggerRefresh = useCallback(() => {
    clearQueryCache()
    setErrorHidden(false)
    setRefreshKey((key) => key + 1)
  }, [])

  const markUpdated = useCallback(() => {
    setUpdatedAt(new Date())
  }, [])

  const handleExportPack = useCallback(() => {
    if (!canManage) {
      message.warning('请先登录正式账号后再导出')
      return
    }
    setExportingPack(true)
    void exportExecutivePack(queryParams)
      .then((blob) => downloadBlob(blob, exportFilename('运营驾驶舱综合汇报包', 'xlsx')))
      .then(() => message.success('运营驾驶舱综合汇报包（4 Sheet）已开始下载'))
      .catch((err: unknown) => message.error(messageOf(err) || '导出综合汇报包失败'))
      .finally(() => setExportingPack(false))
  }, [canManage, queryParams])

  const salespersonOptions = useMemo(
    () =>
      salespersonDirectory.map((value) => ({
        label: value === '未分配' ? '未分配（待补齐）' : value,
        value,
      })),
    [salespersonDirectory],
  )

  return {
    spList,
    salespersonOptions,
    funnel,
    trend,
    matrix,
    matrixTotal,
    needSummary,
    needMatrix,
    loading,
    summaryLoading,
    matrixLoading,
    error,
    errorHidden,
    setErrorHidden,
    drawerOrgan,
    setDrawerOrgan,
    refreshKey,
    setRefreshKey,
    updatedAt,
    markUpdated,
    handleSelectOrgan,
    applyFollowUpUpdate,
    triggerRefresh,
    handleExportPack,
    exportingPack,
  }
}
