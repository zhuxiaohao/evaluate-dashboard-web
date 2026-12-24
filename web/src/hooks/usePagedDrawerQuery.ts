import { useCallback, useEffect, useRef, useState } from 'react'

export interface PagedDrawerLoader<T> {
  (params: {
    pageNum: number
    pageSize: number
    keyword: string
    signal: AbortSignal
  }): Promise<{ rows: T[]; total: number }>
}

export interface PagedDrawerQuery<T> {
  keywordInput: string
  setKeywordInput: (value: string) => void
  keyword: string
  page: number
  setPage: (page: number) => void
  pageSize: number
  setPageSize: (size: number) => void
  rows: T[]
  total: number
  loading: boolean
  loaded: boolean
  error: string | null
  reload: () => void
  refresh: () => void
}

/**
 * 分页明细抽屉的同构查询内核：关键字防抖、分页/排序参数、AbortController 取消与重试点
 * 统一收口，消除 4 个同构明细抽屉的重复样板（issues/125 C-04）。
 */
export function usePagedDrawerQuery<T>(
  loader: PagedDrawerLoader<T>,
  options: {
    defaultPageSize?: number
    debounceMs?: number
    resetKey?: unknown
    queryKey?: unknown
    enabled?: boolean
  } = {},
): PagedDrawerQuery<T> {
  const { defaultPageSize = 20, debounceMs = 300, resetKey, queryKey, enabled = true } = options
  const [keywordInput, setKeywordInput] = useState('')
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(defaultPageSize)
  const [rows, setRows] = useState<T[]>([])
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const controllerRef = useRef<AbortController | null>(null)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const next = keywordInput.trim()
      if (next !== keyword) {
        setKeyword(next)
        setRows([])
        setPage(1)
      }
    }, debounceMs)
    return () => window.clearTimeout(timer)
  }, [keywordInput, keyword, debounceMs])

  useEffect(() => {
    setPage(1)
  }, [resetKey])

  useEffect(() => {
    if (!enabled) {
      controllerRef.current?.abort()
      return
    }
    controllerRef.current?.abort()
    const controller = new AbortController()
    controllerRef.current = controller
    setLoading(true)
    setError(null)
    void loaderRef
      .current({ pageNum: page, pageSize, keyword, signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return
        setRows(Array.isArray(data.rows) ? data.rows : [])
        setTotal(Number.isFinite(data.total) ? Math.max(0, data.total) : 0)
        setLoaded(true)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setRows([])
        setTotal(0)
        setLoaded(true)
        setError(err instanceof Error ? err.message : '加载失败，请重试')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [enabled, page, pageSize, keyword, reloadKey, queryKey])

  const reload = useCallback(() => setReloadKey((k) => k + 1), [])
  const refresh = useCallback(() => {
    setKeywordInput('')
    setKeyword('')
    setPage(1)
    setReloadKey((k) => k + 1)
  }, [])

  return {
    keywordInput,
    setKeywordInput,
    keyword,
    page,
    setPage,
    pageSize,
    setPageSize,
    rows,
    total,
    loading,
    loaded,
    error,
    reload,
    refresh,
  }
}
