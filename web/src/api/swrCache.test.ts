import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearSwrCache, fetchWithSwr } from './swrCache'

afterEach(async () => {
  await clearSwrCache()
  window.sessionStorage.clear()
})

describe('swrCache 双层缓存内核（L2）', () => {
  it('鲜活 TTL 内直接命中 L1 内存，不重复请求后端', async () => {
    const loader = vi.fn(async () => ({ count: 42 }))
    const first = await fetchWithSwr({ key: 'sum', loader, ttlMs: 10_000 })
    const second = await fetchWithSwr({ key: 'sum', loader, ttlMs: 10_000 })
    expect(first.source).toBe('network')
    expect(second.source).toBe('memory')
    expect(second.isStale).toBe(false)
    expect(second.data).toEqual({ count: 42 })
    expect(loader).toHaveBeenCalledTimes(1)
  })

  it('超过 TTL 但未超过 staleMaxMs 时先返回旧快照并后台刷新', async () => {
    let calls = 0
    const loader = async () => {
      calls += 1
      return { v: calls }
    }
    const first = await fetchWithSwr({ key: 'trend', loader, ttlMs: 5, staleMaxMs: 60_000 })
    expect(first.data).toEqual({ v: 1 })
    await new Promise((r) => setTimeout(r, 15))
    let refreshed: { v: number } | null = null
    const stale = await fetchWithSwr({
      key: 'trend',
      loader,
      ttlMs: 5,
      staleMaxMs: 60_000,
      onRevalidate: (res) => {
        refreshed = res.data
      },
    })
    expect(stale.isStale).toBe(true)
    expect(stale.source).toBe('memory')
    expect(stale.data).toEqual({ v: 1 })
    await new Promise((r) => setTimeout(r, 20))
    expect(refreshed).toEqual({ v: 2 })
  })

  it('不同 token 账号间严格隔离快照', async () => {
    window.sessionStorage.setItem('dashboard.auth.token', 'token-A')
    await fetchWithSwr({ key: 'secret', loader: async () => 'A-data', ttlMs: 60_000 })
    window.sessionStorage.setItem('dashboard.auth.token', 'token-B')
    const resB = await fetchWithSwr({ key: 'secret', loader: async () => 'B-data', ttlMs: 60_000 })
    expect(resB.source).toBe('network')
    expect(resB.data).toBe('B-data')
  })
})
