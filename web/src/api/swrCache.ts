import { getAuthToken } from './http'
import { registerCacheClearHandler } from './queryCache'
import { isAbortLikeError, messageOf } from '../utils/format'

/** 双层 SWR 缓存结果（见 issues/121） */
export interface SwrResult<T> {
  data: T
  source: 'memory' | 'idb' | 'network'
  isStale: boolean
  updatedAt: number
}

/** 双层 SWR 查询参数 */
export interface SwrOptions<T> {
  key: string
  loader: (signal: AbortSignal) => Promise<T>
  ttlMs?: number
  staleMaxMs?: number
  persist?: boolean
  onRevalidate?: (fresh: SwrResult<T>) => void
  signal?: AbortSignal
}

interface SnapshotRecord<T = unknown> {
  key: string
  ownerHash: string
  data: T
  updatedAt: number
}

const DB_NAME = 'evaluate-dashboard-swr'
const STORE_NAME = 'snapshots'
const DEFAULT_TTL_MS = 30_000
const DEFAULT_STALE_MAX_MS = 30 * 60_000
const MAX_MEMORY_ENTRIES = 100

const memoryCache = new Map<string, SnapshotRecord>()
let generation = 0

/** 最近一次快照更新时间与后台校验状态（供顶栏「快照于 HH:mm · 更新中」微提示） */
export interface SwrStatus {
  updatedAt: number
  revalidating: boolean
  lastRevalidateError: string | null
  lastRevalidateErrorAt: number
}
let latestSnapshotAt = 0
let revalidatingCount = 0
let lastRevalidateError: string | null = null
let lastRevalidateErrorAt = 0
const statusListeners = new Set<(status: SwrStatus) => void>()

export function getSwrStatus(): SwrStatus {
  return {
    updatedAt: latestSnapshotAt,
    revalidating: revalidatingCount > 0,
    lastRevalidateError,
    lastRevalidateErrorAt,
  }
}

export function subscribeSwrStatus(listener: (status: SwrStatus) => void): () => void {
  statusListeners.add(listener)
  return () => statusListeners.delete(listener)
}

function emitSwrStatus(): void {
  const status = getSwrStatus()
  for (const listener of statusListeners) listener(status)
}

function beginRevalidate(): void {
  revalidatingCount += 1
  emitSwrStatus()
}

function endRevalidate(genAtStart?: number): void {
  if (genAtStart !== undefined && genAtStart !== generation) return
  revalidatingCount = Math.max(0, revalidatingCount - 1)
  emitSwrStatus()
}

function markSnapshotAt(updatedAt: number): void {
  if (updatedAt > latestSnapshotAt || lastRevalidateError !== null) {
    if (updatedAt > latestSnapshotAt) latestSnapshotAt = updatedAt
    lastRevalidateError = null
    lastRevalidateErrorAt = 0
    emitSwrStatus()
  }
}

function recordRevalidateError(err: unknown): void {
  if (isAbortLikeError(err)) return
  lastRevalidateError = messageOf(err)
  lastRevalidateErrorAt = Date.now()
  emitSwrStatus()
}

function hashOwner(raw: string | null): string {
  const text = raw ?? 'anon'
  let h = 2166136261
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return (h >>> 0).toString(16)
}

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'key' })
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function readIdbSnapshot<T>(key: string, ownerHash: string): Promise<SnapshotRecord<T> | null> {
  const db = await openDb()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(key)
      req.onsuccess = () => {
        const rec = req.result as SnapshotRecord<T> | undefined
        if (!rec || rec.ownerHash !== ownerHash) resolve(null)
        else resolve(rec)
      }
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    } finally {
      db.close()
    }
  })
}

async function writeIdbSnapshot<T>(record: SnapshotRecord<T>): Promise<void> {
  const db = await openDb()
  if (!db) return
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(record)
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch {
    // 隐私模式或配额不足时静默降级为纯内存缓存
  } finally {
    db.close()
  }
}

