import { useEffect, useRef, useState } from 'react'

export type ScreenCarouselPanel = 'trend' | 'pie' | 'city' | 'benchmark' | null

/** 管理大屏定时静默刷新、页面可见性暂停恢复与面板轮播 */
export function useScreenAutoRefresh(
  loading: boolean,
  screenLoading: boolean,
  refreshKey: number,
  onAutoRefresh?: () => void,
) {
  const [autoRefreshSec, setAutoRefreshSec] = useState<0 | 60 | 300>(0)
  const [carouselSec, setCarouselSec] = useState<0 | 15 | 30>(0)
  const [carouselPanel, setCarouselPanel] = useState<ScreenCarouselPanel>(null)
  const [carouselPaused, setCarouselPaused] = useState(false)

  const autoRefreshRef = useRef(onAutoRefresh)
  autoRefreshRef.current = onAutoRefresh
  const screenLoadingRef = useRef(screenLoading)
  screenLoadingRef.current = screenLoading
  const parentLoadingRef = useRef(loading)
  parentLoadingRef.current = loading

  useEffect(() => {
    if (!carouselSec) {
      setCarouselPanel(null)
      return
    }
    const order: Array<Exclude<ScreenCarouselPanel, null>> = ['trend', 'pie', 'city', 'benchmark']
    let idx = 0
    setCarouselPanel(order[0])
    if (carouselPaused) return
    const timer = window.setInterval(() => {
      idx = (idx + 1) % order.length
      setCarouselPanel(order[idx])
    }, carouselSec * 1000)
    return () => window.clearInterval(timer)
  }, [carouselSec, carouselPaused])

  useEffect(() => {
    if (!autoRefreshSec) return
    let hiddenDuringWait = false
    const triggerIfReady = () => {
      if (document.visibilityState !== 'visible') {
        hiddenDuringWait = true
        return
      }
      if (parentLoadingRef.current || screenLoadingRef.current) return
      autoRefreshRef.current?.()
    }
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && hiddenDuringWait) {
        hiddenDuringWait = false
        if (!parentLoadingRef.current && !screenLoadingRef.current) autoRefreshRef.current?.()
      }
    }
    const timer = window.setInterval(triggerIfReady, autoRefreshSec * 1000)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [autoRefreshSec, refreshKey])

  return {
    autoRefreshSec,
    setAutoRefreshSec,
    carouselSec,
    setCarouselSec,
    carouselPanel,
    setCarouselPanel,
    carouselPaused,
    setCarouselPaused,
  }
}
