import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import dayjs from 'dayjs'
import { message } from 'antd'
import type { ActiveFilter } from '../../components/FilterBar'
import { SORT_OPTIONS } from '../../constants/copy'
import { VIEW_LABELS, resolveViewMode, type ViewMode } from '../../constants/nav'
import { trackFeatureView } from '../../hooks/useActivityTracker'
import type { OrganModuleStatsQuery, TimeUnit } from '../../types/statistics'
import {
  parseInitialFilters,
  readStarredOrgans,
  resolveInitialDateRange,
  saveStarredOrgans,
} from '../../utils/dashboardInit'
import { buildDashboardSearch } from '../../utils/dashboardUrl'
import { getPresetDateRange } from '../../utils/format'

export type SortBy = NonNullable<OrganModuleStatsQuery['sortBy']>

/** 管理筛选器状态、视图切换过渡动画与 URL SearchParams 双向同步 */
export function useUrlFilterSync() {
  const initialSearch = useMemo(() => new URLSearchParams(window.location.search), [])
  const initialParsed = useMemo(() => parseInitialFilters(initialSearch), [initialSearch])
  const initialDefaultRangeRef = useRef<[string, string]>(getPresetDateRange('30d'))

  const [salesperson, setSalesperson] = useState<string | undefined>(
    () => initialSearch.get('sp') || undefined,
  )
  const [cityInput, setCityInput] = useState(() => initialSearch.get('city') || '')
  const [cityName, setCityName] = useState(() => initialSearch.get('city') || '')
  const [dateRange, setDateRange] = useState<[string, string] | null>(() =>
    resolveInitialDateRange(initialSearch, initialDefaultRangeRef.current),
  )
  const [filterResetKey, setFilterResetKey] = useState(0)
  const [timeUnit, setTimeUnit] = useState<TimeUnit>(() => initialParsed.timeUnit)
  const [organInput, setOrganInput] = useState(() => initialSearch.get('organ') || '')
  const [organName, setOrganName] = useState(() => initialSearch.get('organ') || '')
  const [gardenInput, setGardenInput] = useState(() => initialSearch.get('garden') || '')
  const [gardenName, setGardenName] = useState(() => initialSearch.get('garden') || '')
  const [pageNum, setPageNum] = useState(() => initialParsed.pageNum)
  const [pageSize, setPageSize] = useState(() => initialParsed.pageSize)
  const [sortBy, setSortBy] = useState<SortBy>(() => initialParsed.sortBy)
  const [healthTier, setHealthTier] = useState<'A' | 'B' | 'C' | 'D' | undefined>(
    () => initialParsed.healthTier,
  )
  const [onlyUnfollowed, setOnlyUnfollowed] = useState(() => initialSearch.get('unfollowed') === '1')
  const [onlyMultiGarden, setOnlyMultiGarden] = useState(() => initialSearch.get('multi') === '1')
  const [onlyStarred, setOnlyStarred] = useState(() => initialSearch.get('starred') === '1')
  const [starredOrgans, setStarredOrgans] = useState<string[]>(readStarredOrgans)
  const [viewMode, setViewMode] = useState<ViewMode>(() => initialParsed.viewMode)
  const [scrollTarget, setScrollTarget] = useState<string | null>(() =>
    initialSearch.get('view') === 'zhjx' ? 'zhjx-band' : null,
  )
  const clearScrollTarget = useCallback(() => setScrollTarget(null), [])
  const [leaving, setLeaving] = useState(false)
  const [pendingMode, setPendingMode] = useState<ViewMode | null>(null)
  const leaveTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (leaveTimerRef.current) window.clearTimeout(leaveTimerRef.current)
    }
  }, [])

  const toggleStarOrgan = useCallback((organKey: string) => {
    setStarredOrgans((prev) => {
      const next = prev.includes(organKey) ? prev.filter((k) => k !== organKey) : [...prev, organKey]
      saveStarredOrgans(next)
      return next
    })
  }, [])

  const changeViewMode = useCallback(
    (mode: ViewMode) => {
      const currentTarget = pendingMode ?? viewMode
      if (mode === currentTarget) return
      const apply = () => {
        setViewMode(mode)
        trackFeatureView(`view:${mode}`, `看板 · ${VIEW_LABELS[mode] ?? mode}`, '运营看板')
        const url = new URL(window.location.href)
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

  const startDate = dateRange?.[0]
  const endDate = dateRange?.[1]
  const effectiveHealthTier = viewMode === 'detail' || viewMode === 'screen' ? healthTier : undefined
  const isDefaultDateRange = Boolean(
    dateRange &&
    dateRange[0] === initialDefaultRangeRef.current[0] &&
    dateRange[1] === initialDefaultRangeRef.current[1],
  )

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

  const handleTextFilter = useCallback(
    (kind: 'city' | 'organ' | 'garden', value: string, commit: boolean) => {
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
    },
    [cityName, organName, gardenName],
  )

  const resetFilters = useCallback(() => {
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
  }, [])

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
    if (view) setViewMode(resolveViewMode(view))
    setOnlyUnfollowed(sp.get('unfollowed') === '1')
    setOnlyMultiGarden(sp.get('multi') === '1')
    setOnlyStarred(sp.get('starred') === '1')
    const sort = sp.get('sort') as SortBy | null
    setSortBy(sort && SORT_OPTIONS.some((o) => o.value === sort) ? sort : 'activeDesc')
    setPageNum(1)
    setFilterResetKey((key) => key + 1)
    message.success('已应用筛选视图')
  }, [])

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

  const currentSearch = useMemo(() => {
    const raw = buildDashboardSearch({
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
    return raw.startsWith('?') ? raw.slice(1) : raw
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

  return {
    salesperson,
    setSalesperson,
    cityInput,
    cityName,
    setCityInput,
    setCityName,
    dateRange,
    setDateRange,
    startDate,
    endDate,
    filterResetKey,
    timeUnit,
    setTimeUnit,
    organInput,
    gardenInput,
    pageNum,
    setPageNum,
    pageSize,
    setPageSize,
    sortBy,
    setSortBy,
    healthTier,
    setHealthTier,
    effectiveHealthTier,
    onlyUnfollowed,
    setOnlyUnfollowed,
    onlyMultiGarden,
    setOnlyMultiGarden,
    onlyStarred,
    setOnlyStarred,
    starredOrgans,
    toggleStarOrgan,
    viewMode,
    scrollTarget,
    setScrollTarget,
    clearScrollTarget,
    leaving,
    pendingMode,
    changeViewMode,
    queryParams,
    activeFilters,
    handleTextFilter,
    resetFilters,
    applySavedView,
    currentSearch,
    hasCustomFilter,
  }
}
