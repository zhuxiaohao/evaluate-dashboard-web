import { Suspense, useCallback, useEffect, useRef, useState } from 'react'
import { Alert, Button, message } from 'antd'
import { requestLogin } from './api/http'
import { useAuthSession } from './app/hooks/useAuthSession'
import { useAuthUser } from './app/hooks/useAuthUser'
import { useDashboardCoreData } from './app/hooks/useDashboardCoreData'
import { useSidebarLayout } from './app/hooks/useSidebarLayout'
import { useUrlFilterSync } from './app/hooks/useUrlFilterSync'
import {
  LazyLoginPage,
  LazyOrganDetailDrawer,
  LazyPrincipalDashboardView,
  LazyScreenView,
  renderActiveView,
} from './app/viewRegistry'
import AppFooter from './components/AppFooter'
import AppHeader from './components/AppHeader'
import AppSidebar from './components/AppSidebar'
import ChangePasswordModal from './components/ChangePasswordModal'
import CommandPaletteModal from './components/CommandPaletteModal'
import EmptyDataGuide from './components/EmptyDataGuide'
import FilterBar from './components/FilterBar'
import SavedViewsMenu from './components/SavedViewsMenu'
import ChartErrorBoundary from './components/ui/ChartErrorBoundary'
import NetworkStatusBanner from './components/ui/NetworkStatusBanner'
import { ViewSkeleton } from './components/ui/StateBlocks'
import { useActivityTracker } from './hooks/useActivityTracker'
import { useNetworkStatus } from './hooks/useNetworkStatus'
import { useThemeMode } from './hooks/useThemeMode'
import { VIEW_FILTER_CAPABILITIES } from './constants/nav'
import { VIEW_META } from './utils/dashboardInit'

