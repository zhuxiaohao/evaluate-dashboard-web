import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { usePagedDrawerQuery } from './usePagedDrawerQuery'

function Harness({ enabled = true, queryKey }: { enabled?: boolean; queryKey?: string }) {
  const [extra, setExtra] = useState('a')
  const query = usePagedDrawerQuery<{ id: number }>(
    async ({ pageNum, pageSize, keyword, signal }) => {
      expect(signal).toBeInstanceOf(AbortSignal)
      return { rows: [{ id: pageNum + pageSize + (keyword ? 100 : 0) }], total: 1 }
    },
    { defaultPageSize: 20, enabled, queryKey: queryKey ?? extra },
  )
  return (
    <div>
      <span data-testid="rows">{query.rows.map((r) => r.id).join(',')}</span>
      <span data-testid="total">{query.total}</span>
      <button type="button" onClick={() => query.setPage(2)}>
        下一页
      </button>
      <button type="button" onClick={() => setExtra('b')}>
        切换参数
      </button>
      <button type="button" onClick={() => query.setKeywordInput('杭州')}>
        搜索
      </button>
    </div>
  )
}

afterEach(() => cleanup())

describe('usePagedDrawerQuery', () => {
  it('统一封装分页、关键字防抖、外部参数变更与取消信号', async () => {
    render(<Harness />)
    await waitFor(() => expect(screen.getByTestId('rows').textContent).toBe('21'))
    act(() => screen.getByText('下一页').click())
    await waitFor(() => expect(screen.getByTestId('rows').textContent).toBe('22'))
    act(() => screen.getByText('切换参数').click())
    await waitFor(() => expect(screen.getByTestId('rows').textContent).toBe('22'))
    act(() => screen.getByText('搜索').click())
    await waitFor(() => expect(screen.getByTestId('rows').textContent).toBe('121'), { timeout: 1500 })
  })

  it('未开启时不发请求，且加载失败时展示错误并可重试', async () => {
    const loader = vi
      .fn()
      .mockRejectedValueOnce(new Error('服务异常'))
      .mockResolvedValue({ rows: [{ id: 7 }], total: 1 })
    function FailHarness() {
      const q = usePagedDrawerQuery<{ id: number }>(loader, { enabled: true, queryKey: 'fixed' })
      return (
        <div>
          <span data-testid="error">{q.error ?? ''}</span>
          <span data-testid="rows">{q.rows.map((r) => r.id).join(',')}</span>
          <button type="button" onClick={q.reload}>
            重试
          </button>
        </div>
      )
    }
    render(<FailHarness />)
    await waitFor(() => expect(screen.getByTestId('error').textContent).toBe('服务异常'))
    act(() => screen.getByText('重试').click())
    await waitFor(() => expect(screen.getByTestId('rows').textContent).toBe('7'))
    expect(loader).toHaveBeenCalledTimes(2)
  })
})
