import { useEffect, useRef, useState } from 'react'

/** 基于 requestAnimationFrame 的平滑数字递增动效（600ms，Cubic-Out） */
export function useCountUp(target: number, duration = 600): number {
  const [value, setValue] = useState<number>(() => (Number.isFinite(target) ? target : 0))
  const prevRef = useRef<number>(Number.isFinite(target) ? target : 0)

  useEffect(() => {
    if (!Number.isFinite(target)) {
      prevRef.current = 0
      setValue(0)
      return
    }
    const reduced =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (
      reduced ||
      duration <= 0 ||
      typeof window === 'undefined' ||
      typeof requestAnimationFrame !== 'function'
    ) {
      prevRef.current = target
      setValue(target)
      return
    }
    const from = prevRef.current
    if (from === target) {
      setValue(target)
      return
    }
    const start = performance.now()
    let rafId = 0
    const tick = (now: number) => {
      const t = Math.min(Math.max((now - start) / duration, 0), 1)
      const eased = 1 - Math.pow(1 - t, 3)
      const next = from + (target - from) * eased
      setValue(t >= 1 ? target : next)
      if (t < 1) {
        rafId = requestAnimationFrame(tick)
      } else {
        prevRef.current = target
      }
    }
    rafId = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(rafId)
      prevRef.current = target
    }
  }, [target, duration])

  return value
}
