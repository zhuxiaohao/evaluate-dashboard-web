import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import dayjs from 'dayjs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as statsApi from '../api/statistics'
import FilterBar from './FilterBar'
import OrganHeroHeader from './organ-detail/components/OrganHeroHeader'
import { summarizeSearch } from './SavedViewsMenu'
import RegionView from './views/RegionView'
import OpsView, { resolveFreshness } from './views/OpsView'
import { VIEW_FILTER_CAPABILITIES, supportsHealthTier, type ViewMode } from '../constants/nav'
import type {
  CockpitCityItemVO,
  CockpitInsightsVO,
  OrganMatrixRowVO,
  SyncHistoryVO,
} from '../types/statistics'

const chartMock = vi.hoisted(() => ({
  handlers: [] as Array<((params: Record<string, unknown>) => void) | undefined>,
}))

vi.mock('./dashboard/echarts', () => ({
  getMap: () => ({ mocked: true }),
  registerMap: vi.fn(),
  useEChart: (_option: unknown, onClick?: (params: Record<string, unknown>) => void) => {
    chartMock.handlers.push(onClick)
    return () => undefined
  },
  withMotionPreference: (opt: unknown) => opt,
}))

const baseOrgan: OrganMatrixRowVO = {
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

function makeCity(overrides: Partial<CockpitCityItemVO> & { city: string }): CockpitCityItemVO {
  return {
    province: '浙江省',
    total: 10,
    healthyCount: 8,
    riskCount: 2,
    activeCount: 9,
    totalDeliverables: 300,
    avgHealth: 78,
    ...overrides,
  }
}

function makeInsights(cities: CockpitCityItemVO[]): CockpitInsightsVO {
  return {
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
    cities,
    riskOrgans: [],
    benchmarkOrgans: [],
    scatterPoints: [],
  }
}

function makeHistory(syncTime: string): SyncHistoryVO[] {
  return [
    {
      syncTime,
      days: 7,
      durationMs: 1200,
      status: 'SUCCESS',
      operator: '定时任务',
    },
  ]
}

beforeEach(() => {
  chartMock.handlers.length = 0
  vi.spyOn(statsApi, 'fetchSyncHistory').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchSdkHealthStats').mockResolvedValue([])
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Round 6 深度细节打磨', () => {
  it('P0-1 健康等级能力仅 detail/screen 开启，其余视图下拉不渲染健康等级', async () => {
    const views = Object.keys(VIEW_FILTER_CAPABILITIES) as ViewMode[]
    for (const view of views) {
      expect(VIEW_FILTER_CAPABILITIES[view].healthTier).toBe(supportsHealthTier(view))
      expect(VIEW_FILTER_CAPABILITIES[view].healthTier).toBe(view === 'detail' || view === 'screen')
    }

    const baseProps = {
      compact: true,
      salesperson: undefined,
      salespersonOptions: [],
      onSalespersonChange: vi.fn(),
      cityInput: '',
      onCityChange: vi.fn(),
      dateRange: ['2026-12-01', '2026-12-31'] as [string, string],
      onDateRangeChange: vi.fn(),
      resetKey: 0,
      timeUnit: 'DAY' as const,
      onTimeUnitChange: vi.fn(),
      organInput: '',
      onOrganChange: vi.fn(),
      gardenInput: '',
      onGardenChange: vi.fn(),
      healthTier: undefined,
      onHealthTierChange: vi.fn(),
      activeFilters: [],
      onReset: vi.fn(),
      loading: false,
    }

    render(<FilterBar {...baseProps} capabilities={VIEW_FILTER_CAPABILITIES.overview} />)
    fireEvent.click(screen.getByRole('button', { name: /筛选/ }))
    await waitFor(() => expect(screen.getByText('筛选条件')).toBeTruthy())
    expect(screen.queryByText('健康等级')).toBeNull()
    cleanup()

    render(<FilterBar {...baseProps} capabilities={VIEW_FILTER_CAPABILITIES.detail} />)
    fireEvent.click(screen.getByRole('button', { name: /筛选/ }))
    await waitFor(() => expect(screen.getByText('筛选条件')).toBeTruthy())
    expect(screen.getByText('健康等级')).toBeTruthy()
  })

  it('P1-1 已保存视图摘要将 view/sort/unit/tier 英文枚举映射为中文标签', () => {
    const summary = summarizeSearch('view=crossModule&sort=activeDesc&unit=MONTH&tier=D')
    expect(summary).toBe('视图:四模块交叉渗透 · 排序:综合活跃降序（推荐） · 统计粒度:按月 · 健康等级:D 级')
    expect(summary).not.toContain('crossModule')
    expect(summary).not.toContain('activeDesc')
  })

  it('P1-2 RegionView 首帧骨架、未标注省份提示与失效省份自动复位', async () => {
    let resolveFirst!: (value: CockpitInsightsVO) => void
    const firstPromise = new Promise<CockpitInsightsVO>((resolve) => {
      resolveFirst = resolve
    })
    const firstInsights = makeInsights([
      makeCity({ province: '浙江省', city: '杭州市', total: 10, activeCount: 6 }),
      makeCity({ province: '', city: '未标注城市', total: 5, activeCount: 0 }),
    ])
    const secondInsights = makeInsights([
      makeCity({ province: '江苏省', city: '南京市', total: 8, activeCount: 5 }),
    ])
    vi.spyOn(statsApi, 'fetchCockpitInsights')
      .mockReturnValueOnce(firstPromise)
      .mockResolvedValueOnce(secondInsights)

    const qp = { cityName: '杭州市' }
    const { rerender } = render(<RegionView active queryParams={qp} />)
    expect(document.querySelectorAll('.view-summary-strip .ant-skeleton')).toHaveLength(3)
    expect(document.querySelector('.view-summary-strip')?.textContent).not.toContain('0 家')

    await act(async () => {
      resolveFirst(firstInsights)
    })
    await waitFor(() =>
      expect(document.querySelectorAll('.view-summary-strip .ant-skeleton')).toHaveLength(0),
    )
    const summaryStrip = document.querySelector('.view-summary-strip')
    expect(summaryStrip?.textContent).toContain('覆盖园所：10 家')
    expect(summaryStrip?.textContent).toContain('含未标注省份 5 家')

    const currentMapHandler = chartMock.handlers[chartMock.handlers.length - 3]
    expect(currentMapHandler).toBeTypeOf('function')
    act(() => {
      currentMapHandler?.({ name: '浙江省' })
    })
    await waitFor(() => expect(screen.getByText('当前：浙江省')).toBeTruthy())

    rerender(<RegionView active queryParams={qp} refreshKey={1} />)
    await waitFor(() => expect(screen.queryByText('当前：浙江省')).toBeNull())
    expect(screen.getByText('全国重点城市覆盖园所排行 TOP20')).toBeTruthy()
  })

  it('P2-1 RegionView 城市明细表第 2 页切换搜索词自动归 1', async () => {
    const cities = Array.from({ length: 20 }, (_, index) =>
      makeCity({ city: `城市${String(index + 1).padStart(2, '0')}`, total: 20 - index }),
    )
    vi.spyOn(statsApi, 'fetchCockpitInsights').mockResolvedValue(makeInsights(cities))
    render(<RegionView active queryParams={{}} />)
    await waitFor(() => expect(screen.getByText('城市01')).toBeTruthy())

    const pageTwo = document.querySelector('.ant-pagination-item-2') as HTMLElement
    expect(pageTwo).toBeTruthy()
    fireEvent.click(pageTwo)
    await waitFor(() => expect(document.querySelector('.ant-pagination-item-active')?.textContent).toBe('2'))
    expect(screen.getByText('城市16')).toBeTruthy()

    fireEvent.change(screen.getByPlaceholderText('搜索省份或城市…'), { target: { value: '城市' } })
    await waitFor(() => expect(document.querySelector('.ant-pagination-item-active')?.textContent).toBe('1'))
  })

  it('P1-3 OpsView 埋点接口失败展示告警与重试，无权限时禁用重新同步', async () => {
    const sdkSpy = vi
      .spyOn(statsApi, 'fetchSdkHealthStats')
      .mockRejectedValueOnce(new Error('sdk timeout'))
      .mockResolvedValue([
        {
          appCode: 10001,
          activeUsers: 10,
          pageViewCount: 20,
          pageViewUsers: 5,
          durationMinutes: 3,
          lastActiveTime: '2026-12-27 10:00:00',
        },
      ])
    render(<OpsView active isLoggedIn canManage />)
    await waitFor(() => expect(screen.getByText('埋点健康数据加载失败：sdk timeout')).toBeTruthy())
    fireEvent.click(screen.getByRole('button', { name: /重\s*试/ }))
    await waitFor(() => expect(screen.queryByText('埋点健康数据加载失败：sdk timeout')).toBeNull())
    expect(sdkSpy).toHaveBeenCalledTimes(2)
    const syncBtn = screen.getByRole('button', { name: '重新同步' }) as HTMLButtonElement
    expect(syncBtn.disabled).toBe(false)
    cleanup()

    const triggerSpy = vi.spyOn(statsApi, 'triggerSyncDailyStat')
    render(<OpsView active isLoggedIn canManage={false} />)
    await waitFor(() => {
      expect(screen.getByText('当前账号暂无数据同步权限，请切换具备运维权限的管理员账号')).toBeTruthy()
    })
    const readonlySyncBtn = screen.getByRole('button', { name: '重新同步' }) as HTMLButtonElement
    expect(readonlySyncBtn.disabled).toBe(true)
    expect(triggerSpy).not.toHaveBeenCalled()
  })

  it('P2-3 resolveFreshness 凌晨 00:00–06:00 且滞后 1 天判定 pending，其余场景仍告警', () => {
    const at3am = dayjs('2026-12-27 03:00:00')
    expect(resolveFreshness(makeHistory('2026-12-25 02:00:00'), at3am)).toMatchObject({
      status: 'pending',
      text: '待今日凌晨同步（昨日已产出）',
    })
    expect(resolveFreshness(makeHistory('2026-12-24 02:00:00'), at3am)).toMatchObject({
      status: 'late',
      text: '延迟告警（落后 2 天）',
    })
    expect(resolveFreshness(makeHistory('2026-12-26 02:00:00'), at3am)).toMatchObject({ status: 'ok' })
    expect(resolveFreshness(makeHistory('2026-12-25 02:00:00'), dayjs('2026-12-27 07:00:00'))).toMatchObject({
      status: 'late',
      text: '延迟告警（落后 1 天）',
    })
  })

  it('P2-2 OrganHeroHeader 对未入 T-1 宽表的新园展示提示标签与占位符而非 0 值', () => {
    render(
      <OrganHeroHeader
        organ={{ ...baseOrgan, healthScore: 0, loginCount: 0, _unaggregated: true }}
        benchmark={null}
        siblingGardens={[]}
        organOnlineCount={null}
        onOpenBrief={vi.fn()}
      />,
    )
    expect(screen.getByText('新开园所 · T-1 汇总尚未产出')).toBeTruthy()
    expect(screen.getByText('新开园所尚未纳入 T-1 汇总，暂无可比基线')).toBeTruthy()
    expect(screen.queryByText('0 分')).toBeNull()
    expect(screen.queryByText('0 次')).toBeNull()
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(4)
    cleanup()

    render(
      <OrganHeroHeader
        organ={baseOrgan}
        benchmark={null}
        siblingGardens={[]}
        organOnlineCount={null}
        onOpenBrief={vi.fn()}
      />,
    )
    expect(screen.queryByText('新开园所 · T-1 汇总尚未产出')).toBeNull()
    expect(screen.getByText('82 分')).toBeTruthy()
  })
})
