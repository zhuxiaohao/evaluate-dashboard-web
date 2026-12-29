import { useEffect, useId, useMemo, useRef, useState } from 'react'

interface SparklineProps {
  values: number[]
  color: string
  height?: number
  fill?: boolean
  strokeWidth?: number
  label?: string
}

/** 轻量 SVG 迷你趋势线，用于 KPI 卡片，不依赖 ECharts 实例。 */
export default function Sparkline({
  values,
  color,
  height = 42,
  fill = false,
  strokeWidth = 2,
  label = '周期趋势迷你图',
}: SparklineProps) {
  const gradientId = useId().replace(/:/g, '')
  const width = 160

  const geometry = useMemo(() => {
    const cleaned = values.filter((v) => typeof v === 'number' && Number.isFinite(v))
    const data = cleaned.length ? cleaned : [0, 0]
    const max = Math.max(...data)
    const min = Math.min(...data)
    const isFlat = max === min
    const range = max - min || 1
    const points = data.map((value, index) => {
      const x = data.length === 1 ? width / 2 : (index / (data.length - 1)) * width
      const y = isFlat ? height / 2 : height - 4 - ((value - min) / range) * (height - 10)
      return [x, y] as const
    })
    const line = points
      .map(([x, y], index) => `${index === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`)
      .join(' ')
    const area = data.length >= 2 ? `${line} L${width},${height} L0,${height} Z` : ''
    return { line, area, last: points[points.length - 1] }
  }, [values, height])

  const prevLineRef = useRef<string | null>(null)
  const [fadeGen, setFadeGen] = useState(0)
  useEffect(() => {
    if (prevLineRef.current !== null && prevLineRef.current !== geometry.line) {
      setFadeGen((prev) => prev + 1)
    }
    prevLineRef.current = geometry.line
  }, [geometry.line])

  const lastLeftPct = `${((geometry.last[0] / width) * 100).toFixed(2)}%`
  const lastTopPct = `${((geometry.last[1] / height) * 100).toFixed(2)}%`

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <svg
        key={fadeGen}
        className={fadeGen > 0 ? 'kpi-spark kpi-spark--fade' : 'kpi-spark'}
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={label}
      >
        {fill && geometry.area ? (
          <>
            <defs>
              <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={color} stopOpacity={0.28} />
                <stop offset="100%" stopColor={color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <path d={geometry.area} fill={`url(#${gradientId})`} />
          </>
        ) : null}
        <path
          d={geometry.line}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          left: lastLeftPct,
          top: lastTopPct,
          width: 6,
          height: 6,
          borderRadius: '50%',
          background: color,
          transform: 'translate(-50%, -50%)',
          transition: 'left var(--dur-mid) var(--ease-ui), top var(--dur-mid) var(--ease-ui)',
          pointerEvents: 'none',
        }}
      />
    </div>
  )
}
