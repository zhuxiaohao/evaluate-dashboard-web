import { useEffect, useRef } from 'react'
import { registerCacheClearHandler } from '../../../api/queryCache'
import type { ParentEngagementTrendVO, ParentEngagementVO } from '../../../types/statistics'
import type { DetailRow } from '../../../utils/format'

export interface DetailCacheEntry {
  rows: DetailRow[]
  acts: DetailRow[]
}

export interface ParentCacheEntry {
  engagement: ParentEngagementVO | null
  trend: ParentEngagementTrendVO[]
}

/** 写入有界 LRU Map 缓存 */
export function setBoundedCache<T>(cache: Map<string, T>, key: string, value: T, maxSize = 50): void {
  if (cache.has(key)) {
    cache.delete(key)
  } else if (cache.size >= maxSize) {
    const oldestKey = cache.keys().next().value
    if (oldestKey !== undefined) cache.delete(oldestKey)
  }
  cache.set(key, value)
}

/** 维护抽屉私有模块与家长缓存，并在登出或刷新时自动清空 */
export function useOrganDetailCache(refreshKey: number) {
  const cacheRef = useRef(new Map<string, DetailCacheEntry>())
  const parentCacheRef = useRef(new Map<string, ParentCacheEntry>())

  useEffect(
    () =>
      registerCacheClearHandler(() => {
        cacheRef.current.clear()
        parentCacheRef.current.clear()
      }),
    [],
  )

  useEffect(() => {
    cacheRef.current.clear()
    parentCacheRef.current.clear()
  }, [refreshKey])

  return { cacheRef, parentCacheRef }
}
