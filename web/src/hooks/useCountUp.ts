import { useEffect, useRef, useState } from 'react'

/** 计算首帧起始值：默认直接落终值，仅显式开启挂载动画时平滑起跳 */
export function resolveInitialFrom(safeTarget: number, animateOnMount: boolean, isJsdom: boolean): number {
  if (isJsdom || !animateOnMount || safeTarget <= 0) return safeTarget
  return 0
}

/** 判断数值跨度是否过小（少于 5 个可见步进时直出终值避免顿挫） */
export function shouldSkipSteps(from: number, to: number, decimals = 0): boolean {
  const stepUnit = decimals > 0 ? Math.pow(10, -decimals) : 1
  return Math.abs(to - from) / stepUnit < 5
}

/** 基于 requestAnimationFrame 的平滑数字递增动效（Cubic-Out，仅值变化时平滑过渡） */
export function useCountUp(target: number, duration = 420, animateOnMount = false, decimals = 0): number {
  const safeTarget = Number.isFinite(target) ? target : 0
  const isJsdom = typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)
  const [value, setValue] = useState<number>(() => resolveInitialFrom(safeTarget, animateOnMount, isJsdom))
  const prevRef = useRef<number>(value)
  const currentValueRef = useRef<number>(value)

  useEffect(() => {
    if (!Number.isFinite(target)) {
      prevRef.current = 0
      currentValueRef.current = 0
      setValue(0)
      return
    }
    const from = prevRef.current
    if (
      isJsdom ||
      duration <= 0 ||
      typeof window === 'undefined' ||
      typeof requestAnimationFrame !== 'function' ||
      from === target ||
      shouldSkipSteps(from, target, decimals)
    ) {
      prevRef.current = target
      currentValueRef.current = target
      setValue(target)
      return
    }
    const start = performance.now()
    let rafId = 0
    const tick = (now: number) => {
      const t = Math.min(Math.max((now - start) / duration, 0), 1)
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
  }, [isJsdom, target, duration, decimals])

  return isJsdom ? safeTarget : value
}
