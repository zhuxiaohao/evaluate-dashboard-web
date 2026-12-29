import { cleanup, render, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ViewMode } from '../constants/nav'
import { renderActiveView, type ViewRenderContext } from './viewRegistry'

const captured = vi.hoisted(() => ({}) as Record<string, Record<string, unknown>>)

vi.mock('../components/GardenLoginSection', () => ({
  default: (props: Record<string, unknown>) => {
    captured.gardenLogin = props
    return null
  },
}))
vi.mock('../components/views/ActivityView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.activity = props
    return null
  },
}))
vi.mock('../components/views/ParentView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.parent = props
    return null
  },
}))
vi.mock('../components/views/RegionView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.region = props
    return null
  },
}))
vi.mock('../components/views/OpsView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.ops = props
    return null
  },
}))
vi.mock('../components/CompareDashboardView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.compare = props
    return null
  },
}))
vi.mock('../components/views/OwnerBoardView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.ownerBoard = props
    return null
  },
}))
vi.mock('../components/DetailMatrixView', () => ({
  default: (props: Record<string, unknown>) => {
    captured.detail = props
    return null
  },
}))

const loadingHandler = vi.fn()
const loadedHandler = vi.fn()

function makeCtx(viewMode: ViewMode, overrides: Partial<ViewRenderContext> = {}): ViewRenderContext {
  return {
    viewMode,
    trend: [],
    funnel: null,
    spList: [],
    matrix: [],
    matrixTotal: 0,
    loading: false,
    summaryLoading: false,
    matrixLoading: false,
    isSmallScreen: false,
    hasToken: true,
    canManage: false,
    dateRange: ['2026-12-01', '2026-12-31'],
    timeUnit: 'DAY',
    queryParams: {},
    refreshKey: 7,
    cityName: '',
    onlyUnfollowed: false,
    onlyMultiGarden: false,
    onlyStarred: false,
    starredOrgans: [],
    sortBy: 'activeDesc',
    pageNum: 1,
    pageSize: 20,
    onRefresh: vi.fn(),
    onViewLoadingChange: loadingHandler,
    onViewLoaded: loadedHandler,
    onSelectOrgan: vi.fn(),
    onSelectCity: vi.fn(),
    onToggleStar: vi.fn(),
    onToggleSalesperson: vi.fn(),
    onOnlyUnfollowedChange: vi.fn(),
    onOnlyMultiGardenChange: vi.fn(),
    onOnlyStarredChange: vi.fn(),
    onHealthTierChange: vi.fn(),
    onSortByChange: vi.fn(),
    onPageChange: vi.fn(),
    onDrillFunnelStep: vi.fn(),
    onPriorityRiskView: vi.fn(),
    ...overrides,
  }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('Round 7 P0-1/P0-2 viewRegistry 接线', () => {
  it('P0-1 GardenLoginSection 透传 refreshKey 与刷新回调', async () => {
    render(<>{renderActiveView(makeCtx('gardenLogin'))}</>)
    await waitFor(() => expect(captured.gardenLogin).toBeTruthy())
    expect(captured.gardenLogin.refreshKey).toBe(7)
    expect(captured.gardenLogin.onLoadingChange).toBe(loadingHandler)
    expect(captured.gardenLogin.onLoaded).toBe(loadedHandler)
  })

  it.each([
    ['activity', 'activity'],
    ['parent', 'parent'],
    ['region', 'region'],
    ['ops', 'ops'],
    ['compare', 'compare'],
  ] as const)('P0-1 %s 视图接入顶栏刷新闭环', async (viewMode, key) => {
    render(<>{renderActiveView(makeCtx(viewMode))}</>)
    await waitFor(() => expect(captured[key]).toBeTruthy())
    expect(captured[key].onLoadingChange).toBe(loadingHandler)
    expect(captured[key].onLoaded).toBe(loadedHandler)
  })

  it('P0-2 无管理权限态下 compare/ownerBoard/detail 统一接收 canManage 而非 hasToken', async () => {
    render(<>{renderActiveView(makeCtx('compare'))}</>)
    await waitFor(() => expect(captured.compare).toBeTruthy())
    expect(captured.compare.canManage).toBe(false)
    cleanup()

    render(<>{renderActiveView(makeCtx('ownerBoard'))}</>)
    await waitFor(() => expect(captured.ownerBoard).toBeTruthy())
    expect(captured.ownerBoard.hasToken).toBe(false)
    cleanup()

    render(<>{renderActiveView(makeCtx('detail'))}</>)
    await waitFor(() => expect(captured.detail).toBeTruthy())
    expect(captured.detail.isLoggedIn).toBe(false)
    cleanup()

    render(<>{renderActiveView(makeCtx('compare', { canManage: true }))}</>)
    await waitFor(() => expect(captured.compare).toBeTruthy())
    expect(captured.compare.canManage).toBe(true)
  })
})
