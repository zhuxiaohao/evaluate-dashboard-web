import { useEffect, useRef, useState } from 'react'

/** 基于 requestAnimationFrame 的平滑数字递增动效（Cubic-Out，支持挂载微动效与快速切换防跳动） */
export function useCountUp(target: number, duration = 680, animateOnMount = true): number {
  const safeTarget = Number.isFinite(target) ? target : 0
  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)
  const [value, setValue] = useState<number>(() => safeTarget)
  const prevRef = useRef<number>(safeTarget)
  const currentValueRef = useRef<number>(safeTarget)
  const isInitialMountRef = useRef<boolean>(true)

  useEffect(() => {
    if (!Number.isFinite(target)) {
      prevRef.current = 0
      currentValueRef.current = 0
      isInitialMountRef.current = false
      setValue(0)
      return
    }
    if (
      isJsdom ||
      duration <= 0 ||
      typeof window === 'undefined' ||
      typeof requestAnimationFrame !== 'function'
    ) {
      prevRef.current = target
      currentValueRef.current = target
      isInitialMountRef.current = false
      setValue(target)
      return
    }
    const isMount = isInitialMountRef.current
    isInitialMountRef.current = false
    const from = isMount && animateOnMount && target > 0 ? target * 0.45 : prevRef.current
    const activeDuration = isMount && animateOnMount ? Math.min(duration, 620) : duration
    if (from === target) {
      currentValueRef.current = target
      setValue(target)
      return
    }
    const start = performance.now()
    let rafId = 0
    const tick = (now: number) => {
      const t = Math.min(Math.max((now - start) / activeDuration, 0), 1)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = t >= 1 ? target : from + (target - from) * eased
      currentValueRef.current = next
      setValue(next)
      if (t < 1) {
        rafId = requestAnimationFrame(tick)
      } else {
        prevRef.current = target
      }
    }
    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      prevRef.current = currentValueRef.current
    }
  }, [isJsdom, target, duration, animateOnMount])

  return isJsdom ? safeTarget : value
}
