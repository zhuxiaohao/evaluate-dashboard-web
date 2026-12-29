import { useCountUp } from '../../hooks/useCountUp'

export interface AnimatedNumberProps {
  value: number | null | undefined
  /** 小数位数：0 表示整数千分位；>0 表示保留指定小数位 */
  decimals?: number
  /** 动画时长（ms），默认 420ms */
  duration?: number
  /** 首次挂载时是否从 0 起跳，默认 false 仅在值变化时过渡 */
  animateOnMount?: boolean
  prefix?: string
  suffix?: string
  /** 空值回退文本，默认 '—' */
  fallback?: string
  className?: string
}

interface AnimatedNumberInnerProps {
  value: number
  decimals: number
  duration: number
  animateOnMount: boolean
  prefix?: string
  suffix?: string
  className?: string
}

function AnimatedNumberInner({
  value,
  decimals,
  duration,
  animateOnMount,
  prefix,
  suffix,
  className,
}: AnimatedNumberInnerProps) {
  const animated = useCountUp(value, duration, animateOnMount, decimals)
  const formatted =
    decimals > 0
      ? animated.toLocaleString('zh-CN', {
          minimumFractionDigits: decimals,
          maximumFractionDigits: decimals,
        })
      : Math.round(animated).toLocaleString('zh-CN')
  return (
    <span className={className ? `tabular-nums ${className}` : 'tabular-nums'}>
      {prefix}
      {formatted}
      {suffix}
    </span>
  )
}

/** 统一封装数字滚动填充动效，支持整数千分位、小数位、前后缀、空值隔离与 tabular-nums */
export default function AnimatedNumber({
  value,
  decimals = 0,
  duration = 420,
  animateOnMount = false,
  prefix,
  suffix,
  fallback = '—',
  className,
}: AnimatedNumberProps) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return <span className={className ? `tabular-nums ${className}` : 'tabular-nums'}>{fallback}</span>
  }
  return (
    <AnimatedNumberInner
      value={value}
      decimals={decimals}
      duration={duration}
      animateOnMount={animateOnMount}
      prefix={prefix}
      suffix={suffix}
      className={className}
    />
  )
}
