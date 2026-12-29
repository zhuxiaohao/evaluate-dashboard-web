import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as statsApi from '../api/statistics'
import * as httpModule from '../api/http'
import { resolveViewMode } from '../constants/nav'
import { ThemeModeProvider } from '../hooks/useThemeMode'
import type { OrganMatrixRowVO } from '../types/statistics'
import DetailMatrixView from './DetailMatrixView'
import OrganDetailDrawer from './OrganDetailDrawer'
import { PrincipalDashboardView } from './PrincipalDashboardView'
import ScreenView from './ScreenView'
import ContentView from './views/ContentView'
import CrossModuleView from './views/CrossModuleView'
import { buildZhjxHourlyOption } from './dashboard/zhjx/zhjxHelpers'
import FeatureHotView from './views/FeatureHotView'
import OverviewView from './views/OverviewView'
import OpsView from './views/OpsView'
import OnboardingView from './views/OnboardingView'
import OwnerBoardView from './views/OwnerBoardView'
import ZhjxView from './views/ZhjxView'
import RiskAlertPanel from './RiskAlertPanel'

vi.mock('./dashboard/echarts', () => ({
  init: () => ({
    setOption: vi.fn(),
    resize: vi.fn(),
    dispose: vi.fn(),
    isDisposed: () => false,
    on: vi.fn(),
    off: vi.fn(),
  }),
  useEChart: () => ({ current: null }),
  withMotionPreference: (opt: unknown) => opt,
}))

const sampleOrgan: OrganMatrixRowVO = {
  organId: 1001,
  gardenId: 2001,
  organName: '示范幼教集团',
  gardenName: '第一分园',
  provinceName: '浙江省',
  cityName: '杭州市',
  areaName: '西湖区',
  createByName: '管理员',
  branchGardenQuantity: 2,
  salesperson: '张三',
  healthScore: 82,
  healthTier: 'A',
  teacherCount: 20,
  activeTeachers: 16,
  studentCount: 150,
  boundStudentCount: 120,
  loginCount: 80,
  zhjxCount: 40,
  tysgRecordCount: 15,
  tysgPhotoCount: 30,
  tysgVideoCount: 5,
  jncPageCount: 25,
  jncAiCount: 6,
  gcjlCount: 18,
}

