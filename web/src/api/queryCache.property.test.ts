import { afterEach, describe, expect, it } from 'vitest'
import { clearQueryCache, fetchWithCache, stableStringify } from './queryCache'

function createSeededRng(seed: number) {
  let state = seed >>> 0
  return () => {
    state = (1664525 * state + 1013904223) >>> 0
    return state / 0x100000000
  }
}

function shuffleKeys(obj: Record<string, unknown>, rng: () => number): Record<string, unknown> {
  const keys = Object.keys(obj)
  for (let i = keys.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = keys[i]
    keys[i] = keys[j]
    keys[j] = tmp
  }
  const out: Record<string, unknown> = {}
  for (const k of keys) {
    out[k] = obj[k]
  }
  return out
}

afterEach(() => {
  clearQueryCache()
})

describe('queryCache 属性测试（PT-01 / PT-02 / PT-03 / INV-01）', () => {
  it('PT-02：键序任意置换的同构对象生成完全一致的缓存 Key', () => {
    const rng = createSeededRng(20261221)
    for (let i = 0; i < 120; i++) {
      const base = {
        organId: Math.floor(rng() * 5000),
        unit: rng() > 0.5 ? 'DAY' : 'MONTH',
        page: Math.floor(rng() * 20) + 1,
        tier: rng() > 0.5 ? 'A' : undefined,
        extra: { a: i, b: rng() > 0.5 ? 'x' : null, c: [1, 2, 3] },
      }
      const permuted = shuffleKeys(base, rng)
      permuted.extra = shuffleKeys(base.extra, rng)
      expect(stableStringify(base)).toBe(stableStringify(permuted))
    }
  })

  it('PT-03：NaN / Infinity / -Infinity / null / undefined / BigInt / 循环引用互不碰撞且不抛错', () => {
    const samples = [
      stableStringify({ v: NaN }),
      stableStringify({ v: Infinity }),
      stableStringify({ v: -Infinity }),
      stableStringify({ v: null }),
      stableStringify({ v: 'null' }),
      stableStringify({ v: BigInt(1) }),
      stableStringify({ v: [undefined] }),
    ]
    expect(new Set(samples).size).toBe(samples.length)
    expect(stableStringify({ v: -0 })).toBe(stableStringify({ v: 0 }))

    const circular: Record<string, unknown> = { a: 1 }
    circular.self = circular
    expect(() => stableStringify(circular)).not.toThrow()
    expect(stableStringify(circular)).toContain('__Circular__')
  })

  it('PT-01：clearQueryCache() 之前发起的旧请求晚返回不得污染新代际缓存', async () => {
    let resolveOld!: (v: string) => void
    const oldPromise = fetchWithCache(
      'gen-key',
      () =>
        new Promise<string>((resolve) => {
          resolveOld = resolve
        }),
      60_000,
    )
    clearQueryCache()
    const freshVal = await fetchWithCache('gen-key', async () => 'new-data', 60_000)
    resolveOld('stale-data')
    await oldPromise
    const readAgain = await fetchWithCache('gen-key', async () => 'should-hit-cache', 60_000)
    expect(freshVal).toBe('new-data')
    expect(readAgain).toBe('new-data')
  })

  it('INV-01：ttlMs <= 0 的实时请求绕过 inFlight，不会与缓存请求互相污染', async () => {
    let resolveRealtime!: (v: string) => void
    const realtime = fetchWithCache(
      'ttl-mix-key',
      () =>
        new Promise<string>((resolve) => {
          resolveRealtime = resolve
        }),
      0,
    )
    const cached = await fetchWithCache('ttl-mix-key', async () => 'cached-value', 60_000)
    resolveRealtime('realtime-value')
    expect(await realtime).toBe('realtime-value')
    expect(cached).toBe('cached-value')
    const hit = await fetchWithCache('ttl-mix-key', async () => 'miss', 60_000)
    expect(hit).toBe('cached-value')
  })
})
