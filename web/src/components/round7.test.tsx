import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { message } from 'antd'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as statsApi from '../api/statistics'
import { useDashboardCoreData } from '../app/hooks/useDashboardCoreData'
import { CSS_PALETTE, roleTextColorCss } from '../constants/theme'
import type { OrganMatrixRowVO } from '../types/statistics'
import type { PeriodPair } from '../utils/comparePeriod'
import { downloadCsv } from '../utils/download'
import ActiveUsersDrawer from './dashboard/ActiveUsersDrawer'
import CompareDimensionTabs from './dashboard/compare/CompareDimensionTabs'
import DetailMatrixView from './DetailMatrixView'
import CompareDashboardView from './CompareDashboardView'
import GardenLoginSection from './GardenLoginSection'

vi.mock('../utils/download', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/download')>()
  return {
    ...actual,
    downloadCsv: vi.fn(),
    downloadBlob: vi.fn(),
  }
})

const csvMock = vi.mocked(downloadCsv)

const summaryRows = [
  {
    gardenId: 2001,
    gardenName: '第一分园',
    salesperson: '张三',
    teacherLoginCount: 12,
    parentLoginCount: 30,
    teacherLoginDays: 48,
    parentLoginDays: 90,
    firstLoginDate: '2026-11-15',
    lastLoginDate: '2026-12-12',
  },
]

const maskedUsers = [
  {
    userId: 11,
    userName: '李*',
    userPhone: '138****1234',
    roleType: 'TEACHER',
    activeDays: 9,
    firstActiveTime: '2026-11-15 08:10:00',
    lastActiveTime: '2026-12-12 17:30:00',
  },
  {
    userId: 12,
    userName: '王*',
    userPhone: '139****5678',
    roleType: 'PARENT',
    activeDays: 3,
    firstActiveTime: '2026-12-01 09:00:00',
    lastActiveTime: '2026-12-10 20:00:00',
  },
]

const sampleMatrixRow: OrganMatrixRowVO = {
  organId: 1001,
  gardenId: 2001,
  organName: '示范幼教集团',
  gardenName: '第一分园',
  provinceName: '浙江省',
  cityName: '杭州市',
  areaName: '西湖区',
  createByName: '管理员',
  salesperson: '张三',
  branchGardenQuantity: 2,
  healthScore: 82,
  healthTier: 'A',
  teacherCount: 20,
  studentCount: 150,
  loginCount: 80,
  zhjxCount: 40,
  tysgRecordCount: 15,
  tysgPhotoCount: 30,
  tysgVideoCount: 5,
  jncPageCount: 25,
  jncAiCount: 6,
  gcjlCount: 18,
}

const samplePeriodPair: PeriodPair = {
  currStart: '2026-12-01',
  currEnd: '2026-12-20',
  prevStart: '2026-11-11',
  prevEnd: '2026-11-30',
  currDays: 20,
  prevDays: 20,
  isEqualLength: true,
}

const summarySpy = () => vi.spyOn(statsApi, 'fetchGardenLoginSummary')
const usersSpy = () => vi.spyOn(statsApi, 'fetchGardenLoginUsersPage')

const GUEST_WARNING = '游客体验模式暂不支持导出，请登录正式账号'

async function expectNewWarning(baseline: number) {
  await waitFor(() => {
    const notices = Array.from(document.querySelectorAll('.ant-message-notice'))
    expect(notices.length).toBeGreaterThan(baseline)
    expect(notices[notices.length - 1]?.textContent ?? '').toContain(GUEST_WARNING)
  })
}

