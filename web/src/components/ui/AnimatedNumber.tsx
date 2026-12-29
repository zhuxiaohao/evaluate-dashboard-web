import { useCountUp } from '../../hooks/useCountUp'
import { formatNumber } from '../../utils/format'

export interface AnimatedNumberProps {
  value: number | null | undefined
  /** 小数位数：0 表示整数千分位；>0 表示 toFixed(decimals) */
  decimals?: number
  /** 动画时长（ms），默认 680ms，确保人眼清晰感知数字填充 */
  duration?: number
  prefix?: string
  suffix?: string
  /** 空值回退文本，默认 '—' */
  fallback?: string
}

/** 统一封装数字滚动填充动效，支持整数千分位、小数位、前后缀与空值回退 */
export default function AnimatedNumber({
  value,
  decimals = 0,
  duration = 680,
  prefix = '',
  suffix = '',
  fallback = '—',
}: AnimatedNumberProps) {
  const isValid = typeof value === 'number' && Number.isFinite(value)
  const animated = useCountUp(isValid ? value : 0, duration, true)

  if (!isValid) {
    return <>{fallback}</>
  }

  const formatted = decimals > 0 ? animated.toFixed(decimals) : formatNumber(Math.round(animated))

  return (
    <>
      {prefix}
      {formatted}
      {suffix}
    </>
  )
}
