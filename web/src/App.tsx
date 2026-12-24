import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dayjs from 'dayjs'
import { Alert, Button, message } from 'antd'
import {
  fetchModuleTrend,
  fetchOrganFunnel,
  fetchOrganMatrix,
  fetchOrganMatrixRow,
  fetchSalespersonSummary,
} from './api/statistics'
import { clearQueryCache } from './api/queryCache'
import {
  clearAuthToken,
  getAuthToken,
  requestLogin,
  startAuthTokenAutoRenew,
  stopAuthTokenAutoRenew,
} from './api/http'
import AppHeader from './components/AppHeader'
import AppSidebar from './components/AppSidebar'
import { VIEW_LABELS, resolveViewMode, type ViewMode } from './constants/nav'
import { ViewSkeleton } from './components/ui/StateBlocks'
import AppFooter from './components/AppFooter'
import FilterBar, { type ActiveFilter } from './components/FilterBar'
import { SORT_OPTIONS } from './constants/copy'
import ChartErrorBoundary from './components/ui/ChartErrorBoundary'
import EmptyDataGuide from './components/EmptyDataGuide'
import SavedViewsMenu from './components/SavedViewsMenu'
import { useIsCompactDesktop, useIsDrawerNav, useIsSmallScreen } from './hooks/useMediaQuery'
import { trackFeatureView, useActivityTracker } from './hooks/useActivityTracker'

// 图表与明细重组件从首屏剥离，按需懒加载：
const OverviewView = lazy(() => import('./components/views/OverviewView'))
const ContentView = lazy(() => import('./components/views/ContentView'))
const ZhjxView = lazy(() => import('./components/views/ZhjxView'))
const ActivityView = lazy(() => import('./components/views/ActivityView'))
const GardenLoginSection = lazy(() => import('./components/GardenLoginSection'))
const ParentView = lazy(() => import('./components/views/ParentView'))
const RegionView = lazy(() => import('./components/views/RegionView'))
const RiskView = lazy(() => import('./components/views/RiskView'))
const OpsView = lazy(() => import('./components/views/OpsView'))
const CompareDashboardView = lazy(() => import('./components/CompareDashboardView'))
const DetailMatrixView = lazy(() => import('./components/DetailMatrixView'))
const ScreenView = lazy(() => import('./components/ScreenView'))
const OrganDetailDrawer = lazy(() => import('./components/OrganDetailDrawer'))
const LoginPage = lazy(() => import('./components/LoginPage').then((m) => ({ default: m.LoginPage })))
const PrincipalDashboardView = lazy(() =>
  import('./components/PrincipalDashboardView').then((m) => ({ default: m.PrincipalDashboardView })),
)
import {
  VIEW_META,
  parseInitialFilters,
  readStarredOrgans,
  resolveInitialDateRange,
  resolveInitialLoginTargetPortal,
  resolveInitialPortalMode,
  saveStarredOrgans,
} from './utils/dashboardInit'
import type {
  OrganFunnelVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
  TimeUnit,
} from './types/statistics'
import { asNumber, formatNumber, getPresetDateRange, messageOf } from './utils/format'
import { buildDashboardSearch } from './utils/dashboardUrl'

type SortBy = NonNullable<OrganModuleStatsQuery['sortBy']>

