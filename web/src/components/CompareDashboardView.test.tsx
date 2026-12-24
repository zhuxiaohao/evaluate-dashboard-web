import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as statsApi from '../api/statistics'
import CompareDashboardView from './CompareDashboardView'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('CompareDashboardView', () => {
  it('学期接口失败时展示内联错误条与原地重试（issues/125 B-02）', async () => {
    vi.spyOn(statsApi, 'fetchPeriodCompare').mockResolvedValue({
      currTrend: [],
      prevTrend: [],
      currActTrend: [],
      prevActTrend: [],
    })
    const jncSpy = vi
      .spyOn(statsApi, 'fetchJncStyleUsage')
      .mockRejectedValueOnce(new Error('成长档案接口超时'))
      .mockResolvedValue({ semesters: [] })
    vi.spyOn(statsApi, 'fetchModuleSemesterCoverage').mockResolvedValue({ semesters: [] })

    render(
      <CompareDashboardView
        active
        dateRange={['2026-12-01', '2026-12-20']}
        timeUnit="DAY"
        queryParams={{}}
        onSelectOrgan={vi.fn()}
      />,
    )
    await waitFor(() => expect(jncSpy).toHaveBeenCalled())
    await waitFor(() => expect(screen.getByText(/成长档案学期口径数据加载失败/)).toBeTruthy())
    fireEventRetry()
    await waitFor(() => expect(jncSpy).toHaveBeenCalledTimes(2))
    await waitFor(() => expect(screen.queryByText(/成长档案学期口径数据加载失败/)).toBeNull())
  })
})

function fireEventRetry() {
  // antd 两字按钮会插入空格（「重 试」），用正则匹配
  const buttons = screen.getAllByText(/重\s*试/)
  buttons[buttons.length - 1].click()
}
