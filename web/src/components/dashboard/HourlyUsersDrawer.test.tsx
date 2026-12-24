/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import HourlyUsersDrawer from './HourlyUsersDrawer'
import * as statsApi from '../../api/statistics'

vi.mock('../../api/statistics', () => ({
  fetchHourlyActiveUsers: vi.fn(),
}))

const fetchHourlyActiveUsers = vi.mocked(statsApi.fetchHourlyActiveUsers)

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

describe('HourlyUsersDrawer 分时活跃明细', () => {
  it('按日期与小时加载活跃用户并展示上报次数', async () => {
    fetchHourlyActiveUsers.mockResolvedValue({
      total: 1,
      rows: [
        {
          userId: 101,
          userName: '王*',
          userPhone: '139****5678',
          roleType: 'TEACHER',
          gardenName: '阳光幼儿园',
          pv: 12,
          firstActiveTime: '2026-12-14 09:02:10',
          lastActiveTime: '2026-12-14 09:48:33',
        },
      ],
    })

    render(
      <HourlyUsersDrawer open onClose={() => {}} statDate="2026-12-14" hour="09" onHourChange={() => {}} />,
    )

    expect(await screen.findByText('王*')).toBeTruthy()
    expect(screen.getByText('12 次')).toBeTruthy()
    expect(screen.getByText(/时段 09:00 ~ 09:59/)).toBeTruthy()
    expect(fetchHourlyActiveUsers).toHaveBeenLastCalledWith(
      expect.objectContaining({ statDate: '2026-12-14', hour: '09', pageNum: 1, pageSize: 20 }),
      expect.anything(),
    )
  })

  it('切换家长口径并搜索关键字时重新请求', async () => {
    fetchHourlyActiveUsers.mockResolvedValue({ total: 0, rows: [] })

    render(
      <HourlyUsersDrawer open onClose={() => {}} statDate="2026-12-14" hour="10" onHourChange={() => {}} />,
    )
    expect(await screen.findByText('该小时暂无活跃用户')).toBeTruthy()

    fireEvent.click(screen.getByText('家长'))
    await waitFor(() => {
      expect(fetchHourlyActiveUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ hour: '10', roleType: 'PARENT' }),
        expect.anything(),
      )
    })

    fireEvent.change(screen.getByLabelText('搜索分时活跃用户'), { target: { value: '138' } })
    await waitFor(() => {
      expect(fetchHourlyActiveUsers).toHaveBeenLastCalledWith(
        expect.objectContaining({ hour: '10', roleType: 'PARENT', keyword: '138' }),
        expect.anything(),
      )
    })
  })

  it('接口失败时展示错误态', async () => {
    fetchHourlyActiveUsers.mockRejectedValue(new Error('分时服务异常'))

    render(
      <HourlyUsersDrawer open onClose={() => {}} statDate="2026-12-14" hour="11" onHourChange={() => {}} />,
    )

    expect(await screen.findByText('分时活跃明细加载失败')).toBeTruthy()
    expect(screen.getByText('分时服务异常')).toBeTruthy()
  })
})
