/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import OnlineUsersDrawer from './OnlineUsersDrawer'
import * as statsApi from '../../api/statistics'

vi.mock('../../api/statistics', () => ({
  fetchOnlineUsersPage: vi.fn(),
}))

const fetchOnlineUsersPage = vi.mocked(statsApi.fetchOnlineUsersPage)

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

describe('OnlineUsersDrawer 在线明细', () => {
  it('展示后端已脱敏的姓名与角色，并说明在线窗口口径与总数', async () => {
    fetchOnlineUsersPage.mockResolvedValue({
      total: 68,
      rows: [
        {
          userId: 1,
          userName: '张*',
          roleType: 'TEACHER',
          gardenName: '示范幼儿园',
          lastActiveSeconds: 3,
        },
        {
          userId: 2,
          userName: '李*',
          roleType: 'PARENT',
          gardenName: '示范幼儿园',
          lastActiveSeconds: 75,
        },
      ],
    })

    render(<OnlineUsersDrawer open onClose={() => {}} />)

    expect(await screen.findByText('张*')).toBeTruthy()
    expect(screen.getByText('李*')).toBeTruthy()
    expect(screen.getByText('刚刚')).toBeTruthy()
    expect(screen.getByText('1 分钟前')).toBeTruthy()
    expect(screen.getByText('当前在线共 68 人')).toBeTruthy()
    expect(screen.getByText(/教师按心跳、家长按请求计/)).toBeTruthy()
  })

  it('90 秒内无人时给空态而不是留白', async () => {
    fetchOnlineUsersPage.mockResolvedValue({ total: 0, rows: [] })

    render(<OnlineUsersDrawer open onClose={() => {}} />)

    expect(await screen.findByText('当前无在线用户')).toBeTruthy()
  })

  it('切到教师口径并按手机号搜索时重新分页取数', async () => {
    fetchOnlineUsersPage.mockResolvedValue({ total: 0, rows: [] })

    render(<OnlineUsersDrawer open onClose={() => {}} gardenId={9} />)
    await screen.findByText('当前无在线用户')

    fireEvent.click(screen.getByText('教师'))

    await waitFor(() => {
      expect(fetchOnlineUsersPage).toHaveBeenLastCalledWith(
        { gardenId: 9, roleType: 'TEACHER', keyword: undefined, pageNum: 1, pageSize: 20 },
        expect.anything(),
      )
    })

    fireEvent.change(screen.getByLabelText('搜索在线用户'), { target: { value: '1380013' } })

    await waitFor(() => {
      expect(fetchOnlineUsersPage).toHaveBeenLastCalledWith(
        { gardenId: 9, roleType: 'TEACHER', keyword: '1380013', pageNum: 1, pageSize: 20 },
        expect.anything(),
      )
    })
  })
})
