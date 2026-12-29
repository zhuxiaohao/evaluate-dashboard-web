// @vitest-environment jsdom
import { cleanup, render, renderHook, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useEChart, withMotionPreference, type EChartOption } from '../components/dashboard/echarts'
import AnimatedNumber from '../components/ui/AnimatedNumber'
import { resolveInitialFrom, shouldSkipSteps } from '../hooks/useCountUp'

const mockChartInstance = {
  getOption: vi.fn(),
  setOption: vi.fn(),
  clear: vi.fn(),
  on: vi.fn(),
  off: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
  isDisposed: vi.fn(() => false),
}

vi.mock('echarts/core', async () => {
  const actual = await vi.importActual<typeof import('echarts/core')>('echarts/core')
  return {
    ...actual,
    init: vi.fn(() => mockChartInstance),
  }
})

const styleSources = import.meta.glob(
  [
    '../styles/base/motion.css',
    '../styles/base/responsive-shell/desktop-shell.css',
    '../styles/login/layout.css',
    '../styles/base/antd-overrides/antd-drawer-modal.css',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('Round 19 全站动效体系精修与防回归门禁', () => {
  it('shouldSkipSteps 跳过小于 5 个可见步进的小数/整数抖动', () => {
    expect(shouldSkipSteps(0.9, 1.2, 1)).toBe(true)
    expect(shouldSkipSteps(10, 14, 0)).toBe(true)
    expect(shouldSkipSteps(0.9, 2.0, 1)).toBe(false)
    expect(shouldSkipSteps(10, 100, 0)).toBe(false)
  })

  it('AnimatedNumber 空值切换不经由 0 且内聚 tabular-nums', () => {
    const { rerender } = render(<AnimatedNumber value={null} />)
    const fallbackEl = screen.getByText('—')
    expect(fallbackEl.className).toContain('tabular-nums')

    rerender(<AnimatedNumber value={2773} />)
    const numEl = screen.getByText('2,773')
    expect(numEl.className).toContain('tabular-nums')
    expect(numEl.textContent).not.toBe('0')
  })

  it('withMotionPreference 尊重调用方显式 animationDuration 且 disableAnimation 可静默', () => {
    const custom = withMotionPreference({
      animationDuration: 800,
      animationEasing: 'cubicOut',
      series: [{ type: 'bar', animationDuration: 680, data: [1, 2, 3] }],
    } as EChartOption) as Record<string, unknown>

    expect(custom.animationDuration).toBe(800)
    const series = custom.series as Array<Record<string, unknown>>
    expect(series[0].animationDuration).toBe(680)

    const silent = withMotionPreference({ series: [{ type: 'bar', data: [1, 2, 3] }] } as EChartOption, {
      disableAnimation: true,
    }) as Record<string, unknown>
    expect(silent.animation).toBe(false)
  })

  it('useEChart 传入 disableAnimation=true 时下发 animation: false 供放大副本使用', () => {
    mockChartInstance.getOption.mockReturnValue(undefined)
    const option = { series: [{ type: 'bar', name: '总量', data: [1, 2, 3] }] } as EChartOption
    const { result } = renderHook(() => useEChart(option, undefined, { disableAnimation: true }))
    const el = document.createElement('div')
    result.current(el)
    expect(mockChartInstance.setOption).toHaveBeenCalledWith(
      expect.objectContaining({ animation: false }),
      expect.any(Object),
    )
    result.current(null)
  })

  it('motion.css 顶部扫光条滑出全屏、数据卡片移除毛玻璃且拆除 panel-stagger-in 套娃', () => {
    const motion = styleSources['../styles/base/motion.css'] ?? ''
    expect(motion).toContain('translateX(350%)')
    const luxMatch = motion.match(/\.lux-card\s*\{[\s\S]*?\}/)
    expect(luxMatch).not.toBeNull()
    expect(luxMatch?.[0]).not.toContain('backdrop-filter')
    expect(motion).toMatch(/\.panel-stagger-in\s*\{[\s\S]*?animation:\s*none;/)
  })

  it('侧栏、Tab 指示器、骨架屏与登录页极光完成 GPU 合成精修', () => {
    const desktop = styleSources['../styles/base/responsive-shell/desktop-shell.css'] ?? ''
    const login = styleSources['../styles/login/layout.css'] ?? ''
    const skeleton = styleSources['../styles/base/antd-overrides/antd-drawer-modal.css'] ?? ''

    const thumbMatch = desktop.match(/\.view-switch__thumb\s*\{[\s\S]*?\}/)
    expect(thumbMatch).not.toBeNull()
    expect(thumbMatch?.[0]).toContain('scaleX(')
    expect(thumbMatch?.[0]).not.toContain('width 240ms')

    const orbMatch = login.match(/\.login-aurora-orb\s*\{[\s\S]*?\}/)
    expect(orbMatch).not.toBeNull()
    expect(orbMatch?.[0]).not.toContain('filter: blur(')

    expect(skeleton).toContain('.skeleton-line::after')
    expect(skeleton).not.toContain('background-position:')
  })

  it('按 AGENTS.md 与 24f043b 既定口径：prefers-reduced-motion 不屏蔽核心动效', () => {
    const origMatchMedia = window.matchMedia
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: query.includes('prefers-reduced-motion'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    try {
      const enhanced = withMotionPreference({} as EChartOption) as Record<string, unknown>
      expect(enhanced.animation).toBe(true)
      expect(resolveInitialFrom(200, true, false)).toBe(0)
      const motion = styleSources['../styles/base/motion.css'] ?? ''
      expect(motion).not.toContain('prefers-reduced-motion')
    } finally {
      window.matchMedia = origMatchMedia
    }
  })
})