/** 智慧教育运营数据中心主应用外壳 */
export default function App() {
  const auth = useAuthSession()
  const authUser = useAuthUser(auth.hasToken)
  const filters = useUrlFilterSync()
  const layout = useSidebarLayout()
  const { isDark, toggleThemeMode } = useThemeMode()
  const [cmdOpen, setCmdOpen] = useState(false)
  const [pwdModalOpen, setPwdModalOpen] = useState(false)
  const [glossaryOpen, setGlossaryOpen] = useState(false)
  const [filterDrawerOpen, setFilterDrawerOpen] = useState(false)
  const [subViewLoading, setSubViewLoading] = useState(false)
  useActivityTracker(10000, auth.hasToken)
  const canManage = auth.hasToken && !auth.guestReadOnly

  const data = useDashboardCoreData({
    portalMode: auth.portalMode,
    hasToken: auth.hasToken,
    canManage,
    viewMode: filters.viewMode,
    queryParams: filters.queryParams,
    startDate: filters.startDate,
    endDate: filters.endDate,
    pageNum: filters.pageNum,
    pageSize: filters.pageSize,
    sortBy: filters.sortBy,
    effectiveHealthTier: filters.effectiveHealthTier,
    onlyUnfollowed: filters.onlyUnfollowed,
    onlyMultiGarden: filters.onlyMultiGarden,
    onlyStarred: filters.onlyStarred,
    starredOrgans: filters.starredOrgans,
    setPageNum: filters.setPageNum,
  })

  const mainRef = useRef<HTMLElement>(null)
  const prevViewModeRef = useRef(filters.viewMode)
  const handleViewLoadingChange = useCallback((loading: boolean) => {
    setSubViewLoading(loading)
  }, [])
  useEffect(() => {
    if (prevViewModeRef.current === filters.viewMode) return
    prevViewModeRef.current = filters.viewMode
    setSubViewLoading(false)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [filters.viewMode])
  const network = useNetworkStatus(() => {
    message.info('网络已恢复，正在刷新数据')
    data.triggerRefresh()
  })

  useEffect(() => {
    const brand = '智慧教育运营数据中心'
    if (auth.portalMode === 'login' || !auth.hasToken) {
      const targetPortal = auth.portalMode === 'principal' ? 'principal' : auth.loginTargetPortal
      document.title = `${targetPortal === 'principal' ? '园长端登录' : '登录'} · ${brand}`
      return
    }
    if (auth.portalMode === 'principal') {
      document.title = `园长数据工作台 · ${brand}`
      return
    }
    const pageTitle = filters.viewMode === 'screen' ? '态势大屏' : VIEW_META[filters.viewMode].title
    document.title = `${pageTitle} · ${brand}`
  }, [auth.portalMode, auth.hasToken, auth.loginTargetPortal, filters.viewMode])

  useEffect(() => {
    if (!auth.hasToken || !authUser.currentUser) return
    if (auth.portalMode !== 'platform') return
    if (authUser.canAccessView(filters.viewMode)) return
    if (authUser.firstAllowedView) {
      filters.changeViewMode(authUser.firstAllowedView)
    }
  }, [auth.hasToken, auth.portalMode, authUser, filters])

  if (auth.portalMode === 'login' || !auth.hasToken) {
    const targetPortal = auth.portalMode === 'principal' ? 'principal' : auth.loginTargetPortal
    return (
      <Suspense fallback={null}>
        <LazyLoginPage
          portal={targetPortal}
          onPortalChange={auth.updateLoginPortal}
          onSuccess={() => {
            auth.handleLoginSuccess(targetPortal)
            data.setRefreshKey((k) => k + 1)
          }}
        />
      </Suspense>
    )
  }

  if (auth.portalMode === 'principal' && auth.hasToken) {
    return (
      <Suspense fallback={<ViewSkeleton variant="screen" />}>
        <LazyPrincipalDashboardView
          onLogout={() => auth.handleLogout('principal', true)}
          onSwitchPlatform={() => auth.setPortalMode('platform')}
        />
      </Suspense>
    )
  }

  const isScreenMode = filters.viewMode === 'screen'
  const showFilterBar = !isScreenMode && filters.viewMode !== 'ops' && filters.viewMode !== 'userManage'
  const headerLoading = data.loading || subViewLoading
  const filterCapabilities = VIEW_FILTER_CAPABILITIES[filters.viewMode]

  const headerElement = (
    <AppHeader
      viewMode={filters.viewMode}
      pendingMode={filters.pendingMode}
      viewHint={filters.viewMode !== 'screen' ? VIEW_META[filters.viewMode].hint : undefined}
      sampleCount={data.needMatrix ? data.matrixTotal : null}
      onViewModeChange={filters.changeViewMode}
      onRefresh={data.triggerRefresh}
      loading={headerLoading}
      updatedAt={data.updatedAt}
      isLoggedIn={auth.hasToken}
      currentUser={authUser.currentUser}
      onChangePassword={() => setPwdModalOpen(true)}
      isSmallScreen={layout.isSmallScreen}
      isDrawerNav={layout.isDrawerNav}
      onOpenMobileMenu={() => layout.setMobileMenuOpen(true)}
      onOpenPrincipal={() => auth.setPortalMode('principal')}
      onLogout={() => auth.handleLogout('admin')}
      onExportPack={data.handleExportPack}
      exportingPack={data.exportingPack}
      glossaryOpen={glossaryOpen}
      onGlossaryOpenChange={setGlossaryOpen}
      onOpenCommandPalette={() => setCmdOpen(true)}
    />
  )

  /** 紧贴顶栏底部的全宽筛选副栏（非大屏且当前视图需要筛选时渲染） */
  const subbarElement = showFilterBar && (
    <div className="workspace-subbar workspace-toolbar" role="region" aria-label="数据筛选工具栏">
      <div className="workspace-subbar__inner">
        <SavedViewsMenu currentSearch={filters.currentSearch} onApply={filters.applySavedView} />
        <FilterBar
          compact
          advancedOpen={filterDrawerOpen}
          onAdvancedOpenChange={setFilterDrawerOpen}
          salesperson={filters.salesperson}
          salespersonOptions={data.salespersonOptions}
          onSalespersonChange={(value) => {
            filters.setSalesperson(value)
            filters.setPageNum(1)
          }}
          cityInput={filters.cityInput}
          onCityChange={(value, commit) => filters.handleTextFilter('city', value, commit)}
          dateRange={filters.dateRange}
          onDateRangeChange={(range) => {
            filters.setDateRange(range)
            filters.setPageNum(1)
          }}
          resetKey={filters.filterResetKey}
          timeUnit={filters.timeUnit}
          onTimeUnitChange={(value) => {
            filters.setTimeUnit(value)
            filters.setPageNum(1)
          }}
          organInput={filters.organInput}
          onOrganChange={(value, commit) => filters.handleTextFilter('organ', value, commit)}
          gardenInput={filters.gardenInput}
          onGardenChange={(value, commit) => filters.handleTextFilter('garden', value, commit)}
          healthTier={filters.effectiveHealthTier}
          onHealthTierChange={filters.setHealthTier}
          activeFilters={filters.activeFilters}
          onReset={filters.resetFilters}
          loading={headerLoading}
          capabilities={filterCapabilities}
        />
      </div>
    </div>
  )

  const mainElement = (
    <main
      id="main-content"
      ref={mainRef}
      tabIndex={-1}
      aria-busy={headerLoading}
      className={`app-main${isScreenMode ? ' app-main--screen' : ''}${filters.leaving ? ' app-main--leaving' : ''}`}
    >
      {authUser.userError && !authUser.currentUser && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          message="获取账号权限失败"
          description={authUser.userError}
          action={
            <div style={{ display: 'flex', gap: 8 }}>
              <Button size="small" type="primary" onClick={() => void authUser.refreshCurrentUser()}>
                重新加载权限
              </Button>
              <Button size="small" onClick={() => auth.handleLogout('admin')}>
                退出登录
              </Button>
            </div>
          }
        />
      )}
      {auth.guestReadOnly && (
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
            <LazyScreenView
              trend={data.trend}
              funnel={data.funnel}
              spList={data.spList}
              matrix={data.matrix}
              matrixTotal={data.matrixTotal}
              timeUnit={filters.timeUnit}
              queryParams={filters.queryParams}
              refreshKey={data.refreshKey}
              loading={data.loading}
              onSelectOrgan={data.handleSelectOrgan}
              salesperson={filters.salesperson}
              salespersonOptions={data.salespersonOptions}
              cityInput={filters.cityInput}
              organInput={filters.organInput}
              gardenInput={filters.gardenInput}
              healthTier={filters.healthTier}
              dateRange={filters.dateRange}
              onSalespersonChange={(value) => {
                filters.setSalesperson(value)
                filters.setPageNum(1)
              }}
              onCityChange={(value, commit) => filters.handleTextFilter('city', value, commit)}
              onOrganChange={(value, commit) => filters.handleTextFilter('organ', value, commit)}
              onGardenChange={(value, commit) => filters.handleTextFilter('garden', value, commit)}
              onHealthTierChange={(value) => {
                filters.setHealthTier(value)
                filters.setPageNum(1)
              }}
              onDateRangeChange={(range) => {
                filters.setDateRange(range)
                filters.setPageNum(1)
              }}
              onTimeUnitChange={(value) => {
                filters.setTimeUnit(value)
                filters.setPageNum(1)
              }}
              onResetFilters={filters.resetFilters}
              onAutoRefresh={data.triggerRefresh}
            />
          </Suspense>
        </ChartErrorBoundary>
      ) : (
        <>
          {data.error && !data.errorHidden && filters.viewMode !== 'ops' && (
            <Alert
              type="error"
              showIcon
              closable
              message="部分数据加载失败"
              description={data.error}
              action={
                <Button size="small" danger onClick={data.triggerRefresh}>
                  重试
                </Button>
              }
              onClose={() => data.setErrorHidden(true)}
            />
          )}

          {data.needSummary && (
            <EmptyDataGuide
              loading={headerLoading}
              isEmpty={
                !data.error && data.spList.length === 0 && data.trend.length === 0 && data.matrix.length === 0
              }
              hasFilter={filters.hasCustomFilter}
              onRefresh={data.triggerRefresh}
              onResetFilters={filters.resetFilters}
            />
          )}

          <div key={filters.viewMode} className="view-stage">
            {renderActiveView({
              viewMode: filters.viewMode,
              trend: data.trend,
              funnel: data.funnel,
              spList: data.spList,
              matrix: data.matrix,
              matrixTotal: data.matrixTotal,
              loading: data.loading,
              summaryLoading: data.summaryLoading,
              matrixLoading: data.matrixLoading,
              isSmallScreen: layout.isSmallScreen,
              hasToken: auth.hasToken,
              canManage,
              currentUserId: authUser.currentUser?.id,
              currentUserRole: authUser.currentUser?.role,
              onCurrentUserChanged: () => void authUser.refreshCurrentUser(),
              dateRange: filters.dateRange,
              timeUnit: filters.timeUnit,
              queryParams: filters.queryParams,
              refreshKey: data.refreshKey,
              salesperson: filters.salesperson,
              cityName: filters.cityName,
              gardenName: filters.queryParams.gardenName,
              onlyUnfollowed: filters.onlyUnfollowed,
              onlyMultiGarden: filters.onlyMultiGarden,
              onlyStarred: filters.onlyStarred,
              starredOrgans: filters.starredOrgans,
              healthTier: filters.healthTier,
              sortBy: filters.sortBy,
              pageNum: filters.pageNum,
              pageSize: filters.pageSize,
              onRefresh: data.triggerRefresh,
              onViewLoadingChange: handleViewLoadingChange,
              onViewLoaded: data.markUpdated,
              onSelectOrgan: data.handleSelectOrgan,
              onSelectCity: (city) => {
                filters.setCityInput(city)
                filters.setCityName(city)
                filters.setPageNum(1)
              },
              onToggleStar: filters.toggleStarOrgan,
              onToggleSalesperson: (sp) => {
                filters.setSalesperson((prev) => (prev === sp ? undefined : sp))
                filters.setPageNum(1)
              },
              onOnlyUnfollowedChange: (checked) => {
                filters.setOnlyUnfollowed(checked)
                filters.setPageNum(1)
              },
              onOnlyMultiGardenChange: (checked) => {
                filters.setOnlyMultiGarden(checked)
                filters.setPageNum(1)
              },
              onOnlyStarredChange: (checked) => {
                filters.setOnlyStarred(checked)
                filters.setPageNum(1)
              },
              onHealthTierChange: (value) => {
                filters.setHealthTier(value)
                filters.setPageNum(1)
              },
              onSortByChange: (value) => {
                filters.setSortBy(value)
                filters.setPageNum(1)
              },
              onPageChange: (page, size) => {
                filters.setPageNum(page)
                if (size !== filters.pageSize) filters.setPageSize(size)
              },
              onDrillFunnelStep: (stepKey) => {
                if (stepKey === 'L2' || stepKey === 'L3') {
                  filters.setHealthTier('D')
                  filters.setSortBy('healthAsc')
                } else if (stepKey === 'L4' || stepKey === 'L5') {
                  filters.setHealthTier(undefined)
                  filters.setSortBy('activeDesc')
                } else filters.setHealthTier(undefined)
                filters.setPageNum(1)
                filters.changeViewMode('detail')
              },
              onPriorityRiskView: () => {
                filters.setHealthTier('D')
                filters.setSortBy('healthAsc')
                filters.setPageNum(1)
                filters.changeViewMode('detail')
              },
              onSelectHealthTierFromOverview: (tier) => {
                filters.setHealthTier(tier)
                filters.setSortBy(tier === 'D' || tier === 'C' ? 'healthAsc' : 'activeDesc')
                filters.setPageNum(1)
                filters.changeViewMode('detail')
              },
              onNavigateView: (mode) => {
                filters.changeViewMode(mode)
              },
              onSelectOwner: (salesperson) => {
                filters.setSalesperson(salesperson)
                filters.setPageNum(1)
                filters.changeViewMode('detail')
              },
            })}
          </div>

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
      <NetworkStatusBanner isOnline={network.isOnline} onRetry={data.triggerRefresh} />
      {isScreenMode ? (
        <>
          {headerElement}
          {mainElement}
        </>
      ) : (
        <div className="app-shell">
          <AppSidebar
            viewMode={filters.viewMode}
            pendingMode={filters.pendingMode}
            allowedViews={authUser.allowedViews}
            onViewModeChange={filters.changeViewMode}
            collapsed={layout.sidebarCollapsed}
            onToggleCollapse={layout.toggleSidebarCollapse}
            mobileOpen={layout.mobileMenuOpen}
            onMobileClose={() => layout.setMobileMenuOpen(false)}
            isSmallScreen={layout.isDrawerNav}
          />
          <div className="app-workspace">
            {headerElement}
            {subbarElement}
            {mainElement}
          </div>
        </div>
      )}
      <Suspense fallback={null}>
        <LazyOrganDetailDrawer
          organ={data.drawerOrgan}
          timeUnit={filters.timeUnit}
          startDate={filters.startDate}
          endDate={filters.endDate}
          refreshKey={data.refreshKey}
          onClose={() => data.setDrawerOrgan(null)}
          onSwitchGarden={data.handleSelectOrgan}
          onFollowUpSubmitted={data.applyFollowUpUpdate}
        />
      </Suspense>
      <CommandPaletteModal
        open={cmdOpen}
        allowedViews={authUser.allowedViews}
        onOpenChange={setCmdOpen}
        onSelectView={filters.changeViewMode}
        onOpenPrincipal={() => auth.setPortalMode('principal')}
        onOpenFilterDrawer={showFilterBar ? () => setFilterDrawerOpen(true) : undefined}
        onOpenGlossary={() => setGlossaryOpen(true)}
        isDark={isDark}
        onToggleTheme={toggleThemeMode}
      />
      <ChangePasswordModal
        open={pwdModalOpen}
        forced={false}
        onClose={() => setPwdModalOpen(false)}
        onLogout={() => auth.handleLogout('admin')}
        onSuccess={(updated) => {
          authUser.setCurrentUser(updated)
          setPwdModalOpen(false)
        }}
      />
    </>
  )
}
