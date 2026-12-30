/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import GardenLoginSection from './GardenLoginSection'
import * as statsApi from '../api/statistics'

vi.mock('../api/statistics', () => ({
  fetchGardenLoginSummary: vi.fn(),
  fetchGardenLoginUsersPage: vi.fn(),
}))

const fetchSummary = vi.mocked(statsApi.fetchGardenLoginSummary)
const fetchUsersPage = vi.mocked(statsApi.fetchGardenLoginUsersPage)

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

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
  {
    gardenId: 2002,
    gardenName: '第二分园',
    salesperson: '未分配',
    teacherLoginCount: 0,
    parentLoginCount: 8,
    teacherLoginDays: 0,
    parentLoginDays: 20,
    firstLoginDate: '2026-12-01',
    lastLoginDate: '2026-12-10',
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

describe('GardenLoginSection 园所登录用户模块', () => {
  it('按日期筛选加载汇总并展示园所、人数与人天', async () => {
    fetchSummary.mockResolvedValue(summaryRows)
    const query = { startDate: '2026-11-14', endDate: '2026-12-13', salesperson: '张三' }

    render(<GardenLoginSection query={query} />)

    await waitFor(() => {
      expect(fetchSummary).toHaveBeenCalledWith(
        expect.objectContaining({ startDate: '2026-11-14', endDate: '2026-12-13', salesperson: '张三' }),
        expect.any(Object),
      )
    })
    expect(screen.getByText('第一分园')).toBeTruthy()
    expect(screen.getByText('教师活跃园所')).toBeTruthy()
    expect(screen.getByText('家长活跃园所')).toBeTruthy()
    expect(
      screen.getAllByText((_content, element) => element?.textContent === '12 人 · 48 人天').length,
    ).toBeGreaterThan(0)
    expect(screen.queryByText('所选周期内该园无登录记录')).toBeNull()
  })

  it('无数据时展示空态而非报错', async () => {
    fetchSummary.mockResolvedValue([])
    render(<GardenLoginSection />)
    await waitFor(() => {
      expect(screen.getByText('当前范围内暂无活跃记录')).toBeTruthy()
    })
    expect(screen.queryByText('教师登录园所')).toBeNull()
  })

  it('接口失败时展示失败态', async () => {
    fetchSummary.mockRejectedValue(new Error('500'))
    render(<GardenLoginSection />)
    await waitFor(() => {
      expect(screen.getByText('活跃数据加载失败')).toBeTruthy()
    })
  })

  it('点开名单抽屉按脱敏数据展示，并切换教师/家长 Tab 重新取数', async () => {
    fetchSummary.mockResolvedValue(summaryRows)
    fetchUsersPage.mockResolvedValue({ rows: maskedUsers, total: maskedUsers.length })

    render(<GardenLoginSection query={{ startDate: '2026-11-14', endDate: '2026-12-13' }} />)
    const viewButton = await screen.findAllByRole('button', { name: '查看活跃名单' })
    fireEvent.click(viewButton[0])

    await waitFor(() => {
      expect(fetchUsersPage).toHaveBeenCalledWith(
        expect.objectContaining({
          gardenId: 2001,
          startDate: '2026-11-14',
          endDate: '2026-12-13',
          roleType: 'ALL',
          pageNum: 1,
          pageSize: 10,
        }),
        expect.any(Object),
      )
    })
    expect(await screen.findByText('李*')).toBeTruthy()
    expect(screen.getByText('138****1234')).toBeTruthy()
    expect(screen.getByText('王*')).toBeTruthy()

    fireEvent.click(screen.getByRole('tab', { name: '家长' }))
    await waitFor(() => {
      expect(fetchUsersPage).toHaveBeenLastCalledWith(
        expect.objectContaining({ gardenId: 2001, roleType: 'PARENT', pageNum: 1 }),
        expect.any(Object),
      )
    })
  })

  it('表格内搜索只过滤列表，KPI 仍按全量口径展示', async () => {
    fetchSummary.mockResolvedValue(summaryRows)
    const { container } = render(<GardenLoginSection />)
    await screen.findByText('第二分园')

    const kpiValue = (label: string) => {
      const card = Array.from(container.querySelectorAll('.kpi-card')).find(
        (node) => node.querySelector('.kpi-label')?.textContent === label,
      )
      return card?.querySelector('.kpi-card__value')?.textContent ?? ''
    }
    expect(kpiValue('教师活跃人数')).toContain('12')

    const search = screen.getByRole('textbox', { name: '搜索园所名称' })
    fireEvent.change(search, { target: { value: '第二' } })

    await waitFor(() => {
      expect(screen.queryByText('第一分园')).toBeNull()
    })
    expect(screen.getByText('第二分园')).toBeTruthy()
    expect(screen.getByText('匹配 1 / 2 所')).toBeTruthy()
    expect(kpiValue('教师活跃人数')).toContain('12')

    fireEvent.change(search, { target: { value: '' } })
    expect(screen.getByText('第一分园')).toBeTruthy()
    expect(screen.queryByText('匹配 1 / 2 所')).toBeNull()
  })

  it('超过每页条数时分页生效，翻页展示剩余园所', async () => {
    const manyRows = Array.from({ length: 25 }, (_, index) => ({
      ...summaryRows[0],
      gardenId: 3000 + index,
      gardenName: `测试园所${String(index + 1).padStart(2, '0')}`,
    }))
    fetchSummary.mockResolvedValue(manyRows)
    const { container } = render(<GardenLoginSection />)
    await screen.findByText('测试园所01')

    expect(screen.getByText('测试园所20')).toBeTruthy()
    expect(screen.queryByText('测试园所21')).toBeNull()

    const pageItems = container.querySelectorAll('.ant-pagination-item')
    expect(pageItems.length).toBeGreaterThanOrEqual(2)
    fireEvent.click(pageItems[1])

    await waitFor(() => {
      expect(screen.getByText('测试园所21')).toBeTruthy()
    })
    expect(screen.queryByText('测试园所01')).toBeNull()
  })

  it('展示表格终端分布列及名单抽屉双端/PC/小程序/未分端标签', async () => {
    fetchSummary.mockResolvedValue([
      { ...summaryRows[0], pcUsers: 28, mpUsers: 19, dualUsers: 5 },
      summaryRows[1],
    ])
    fetchUsersPage.mockResolvedValue({
      rows: [
        { ...maskedUsers[0], pcActive: 1, mpActive: 1 },
        { ...maskedUsers[1], pcActive: 0, mpActive: 1 },
        { ...maskedUsers[0], userId: 13, userName: '赵*', pcActive: 1, mpActive: 0 },
        { ...maskedUsers[1], userId: 14, userName: '钱*', pcActive: 0, mpActive: 0 },
      ],
      total: 4,
    })

    render(<GardenLoginSection />)
    expect(await screen.findByText('PC 28 · 小程序 19')).toBeTruthy()
    expect(screen.getByText('—')).toBeTruthy()

    const viewButton = await screen.findAllByRole('button', { name: '查看活跃名单' })
    fireEvent.click(viewButton[0])
    expect(await screen.findByText('双端')).toBeTruthy()
    expect(screen.getByText('小程序')).toBeTruthy()
    expect(screen.getByText('PC')).toBeTruthy()
    expect(screen.getByText('未分端')).toBeTruthy()
  })
})
