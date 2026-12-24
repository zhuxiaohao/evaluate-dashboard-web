interface CacheEntry<T> {
  value: T
  expiresAt: number
}

interface InFlightEntry<T> {
  promise: Promise<T>
  controller: AbortController
  activeWaiters: number
}

const DEFAULT_TTL_MS = 30_000
const MAX_CACHE_ENTRIES = 80
const TOKEN_STORAGE_KEY = 'dashboard.auth.token'

const valueCache = new Map<string, CacheEntry<unknown>>()
const inFlight = new Map<string, InFlightEntry<unknown>>()
// 代际计数：clearQueryCache 时递增，阻止已被清理的旧请求把旧结果回填到新一轮缓存（见 issues/77 2.1）
let cacheGeneration = 0
// 其他缓存内核（swrCache、抽屉私有缓存）的清理钩子：登出/401 时一并清空，避免跨账号串扰（issues/125 S-01）
const cacheClearHandlers = new Set<() => void>()

/** 读取当前登录令牌摘要，作为内存缓存的账号隔离维度（不依赖 http.ts，避免循环引用） */
function getCacheIdentity(): string {
  try {
    return (
      window.sessionStorage.getItem(TOKEN_STORAGE_KEY) ||
      window.localStorage.getItem(TOKEN_STORAGE_KEY) ||
      window.localStorage.getItem('satoken') ||
      'anon'
    )
  } catch {
    return 'anon'
  }
}

function scopedKey(key: string): string {
  return `${getCacheIdentity()}::${key}`
}

/** 注册额外缓存清理回调，返回注销函数 */
export function registerCacheClearHandler(handler: () => void): () => void {
  cacheClearHandlers.add(handler)
  return () => cacheClearHandlers.delete(handler)
}

/** 清空全部前端缓存（queryCache + swrCache + 抽屉私有缓存），登出与 401 统一入口 */
export function clearAllClientCaches(): void {
  clearQueryCache()
  for (const handler of cacheClearHandlers) {
    try {
      handler()
    } catch {
      // 单个缓存清理失败不影响其余缓存
    }
  }
}

/** 规范化对象序列化，确保不同字段顺序生成一致的缓存 Key，并避免 NaN/Infinity/BigInt/循环引用碰撞或崩溃 */
export function stableStringify(value: unknown, seen = new WeakSet<object>()): string {
  if (value === null) return 'null'
  const t = typeof value
  if (t === 'number') {
    if (Number.isNaN(value)) return '"__NaN__"'
    if (!Number.isFinite(value)) return (value as number) > 0 ? '"__Inf__"' : '"__-Inf__"'
    return Object.is(value, -0) ? '0' : String(value)
  }
  if (t === 'bigint') return `"__BigInt__:${String(value)}"`
  if (t === 'undefined') return '"__Undefined__"'
  if (t !== 'object') return JSON.stringify(value)
  const obj = value as object
  if (seen.has(obj)) return '"__Circular__"'
  seen.add(obj)
  try {
    if (Array.isArray(obj)) {
      return `[${obj.map((item) => stableStringify(item, seen)).join(',')}]`
    }
    const record = obj as Record<string, unknown>
    const keys = Object.keys(record)
      .filter((k) => record[k] !== undefined)
      .sort()
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(record[k], seen)}`).join(',')}}`
  } finally {
    seen.delete(obj)
  }
}

/** 轻量跨视图查询缓存（含并发去重、真取消透传与短时 TTL） */
export function fetchWithCache<T>(
  key: string,
  loader: (signal: AbortSignal) => Promise<T>,
  ttlMs = DEFAULT_TTL_MS,
  signal?: AbortSignal,
): Promise<T> {
  if (signal?.aborted) {
    return Promise.reject(new DOMException('The operation was aborted.', 'AbortError'))
  }
  const now = Date.now()
  // ttlMs <= 0 表示显式要求实时不缓存，绕过 inFlight 防止与缓存请求互相污染（见 issues/114 INV-01）
  if (ttlMs <= 0) {
    const controller = new AbortController()
    const onAbort = () => controller.abort()
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
    return loader(signal ?? controller.signal).finally(() => {
      if (signal) signal.removeEventListener('abort', onAbort)
    })
  }
  const cacheKey = scopedKey(key)
  const hit = valueCache.get(cacheKey)
  if (hit && hit.expiresAt > now) {
    return Promise.resolve(hit.value as T)
  }
  let entry = inFlight.get(cacheKey) as InFlightEntry<T> | undefined
  if (!entry) {
    const generationAtStart = cacheGeneration
    const controller = new AbortController()
    const createdEntry: InFlightEntry<T> = {
      controller,
      activeWaiters: 0,
      promise: Promise.resolve(undefined as T),
    }
    createdEntry.promise = loader(controller.signal)
      .then((result) => {
        if (ttlMs > 0 && generationAtStart === cacheGeneration && !controller.signal.aborted) {
          if (valueCache.size >= MAX_CACHE_ENTRIES) {
            const oldest = valueCache.keys().next().value
            if (oldest !== undefined) valueCache.delete(oldest)
          }
          valueCache.set(cacheKey, { value: result, expiresAt: Date.now() + ttlMs })
        }
        return result
      })
      .finally(() => {
        if (inFlight.get(cacheKey) === createdEntry) {
          inFlight.delete(cacheKey)
        }
      })
    entry = createdEntry
    inFlight.set(cacheKey, entry as InFlightEntry<unknown>)
  }
  const activeEntry = entry
  activeEntry.activeWaiters += 1
  if (!signal) {
    return activeEntry.promise
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      activeEntry.activeWaiters = Math.max(0, activeEntry.activeWaiters - 1)
      if (activeEntry.activeWaiters === 0) {
        activeEntry.controller.abort()
        if (inFlight.get(cacheKey) === activeEntry) {
          inFlight.delete(cacheKey)
        }
      }
      reject(new DOMException('The operation was aborted.', 'AbortError'))
    }
    signal.addEventListener('abort', onAbort, { once: true })
    activeEntry.promise.then(
      (res) => {
        signal.removeEventListener('abort', onAbort)
        resolve(res)
      },
      (err) => {
        signal.removeEventListener('abort', onAbort)
        reject(err)
      },
    )
  })
}

/** 主动清空查询缓存（刷新数据时调用）：递增代际并清空结果缓存与在途表 */
export function clearQueryCache(): void {
  cacheGeneration += 1
  valueCache.clear()
  for (const entry of inFlight.values()) {
    entry.controller.abort()
  }
  inFlight.clear()
}