export default function App() {
  const initialSearch = useMemo(() => new URLSearchParams(window.location.search), [])
  const initialParsed = useMemo(() => parseInitialFilters(initialSearch), [initialSearch])
  const [hasToken, setHasToken] = useState(() => Boolean(getAuthToken()))
  const [portalMode, setPortalMode] = useState<'platform' | 'principal' | 'login'>(() =>
    resolveInitialPortalMode(Boolean(getAuthToken())),
  )
  const [loginTargetPortal, setLoginTargetPortal] = useState<'admin' | 'principal'>(
    resolveInitialLoginTargetPortal,
  )
  const [guestReadOnly, setGuestReadOnly] = useState(false)

  useEffect(() => {
    const onUnauthorized = () => {
      setHasToken((prev) => {
        if (prev) {
          message.warning('登录状态已过期，请重新登录')
        }
        return false
      })
      setLoginTargetPortal(portalMode === 'principal' ? 'principal' : 'admin')
      setPortalMode('login')
    }
    const onRequestLogin = (event: Event) => {
      const detail = (event as CustomEvent<{ portal?: 'admin' | 'principal' }>).detail
      setLoginTargetPortal(detail?.portal ?? (portalMode === 'principal' ? 'principal' : 'admin'))
      setPortalMode('login')
    }
    const onGuestReadOnly = () => setGuestReadOnly(true)
    window.addEventListener('dashboard:unauthorized', onUnauthorized)
    window.addEventListener('dashboard:request-login', onRequestLogin)
    window.addEventListener('dashboard:guest-readonly', onGuestReadOnly)
    return () => {
      window.removeEventListener('dashboard:unauthorized', onUnauthorized)
      window.removeEventListener('dashboard:request-login', onRequestLogin)
      window.removeEventListener('dashboard:guest-readonly', onGuestReadOnly)
    }
  }, [portalMode])

  // 登录态存在时启动令牌到期自动续签（临期前主动调 /auth/refreshToken 换新 token，可无限续签）
  useEffect(() => {
    if (!hasToken) {
      stopAuthTokenAutoRenew()
      return
    }
    startAuthTokenAutoRenew()
    return () => stopAuthTokenAutoRenew()
  }, [hasToken])
  const [salesperson, setSalesperson] = useState<string | undefined>(
    () => initialSearch.get('sp') || undefined,
  )
  const [cityInput, setCityInput] = useState(() => initialSearch.get('city') || '')
  const [cityName, setCityName] = useState(() => initialSearch.get('city') || '')
  const initialDefaultRangeRef = useRef<[string, string]>(getPresetDateRange('30d'))
  const [dateRange, setDateRange] = useState<[string, string] | null>(() =>
    resolveInitialDateRange(initialSearch, initialDefaultRangeRef.current),
  )
  const [filterResetKey, setFilterResetKey] = useState(0)
  const [timeUnit, setTimeUnit] = useState<TimeUnit>(() => initialParsed.timeUnit)
  const [organInput, setOrganInput] = useState(() => initialSearch.get('organ') || '')
  const [organName, setOrganName] = useState(() => initialSearch.get('organ') || '')
  const [gardenInput, setGardenInput] = useState(() => initialSearch.get('garden') || '')
  const [gardenName, setGardenName] = useState(() => initialSearch.get('garden') || '')
  const [spList, setSpList] = useState<SalespersonSummaryVO[]>([])
  const [salespersonDirectory, setSalespersonDirectory] = useState<string[]>([])
  const [funnel, setFunnel] = useState<OrganFunnelVO | null>(null)
  const [trend, setTrend] = useState<OrganModuleTrendVO[]>([])
  const [matrix, setMatrix] = useState<OrganMatrixRowVO[]>([])
  const [matrixTotal, setMatrixTotal] = useState(0)
  const [pageNum, setPageNum] = useState(() => initialParsed.pageNum)
  const [pageSize, setPageSize] = useState(() => initialParsed.pageSize)
  const [sortBy, setSortBy] = useState<SortBy>(() => initialParsed.sortBy)
  const [healthTier, setHealthTier] = useState<'A' | 'B' | 'C' | 'D' | undefined>(
    () => initialParsed.healthTier,
  )
  const [onlyUnfollowed, setOnlyUnfollowed] = useState(() => initialSearch.get('unfollowed') === '1')
  // onlyMultiGarden / onlyStarred 纳入 URL 初始化，与 NF-07 写入侧对称，保证深链与刷新可还原
  const [onlyMultiGarden, setOnlyMultiGarden] = useState(() => initialSearch.get('multi') === '1')
  const [onlyStarred, setOnlyStarred] = useState(() => initialSearch.get('starred') === '1')
  const [starredOrgans, setStarredOrgans] = useState<string[]>(readStarredOrgans)

  const toggleStarOrgan = useCallback((organKey: string) => {
    setStarredOrgans((prev) => {
      const next = prev.includes(organKey) ? prev.filter((k) => k !== organKey) : [...prev, organKey]
      saveStarredOrgans(next)
      return next
    })
  }, [])
  // 默认落地为运营概览；显式带 ?view=xxx 时尊重深链（?view=chart 兼容跳转运营概览）
  const [viewMode, setViewMode] = useState<ViewMode>(() => initialParsed.viewMode)

  const [leaving, setLeaving] = useState(false)
  const [pendingMode, setPendingMode] = useState<ViewMode | null>(null)
  const [errorHidden, setErrorHidden] = useState(false)
  const isSmallScreen = useIsSmallScreen()
  const isDrawerNav = useIsDrawerNav()
  const isCompactDesktop = useIsCompactDesktop()
  const userToggledSidebarRef = useRef(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth <= 1279 && window.innerWidth > 1023,
  )
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  useEffect(() => {
    if (isDrawerNav) return
    if (!userToggledSidebarRef.current) {
      setSidebarCollapsed(isCompactDesktop)
    }
  }, [isCompactDesktop, isDrawerNav])
  const toggleSidebarCollapse = useCallback(() => {
    userToggledSidebarRef.current = true
    setSidebarCollapsed((prev) => !prev)
  }, [])
  useActivityTracker(10000, hasToken)
  const leaveTimerRef = useRef<number | null>(null)
  useEffect(() => {
    return () => {
      if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current)
    }
  }, [])
  const changeViewMode = useCallback(
    (mode: ViewMode) => {
      const currentTarget = pendingMode ?? viewMode
      if (mode === currentTarget) return
      const apply = () => {
        setViewMode(mode)
        trackFeatureView(`view:${mode}`, `看板 · ${VIEW_LABELS[mode] ?? mode}`, '运营看板')
        const url = new URL(window.location.href)
        // 默认视图是运营概览，其余视图写进 URL 以便刷新与分享还原
        if (mode === 'overview') url.searchParams.delete('view')
        else url.searchParams.set('view', mode)
        window.history.replaceState(null, '', url)
      }

      if (leaveTimerRef.current) {
        window.clearTimeout(leaveTimerRef.current)
        leaveTimerRef.current = null
      }
      if (mode === viewMode) {
        setLeaving(false)
        setPendingMode(null)
        return
      }

      const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      if (reduced) {
        apply()
        return
      }

      // 先让旧视图淡出，再换成新视图淡入。
      // 不用交叉淡化：浅色看板与深色大屏差异过大，两层叠加会严重双曝光。
      setPendingMode(mode)
      setLeaving(true)
      leaveTimerRef.current = window.setTimeout(() => {
        leaveTimerRef.current = null
        apply()
        setLeaving(false)
        setPendingMode(null)
      }, 100)
    },
    [pendingMode, viewMode],
  )

  const [summaryLoading, setSummaryLoading] = useState(true)
  const [funnelLoading, setFunnelLoading] = useState(false)
  const [matrixLoading, setMatrixLoading] = useState(true)
  const [summaryError, setSummaryError] = useState<string | null>(null)
  const [funnelError, setFunnelError] = useState<string | null>(null)
  const [matrixError, setMatrixError] = useState<string | null>(null)
  const [drawerOrgan, setDrawerOrgan] = useState<OrganMatrixRowVO | null>(null)
  const [refreshKey, setRefreshKey] = useState(0)
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null)

  const needSummary =
    viewMode === 'overview' || viewMode === 'detail' || viewMode === 'risk' || viewMode === 'screen'
  const needFunnel = viewMode === 'overview' || viewMode === 'screen'
  const needMatrix =
    viewMode === 'overview' ||
    viewMode === 'content' ||
    viewMode === 'detail' ||
    viewMode === 'risk' ||
    viewMode === 'screen'
  const loading =
    (needSummary && summaryLoading) || (needMatrix && matrixLoading) || (needFunnel && funnelLoading)
  const error = [summaryError, funnelError, matrixError].filter(Boolean).join('；') || null

  useEffect(() => {
    if (error) setErrorHidden(false)
  }, [error, refreshKey])

  const startDate = dateRange?.[0]
  const endDate = dateRange?.[1]

  const queryParams = useMemo(
    () => ({
      salesperson,
      cityName: cityName || undefined,
      startDate,
      endDate,
      timeUnit,
      organName: organName || undefined,
      gardenName: gardenName || undefined,
    }),
    [salesperson, cityName, startDate, endDate, timeUnit, organName, gardenName],
  )

  // 将核心筛选条件同步至 URL SearchParams，支持刷新保持与分享直达
  const effectiveHealthTier = viewMode === 'detail' || viewMode === 'screen' ? healthTier : undefined
  const isDefaultDateRange = Boolean(
    dateRange &&
    dateRange[0] === initialDefaultRangeRef.current[0] &&
    dateRange[1] === initialDefaultRangeRef.current[1],
  )

  useEffect(() => {
    const nextSearch = buildDashboardSearch({
      salesperson,
      viewMode,
      cityName,
      organName,
      gardenName,
      healthTier: effectiveHealthTier,
      timeUnit,
      dateRange,
      isDefaultDateRange,
      sortBy,
      pageNum,
      pageSize,
      onlyUnfollowed,
      onlyMultiGarden,
      onlyStarred,
    })
    if (nextSearch !== window.location.search) {
      window.history.replaceState(null, '', `${window.location.pathname}${nextSearch}${window.location.hash}`)
    }
  }, [
    salesperson,
    cityName,
    organName,
    gardenName,
    effectiveHealthTier,
    timeUnit,
    dateRange,
    isDefaultDateRange,
    viewMode,
    sortBy,
    pageNum,
    pageSize,
    onlyUnfollowed,
    onlyMultiGarden,
    onlyStarred,
  ])

  const funnelLoadedKeyRef = useRef<string | null>(null)
  const funnelRequestKey = `${JSON.stringify(queryParams)}|${refreshKey}`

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
  ])

  const selectOrganAbortRef = useRef<AbortController | null>(null)
  const handleSelectOrgan = useCallback(
    (row: OrganMatrixRowVO) => {
      selectOrganAbortRef.current?.abort()
      setDrawerOrgan(row)
      if (row.studentCount === undefined && row.organId) {
        const controller = new AbortController()
        selectOrganAbortRef.current = controller
        void fetchOrganMatrixRow(
          {
            organId: row.organId,
            gardenId: row.gardenId,
            startDate,
            endDate,
          },
          { signal: controller.signal },
        )
          .then((full) => {
            if (controller.signal.aborted || !full) return
            setDrawerOrgan((prev) =>
              prev && prev.organId === full.organId && (prev.gardenId ?? 0) === (full.gardenId ?? 0)
                ? full
                : prev,
            )
          })
          .catch((err: unknown) => {
            if (controller.signal.aborted) return
            message.warning(`园所详情补全失败：${messageOf(err)}`)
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

  const displayedMatrix = matrix

  const salespersonOptions = useMemo(
    () =>
      salespersonDirectory.map((value) => ({
        label: value === '未分配' ? '未分配（待补齐）' : value,
        value,
      })),
    [salespersonDirectory],
  )

  const activeFilters = useMemo<ActiveFilter[]>(() => {
    const filters: ActiveFilter[] = []
    if (salesperson)
      filters.push({ key: 'sp', label: `负责人：${salesperson}`, onClear: () => setSalesperson(undefined) })
    if (cityName)
      filters.push({
        key: 'city',
        label: `城市：${cityName}`,
        onClear: () => {
          setCityInput('')
          setCityName('')
        },
      })
    if (dateRange) {
      const defaultRange = initialDefaultRangeRef.current
      if (dateRange[0] !== defaultRange[0] || dateRange[1] !== defaultRange[1]) {
        filters.push({
          key: 'date',
          label: `周期：${dateRange[0]} ~ ${dateRange[1]}`,
          onClear: () => {
            const latest = getPresetDateRange('30d')
            initialDefaultRangeRef.current = latest
            setDateRange(latest)
            setFilterResetKey((key) => key + 1)
          },
        })
      }
    } else {
      filters.push({
        key: 'date',
        label: '周期：全部历史',
        onClear: () => {
          const latest = getPresetDateRange('30d')
          initialDefaultRangeRef.current = latest
          setDateRange(latest)
          setFilterResetKey((key) => key + 1)
        },
      })
    }
    if (timeUnit !== 'DAY')
      filters.push({
        key: 'unit',
        label: `趋势粒度：${timeUnit === 'MONTH' ? '月' : '年'}`,
        onClear: () => setTimeUnit('DAY'),
      })
    if (organName)
      filters.push({
        key: 'organ',
        label: `机构：${organName}`,
        onClear: () => {
          setOrganInput('')
          setOrganName('')
        },
      })
    if (gardenName)
      filters.push({
        key: 'garden',
        label: `园所：${gardenName}`,
        onClear: () => {
          setGardenInput('')
          setGardenName('')
        },
      })
    if (effectiveHealthTier)
      filters.push({
        key: 'tier',
        label: `健康等级：${effectiveHealthTier}级`,
        onClear: () => setHealthTier(undefined),
      })
    return filters.map((filter) => ({
      ...filter,
      onClear: () => {
        filter.onClear()
        setPageNum(1)
      },
    }))
  }, [salesperson, cityName, dateRange, timeUnit, organName, gardenName, effectiveHealthTier])

  const handleTextFilter = (kind: 'city' | 'organ' | 'garden', value: string, commit: boolean) => {
    const setInput = { city: setCityInput, organ: setOrganInput, garden: setGardenInput }[kind]
    const setValue = { city: setCityName, organ: setOrganName, garden: setGardenName }[kind]
    const currentValue = { city: cityName, organ: organName, garden: gardenName }[kind]
    setInput(value)
    if (commit) {
      const nextValue = value.trim()
      if (nextValue !== currentValue) {
        setValue(nextValue)
        setPageNum(1)
      }
    } else if (!value && currentValue !== '') {
      setValue('')
      setPageNum(1)
    }
  }

  const resetFilters = () => {
    setSalesperson(undefined)
    setCityInput('')
    setCityName('')
    setDateRange(getPresetDateRange('30d'))
    setFilterResetKey((key) => key + 1)
    setTimeUnit('DAY')
    setOrganInput('')
    setOrganName('')
    setGardenInput('')
    setGardenName('')
    setHealthTier(undefined)
    setOnlyUnfollowed(false)
    setOnlyMultiGarden(false)
    setOnlyStarred(false)
    setSortBy('activeDesc')
    setPageNum(1)
  }

  /** NF-02：应用已保存的筛选视图快照（解析查询串回填全部筛选 state） */
  const applySavedView = useCallback((search: string) => {
    const sp = new URLSearchParams(search)
    setSalesperson(sp.get('sp') || undefined)
    const city = sp.get('city') || ''
    setCityInput(city)
    setCityName(city)
    const organ = sp.get('organ') || ''
    setOrganInput(organ)
    setOrganName(organ)
    const garden = sp.get('garden') || ''
    setGardenInput(garden)
    setGardenName(garden)
    const tier = sp.get('tier')
    setHealthTier(tier === 'A' || tier === 'B' || tier === 'C' || tier === 'D' ? tier : undefined)
    const unit = sp.get('unit')
    setTimeUnit(unit === 'MONTH' || unit === 'YEAR' ? unit : 'DAY')
    const start = sp.get('start')
    const end = sp.get('end')
    const validDate = (val: string | null): val is string =>
      Boolean(val && /^\d{4}-\d{2}-\d{2}$/.test(val) && dayjs(val).isValid())
    setDateRange(
      validDate(start) && validDate(end) && start <= end
        ? [start, end]
        : sp.get('range') === 'all'
          ? null
          : getPresetDateRange('30d'),
    )
    const view = sp.get('view')
    if (view) {
      setViewMode(resolveViewMode(view))
    }
    setOnlyUnfollowed(sp.get('unfollowed') === '1')
    setOnlyMultiGarden(sp.get('multi') === '1')
    setOnlyStarred(sp.get('starred') === '1')
    const sort = sp.get('sort') as SortBy | null
    setSortBy(sort && SORT_OPTIONS.some((o) => o.value === sort) ? sort : 'activeDesc')
    setPageNum(1)
    setFilterResetKey((key) => key + 1)
    message.success('已应用筛选视图')
  }, [])

  const currentSearch = useMemo(() => {
    const sp = new URLSearchParams()
    const put = (key: string, val?: string) => {
      if (val) sp.set(key, val)
    }
    put('sp', salesperson)
    put('view', viewMode !== 'overview' ? viewMode : undefined)
    put('city', cityName)
    put('organ', organName)
    put('garden', gardenName)
    put('tier', effectiveHealthTier)
    put('unit', timeUnit !== 'DAY' ? timeUnit : undefined)
    put('start', dateRange && !isDefaultDateRange ? dateRange[0] : undefined)
    put('end', dateRange && !isDefaultDateRange ? dateRange[1] : undefined)
    put('range', !dateRange ? 'all' : undefined)
    put('sort', viewMode === 'detail' && sortBy !== 'activeDesc' ? sortBy : undefined)
    put('page', viewMode === 'detail' && pageNum > 1 ? String(pageNum) : undefined)
    put('size', viewMode === 'detail' && pageSize !== 20 ? String(pageSize) : undefined)
    put('unfollowed', viewMode === 'detail' && onlyUnfollowed ? '1' : undefined)
    put('multi', viewMode === 'detail' && onlyMultiGarden ? '1' : undefined)
    put('starred', viewMode === 'detail' && onlyStarred ? '1' : undefined)
    return sp.toString()
  }, [
    salesperson,
    viewMode,
    cityName,
    organName,
    gardenName,
    effectiveHealthTier,
    timeUnit,
    dateRange,
    isDefaultDateRange,
    sortBy,
    pageNum,
    pageSize,
    onlyUnfollowed,
    onlyMultiGarden,
    onlyStarred,
  ])

  const hasCustomFilter = useMemo(() => {
    const defaultRange = initialDefaultRangeRef.current
    const dateChanged = !dateRange || dateRange[0] !== defaultRange[0] || dateRange[1] !== defaultRange[1]
    return Boolean(
      salesperson ||
      cityName ||
      organName ||
      gardenName ||
      effectiveHealthTier ||
      timeUnit !== 'DAY' ||
      dateChanged,
    )
  }, [salesperson, cityName, organName, gardenName, effectiveHealthTier, timeUnit, dateRange])

  const kpiCardsReady = true

  const headerShellRef = useRef<HTMLDivElement>(null)
  const mainRef = useRef<HTMLElement>(null)

  if (portalMode === 'login' || !hasToken) {
    const targetPortal = portalMode === 'principal' ? 'principal' : loginTargetPortal
    return (
      <Suspense fallback={null}>
        <LoginPage
          portal={targetPortal}
          onPortalChange={(next) => {
            setLoginTargetPortal(next)
            const url = new URL(window.location.href)
            if (next === 'principal') url.searchParams.set('portal', 'principal')
            else url.searchParams.delete('portal')
            window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
          }}
          onSuccess={() => {
            setHasToken(true)
            setGuestReadOnly(false)
            setPortalMode(targetPortal === 'principal' ? 'principal' : 'platform')
            setRefreshKey((k) => k + 1)
          }}
        />
      </Suspense>
    )
  }

  if (portalMode === 'principal' && hasToken) {
    return (
      <Suspense fallback={<ViewSkeleton variant="screen" />}>
        <PrincipalDashboardView
          onLogout={() => {
            clearAuthToken()
            setHasToken(false)
            setLoginTargetPortal('principal')
            setPortalMode('login')
          }}
          onSwitchPlatform={() => setPortalMode('platform')}
        />
      </Suspense>
    )
  }

  const isScreenMode = viewMode === 'screen'
  const showFilterBar = !isScreenMode && viewMode !== 'ops'

  const headerElement = (
    <div ref={headerShellRef}>
      <AppHeader
        viewMode={viewMode}
        pendingMode={pendingMode}
        onViewModeChange={changeViewMode}
        onRefresh={() => {
          clearQueryCache()
          setRefreshKey((key) => key + 1)
        }}
        loading={loading}
        updatedAt={updatedAt}
        isLoggedIn={hasToken}
        isSmallScreen={isSmallScreen}
        isDrawerNav={isDrawerNav}
        onOpenMobileMenu={() => setMobileMenuOpen(true)}
        onOpenPrincipal={() => setPortalMode('principal')}
        onLogout={() => {
          clearAuthToken()
          setHasToken(false)
          setGuestReadOnly(false)
          setLoginTargetPortal('admin')
          setPortalMode('login')
          message.success('已退出登录')
        }}
      />
    </div>
  )

  const mainElement = (
    <main
      id="main-content"
      ref={mainRef}
      tabIndex={-1}
      aria-busy={loading}
      className={`app-main${isScreenMode ? ' app-main--screen' : ''}${leaving ? ' app-main--leaving' : ''}`}
    >
      {guestReadOnly && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message="当前为游客体验模式（只读），绑定正式账号后可导出、登记跟进与配置推送"
          action={
            <Button size="small" type="primary" onClick={() => requestLogin()}>
              登录正式账号
            </Button>
          }
        />
      )}
      {isScreenMode ? (
        <ChartErrorBoundary>
          <Suspense fallback={<ViewSkeleton variant="screen" />}>
            <ScreenView
              trend={trend}
              funnel={funnel}
              spList={spList}
              matrix={matrix}
              matrixTotal={matrixTotal}
              timeUnit={timeUnit}
              queryParams={queryParams}
              refreshKey={refreshKey}
              loading={loading}
              onSelectOrgan={handleSelectOrgan}
              salesperson={salesperson}
              salespersonOptions={salespersonOptions}
              cityInput={cityInput}
              organInput={organInput}
              gardenInput={gardenInput}
              healthTier={healthTier}
              dateRange={dateRange}
              onSalespersonChange={(value) => {
                setSalesperson(value)
                setPageNum(1)
              }}
              onCityChange={(value, commit) => handleTextFilter('city', value, commit)}
              onOrganChange={(value, commit) => handleTextFilter('organ', value, commit)}
              onGardenChange={(value, commit) => handleTextFilter('garden', value, commit)}
              onHealthTierChange={(value) => {
                setHealthTier(value)
                setPageNum(1)
              }}
              onDateRangeChange={(range) => {
                setDateRange(range)
                setPageNum(1)
              }}
              onTimeUnitChange={(value) => {
                setTimeUnit(value)
                setPageNum(1)
              }}
              onResetFilters={resetFilters}
              onAutoRefresh={() => {
                clearQueryCache()
                setRefreshKey((key) => key + 1)
              }}
            />
          </Suspense>
        </ChartErrorBoundary>
      ) : (
        <>
          <div className="page-head page-head--compact">
            <div className="page-head__main">
              <h1 className="page-head__title" title={VIEW_META[viewMode].hint}>
                {VIEW_META[viewMode].title}
              </h1>
              {needMatrix && (
                <span className="page-head__count tabular-nums">{formatNumber(matrixTotal)} 家</span>
              )}
            </div>
            {showFilterBar && (
              <>
                <SavedViewsMenu currentSearch={currentSearch} onApply={applySavedView} />
                <FilterBar
                  compact
                  salesperson={salesperson}
                  salespersonOptions={salespersonOptions}
                  onSalespersonChange={(value) => {
                    setSalesperson(value)
                    setPageNum(1)
                  }}
                  cityInput={cityInput}
                  onCityChange={(value, commit) => handleTextFilter('city', value, commit)}
                  dateRange={dateRange}
                  onDateRangeChange={(range) => {
                    setDateRange(range)
                    setPageNum(1)
                  }}
                  resetKey={filterResetKey}
                  timeUnit={timeUnit}
                  onTimeUnitChange={(value) => {
                    setTimeUnit(value)
                    setPageNum(1)
                  }}
                  organInput={organInput}
                  onOrganChange={(value, commit) => handleTextFilter('organ', value, commit)}
                  gardenInput={gardenInput}
                  onGardenChange={(value, commit) => handleTextFilter('garden', value, commit)}
                  healthTier={effectiveHealthTier}
                  onHealthTierChange={setHealthTier}
                  activeFilters={activeFilters}
                  onReset={resetFilters}
                  loading={loading}
                />
              </>
            )}
          </div>

          {error && !errorHidden && viewMode !== 'ops' && (
            <Alert
              type="error"
              showIcon
              closable
              message="部分数据加载失败"
              description={error}
              action={
                <Button
                  size="small"
                  danger
                  onClick={() => {
                    clearQueryCache()
                    setErrorHidden(false)
                    setRefreshKey((key) => key + 1)
                  }}
                >
                  重试
                </Button>
              }
              onClose={() => setErrorHidden(true)}
            />
          )}

          {needSummary && (
            <EmptyDataGuide
              loading={loading}
              isEmpty={!error && spList.length === 0 && trend.length === 0 && matrix.length === 0}
              hasFilter={hasCustomFilter}
              onRefresh={() => {
                clearQueryCache()
                setRefreshKey((key) => key + 1)
              }}
              onResetFilters={resetFilters}
            />
          )}

          {viewMode === 'overview' && (
            <ChartErrorBoundary>
              <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
                <OverviewView
                  active={viewMode === 'overview'}
                  trend={trend}
                  funnel={funnel}
                  spList={spList}
                  matrix={matrix}
                  matrixTotal={matrixTotal}
                  loading={loading}
                  timeUnit={timeUnit}
                  queryParams={queryParams}
                  refreshKey={refreshKey}
                  onRefresh={() => {
                    clearQueryCache()
                    setRefreshKey((key) => key + 1)
                  }}
                  onDrillFunnelStep={(stepKey) => {
                    if (stepKey === 'L2' || stepKey === 'L3') {
                      setHealthTier('D')
                      setSortBy('healthAsc')
                    } else if (stepKey === 'L4' || stepKey === 'L5') {
                      setHealthTier(undefined)
                      setSortBy('activeDesc')
                    } else {
                      setHealthTier(undefined)
                    }
                    setPageNum(1)
                    changeViewMode('detail')
                  }}
                />
              </Suspense>
            </ChartErrorBoundary>
          )}

          {viewMode === 'content' && (
            <ChartErrorBoundary>
              <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
                <ContentView
                  active={viewMode === 'content'}
                  matrix={matrix}
                  matrixTotal={matrixTotal}
                  loading={matrixLoading}
                  queryParams={queryParams}
                  refreshKey={refreshKey}
                  onRefresh={() => {
                    clearQueryCache()
                    setRefreshKey((key) => key + 1)
                  }}
                  onSelectOrgan={handleSelectOrgan}
                  onSelectCity={(city) => {
                    setCityInput(city)
                    setCityName(city)
                    setPageNum(1)
                  }}
                />
              </Suspense>
            </ChartErrorBoundary>
          )}

          {viewMode === 'zhjx' && (
            <ChartErrorBoundary>
              <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
                <ZhjxView queryParams={queryParams} onSelectOrgan={handleSelectOrgan} />
              </Suspense>
            </ChartErrorBoundary>
          )}

          {viewMode === 'activity' && (
            <ChartErrorBoundary>
              <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
                <ActivityView
                  active={viewMode === 'activity'}
                  queryParams={queryParams}
                  refreshKey={refreshKey}
                  onRefresh={() => {
                    clearQueryCache()
                    setRefreshKey((key) => key + 1)
                  }}
                />
              </Suspense>
            </ChartErrorBoundary>
          )}

          {viewMode === 'gardenLogin' && (
            <ChartErrorBoundary>
              <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
                <GardenLoginSection query={queryParams} isSmallScreen={isSmallScreen} />
              </Suspense>
            </ChartErrorBoundary>
          )}

          {viewMode === 'parent' && (
            <ChartErrorBoundary>
              <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
                <ParentView
                  active={viewMode === 'parent'}
                  queryParams={queryParams}
                  refreshKey={refreshKey}
                  onRefresh={() => {
                    clearQueryCache()
                    setRefreshKey((key) => key + 1)
                  }}
                />
              </Suspense>
            </ChartErrorBoundary>
          )}

          {viewMode === 'region' && (
            <ChartErrorBoundary>
              <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
                <RegionView
                  active={viewMode === 'region'}
                  queryParams={queryParams}
                  refreshKey={refreshKey}
                  onRefresh={() => {
                    clearQueryCache()
                    setRefreshKey((key) => key + 1)
                  }}
                  onSelectCity={(city) => {
                    setCityInput(city)
                    setCityName(city)
                    setPageNum(1)
                  }}
                />
              </Suspense>
            </ChartErrorBoundary>
          )}

          {viewMode === 'risk' && (
            <ChartErrorBoundary>
              <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
                <RiskView
                  active={viewMode === 'risk'}
                  matrix={matrix}
                  matrixTotal={matrixTotal}
                  spList={spList}
                  loading={matrixLoading || summaryLoading}
                  queryParams={queryParams}
                  refreshKey={refreshKey}
                  isLoggedIn={hasToken}
                  onRefresh={() => {
                    clearQueryCache()
                    setRefreshKey((key) => key + 1)
                  }}
                  onSelectOrgan={handleSelectOrgan}
                  onPriorityView={() => {
                    setHealthTier('D')
                    setSortBy('healthAsc')
                    setPageNum(1)
                    changeViewMode('detail')
                  }}
                />
              </Suspense>
            </ChartErrorBoundary>
          )}

          {viewMode === 'ops' && (
            <ChartErrorBoundary>
              <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
                <OpsView
                  active={viewMode === 'ops'}
                  isLoggedIn={hasToken}
                  statDate={queryParams.endDate}
                  refreshKey={refreshKey}
                />
              </Suspense>
            </ChartErrorBoundary>
          )}

          {viewMode === 'detail' && kpiCardsReady && (
            <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
              <DetailMatrixView
                spList={spList}
                trend={trend}
                matrix={displayedMatrix}
                matrixTotal={matrixTotal}
                summaryLoading={summaryLoading}
                matrixLoading={matrixLoading}
                isSmallScreen={isSmallScreen}
                salesperson={salesperson}
                cityName={cityName}
                gardenName={gardenName}
                onlyUnfollowed={onlyUnfollowed}
                onlyMultiGarden={onlyMultiGarden}
                onlyStarred={onlyStarred}
                starredOrgans={starredOrgans}
                healthTier={healthTier}
                sortBy={sortBy}
                pageNum={pageNum}
                pageSize={pageSize}
                queryParams={queryParams}
                isLoggedIn={hasToken}
                onToggleStar={toggleStarOrgan}
                onSelectOrgan={handleSelectOrgan}
                onToggleSalesperson={(targetSp) => {
                  setSalesperson((prev) => (prev === targetSp ? undefined : targetSp))
                  setPageNum(1)
                }}
                onOnlyUnfollowedChange={(checked) => {
                  setOnlyUnfollowed(checked)
                  setPageNum(1)
                }}
                onOnlyMultiGardenChange={(checked) => {
                  setOnlyMultiGarden(checked)
                  setPageNum(1)
                }}
                onOnlyStarredChange={(checked) => {
                  setOnlyStarred(checked)
                  setPageNum(1)
                }}
                onHealthTierChange={(value) => {
                  setHealthTier(value)
                  setPageNum(1)
                }}
                onSortByChange={(value) => {
                  setSortBy(value)
                  setPageNum(1)
                }}
                onPageChange={(page, size) => {
                  setPageNum(page)
                  if (size !== pageSize) setPageSize(size)
                }}
              />
            </Suspense>
          )}

          {viewMode === 'compare' && (
            <div>
              <ChartErrorBoundary>
                <Suspense fallback={<ViewSkeleton variant="dashboard" />}>
                  <CompareDashboardView
                    active={viewMode === 'compare'}
                    dateRange={dateRange}
                    timeUnit={timeUnit}
                    queryParams={queryParams}
                    refreshKey={refreshKey}
                    onRefresh={() => {
                      clearQueryCache()
                      setRefreshKey((key) => key + 1)
                    }}
                    onSelectOrgan={handleSelectOrgan}
                  />
                </Suspense>
              </ChartErrorBoundary>
            </div>
          )}

          <AppFooter />
        </>
      )}
    </main>
  )

  return (
    <>
      <a className="skip-link" href="#main-content">
        跳到主内容
      </a>
      {isScreenMode ? (
        <>
          {headerElement}
          {mainElement}
        </>
      ) : (
        <div className="app-shell">
          <AppSidebar
            viewMode={viewMode}
            pendingMode={pendingMode}
            onViewModeChange={changeViewMode}
            collapsed={sidebarCollapsed}
            onToggleCollapse={toggleSidebarCollapse}
            mobileOpen={mobileMenuOpen}
            onMobileClose={() => setMobileMenuOpen(false)}
            isSmallScreen={isDrawerNav}
          />
          <div className="app-workspace">
            {headerElement}
            {mainElement}
          </div>
        </div>
      )}

      <Suspense fallback={null}>
        <OrganDetailDrawer
          organ={drawerOrgan}
          timeUnit={timeUnit}
          startDate={startDate}
          endDate={endDate}
          refreshKey={refreshKey}
          onClose={() => setDrawerOrgan(null)}
          onSwitchGarden={handleSelectOrgan}
          onFollowUpSubmitted={(created) => {
            setMatrix((prev) =>
              prev.map((row) =>
                row.organId === created.organId && (row.gardenId ?? 0) === (created.gardenId ?? 0)
                  ? {
                      ...row,
                      latestFollowUpStatus: created.status,
                      latestFollowUpTime: created.createTime,
                      latestFollowUpOperator: created.operator,
                    }
                  : row,
              ),
            )
            setDrawerOrgan((prev) =>
              prev && prev.organId === created.organId && (prev.gardenId ?? 0) === (created.gardenId ?? 0)
                ? {
                    ...prev,
                    latestFollowUpStatus: created.status,
                    latestFollowUpTime: created.createTime,
                    latestFollowUpOperator: created.operator,
                  }
                : prev,
            )
          }}
        />
      </Suspense>
    </>
  )
}
