import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as statsApi from '../api/statistics'
import CommandPaletteModal from './CommandPaletteModal'
import FilterBar from './FilterBar'
import CrossModuleView from './views/CrossModuleView'
import OnboardingView from './views/OnboardingView'
import { METRIC_GLOSSARY } from '../constants/glossary'
import type { OrganMatrixRowVO } from '../types/statistics'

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

function makeRow(
  overrides: Partial<OrganMatrixRowVO> & { organId: number; gardenName: string },
): OrganMatrixRowVO {
  return {
    organName: '测试集团',
    provinceName: '浙江省',
    cityName: '杭州市',
    areaName: '',
    createByName: '',
    salesperson: '张三',
    branchGardenQuantity: 1,
    healthScore: 60,
    healthTier: 'C',
    loginCount: 0,
    zhjxCount: 0,
    tysgRecordCount: 0,
    tysgPhotoCount: 0,
    tysgVideoCount: 0,
    jncPageCount: 0,
    jncAiCount: 0,
    gcjlCount: 0,
    ...overrides,
  }
}

beforeEach(() => {
  vi.restoreAllMocks()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Round 5 深度细节打磨', () => {
  it('CrossModuleView 点击矩阵单元格精确筛选交叉组合，并可清空/联动 KPI 卡', async () => {
    const rowA = makeRow({ organId: 1, gardenName: '园A', tysgRecordCount: 10 })
    const rowB = makeRow({ organId: 2, gardenName: '园B', tysgRecordCount: 10, gcjlCount: 5 })
    const rowC = makeRow({ organId: 3, gardenName: '园C', gcjlCount: 8 })
    vi.spyOn(statsApi, 'fetchOrganMatrix').mockResolvedValue({ rows: [rowA, rowB, rowC], total: 3 })

    render(<CrossModuleView active queryParams={{}} onSelectOrgan={vi.fn()} />)
    await waitFor(() => expect(screen.getByText(/精准交叉推广名单/)).toBeTruthy())

    const cell = screen.getByTitle(/已用童影拾光的 2 所园中，有 1 所同时使用观察记录/)
    expect(cell.getAttribute('aria-pressed')).toBe('false')
    fireEvent.click(cell)

    expect(cell.getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelectorAll('.cross-matrix__cell--selected')).toHaveLength(1)
    expect(document.body.textContent).toContain('已选交叉组合：已用童影拾光 · 缺观察记录')
    expect(screen.getByText('园A')).toBeTruthy()
    expect(screen.queryByText('园B')).toBeNull()
    expect(screen.queryByText('园C')).toBeNull()

    fireEvent.click(screen.getByText('高潜推广（童影缺智慧教学）').closest('button') as HTMLButtonElement)
    await waitFor(() => {
      expect(document.body.textContent).toContain('已选交叉组合：已用童影拾光 · 缺智慧教学')
      expect(screen.getByText('园A')).toBeTruthy()
      expect(screen.getByText('园B')).toBeTruthy()
    })
    expect(document.querySelectorAll('.cross-matrix__cell--selected')).toHaveLength(1)
  })

  it('CrossModuleView 第 2 页拉取失败时显式告警且保留部分聚合样本', async () => {
    const matrixSpy = vi.spyOn(statsApi, 'fetchOrganMatrix').mockImplementation(async (params) => {
      if (params.pageNum === 2) throw new Error('page 2 failed')
      if (params.pageNum === 3) return { rows: [makeRow({ organId: 4, gardenName: '园D' })], total: 401 }
      return { rows: [makeRow({ organId: 1, gardenName: '园A', tysgRecordCount: 1 })], total: 401 }
    })

    render(<CrossModuleView active queryParams={{}} onSelectOrgan={vi.fn()} />)
    await waitFor(
      () =>
        expect(screen.getByText(/有 1 页矩阵明细拉取失败，当前聚合样本可能不完整，请点击重试/)).toBeTruthy(),
      { timeout: 5000 },
    )
    expect(matrixSpy).toHaveBeenCalled()
  })

  it('OnboardingView 请求仅携带生效字段，点击停滞预警 KPI 卡筛出 STALLED 园所', async () => {
    const onboardingSpy = vi.spyOn(statsApi, 'fetchOrganOnboarding').mockResolvedValue({
      totalNewOrgans: 2,
      day7ActivatedRate: 50,
      day30FullModuleRate: 50,
      stalledOrganCount: 1,
      milestones: [],
      retentionCompare: [],
      gardens: [
        {
          organId: 10,
          organName: '停滞园',
          province: '浙江省',
          city: '杭州市',
          salesperson: '张三',
          openedAt: '2026-12-05',
          openedDays: 10,
          classSetupDone: false,
          parentBindDone: false,
          firstContentDone: false,
          firstZhjxDone: false,
          stageStatus: 'STALLED',
        },
        {
          organId: 11,
          organName: '达标园',
          province: '浙江省',
          city: '杭州市',
          salesperson: '李四',
          openedAt: '2026-12-01',
          openedDays: 14,
          classSetupDone: true,
          parentBindDone: true,
          firstContentDone: true,
          firstZhjxDone: true,
          stageStatus: 'ACTIVATED',
        },
      ],
    })
    const queryParams = {
      startDate: '2026-12-01',
      endDate: '2026-12-10',
      timeUnit: 'DAY' as const,
      cityName: '杭州市',
    }

    render(<OnboardingView active queryParams={queryParams} />)
    await waitFor(() => expect(screen.getByText('停滞园')).toBeTruthy())
    expect(onboardingSpy).toHaveBeenCalledTimes(1)
    const sent = onboardingSpy.mock.calls[0][0]
    expect(sent.startDate).toBeUndefined()
    expect(sent.endDate).toBeUndefined()
    expect(sent.timeUnit).toBeUndefined()
    expect(sent.cityName).toBe('杭州市')
    expect(sent.windowDays).toBe(30)

    const stalledCard = screen.getByText('冷启动停滞预警').closest('button') as HTMLButtonElement
    fireEvent.click(stalledCard)
    await waitFor(() => {
      expect(stalledCard.getAttribute('aria-pressed')).toBe('true')
      expect(screen.getByText('停滞园')).toBeTruthy()
      expect(screen.queryByText('达标园')).toBeNull()
      expect(document.body.textContent).toContain('当前筛选：冷启动停滞')
    })
  })

  it('FilterBar 按视图能力隐藏日期条与抽屉内无效筛选项并展示提示胶囊', async () => {
    render(
      <FilterBar
        compact
        capabilities={{ dateRange: false, timeUnit: false, healthTier: false }}
        salesperson={undefined}
        salespersonOptions={[]}
        onSalespersonChange={vi.fn()}
        cityInput=""
        onCityChange={vi.fn()}
        dateRange={['2026-12-01', '2026-12-10']}
        onDateRangeChange={vi.fn()}
        resetKey={0}
        timeUnit="DAY"
        onTimeUnitChange={vi.fn()}
        organInput=""
        onOrganChange={vi.fn()}
        gardenInput=""
        onGardenChange={vi.fn()}
        healthTier={undefined}
        onHealthTierChange={vi.fn()}
        activeFilters={[{ key: 'date', label: '周期：2026-12-01 ~ 2026-12-10', onClear: vi.fn() }]}
        onReset={vi.fn()}
        loading={false}
      />,
    )
    expect(screen.getByText('当前视图使用页内观察窗口')).toBeTruthy()
    expect(screen.queryByText('近7天')).toBeNull()
    expect(screen.queryByText(/周期：/)).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /筛选/ }))
    await waitFor(() => expect(screen.getByText('筛选条件')).toBeTruthy())
    expect(screen.queryByText('统计粒度')).toBeNull()
    expect(screen.queryByText('统计周期')).toBeNull()
    expect(screen.queryByText('健康等级')).toBeNull()
  })

  it('CommandPalette 搜索「智慧教学」仅返回一条主视图入口', async () => {
    render(
      <CommandPaletteModal
        open
        onOpenChange={vi.fn()}
        onSelectView={vi.fn()}
        onOpenGlossary={vi.fn()}
        isDark={false}
        onToggleTheme={vi.fn()}
      />,
    )
    const input = screen.getByLabelText('全局命令搜索')
    fireEvent.change(input, { target: { value: '智慧教学' } })
    await waitFor(() => {
      const options = screen.getAllByRole('option')
      const matched = options.filter((option) => option.textContent?.includes('智慧教学'))
      expect(matched).toHaveLength(1)
      expect(matched[0].textContent).toContain('智慧教学与雷达')
    })
  })

  it('指标口径补齐深度运营分析分组与 6 条标准词条', () => {
    const group = METRIC_GLOSSARY.find(
      (item) => item.title === '深度运营分析（交叉渗透 / 热度 / 冷启动 / 负责人）',
    )
    expect(group).toBeTruthy()
    expect(group?.entries).toHaveLength(6)
    const terms = group?.entries.map((entry) => entry.term) ?? []
    expect(terms).toContain('4×4 模块共现渗透率')
    expect(terms).toContain('低频 / 僵尸功能判定阈值')
    expect(terms).toContain('冷启动停滞预警口径')
  })
})
