import { beforeEach, describe, expect, it, vi } from 'vitest'
import { clearQueryCache, fetchWithCache } from './queryCache'

describe('fetchWithCache 查询缓存', () => {
  beforeEach(() => {
    clearQueryCache()
    vi.useRealTimers()
  })

  it('相同 key 的并发请求复用同一个在途 Promise', async () => {
    let resolveFirst: (v: string) => void = () => {}
    const loader = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveFirst = resolve
        }),
    )

    const p1 = fetchWithCache('k-concurrent', loader)
    const p2 = fetchWithCache('k-concurrent', loader)
    expect(loader).toHaveBeenCalledTimes(1)

    resolveFirst('value')
    await expect(p1).resolves.toBe('value')
    await expect(p2).resolves.toBe('value')
  })

  it('clearQueryCache 后同 key 重新发起请求而非复用旧 Promise', async () => {
    const resolvers: Array<(v: string) => void> = []
    const loader = vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolvers.push(resolve)
        }),
    )

    const p1 = fetchWithCache('k-clear', loader)
    clearQueryCache()
    const p2 = fetchWithCache('k-clear', loader)
    // 清缓存后必须发起第二次请求
    expect(loader).toHaveBeenCalledTimes(2)
    expect(resolvers).toHaveLength(2)

    resolvers[0]('stale')
    resolvers[1]('fresh')
    await expect(p1).resolves.toBe('stale')
    await expect(p2).resolves.toBe('fresh')
  })

  it('已被清缓存的旧请求结果不得回填到新一轮缓存', async () => {
    let resolveOld: (v: string) => void = () => {}
    const oldLoader = () =>
      new Promise<string>((resolve) => {
        resolveOld = resolve
      })
    const pOld = fetchWithCache('k-stale-write', oldLoader)

    clearQueryCache()
    const pNew = fetchWithCache('k-stale-write', () => Promise.resolve('fresh'))
    await expect(pNew).resolves.toBe('fresh')

    // 旧请求滞后完成，不应覆盖新写入的缓存
    resolveOld('stale')
    await expect(pOld).resolves.toBe('stale')
    const pAfter = await fetchWithCache('k-stale-write', () => Promise.resolve('should-not-call'))
    expect(pAfter).toBe('fresh')
  })

  it('ttlMs <= 0 分支绕过缓存并透传 controller.signal 响应外部 abort', async () => {
    const outer = new AbortController()
    let receivedSignal: AbortSignal | undefined
    const loader = vi.fn(
      (sig: AbortSignal) =>
        new Promise<string>((_resolve, reject) => {
          receivedSignal = sig
          sig.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')), {
            once: true,
          })
        }),
    )

    const p = fetchWithCache('k-nocache', loader, 0, outer.signal)
    expect(loader).toHaveBeenCalledTimes(1)
    expect(receivedSignal).toBeDefined()
    expect(receivedSignal).not.toBe(outer.signal)
    expect(receivedSignal?.aborted).toBe(false)

    outer.abort()
    expect(receivedSignal?.aborted).toBe(true)
    await expect(p).rejects.toMatchObject({ name: 'AbortError' })
  })
})
