/* @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import ActiveUsersDrawer from './ActiveUsersDrawer'
import * as statsApi from '../../api/statistics'

vi.mock('../../api/statistics', () => ({
  fetchActiveUserDetail: vi.fn(),
}))

const fetchActiveUserDetail = vi.mocked(statsApi.fetchActiveUserDetail)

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

describe('ActiveUsersDrawer 活跃明细', () => {
  it('展示登录次数、活跃天数与口径说明，并按 range 取对应窗口', async () => {
    fetchActiveUserDetail.mockResolvedValue({
      total: 2,
      rows: [
        {
          userId: 1,
          userName: '张*',
          userPhone: '138****1234',
          roleType: 'TEACHER',
          gardenName: '示范幼儿园',
          activeDays: 7,
          activeCount: 42,
          durationMinutes: 96,
          loginCount: 9,
          loginDays: 6,
          firstActiveTime: '2026-12-07 08:30:00',
          lastActiveTime: '2026-12-13 21:02:00',
        },
        {
          userId: 2,
          userName: '李*',
          roleType: 'PARENT',
          gardenName: '示范幼儿园',
          activeDays: 2,
          activeCount: 5,
          durationMinutes: 12,
          loginCount: 0,
          loginDays: 0,
        },
      ],
    })

    render(<ActiveUsersDrawer open onClose={() => {}} range="WEEK" statDate="2026-12-13" />)

    expect(await screen.findByText('张*')).toBeTruthy()
    expect(screen.getByText('9 次')).toBeTruthy()
    expect(screen.getByText('7 天')).toBeTruthy()
    expect(screen.getByText(/2026-12-07 ~ 2026-12-13/)).toBeTruthy()
    expect(fetchActiveUserDetail).toHaveBeenLastCalledWith(
      expect.objectContaining({ range: 'WEEK', statDate: '2026-12-13', pageNum: 1, pageSize: 20 }),
      expect.anything(),
    )
  })

  it('切到家长口径时携带 roleType=PARENT 重新取数并清空旧名单', async () => {
    fetchActiveUserDetail.mockResolvedValue({ total: 0, rows: [] })

    render(<ActiveUsersDrawer open onClose={() => {}} range="DAY" statDate="2026-12-13" />)
    await screen.findByText('该窗口内暂无活跃用户')

    screen.getByText('家长').click()

    await waitFor(() => {
      expect(fetchActiveUserDetail).toHaveBeenLastCalledWith(
        expect.objectContaining({ roleType: 'PARENT', range: 'DAY' }),
        expect.anything(),
      )
    })
  })

  it('后端报错时给失败态而不是空态', async () => {
    fetchActiveUserDetail.mockRejectedValue(new Error('明细服务不可用'))

    render(<ActiveUsersDrawer open onClose={() => {}} range="MONTH" />)

    expect(await screen.findByText('活跃明细加载失败')).toBeTruthy()
    expect(screen.getByText('明细服务不可用')).toBeTruthy()
  })
})