function setMemorySnapshot<T>(record: SnapshotRecord<T>): void {
  if (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldest = memoryCache.keys().next().value
    if (oldest !== undefined) memoryCache.delete(oldest)
  }
  memoryCache.set(record.key, record)
}

/** 轻量 SWR 双层缓存查询（L1 内存 + L2 IndexedDB 快照 + 账号隔离 + 代际保护） */
export async function fetchWithSwr<T>(options: SwrOptions<T>): Promise<SwrResult<T>> {
  const {
    key,
    loader,
    ttlMs = DEFAULT_TTL_MS,
    staleMaxMs = DEFAULT_STALE_MAX_MS,
    persist = false,
    onRevalidate,
    signal,
  } = options
  if (signal?.aborted) {
    throw new DOMException('The operation was aborted.', 'AbortError')
  }
  const ownerHash = hashOwner(getAuthToken())
  const scopedKey = `${ownerHash}:${key}`
  const now = Date.now()
  const genAtStart = generation

  const mem = memoryCache.get(scopedKey) as SnapshotRecord<T> | undefined
  if (mem && now - mem.updatedAt < ttlMs) {
    return { data: mem.data, source: 'memory', isStale: false, updatedAt: mem.updatedAt }
  }

  const runNetwork = async (): Promise<SwrResult<T>> => {
    const controller = new AbortController()
    const onAbort = () => controller.abort()
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
    try {
      const data = await loader(signal ?? controller.signal)
      const updatedAt = Date.now()
      if (genAtStart === generation && !controller.signal.aborted) {
        const rec: SnapshotRecord<T> = { key: scopedKey, ownerHash, data, updatedAt }
        setMemorySnapshot(rec)
        if (persist) void writeIdbSnapshot(rec)
        markSnapshotAt(updatedAt)
      }
      return { data, source: 'network', isStale: false, updatedAt }
    } finally {
      if (signal) signal.removeEventListener('abort', onAbort)
    }
  }

  if (mem && now - mem.updatedAt < staleMaxMs) {
    beginRevalidate()
    void runNetwork()
      .then((fresh) => {
        if (genAtStart === generation && !signal?.aborted) onRevalidate?.(fresh)
      })
      .catch((err: unknown) => {
        if (genAtStart === generation && !signal?.aborted) recordRevalidateError(err)
      })
      .finally(() => endRevalidate(genAtStart))
    return { data: mem.data, source: 'memory', isStale: true, updatedAt: mem.updatedAt }
  }

  if (persist) {
    const disk = await readIdbSnapshot<T>(scopedKey, ownerHash)
    if (signal?.aborted) {
      throw new DOMException('The operation was aborted.', 'AbortError')
    }
    if (genAtStart === generation && disk && now - disk.updatedAt < staleMaxMs) {
      setMemorySnapshot(disk)
      markSnapshotAt(disk.updatedAt)
      beginRevalidate()
      void runNetwork()
        .then((fresh) => {
          if (genAtStart === generation && !signal?.aborted) onRevalidate?.(fresh)
        })
        .catch((err: unknown) => {
          if (genAtStart === generation && !signal?.aborted) recordRevalidateError(err)
        })
        .finally(() => endRevalidate(genAtStart))
      return { data: disk.data, source: 'idb', isStale: true, updatedAt: disk.updatedAt }
    }
  }

  return runNetwork()
}

/** 清空 L1 内存与 L2 IndexedDB 快照（登出、401 或手动强刷时调用） */
export async function clearSwrCache(): Promise<void> {
  generation += 1
  memoryCache.clear()
  latestSnapshotAt = 0
  revalidatingCount = 0
  lastRevalidateError = null
  lastRevalidateErrorAt = 0
  emitSwrStatus()
  const db = await openDb()
  if (!db) return
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).clear()
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    })
  } catch {
    // 忽略清理异常
  } finally {
    db.close()
  }
}

// 登出 / 401 时由 clearAllClientCaches 统一触发，避免 SWR 快照跨账号串扰（issues/125 S-01）
registerCacheClearHandler(() => {
  void clearSwrCache()
})
