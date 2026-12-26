import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { useMediaQuery } from '../../../hooks/useMediaQuery'

const MAX_CANVAS_WIDTH = 2160
const MIN_SCALE = 0.68
const MAX_SCALE = 2

/** 计算大屏等比缩放指标、监听顶栏尺寸并控制桌面端滚动锁定 */
export function useScreenFullscreen(rootRef: RefObject<HTMLDivElement | null>) {
  const isMobileScreen = useMediaQuery('(max-width: 1279px), (max-height: 719px)')
  const topRef = useRef(56)
  const rafRef = useRef(0)
  const metricsRef = useRef({ scale: 1, canvasWidth: 1600, stageWidth: 1600, stageHeight: 1080, top: 56 })
  const [viewportTop, setViewportTop] = useState(56)

  const applyMetrics = useCallback(() => {
    const root = rootRef.current
    if (!root) return
    const bar = document.querySelector('.app-topbar') as HTMLElement | null
    const topH = bar ? Math.round(bar.getBoundingClientRect().height) : topRef.current
    if (topH !== topRef.current) {
      topRef.current = topH
      setViewportTop(topH)
    }
    root.style.setProperty('--screen-top', `${topH}px`)
    if (isMobileScreen) return
    const widthScale = window.innerWidth / 1600
    const heightScale = Math.max(1, window.innerHeight - topH - 8) / 1080
    const scale = Math.max(MIN_SCALE, Math.min(MAX_SCALE, widthScale, heightScale))
    const canvasWidth = Math.min(MAX_CANVAS_WIDTH, Math.max(1600, Math.round(window.innerWidth / scale)))
    const stageWidth = Math.min(Math.round(canvasWidth * scale), window.innerWidth)
    const stageHeight = Math.round(1080 * scale)
    metricsRef.current = { scale, canvasWidth, stageWidth, stageHeight, top: topH }
    root.style.setProperty('--screen-scale', String(scale))
    root.style.setProperty('--screen-stage-width', `${stageWidth}px`)
    root.style.setProperty('--screen-stage-height', `${stageHeight}px`)
    root.style.setProperty('--screen-canvas-width', `${canvasWidth}px`)
  }, [isMobileScreen, rootRef])

  useEffect(() => {
    const bar = document.querySelector('.app-topbar') as HTMLElement | null
    const schedule = () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
      rafRef.current = requestAnimationFrame(() => {
        rafRef.current = 0
        applyMetrics()
      })
    }
    applyMetrics()
    let observer: ResizeObserver | null = null
    if (bar && typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(schedule)
      observer.observe(bar)
    }
    window.addEventListener('resize', schedule)
    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', schedule)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [applyMetrics])

  useEffect(() => {
    if (isMobileScreen) return
    const prevBody = document.body.style.overflow
    const prevHtml = document.documentElement.style.overflow
    document.body.style.overflow = 'hidden'
    document.documentElement.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevBody
      document.documentElement.style.overflow = prevHtml
    }
  }, [isMobileScreen])

  return { isMobileScreen, viewportTop, metricsRef }
}
