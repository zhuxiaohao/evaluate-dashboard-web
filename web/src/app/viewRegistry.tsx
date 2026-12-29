import { lazy, Suspense, type ReactNode } from 'react'
import ChartErrorBoundary from '../components/ui/ChartErrorBoundary'
import { ViewSkeleton } from '../components/ui/StateBlocks'
import type { ViewMode } from '../constants/nav'
import type {
  OrganFunnelVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
  TimeUnit,
} from '../types/statistics'
import type { SortBy } from './hooks/useUrlFilterSync'

const OverviewView = lazy(() => import('../components/views/OverviewView'))
const ContentView = lazy(() => import('../components/views/ContentView'))
const ZhjxView = lazy(() => import('../components/views/ZhjxView'))
const CrossModuleView = lazy(() => import('../components/views/CrossModuleView'))
const FeatureHotView = lazy(() => import('../components/views/FeatureHotView'))
const OnboardingView = lazy(() => import('../components/views/OnboardingView'))
const OwnerBoardView = lazy(() => import('../components/views/OwnerBoardView'))
const ActivityView = lazy(() => import('../components/views/ActivityView'))
const GardenLoginSection = lazy(() => import('../components/GardenLoginSection'))
const ParentView = lazy(() => import('../components/views/ParentView'))
const RegionView = lazy(() => import('../components/views/RegionView'))
const RiskView = lazy(() => import('../components/views/RiskView'))
const OpsView = lazy(() => import('../components/views/OpsView'))
const UserManageView = lazy(() => import('../components/views/UserManageView'))
const CompareDashboardView = lazy(() => import('../components/CompareDashboardView'))
const DetailMatrixView = lazy(() => import('../components/DetailMatrixView'))

export const LazyScreenView = lazy(() => import('../components/ScreenView'))
export const LazyOrganDetailDrawer = lazy(() => import('../components/OrganDetailDrawer'))
export const LazyLoginPage = lazy(() =>
  import('../components/LoginPage').then((m) => ({ default: m.LoginPage })),
)
export const LazyPrincipalDashboardView = lazy(() =>
  import('../components/PrincipalDashboardView').then((m) => ({ default: m.PrincipalDashboardView })),
)

export interface ViewRenderContext {
  viewMode: ViewMode
  trend: OrganModuleTrendVO[]
  funnel: OrganFunnelVO | null
  spList: SalespersonSummaryVO[]
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  loading: boolean
  summaryLoading: boolean
  matrixLoading: boolean
  isSmallScreen: boolean
  hasToken: boolean
  /** 是否具备登录管理权限（后端仍按角色与菜单权限独立校验） */
  canManage: boolean
  currentUserId?: number
  currentUserRole?: string
  onCurrentUserChanged?: () => void
  dateRange: [string, string] | null
  timeUnit: TimeUnit
  queryParams: OrganModuleStatsQuery
  refreshKey: number
  salesperson?: string
  cityName: string
  gardenName?: string
  onlyUnfollowed: boolean
  onlyMultiGarden: boolean
  onlyStarred: boolean
  starredOrgans: string[]
  healthTier?: 'A' | 'B' | 'C' | 'D'
  sortBy: SortBy
  pageNum: number
  pageSize: number
  onRefresh: () => void
  onViewLoadingChange?: (loading: boolean) => void
  onViewLoaded?: () => void
  onSelectOrgan: (row: OrganMatrixRowVO) => void
  onSelectCity: (city: string) => void
  onToggleStar: (organKey: string) => void
  onToggleSalesperson: (sp: string) => void
  onOnlyUnfollowedChange: (checked: boolean) => void
  onOnlyMultiGardenChange: (checked: boolean) => void
  onOnlyStarredChange: (checked: boolean) => void
  onHealthTierChange: (tier: 'A' | 'B' | 'C' | 'D' | undefined) => void
  onSortByChange: (sort: SortBy) => void
  onPageChange: (page: number, size: number) => void
  onDrillFunnelStep: (stepKey: string) => void
  onPriorityRiskView: () => void
  onSelectHealthTierFromOverview?: (tier: 'A' | 'B' | 'C' | 'D') => void
  onNavigateView?: (mode: ViewMode) => void
  onSelectOwner?: (salesperson: string) => void
}

