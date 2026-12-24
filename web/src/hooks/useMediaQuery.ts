import { useCallback, useSyncExternalStore } from 'react'

/** 全站统一响应断点（与 CSS 规范严格对齐） */
export const BREAKPOINTS = {
  xsMax: 479,
  smMax: 767,
  mdMax: 1023,
  lgMax: 1279,
} as const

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

/** 手机端判断：跟 CSS 的 767px 断点保持同一判断源。 */
export function useIsSmallScreen(): boolean {
  return useMediaQuery(`(max-width: ${BREAKPOINTS.smMax}px)`)
}

/** 抽屉导航判断：<= 1023px 时侧边栏转为左侧 Drawer，释放平板与窄窗 228px 空间。 */
export function useIsDrawerNav(): boolean {
  return useMediaQuery(`(max-width: ${BREAKPOINTS.mdMax}px)`)
}

/** 紧凑桌面判断：1024px–1279px 区间侧边栏默认折叠为 64px 图标栏。 */
export function useIsCompactDesktop(): boolean {
  return useMediaQuery(`(max-width: ${BREAKPOINTS.lgMax}px)`)
}
