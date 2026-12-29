import { useEffect, useRef, useState } from 'react'

/** 计算首帧起始值：避免首帧先闪满值再倒退回起点的视觉跳变 */
export function resolveInitialFrom(safeTarget: number, animateOnMount: boolean, isJsdom: boolean): number {
  if (isJsdom || !animateOnMount || safeTarget <= 0) return safeTarget
  return Math.abs(safeTarget) < 20 ? safeTarget * 0.72 : safeTarget * 0.62
}

/** 基于 requestAnimationFrame 的平滑数字递增动效（Quartic-Out，支持挂载微动效与快速切换防跳动） */
export function useCountUp(target: number, duration = 560, animateOnMount = true): number {
  const safeTarget = Number.isFinite(target) ? target : 0
  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)
  const [value, setValue] = useState<number>(() => resolveInitialFrom(safeTarget, animateOnMount, isJsdom))
  const prevRef = useRef<number>(value)
  const currentValueRef = useRef<number>(value)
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
    const from = isMount ? prevRef.current : prevRef.current
    const activeDuration = isMount && animateOnMount ? Math.min(duration, 520) : duration
    if (from === target) {
      currentValueRef.current = target
      setValue(target)
      return
    }
    const start = performance.now()
    let rafId = 0
    const tick = (now: number) => {
      const t = Math.min(Math.max((now - start) / activeDuration, 0), 1)
      const eased = 1 - Math.pow(1 - t, 4)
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