/** 渲染当前激活的懒加载业务视图 */
export function renderActiveView(ctx: ViewRenderContext): ReactNode {
  const wrap = (node: ReactNode, withBoundary = true) =>
    withBoundary ? (
      <ChartErrorBoundary>
        <Suspense fallback={<ViewSkeleton variant="dashboard" />}>{node}</Suspense>
      </ChartErrorBoundary>
    ) : (
      <Suspense fallback={<ViewSkeleton variant="dashboard" />}>{node}</Suspense>
    )

  switch (ctx.viewMode) {
    case 'overview':
      return wrap(
        <OverviewView
          active
          trend={ctx.trend}
          funnel={ctx.funnel}
          spList={ctx.spList}
          matrix={ctx.matrix}
          matrixTotal={ctx.matrixTotal}
          loading={ctx.loading}
          timeUnit={ctx.timeUnit}
          queryParams={ctx.queryParams}
          refreshKey={ctx.refreshKey}
          onRefresh={ctx.onRefresh}
          onDrillFunnelStep={ctx.onDrillFunnelStep}
          onSelectHealthTier={ctx.onSelectHealthTierFromOverview}
          onNavigateView={ctx.onNavigateView}
        />,
      )
    case 'content':
      return wrap(
        <ContentView
          active
          matrix={ctx.matrix}
          matrixTotal={ctx.matrixTotal}
          loading={ctx.matrixLoading}
          queryParams={ctx.queryParams}
          refreshKey={ctx.refreshKey}
          onRefresh={ctx.onRefresh}
          onSelectOrgan={ctx.onSelectOrgan}
          onSelectCity={ctx.onSelectCity}
          onNavigateView={ctx.onNavigateView}
        />,
      )
    case 'zhjx':
      return wrap(
        <ZhjxView
          active
          matrix={ctx.matrix}
          matrixTotal={ctx.matrixTotal}
          loading={ctx.matrixLoading}
          queryParams={ctx.queryParams}
          refreshKey={ctx.refreshKey}
          onRefresh={ctx.onRefresh}
          onSelectOrgan={ctx.onSelectOrgan}
          onSelectCity={ctx.onSelectCity}
          onNavigateView={ctx.onNavigateView}
        />,
      )
    case 'crossModule':
      return wrap(
        <CrossModuleView
          active
          queryParams={ctx.queryParams}
          refreshKey={ctx.refreshKey}
          onRefresh={ctx.onRefresh}
          onLoadingChange={ctx.onViewLoadingChange}
          onLoaded={ctx.onViewLoaded}
          onSelectOrgan={ctx.onSelectOrgan}
        />,
      )
    case 'featureHot':
      return wrap(
        <FeatureHotView
          active
          queryParams={ctx.queryParams}
          refreshKey={ctx.refreshKey}
          onRefresh={ctx.onRefresh}
          onLoadingChange={ctx.onViewLoadingChange}
          onLoaded={ctx.onViewLoaded}
          onNavigateView={ctx.onNavigateView}
        />,
      )
    case 'onboarding':
      return wrap(
        <OnboardingView
          active
          queryParams={ctx.queryParams}
          matrix={ctx.matrix}
          refreshKey={ctx.refreshKey}
          onRefresh={ctx.onRefresh}
          onLoadingChange={ctx.onViewLoadingChange}
          onLoaded={ctx.onViewLoaded}
          onSelectOrgan={ctx.onSelectOrgan}
        />,
      )
    case 'ownerBoard':
      return wrap(
        <OwnerBoardView
          active
          queryParams={ctx.queryParams}
          refreshKey={ctx.refreshKey}
          hasToken={ctx.canManage}
          onRefresh={ctx.onRefresh}
          onLoadingChange={ctx.onViewLoadingChange}
          onLoaded={ctx.onViewLoaded}
          onSelectOwner={ctx.onSelectOwner}
        />,
      )
    case 'activity':
      return wrap(
        <ActivityView
          active
          queryParams={ctx.queryParams}
          refreshKey={ctx.refreshKey}
          onRefresh={ctx.onRefresh}
          onLoadingChange={ctx.onViewLoadingChange}
          onLoaded={ctx.onViewLoaded}
        />,
      )
    case 'gardenLogin':
      return wrap(
        <GardenLoginSection
          query={ctx.queryParams}
          isSmallScreen={ctx.isSmallScreen}
          refreshKey={ctx.refreshKey}
          onLoadingChange={ctx.onViewLoadingChange}
          onLoaded={ctx.onViewLoaded}
        />,
      )
    case 'parent':
      return wrap(
        <ParentView
          active
          queryParams={ctx.queryParams}
          refreshKey={ctx.refreshKey}
          onRefresh={ctx.onRefresh}
          onLoadingChange={ctx.onViewLoadingChange}
          onLoaded={ctx.onViewLoaded}
        />,
      )
    case 'region':
      return wrap(
        <RegionView
          active
          queryParams={ctx.queryParams}
          refreshKey={ctx.refreshKey}
          onRefresh={ctx.onRefresh}
          onLoadingChange={ctx.onViewLoadingChange}
          onLoaded={ctx.onViewLoaded}
          onSelectCity={ctx.onSelectCity}
        />,
      )
    case 'risk':
      return wrap(
        <RiskView
          active
          matrix={ctx.matrix}
          matrixTotal={ctx.matrixTotal}
          spList={ctx.spList}
          loading={ctx.matrixLoading || ctx.summaryLoading}
          queryParams={ctx.queryParams}
          refreshKey={ctx.refreshKey}
          isLoggedIn={ctx.canManage}
          onRefresh={ctx.onRefresh}
          onSelectOrgan={ctx.onSelectOrgan}
          onPriorityView={ctx.onPriorityRiskView}
        />,
      )
    case 'ops':
      return wrap(
        <OpsView
          active
          isLoggedIn={ctx.hasToken}
          canManage={ctx.canManage}
          statDate={ctx.queryParams.endDate}
          refreshKey={ctx.refreshKey}
          onLoadingChange={ctx.onViewLoadingChange}
          onLoaded={ctx.onViewLoaded}
        />,
      )
    case 'userManage':
      return wrap(
        <UserManageView
          active
          currentUserId={ctx.currentUserId}
          currentUserRole={ctx.currentUserRole}
          onCurrentUserChanged={ctx.onCurrentUserChanged}
          onLoadingChange={ctx.onViewLoadingChange}
          onLoaded={ctx.onViewLoaded}
        />,
      )
    case 'detail':
      return wrap(
        <DetailMatrixView
          spList={ctx.spList}
          trend={ctx.trend}
          matrix={ctx.matrix}
          matrixTotal={ctx.matrixTotal}
          summaryLoading={ctx.summaryLoading}
          matrixLoading={ctx.matrixLoading}
          isSmallScreen={ctx.isSmallScreen}
          salesperson={ctx.salesperson}
          cityName={ctx.cityName}
          gardenName={ctx.gardenName ?? ''}
          onlyUnfollowed={ctx.onlyUnfollowed}
          onlyMultiGarden={ctx.onlyMultiGarden}
          onlyStarred={ctx.onlyStarred}
          starredOrgans={ctx.starredOrgans}
          healthTier={ctx.healthTier}
          sortBy={ctx.sortBy}
          pageNum={ctx.pageNum}
          pageSize={ctx.pageSize}
          queryParams={ctx.queryParams}
          isLoggedIn={ctx.canManage}
          onToggleStar={ctx.onToggleStar}
          onSelectOrgan={ctx.onSelectOrgan}
          onToggleSalesperson={ctx.onToggleSalesperson}
          onOnlyUnfollowedChange={ctx.onOnlyUnfollowedChange}
          onOnlyMultiGardenChange={ctx.onOnlyMultiGardenChange}
          onOnlyStarredChange={ctx.onOnlyStarredChange}
          onHealthTierChange={ctx.onHealthTierChange}
          onSortByChange={ctx.onSortByChange}
          onPageChange={ctx.onPageChange}
        />,
        false,
      )
    case 'compare':
      return (
        <div>
          {wrap(
            <CompareDashboardView
              active
              dateRange={ctx.dateRange}
              timeUnit={ctx.timeUnit}
              queryParams={ctx.queryParams}
              refreshKey={ctx.refreshKey}
              onRefresh={ctx.onRefresh}
              canManage={ctx.canManage}
              onLoadingChange={ctx.onViewLoadingChange}
              onLoaded={ctx.onViewLoaded}
              onSelectOrgan={ctx.onSelectOrgan}
            />,
          )}
        </div>
      )
    default:
      return null
  }
}
