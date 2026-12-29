// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { TeamOutlined } from '@ant-design/icons'
import { withMotionPreference, type EChartOption } from '../components/dashboard/echarts'
import { buildScreenTrendOption } from '../components/screen/screenChartOptions'
import AnimatedNumber from '../components/ui/AnimatedNumber'
import KpiCard from '../components/ui/KpiCard'
import { CSS_PALETTE } from '../constants/theme'
import type { OrganModuleTrendVO } from '../types/statistics'

afterEach(() => {
  cleanup()
})

describe('Round 14 全站加载与数据填充动效', () => {
  it('withMotionPreference 注入默认生长与平滑更新动画，显式 false 时保持关闭', () => {
    const enhanced = withMotionPreference({} as EChartOption) as Record<string, unknown>
    expect(enhanced.animation).toBe(true)
    expect(enhanced.animationDuration).toBe(560)
    expect(enhanced.animationEasing).toBe('cubicOut')
    expect(enhanced.animationDurationUpdate).toBe(380)
    expect(enhanced.animationEasingUpdate).toBe('cubicInOut')
    expect(enhanced.animationDelay).toBe(0)
    expect(enhanced.animationDelayUpdate).toBe(0)

    const disabled = withMotionPreference({ animation: false } as EChartOption) as Record<string, unknown>
    expect(disabled.animation).toBe(false)
  })

  it('buildScreenTrendOption 不再硬编码 800ms，交由 withMotionPreference 统一编排动画', () => {
    const trend: OrganModuleTrendVO[] = [
      {
        statPeriod: '2026-12-01',
        tysgRecordCount: 120,
        jncPageCount: 80,
        gcjlCount: 45,
        zhjxCount: 60,
      } as OrganModuleTrendVO,
    ]
    const option = buildScreenTrendOption(trend, 'content') as Record<string, unknown> | null
    expect(option).not.toBeNull()
    expect(option?.animationDuration).toBeUndefined()

    const enhanced = withMotionPreference(option as EChartOption) as Record<string, unknown>
    expect(enhanced.animation).toBe(true)
    expect(enhanced.animationDuration).toBe(560)
    expect(enhanced.animationEasing).toBe('cubicOut')
  })

  it('AnimatedNumber 正确格式化有效数字并对空值回退为 —', () => {
    const { rerender } = render(<AnimatedNumber value={12345} prefix="¥" suffix=" 元" />)
    expect(screen.getByText('¥12,345 元')).toBeTruthy()

    rerender(<AnimatedNumber value={66.74} decimals={1} suffix="%" />)
    expect(screen.getByText('66.7%')).toBeTruthy()

    rerender(<AnimatedNumber value={null} />)
    expect(screen.getByText('—')).toBeTruthy()

    rerender(<AnimatedNumber value={undefined} />)
    expect(screen.getByText('—')).toBeTruthy()

    rerender(<AnimatedNumber value={Number.NaN} />)
    expect(screen.getByText('—')).toBeTruthy()
  })

  it('KpiCard 在加载态渲染 ant-skeleton，非加载态挂载 stagger-in 与 --stagger-i', () => {
    const { container, rerender } = render(
      <KpiCard
        label="总账号数"
        value="12"
        numericValue={12}
        unit="个"
        caption="独立账号库全部记录"
        icon={<TeamOutlined />}
        accent={CSS_PALETTE.brand}
        loading
        staggerIndex={2}
      />,
    )
    expect(container.querySelector('.ant-skeleton')).not.toBeNull()

    rerender(
      <KpiCard
        label="总账号数"
        value="12"
        numericValue={12}
        unit="个"
        caption="独立账号库全部记录"
        icon={<TeamOutlined />}
        accent={CSS_PALETTE.brand}
        loading={false}
        staggerIndex={2}
      />,
    )
    const card = container.querySelector('.kpi-card') as HTMLElement | null
    expect(card).not.toBeNull()
    expect(card?.classList.contains('stagger-in')).toBe(true)
    expect(card?.style.getPropertyValue('--stagger-i')).toBe('2')
    expect(card?.textContent).toContain('12')
  })
})
