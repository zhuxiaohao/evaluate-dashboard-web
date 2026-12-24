import { useCallback, useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (onStoreChange: () => void) => {
      if (typeof window === 'undefined' || !window.matchMedia) return () => undefined
      const list = window.matchMedia(query)
      if (typeof list.addEventListener === 'function') {
        list.addEventListener('change', onStoreChange)
        return () => list.removeEventListener('change', onStoreChange)
      }
      list.addListener(onStoreChange)
      return () => list.removeListener(onStoreChange)
    },
    [query],
  )
  const getSnapshot = useCallback(
    () => (typeof window !== 'undefined' && window.matchMedia ? window.matchMedia(query).matches : false),
    [query],
  )
  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}

/** 明细页卡片降级用：跟 CSS 的 767px 断点保持同一判断源。 */
export function useIsSmallScreen(): boolean {
  return useMediaQuery('(max-width:767px)')
}