beforeEach(() => {
  vi.spyOn(statsApi, 'fetchCockpitInsights').mockResolvedValue({
    sampleCount: 100,
    activeOrgans: 60,
    globalHealthAvg: 65,
    activeHealthAvg: 72,
    totalTysgPhoto: 300,
    totalTysgVideo: 40,
    healthySampleSize: 40,
    riskSampleSize: 20,
    healthyLoginAvg: 50,
    riskLoginAvg: 5,
    healthyZhjxAvg: 30,
    riskZhjxAvg: 2,
    healthyTysgAvg: 12,
    riskTysgAvg: 1,
    healthyJncAvg: 20,
    riskJncAvg: 1,
    healthyGcjlAvg: 15,
    riskGcjlAvg: 1,
    healthyAiAvg: 8,
    riskAiAvg: 0,
    cities: [
      {
        province: '浙江省',
        city: '杭州市',
        total: 10,
        healthyCount: 8,
        riskCount: 2,
        activeCount: 9,
        totalDeliverables: 300,
        avgHealth: 78,
      },
    ],
    riskOrgans: [sampleOrgan],
    benchmarkOrgans: [sampleOrgan],
    scatterPoints: [],
  })
  vi.spyOn(statsApi, 'fetchHealthDelta').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchZhjxActivities').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchZhjxCourses').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchModuleSemesterCoverage').mockResolvedValue(null as never)
  vi.spyOn(statsApi, 'fetchJncStyleUsage').mockResolvedValue(null as never)
  vi.spyOn(statsApi, 'fetchZhjxOverview').mockResolvedValue({
    totalClicks: 120,
    coveredGardens: 12,
    activeTeachers: 28,
  } as never)
  vi.spyOn(statsApi, 'fetchParentEngagement').mockResolvedValue({ dataStatus: 'READY', bindRate: 80 })
  vi.spyOn(statsApi, 'fetchParentEngagementTrend').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchUserActivitySummary').mockResolvedValue({
    statDate: '2026-12-10',
    dau: 20,
    wau: 50,
    mau: 100,
    activeTeachers: 15,
    totalTeachers: 20,
    teacherActiveRate: 75,
    activeParents: 30,
    totalParents: 100,
    parentActiveRate: 30,
  })
  vi.spyOn(statsApi, 'fetchUserActivityRetention').mockResolvedValue({
    baseDate: '2026-12-09',
    baseUsers: 20,
    nextDayRetained: 10,
    nextDayRate: 50,
    day7Retained: 8,
    day7Rate: 40,
    day30Retained: 5,
    day30Rate: 25,
  })
  vi.spyOn(statsApi, 'fetchModuleBehaviorHot').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchPageBehaviorHot').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchUserActivityTrend').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchHourlyActivity').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchMinuteOnlineTrend').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchSdkHealthStats').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchGardenLoginSummary').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchGardenLoginUsersPage').mockResolvedValue({ rows: [], total: 0 })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('五大核心视图集成测试', () => {
  it('DetailMatrixView 展示核心 KPI、负责人行点击与筛选回调', () => {
    const onToggleSalesperson = vi.fn()
    const onOnlyUnfollowedChange = vi.fn()
    const onSelectOrgan = vi.fn()
    render(
      <DetailMatrixView
        spList={[
          {
            salesperson: '张三',
            totalOrgans: 10,
            activeOrgans: 8,
            tierA: 5,
            tierB: 3,
            tierC: 1,
            tierD: 1,
            loginCount: 100,
            zhjxCount: 50,
            tysgCount: 20,
            jncCount: 30,
            gcjlCount: 40,
          },
        ]}
        trend={[]}
        matrix={[sampleOrgan]}
        matrixTotal={1}
        summaryLoading={false}
        matrixLoading={false}
        isSmallScreen={false}
        cityName=""
        gardenName=""
        onlyUnfollowed={false}
        onlyMultiGarden={false}
        onlyStarred={false}
        starredOrgans={[]}
        sortBy="healthAsc"
        pageNum={1}
        pageSize={20}
        queryParams={{}}
        onToggleStar={vi.fn()}
        onSelectOrgan={onSelectOrgan}
        onToggleSalesperson={onToggleSalesperson}
        onOnlyUnfollowedChange={onOnlyUnfollowedChange}
        onOnlyMultiGardenChange={vi.fn()}
        onOnlyStarredChange={vi.fn()}
        onHealthTierChange={vi.fn()}
        onSortByChange={vi.fn()}
        onPageChange={vi.fn()}
      />,
    )
    expect(screen.getByText('管辖机构总数')).toBeTruthy()
    fireEvent.click(screen.getByText('查看模块明细'))
    expect(onSelectOrgan).toHaveBeenCalledWith(sampleOrgan)
  })

  it('OverviewView 部分接口失败时局部降级不白屏', async () => {
    vi.spyOn(statsApi, 'fetchUserActivityTrend').mockRejectedValue(new Error('活跃趋势接口超时'))
    render(
      <OverviewView
        active
        trend={[]}
        funnel={null}
        spList={[]}
        matrix={[sampleOrgan]}
        matrixTotal={1}
        loading={false}
        timeUnit="DAY"
        queryParams={{ startDate: '2026-12-01', endDate: '2026-12-10', timeUnit: 'DAY' }}
      />,
    )
    await waitFor(() => {
      expect(screen.getByText(/部分概览数据加载异常/)).toBeTruthy()
    })
  })

  it('OpsView 基于同步历史计算 T-1 时效状态灯并提供未登录引导', async () => {
    vi.spyOn(statsApi, 'fetchSyncHistory').mockResolvedValue([
      {
        syncTime: '2020-01-01 02:00:00',
        days: 7,
        durationMs: 1200,
        status: 'SUCCESS',
        operator: '定时任务',
      },
    ])
    render(<OpsView active isLoggedIn={false} />)
    await waitFor(() => {
      expect(screen.getByText(/延迟告警/)).toBeTruthy()
      expect(screen.getByText('去登录')).toBeTruthy()
    })
  })

  it('RiskAlertPanel 零命中时保留阈值配置入口（issues/125 B-01）', () => {
    render(
      <RiskAlertPanel
        matrix={[sampleOrgan]}
        loading={false}
        queryParams={{}}
        isLoggedIn
        onSelectOrgan={vi.fn()}
        onPriorityView={vi.fn()}
      />,
    )
    expect(screen.getByText('当前页没有触发预警的园所')).toBeTruthy()
    fireEvent.click(screen.getByText('配置与分派'))
    expect(screen.getByLabelText('预警健康分阈值')).toBeTruthy()
  })

  it('OrganDetailDrawer 展示同城同规模对标基线并支持跟进回写', async () => {
    vi.spyOn(httpModule, 'getAuthToken').mockReturnValue('mock-token')
    vi.spyOn(statsApi, 'fetchModuleDetail').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchZhjxActivities').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchOnlineUserCount').mockResolvedValue(3)
    vi.spyOn(statsApi, 'fetchOrganMatrix').mockResolvedValue({ rows: [sampleOrgan], total: 1 })
    vi.spyOn(statsApi, 'fetchOrganFollowUps').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchOrganBenchmark').mockResolvedValue({
      organId: 1001,
      cityName: '杭州市',
      cityAvgHealth: 71.5,
      citySampleSize: 12,
      scaleLabel: '10-29名教师',
      scaleAvgHealth: 66.2,
      scaleSampleSize: 45,
    })
    const addSpy = vi.spyOn(statsApi, 'addOrganFollowUp').mockResolvedValue({
      id: 'f-1',
      organId: 1001,
      gardenId: 2001,
      status: 'ACTIVATED',
      operator: '运营A',
      remark: '已完成培训',
      createTime: '2026-12-11 10:00:00',
    })
    const onFollowUpSubmitted = vi.fn()

    render(
      <OrganDetailDrawer
        organ={sampleOrgan}
        timeUnit="DAY"
        startDate="2026-12-01"
        endDate="2026-12-10"
        onClose={vi.fn()}
        onFollowUpSubmitted={onFollowUpSubmitted}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText(/同城均分 71.5/)).toBeTruthy()
    })
    fireEvent.click(screen.getByText('跟进记录'))
    await waitFor(() => {
      expect(screen.getByText('提交跟进记录')).toBeTruthy()
    })
    fireEvent.click(screen.getByText('提交跟进记录'))
    await waitFor(() => {
      expect(addSpy).toHaveBeenCalled()
      expect(onFollowUpSubmitted).toHaveBeenCalled()
    })
  })

  it('PrincipalDashboardView 展示多园横向对比卡片', async () => {
    vi.spyOn(statsApi, 'fetchPrincipalScope').mockResolvedValue({
      organId: 1001,
      organName: '示范幼教集团',
      roleLabel: '机构管理者',
      canSwitchGarden: true,
      defaultGardenId: 2001,
      defaultGardenName: '第一分园',
      gardens: [
        { gardenId: 2001, gardenName: '第一分园', cityName: '杭州市' },
        { gardenId: 2002, gardenName: '第二分园', cityName: '宁波市' },
      ],
    })
    vi.spyOn(statsApi, 'fetchPrincipalGardenCompare').mockResolvedValue([
      { gardenId: 2001, gardenName: '第一分园', cityName: '杭州市', classCount: 6, healthScore: 82 },
      { gardenId: 2002, gardenName: '第二分园', cityName: '宁波市', classCount: 4, healthScore: 68 },
    ])
    vi.spyOn(statsApi, 'fetchOrganMatrixRow').mockResolvedValue(sampleOrgan)
    vi.spyOn(statsApi, 'fetchModuleTrend').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchOnlineUserCount').mockResolvedValue(2)
    vi.spyOn(statsApi, 'fetchClassSummary').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchPrincipalModuleBoard').mockResolvedValue({
      tysgTrend: [],
      gcjlTrend: [],
      jncTrend: [],
    })
    vi.spyOn(statsApi, 'fetchTeacherDailyStats').mockResolvedValue({ rows: [], total: 0 })

    render(
      <ThemeModeProvider>
        <PrincipalDashboardView onLogout={vi.fn()} />
      </ThemeModeProvider>,
    )
    await waitFor(() => {
      expect(screen.getByText('旗下分园横向对比')).toBeTruthy()
      expect(screen.getByText('第二分园')).toBeTruthy()
    })
  })

  it('OverviewView 切换筛选条件时重新拉取洞察数据（issues/77 1.1）', async () => {
    const insightsSpy = vi.spyOn(statsApi, 'fetchCockpitInsights')
    const props = {
      active: true,
      trend: [],
      funnel: null,
      spList: [],
      matrix: [sampleOrgan],
      matrixTotal: 1,
      loading: false,
      timeUnit: 'DAY' as const,
    }
    const { rerender } = render(
      <OverviewView
        {...props}
        queryParams={{ salesperson: '张三', endDate: '2026-12-10', timeUnit: 'DAY' }}
      />,
    )
    await waitFor(() => {
      expect(insightsSpy).toHaveBeenCalled()
    })
    const callsAfterFirst = insightsSpy.mock.calls.length

    rerender(
      <OverviewView
        {...props}
        queryParams={{ salesperson: '李四', endDate: '2026-12-10', timeUnit: 'DAY' }}
      />,
    )
    await waitFor(() => {
      expect(insightsSpy.mock.calls.length).toBeGreaterThan(callsAfterFirst)
    })
    const lastCallArg = insightsSpy.mock.calls[insightsSpy.mock.calls.length - 1][0]
    expect(lastCallArg.salesperson).toBe('李四')
  })

  it('PrincipalDashboardView 家长埋点待接入时按真实活跃家长数展示（issues/77 1.2）', async () => {
    vi.spyOn(statsApi, 'fetchPrincipalScope').mockResolvedValue({
      organId: 1001,
      organName: '示范幼教集团',
      roleLabel: '园长',
      canSwitchGarden: false,
      defaultGardenId: 2001,
      defaultGardenName: '第一分园',
      gardens: [{ gardenId: 2001, gardenName: '第一分园' }],
    })
    vi.spyOn(statsApi, 'fetchOrganMatrixRow').mockResolvedValue(sampleOrgan)
    vi.spyOn(statsApi, 'fetchModuleTrend').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchOnlineUserCount').mockResolvedValue(2)
    vi.spyOn(statsApi, 'fetchClassSummary').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchPrincipalModuleBoard').mockResolvedValue({
      tysgTrend: [],
      gcjlTrend: [],
      jncTrend: [],
    })
    vi.spyOn(statsApi, 'fetchTeacherDailyStats').mockResolvedValue({ rows: [], total: 0 })
    // 家长埋点待接入，但用户活跃汇总里有真实家长活跃数 30（beforeEach 已 mock activeParents=30）
    vi.spyOn(statsApi, 'fetchParentEngagement').mockResolvedValue({
      dataStatus: 'PENDING_TRACKING',
      bindRate: 80,
    })

    render(
      <ThemeModeProvider>
        <PrincipalDashboardView onLogout={vi.fn()} />
      </ThemeModeProvider>,
    )
    await waitFor(() => {
      // 有 fallbackActiveParents=30 时不应显示"数据积累中"
      expect(screen.queryByText(/数据积累中/)).toBeNull()
    })
  })

  it('ScreenView 支持退出城市下钻快捷入口', async () => {
    const onCityChange = vi.fn()
    await act(async () => {
      render(
        <ScreenView
          trend={[]}
          funnel={null}
          spList={[]}
          matrix={[sampleOrgan]}
          matrixTotal={1}
          timeUnit="DAY"
          queryParams={{ cityName: '杭州市', timeUnit: 'DAY' }}
          onSelectOrgan={vi.fn()}
          onCityChange={onCityChange}
        />,
      )
    })
    const exitBtn = screen.getByText(/退出城市下钻（杭州市）/)
    fireEvent.click(exitBtn)
    expect(onCityChange).toHaveBeenCalledWith('', true)
  })

  it('resolveViewMode 支持独立 zhjx 及 Phase 1/2 新增视图路由', () => {
    expect(resolveViewMode('zhjx')).toBe('zhjx')
    expect(resolveViewMode('crossModule')).toBe('crossModule')
    expect(resolveViewMode('featureHot')).toBe('featureHot')
    expect(resolveViewMode('onboarding')).toBe('onboarding')
    expect(resolveViewMode('ownerBoard')).toBe('ownerBoard')
    expect(resolveViewMode('chart')).toBe('overview')
    expect(resolveViewMode('content')).toBe('content')
  })

  it('ContentView 渲染内容三卡、智慧教学入口与分园四模块对比矩阵', async () => {
    vi.spyOn(statsApi, 'fetchJncStyleUsage').mockResolvedValue(null as never)
    vi.spyOn(statsApi, 'fetchModuleSemesterCoverage').mockResolvedValue(null as never)
    vi.spyOn(statsApi, 'fetchZhjxOverview').mockResolvedValue({
      totalClicks: 120,
      coveredGardens: 12,
      activeTeachers: 28,
    } as never)
    render(
      <ContentView
        active
        matrix={[sampleOrgan]}
        matrixTotal={1}
        loading={false}
        queryParams={{ startDate: '2026-12-01', endDate: '2026-12-10', timeUnit: 'DAY' }}
        onSelectOrgan={vi.fn()}
        onNavigateView={vi.fn()}
      />,
    )
    expect(screen.getByText('智慧教学周期概况（独立下钻入口）')).toBeTruthy()
    expect(screen.getByText('分园四模块产出对比矩阵')).toBeTruthy()
    await waitFor(() => {
      expect(screen.getByText('第一分园')).toBeTruthy()
    })
  })

  it('ZhjxView 与 Phase 1 三个新视图接口失败时局部降级不白屏', async () => {
    vi.spyOn(statsApi, 'fetchZhjxOverview').mockResolvedValue({
      totalClicks: 120,
      coveredGardens: 12,
      activeTeachers: 28,
    } as never)
    vi.spyOn(statsApi, 'fetchZhjxTabCounts').mockResolvedValue({
      gardenTotal: 0,
      teacherTotal: 0,
      recordTotal: 0,
    } as never)
    vi.spyOn(statsApi, 'fetchZhjxHourlyHeatmap').mockResolvedValue({
      workdayHourly: [],
      weekendHourly: [],
      heatmap: [],
    } as never)
    vi.spyOn(statsApi, 'fetchZhjxContentTree').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchZhjxCourseGardens').mockResolvedValue({ rows: [], total: 0 })
    vi.spyOn(statsApi, 'fetchZhjxCourses').mockRejectedValue(new Error('课程接口失败'))
    vi.spyOn(statsApi, 'fetchModuleBehaviorHot').mockRejectedValue(new Error('模块热度失败'))
    vi.spyOn(statsApi, 'fetchPageBehaviorHot').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchSalespersonSummary').mockRejectedValue(new Error('负责人接口失败'))
    vi.spyOn(statsApi, 'fetchOrganMatrix').mockRejectedValue(new Error('矩阵接口失败'))

    const qp = { startDate: '2026-12-01', endDate: '2026-12-10', timeUnit: 'DAY' as const }
    render(
      <ZhjxView
        active
        matrix={[sampleOrgan]}
        matrixTotal={1}
        loading={false}
        queryParams={qp}
        onSelectOrgan={vi.fn()}
      />,
    )
    await waitFor(() => expect(screen.getByText(/部分智慧教学数据加载异常/)).toBeTruthy())
    cleanup()

    render(<FeatureHotView active queryParams={qp} />)
    await waitFor(() => expect(screen.getByText(/部分热度数据加载异常/)).toBeTruthy())
    cleanup()

    render(<OwnerBoardView active queryParams={qp} />)
    await waitFor(() => expect(screen.getByText(/负责人绩效数据加载异常/)).toBeTruthy())
    cleanup()

    render(<CrossModuleView active queryParams={qp} onSelectOrgan={vi.fn()} />)
    await waitFor(() => expect(screen.getByText(/交叉渗透数据加载异常/)).toBeTruthy())
    cleanup()

    vi.spyOn(statsApi, 'fetchOrganOnboarding').mockRejectedValue(new Error('冷启动接口失败'))
    render(<OnboardingView active queryParams={qp} />)
    await waitFor(() => expect(screen.getByText(/新园冷启动数据加载异常/)).toBeTruthy())
  })

  it('FeatureHotView 与 OwnerBoardView 兼容后端返回 null 的可选字段不崩溃', async () => {
    const qp = { startDate: '2026-12-01', endDate: '2026-12-10', timeUnit: 'DAY' as const }
    vi.spyOn(statsApi, 'fetchModuleBehaviorHot').mockResolvedValue([
      {
        appCode: 10005,
        bizType: null as never,
        bizName: null as never,
        pv: 100,
        uv: 20,
        avgStaySeconds: 120,
        wowDeltaPct: null,
      },
      {
        appCode: 10012,
        bizType: null as never,
        bizName: null as never,
        pv: 50,
        uv: 10,
        avgStaySeconds: null,
        wowDeltaPct: 12.5,
      },
    ])
    vi.spyOn(statsApi, 'fetchPageBehaviorHot').mockResolvedValue([])
    render(<FeatureHotView active queryParams={qp} />)
    await waitFor(() => expect(screen.getAllByText('智慧教学').length).toBeGreaterThanOrEqual(2))
    expect(screen.getByText('+12.5%')).toBeTruthy()
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2)
    cleanup()

    vi.spyOn(statsApi, 'fetchSalespersonSummary').mockResolvedValue([
      {
        salesperson: '张三',
        totalOrgans: 10,
        activeOrgans: 6,
        tierA: 2,
        tierB: 3,
        tierC: 3,
        tierD: 2,
        loginCount: 100,
        zhjxCount: 20,
        tysgCount: 10,
        jncCount: 5,
        gcjlCount: 8,
        followedDCount: 0,
        unfollowedDCount: 2,
        reboundRate7d: null,
      },
    ])
    render(<OwnerBoardView active queryParams={qp} />)
    await waitFor(() => expect(screen.getByText('负责人绩效明细表')).toBeTruthy())
    expect(screen.queryByText('7日回暖率')).toBeNull()
  })

  it('Round 4 回归：zhjx tooltip 无 [object Object]，新园透传真实矩阵，D 级跟进率钳位与热度 Tab 联动', async () => {
    const qp = { startDate: '2026-12-01', endDate: '2026-12-10', timeUnit: 'DAY' as const }
    const hourlyOpt = buildZhjxHourlyOption({
      hourly: [{ hour: 9, clickCount: 42, activeTeachers: 5, durationSeconds: 300 }],
      hourlyHeatmap: null,
      hourlyViewMode: 'all',
      isMobile: false,
    })
    const tooltipFormatter = (hourlyOpt.tooltip as { formatter?: (params: unknown) => string }).formatter!
    const html = tooltipFormatter([{ dataIndex: 0 }])
    expect(html).not.toContain('[object Object]')
    expect(html).toContain('09:00 ~ 09:59')

    const onSelectOrgan = vi.fn()
    vi.spyOn(statsApi, 'fetchOrganOnboarding').mockResolvedValue({
      totalNewOrgans: 2,
      day7ActivatedRate: 50,
      day30FullModuleRate: 50,
      stalledOrganCount: 1,
      milestones: [],
      retentionCompare: [],
      gardens: [
        {
          organId: 101,
          organName: '已入矩阵新园',
          province: '浙江省',
          city: '杭州市',
          salesperson: '张三',
          openedAt: '2026-12-05',
          openedDays: 5,
          classSetupDone: true,
          parentBindDone: true,
          firstContentDone: true,
          firstZhjxDone: true,
          stageStatus: 'ACTIVATED',
        },
        {
          organId: 202,
          organName: '未入矩阵新园',
          province: '浙江省',
          city: '宁波市',
          salesperson: '李四',
          openedAt: '2026-12-06',
          openedDays: 4,
          classSetupDone: true,
          parentBindDone: false,
          firstContentDone: true,
          firstZhjxDone: true,
          stageStatus: 'IN_PROGRESS',
        },
      ],
    })
    const realRow: OrganMatrixRowVO = {
      ...sampleOrgan,
      organId: 101,
      organName: '已入矩阵新园',
      healthScore: 82,
      zhjxCount: 15,
      tysgRecordCount: 9,
      studentCount: 120,
    }
    render(<OnboardingView active queryParams={qp} matrix={[realRow]} onSelectOrgan={onSelectOrgan} />)
    await waitFor(() => expect(screen.getByText('已入矩阵新园')).toBeTruthy())
    fireEvent.click(screen.getByText('已入矩阵新园'))
    expect(onSelectOrgan).toHaveBeenLastCalledWith(realRow)
    fireEvent.click(screen.getByText('未入矩阵新园'))
    const fallbackCall = onSelectOrgan.mock.calls[1][0] as OrganMatrixRowVO
    expect(fallbackCall.zhjxCount).toBe(0)
    expect(fallbackCall.tysgRecordCount).toBe(0)
    expect(fallbackCall.studentCount).toBeUndefined()
    cleanup()

    vi.spyOn(statsApi, 'fetchSalespersonSummary').mockResolvedValue([
      {
        salesperson: '王五',
        totalOrgans: 10,
        activeOrgans: 8,
        tierA: 3,
        tierB: 3,
        tierC: 2,
        tierD: 2,
        loginCount: 80,
        zhjxCount: 20,
        tysgCount: 10,
        jncCount: 5,
        gcjlCount: 4,
        followedDCount: 5,
        unfollowedDCount: 0,
      },
    ])
    render(<OwnerBoardView active queryParams={qp} />)
    await waitFor(() => expect(screen.getByText('100.0%')).toBeTruthy())
    expect(screen.getByText('已跟进 5 / 当前 D 级 2 所')).toBeTruthy()
    cleanup()

    const hotSpy = vi.spyOn(statsApi, 'fetchModuleBehaviorHot').mockResolvedValue([
      { appCode: 10005, bizType: 'M1', bizName: '模块一', pv: 100, uv: 20 },
      { appCode: 10012, bizType: 'M2', bizName: '模块二', pv: 30, uv: 5 },
    ])
    vi.spyOn(statsApi, 'fetchPageBehaviorHot').mockResolvedValue([
      { appCode: 10005, bizType: 'P1', bizName: '页面一', pv: 777, uv: 99 },
    ])
    const { rerender } = render(<FeatureHotView active queryParams={qp} refreshKey={0} />)
    await waitFor(() => expect(screen.getByText('130')).toBeTruthy())
    fireEvent.click(screen.getByRole('tab', { name: /页面行为热度/ }))
    await waitFor(() => expect(screen.getByText('Top 10 高频页面')).toBeTruthy())
    expect(screen.getAllByText('777').length).toBeGreaterThanOrEqual(2)
    fireEvent.click(screen.getByText('童影拾光'))
    await waitFor(() => expect(screen.getByText('暂无页面热度数据')).toBeTruthy())
    hotSpy.mockResolvedValue([{ appCode: 10005, bizType: 'M1', bizName: '模块一', pv: 100, uv: 20 }])
    rerender(<FeatureHotView active queryParams={{ ...qp, cityName: '杭州市' }} refreshKey={1} />)
    await waitFor(() => expect(screen.getAllByText('777').length).toBeGreaterThanOrEqual(2))
  })
})