afterEach(() => {
  cleanup()
  message.destroy()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

describe('Round 7 深度细节打磨', () => {
  it('P0-2 游客只读态综合汇报包拦截：提示只读且不发起导出请求', async () => {
    const exportSpy = vi.spyOn(statsApi, 'exportExecutivePack').mockResolvedValue(new Blob(['x']))
    const { result } = renderHook(() =>
      useDashboardCoreData({
        portalMode: 'platform',
        hasToken: true,
        canManage: false,
        viewMode: 'gardenLogin',
        queryParams: {},
        pageNum: 1,
        pageSize: 20,
        sortBy: 'activeDesc',
        onlyUnfollowed: false,
        onlyMultiGarden: false,
        onlyStarred: false,
        starredOrgans: [],
        setPageNum: vi.fn(),
      }),
    )
    const baseline = document.querySelectorAll('.ant-message-notice').length
    act(() => result.current.handleExportPack())
    await expectNewWarning(baseline)
    expect(exportSpy).not.toHaveBeenCalled()
  })

  it('P0-2 游客只读态周期对比导出拦截：提示只读且不调用导出接口', async () => {
    const periodSpy = vi.spyOn(statsApi, 'fetchPeriodCompare').mockResolvedValue({
      currTrend: [],
      prevTrend: [],
      currActTrend: [],
      prevActTrend: [],
    })
    vi.spyOn(statsApi, 'fetchJncStyleUsage').mockResolvedValue({ semesters: [] } as never)
    vi.spyOn(statsApi, 'fetchModuleSemesterCoverage').mockResolvedValue({ semesters: [] } as never)
    const exportSpy = vi.spyOn(statsApi, 'exportPeriodCompare').mockResolvedValue(new Blob(['x']))

    render(
      <CompareDashboardView
        active
        dateRange={['2026-12-01', '2026-12-20']}
        timeUnit="DAY"
        queryParams={{}}
        canManage={false}
        onSelectOrgan={vi.fn()}
      />,
    )
    await waitFor(() => expect(periodSpy).toHaveBeenCalled())
    const baseline = document.querySelectorAll('.ant-message-notice').length
    fireEvent.click(screen.getByText('导出对比 Excel'))
    await expectNewWarning(baseline)
    expect(exportSpy).not.toHaveBeenCalled()
  })

  it('P0-3 明细矩阵 CSV 导出补齐童影拾光/观察记录/成长档案/智慧教学/AI 七列', async () => {
    render(
      <DetailMatrixView
        spList={[]}
        trend={[]}
        matrix={[sampleMatrixRow]}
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
        sortBy="activeDesc"
        pageNum={1}
        pageSize={20}
        queryParams={{}}
        isLoggedIn
        onToggleStar={vi.fn()}
        onSelectOrgan={vi.fn()}
        onToggleSalesperson={vi.fn()}
        onOnlyUnfollowedChange={vi.fn()}
        onOnlyMultiGardenChange={vi.fn()}
        onOnlyStarredChange={vi.fn()}
        onHealthTierChange={vi.fn()}
        onSortByChange={vi.fn()}
        onPageChange={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByText('导出').closest('button') as HTMLButtonElement)
    fireEvent.click(await screen.findByText('导出当前页 CSV'))
    await waitFor(() => expect(csvMock).toHaveBeenCalledTimes(1))
    const [, columns] = csvMock.mock.calls[0] as unknown as [
      OrganMatrixRowVO[],
      Array<{ title: string; render: (row: OrganMatrixRowVO) => unknown }>,
      string,
    ]
    const titles = columns.map((column) => column.title)
    expect(titles).toEqual([
      '所属机构',
      '园所',
      '负责人',
      '城市',
      '健康分',
      '健康等级',
      '登录次数',
      '在职教师',
      '童影拾光动态',
      '童影拾光照片',
      '童影拾光视频',
      '观察记录',
      '成长档案页数',
      '智慧教学互动',
      '智能辅教 AI',
    ])
    const values = columns.slice(8).map((column) => column.render(sampleMatrixRow))
    expect(values).toEqual([15, 30, 5, 18, 25, 40, 6])
  })

  it('P0-2 游客只读态明细矩阵导出拦截：提示只读且不导出 CSV', async () => {
    render(
      <DetailMatrixView
        spList={[]}
        trend={[]}
        matrix={[sampleMatrixRow]}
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
        sortBy="activeDesc"
        pageNum={1}
        pageSize={20}
        queryParams={{}}
        isLoggedIn={false}
        onToggleStar={vi.fn()}
        onSelectOrgan={vi.fn()}
        onToggleSalesperson={vi.fn()}
        onOnlyUnfollowedChange={vi.fn()}
        onOnlyMultiGardenChange={vi.fn()}
        onOnlyStarredChange={vi.fn()}
        onHealthTierChange={vi.fn()}
        onSortByChange={vi.fn()}
        onPageChange={vi.fn()}
      />,
    )
    const baseline = document.querySelectorAll('.ant-message-notice').length
    fireEvent.click(screen.getByText('导出').closest('button') as HTMLButtonElement)
    fireEvent.click(await screen.findByText('导出当前页 CSV'))
    await expectNewWarning(baseline)
    expect(csvMock).not.toHaveBeenCalled()
  })

  it('P1-1 教师/家长角色文字统一走 CSS 语义变量，随深浅主题自动提亮', async () => {
    expect(roleTextColorCss('TEACHER')).toBe(CSS_PALETTE.info)
    expect(roleTextColorCss('PARENT')).toBe(CSS_PALETTE.teal)
    expect(roleTextColorCss('UNKNOWN')).toBe(CSS_PALETTE.muted)

    summarySpy().mockResolvedValue(summaryRows)
    usersSpy().mockResolvedValue({ rows: maskedUsers, total: maskedUsers.length })
    render(<GardenLoginSection query={{ startDate: '2026-11-14', endDate: '2026-12-13' }} />)
    const viewButton = await screen.findAllByRole('button', { name: '查看活跃名单' })
    fireEvent.click(viewButton[0])
    await screen.findByText('李*')
    const gardenRoleSpans = Array.from(document.querySelectorAll('.ant-drawer .ant-table-tbody span'))
    const teacherSpan = gardenRoleSpans.find((node) => node.textContent === '教师')
    const parentSpan = gardenRoleSpans.find((node) => node.textContent === '家长')
    expect(teacherSpan?.getAttribute('style')).toContain(CSS_PALETTE.info)
    expect(parentSpan?.getAttribute('style')).toContain(CSS_PALETTE.teal)
    cleanup()
    message.destroy()

    vi.spyOn(statsApi, 'fetchActiveUserDetail').mockResolvedValue({
      total: 2,
      rows: [
        {
          userId: 1,
          userName: '张*',
          roleType: 'TEACHER',
          gardenName: '示范幼儿园',
          activeDays: 7,
          activeCount: 42,
          durationMinutes: 96,
          loginCount: 9,
          loginDays: 6,
        },
        {
          userId: 2,
          userName: '李*',
          roleType: 'PARENT',
          gardenName: '示范幼儿园',
          activeDays: 2,
          activeCount: 5,
          durationMinutes: 12,
          loginCount: 2,
          loginDays: 2,
        },
      ],
    })
    render(<ActiveUsersDrawer open onClose={() => undefined} range="DAY" statDate="2026-12-13" />)
    await screen.findByText('张*')
    const activeRoleSpans = Array.from(document.querySelectorAll('.ant-drawer .ant-table-tbody span'))
    const activeTeacher = activeRoleSpans.find((node) => node.textContent === '教师')
    const activeParent = activeRoleSpans.find((node) => node.textContent === '家长')
    expect(activeTeacher?.getAttribute('style')).toContain(CSS_PALETTE.info)
    expect(activeParent?.getAttribute('style')).toContain(CSS_PALETTE.teal)
  })

  it('P1-2 园所登录用户抽屉接口失败展示告警条与重试按钮，重试后恢复列表', async () => {
    summarySpy().mockResolvedValue(summaryRows)
    const fetchUsers = usersSpy()
    fetchUsers
      .mockRejectedValueOnce(new Error('用户明细服务不可用'))
      .mockResolvedValue({ rows: maskedUsers, total: maskedUsers.length })
    render(<GardenLoginSection query={{ startDate: '2026-11-14', endDate: '2026-12-13' }} />)
    const viewButton = await screen.findAllByRole('button', { name: '查看活跃名单' })
    fireEvent.click(viewButton[0])
    expect(await screen.findByText('登录用户明细加载失败：用户明细服务不可用')).toBeTruthy()
    expect(screen.queryByText('138****1234')).toBeNull()
    expect(screen.getByRole('button', { name: /重\s*试/ })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /重\s*试/ }))
    expect(await screen.findByText('138****1234')).toBeTruthy()
    expect(fetchUsers).toHaveBeenCalledTimes(2)
  })

  it('P1-2 周期对比分园异动榜接口失败展示告警条与重试按钮', async () => {
    const organSpy = vi.spyOn(statsApi, 'fetchOrganComparePage')
    organSpy.mockRejectedValueOnce(new Error('分园对比服务不可用')).mockResolvedValue({ rows: [], total: 0 })
    render(
      <CompareDimensionTabs
        queryParams={{}}
        periodPair={samplePeriodPair}
        currSalespersons={[]}
        prevSalespersons={[]}
        currCities={[]}
        prevCities={[]}
        refreshKey={0}
        onSelectOrgan={vi.fn()}
      />,
    )
    expect(await screen.findByText('园所异动榜加载失败：分园对比服务不可用')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /重\s*试/ }))
    await waitFor(() => expect(organSpy).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByText(/园所异动榜加载失败/)).toBeNull())
  })

  it('P1-3 园所登录首帧展示 KPI 骨架而非 0 所 / 0.0%', async () => {
    let resolveSummary!: (value: typeof summaryRows) => void
    summarySpy().mockReturnValue(
      new Promise((resolve) => {
        resolveSummary = resolve
      }),
    )
    render(<GardenLoginSection />)
    const skeletons = document.querySelectorAll('.kpi-card .ant-skeleton')
    expect(skeletons.length).toBeGreaterThanOrEqual(4)
    const gridText = document.querySelector('.kpi-grid')?.textContent ?? ''
    expect(gridText).not.toContain('0 所')
    expect(gridText).not.toContain('0.0%')
    await act(async () => {
      resolveSummary(summaryRows)
    })
    await waitFor(() => expect(document.querySelectorAll('.kpi-card .ant-skeleton')).toHaveLength(0))
    expect(screen.getByText('第一分园')).toBeTruthy()
  })

  it('P2-1 周期对比自定义基线未选日期时给出提示并联动刷新回调', async () => {
    vi.spyOn(statsApi, 'fetchPeriodCompare').mockResolvedValue({
      currTrend: [],
      prevTrend: [],
      currActTrend: [],
      prevActTrend: [],
    })
    vi.spyOn(statsApi, 'fetchJncStyleUsage').mockResolvedValue({ semesters: [] } as never)
    vi.spyOn(statsApi, 'fetchModuleSemesterCoverage').mockResolvedValue({ semesters: [] } as never)
    const onLoadingChange = vi.fn()
    const onLoaded = vi.fn()

    render(
      <CompareDashboardView
        active
        dateRange={['2026-12-01', '2026-12-20']}
        timeUnit="DAY"
        queryParams={{}}
        canManage
        onLoadingChange={onLoadingChange}
        onLoaded={onLoaded}
        onSelectOrgan={vi.fn()}
      />,
    )
    await waitFor(() => expect(onLoaded).toHaveBeenCalled())
    expect(onLoadingChange).toHaveBeenCalledWith(true)
    expect(onLoadingChange).toHaveBeenLastCalledWith(false)

    fireEvent.click(screen.getByText('自定义区间'))
    expect(await screen.findByText('请选择自定义对比基线的起止日期，未选择前暂按环比上期对比')).toBeTruthy()
  })

  it('P2-2 抽屉打开期间全局日期变更自动重拉用户明细并回到第 1 页', async () => {
    summarySpy().mockResolvedValue(summaryRows)
    const fetchUsers = usersSpy().mockResolvedValue({ rows: maskedUsers, total: 25 })
    const { rerender } = render(
      <GardenLoginSection query={{ startDate: '2026-11-14', endDate: '2026-12-13' }} />,
    )
    const viewButton = await screen.findAllByRole('button', { name: '查看活跃名单' })
    fireEvent.click(viewButton[0])
    await screen.findByText('李*')
    const pageTwo = document.querySelector('.ant-drawer .ant-pagination-item-2') as HTMLElement
    expect(pageTwo).toBeTruthy()
    fireEvent.click(pageTwo)
    await waitFor(() =>
      expect(fetchUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ gardenId: 2001, pageNum: 2 }),
        expect.any(Object),
      ),
    )

    rerender(<GardenLoginSection query={{ startDate: '2026-12-01', endDate: '2026-12-31' }} />)
    await waitFor(() =>
      expect(fetchUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({
          gardenId: 2001,
          startDate: '2026-12-01',
          endDate: '2026-12-31',
          pageNum: 1,
        }),
        expect.any(Object),
      ),
    )
  })
})
