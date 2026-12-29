import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearSwrCache, fetchWithSwr, getSwrStatus } from './swrCache'

const originalIndexedDB = globalThis.indexedDB

afterEach(async () => {
  globalThis.indexedDB = originalIndexedDB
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

  it('读取 IDB 快照期间发生 clearSwrCache 或 signal 中止时不回填旧快照', async () => {
    let resolveGet: (() => void) | null = null
    globalThis.indexedDB = {
      open: () => {
        const openReq: Record<string, unknown> = {}
        queueMicrotask(() => {
          openReq.result = {
            objectStoreNames: { contains: () => true },
            close: vi.fn(),
            transaction: (_store: string, mode: string) => {
              const tx: Record<string, unknown> = {
                objectStore: () => ({
                  get: () => {
                    const getReq: Record<string, unknown> = {}
                    resolveGet = () => {
                      getReq.result = {
                        key: 'any',
                        ownerHash: 'anon',
                        data: { stale: true },
                        updatedAt: Date.now() - 5000,
                      }
                      ;(getReq.onsuccess as (() => void) | undefined)?.()
                    }
                    return getReq
                  },
                  put: () => ({}),
                  clear: () => ({}),
                }),
              }
              if (mode === 'readwrite') {
                queueMicrotask(() => {
                  ;(tx.oncomplete as (() => void) | undefined)?.()
                })
              }
              return tx
            },
          }
          ;(openReq.onsuccess as (() => void) | undefined)?.()
        })
        return openReq as unknown as IDBOpenDBRequest
      },
    } as unknown as IDBFactory

    // 1) clearSwrCache 竞态：不回填 idb 快照，转走 network 且不触发旧快照复用
    const netLoader = vi.fn(async () => ({ fresh: true }))
    const pendingPromise = fetchWithSwr({ key: 'idb-gen-race', loader: netLoader, persist: true })
    await vi.waitFor(() => expect(resolveGet).toBeTypeOf('function'))
    await clearSwrCache()
    resolveGet!()
    const res = await pendingPromise
    expect(res.source).toBe('network')
    expect(res.data).toEqual({ fresh: true })

    // 2) signal.abort() 竞态：IDB 返回后直接抛 AbortError，不回填也不启动后台刷新
    resolveGet = null
    const ac = new AbortController()
    const abortedLoader = vi.fn(async () => ({ fresh: false }))
    const abortedPromise = fetchWithSwr({
      key: 'idb-abort-race',
      loader: abortedLoader,
      persist: true,
      signal: ac.signal,
    })
    await vi.waitFor(() => expect(resolveGet).toBeTypeOf('function'))
    ac.abort()
    resolveGet!()
    await expect(abortedPromise).rejects.toMatchObject({ name: 'AbortError' })
    expect(abortedLoader).not.toHaveBeenCalled()
    expect(getSwrStatus().revalidating).toBe(false)
  })

  it('旧代际后台刷新晚返回时不递减新代际 revalidating 计数且不触发 onRevalidate', async () => {
    let resolveStaleNet: ((v: { v: number }) => void) | null = null
    let calls = 0
    const loader = vi.fn(
      () =>
        new Promise<{ v: number }>((resolve) => {
          calls += 1
          if (calls === 1) resolve({ v: 1 })
          else resolveStaleNet = resolve
        }),
    )

    await fetchWithSwr({ key: 'reval-gen', loader, ttlMs: 1, staleMaxMs: 60_000 })
    await new Promise((r) => setTimeout(r, 10))
    const onRevalidate = vi.fn()
    await fetchWithSwr({
      key: 'reval-gen',
      loader,
      ttlMs: 1,
      staleMaxMs: 60_000,
      onRevalidate,
    })
    expect(getSwrStatus().revalidating).toBe(true)

    await clearSwrCache()
    expect(getSwrStatus().revalidating).toBe(false)

    // 发起新一轮后台刷新使 revalidating=true，再让旧代际结束
    let resolveNewNet: ((v: { v: number }) => void) | null = null
    await fetchWithSwr({
      key: 'reval-gen-2',
      loader: async () => ({ v: 10 }),
      ttlMs: 1,
      staleMaxMs: 60_000,
    })
    await new Promise((r) => setTimeout(r, 10))
    await fetchWithSwr({
      key: 'reval-gen-2',
      loader: () =>
        new Promise<{ v: number }>((resolve) => {
          resolveNewNet = resolve
        }),
      ttlMs: 1,
      staleMaxMs: 60_000,
    })
    expect(getSwrStatus().revalidating).toBe(true)

    resolveStaleNet!({ v: 2 })
    await new Promise((r) => setTimeout(r, 10))
    expect(onRevalidate).not.toHaveBeenCalled()
    expect(getSwrStatus().revalidating).toBe(true)

    resolveNewNet!({ v: 11 })
    await new Promise((r) => setTimeout(r, 10))
    expect(getSwrStatus().revalidating).toBe(false)
  })
})
