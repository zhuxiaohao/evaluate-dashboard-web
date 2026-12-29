// @vitest-environment jsdom
import { cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { withMotionPreference, useEChart, type EChartOption } from '../components/dashboard/echarts'
import { resolveInitialFrom, useCountUp } from '../hooks/useCountUp'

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

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('Round 15 全站动效丝滑质感与防生硬回归门禁', () => {
  it('withMotionPreference 按 series.type 编排柱折动效且根级 animationDelay 为 0', () => {
    const data30 = Array.from({ length: 30 }, (_, i) => i + 1)
    const enhanced = withMotionPreference({
      series: [
        { type: 'bar', name: '登录次数', data: data30 },
        { type: 'line', name: '教师数', data: data30 },
        { type: 'line', name: '人均时长', data: data30 },
      ],
    } as EChartOption) as Record<string, unknown>

    expect(enhanced.animationDelay).toBe(0)
    expect(enhanced.animationDelayUpdate).toBe(0)
    const series = enhanced.series as Array<Record<string, unknown>>
    const bar = series[0]
    const line1 = series[1]
    const line2 = series[2]

    expect(typeof bar.animationDelay).toBe('function')
    const barDelay = bar.animationDelay as (idx: number) => number
    expect(barDelay(15)).toBeLessThan(barDelay(29))
    expect(barDelay(29)).toBeLessThanOrEqual(220)
    expect(bar.animationDuration).toBe(720)
    expect(bar.animationEasing).toBe('quarticOut')
    expect(bar.animationDelayUpdate).toBe(0)

    expect(line1.animationDelay).toBe(160)
    expect(line2.animationDelay).toBe(160)
    expect(line1.animationDuration).toBe(820)
    expect(line1.animationEasing).toBe('cubicOut')
    expect(line1.animationDelayUpdate).toBe(0)
  })

  it('useEChart 在切换不同系列名或 yAxis 数量时先 clear 再 notMerge 渲染，同视角更新保持 morph', () => {
    const optA = {
      yAxis: [{ type: 'value' }, { type: 'value' }],
      series: [
        { type: 'bar', name: '模块操作', data: [1, 2, 3] },
        { type: 'line', name: '日均', data: [1, 2, 3] },
      ],
    } as EChartOption
    const optASame = {
      yAxis: [{ type: 'value' }, { type: 'value' }],
      series: [
        { type: 'bar', name: '模块操作', data: [4, 5, 6] },
        { type: 'line', name: '日均', data: [4, 5, 6] },
      ],
    } as EChartOption
    const optBNameDiff = {
      yAxis: [{ type: 'value' }, { type: 'value' }],
      series: [
        { type: 'bar', name: '登录次数', data: [7, 8, 9] },
        { type: 'line', name: '登录教师', data: [7, 8, 9] },
      ],
    } as EChartOption
    const optCYAxisDiff = {
      yAxis: [{ type: 'value' }, { type: 'value' }, { type: 'value' }],
      series: [
        { type: 'bar', name: '登录次数', data: [7, 8, 9] },
        { type: 'line', name: '登录教师', data: [7, 8, 9] },
      ],
    } as EChartOption

    mockChartInstance.getOption.mockReturnValue(undefined)
    const { result, rerender } = renderHook(({ option }) => useEChart(option), {
      initialProps: { option: optA as EChartOption | null },
    })
    const el = document.createElement('div')
    result.current(el)
    expect(mockChartInstance.clear).not.toHaveBeenCalled()
    expect(mockChartInstance.setOption).toHaveBeenLastCalledWith(
      expect.any(Object),
      expect.objectContaining({ notMerge: true, lazyUpdate: false }),
    )

    mockChartInstance.getOption.mockReturnValue(optA)
    rerender({ option: optASame })
    expect(mockChartInstance.clear).not.toHaveBeenCalled()
    expect(mockChartInstance.setOption).toHaveBeenLastCalledWith(
      expect.any(Object),
      expect.objectContaining({ notMerge: false, lazyUpdate: false }),
    )

    rerender({ option: optBNameDiff })
    expect(mockChartInstance.clear).toHaveBeenCalledTimes(1)
    expect(mockChartInstance.setOption).toHaveBeenLastCalledWith(
      expect.any(Object),
      expect.objectContaining({ notMerge: true, lazyUpdate: false }),
    )

    mockChartInstance.getOption.mockReturnValue(optBNameDiff)
    rerender({ option: optCYAxisDiff })
    expect(mockChartInstance.clear).toHaveBeenCalledTimes(2)
    expect(mockChartInstance.setOption).toHaveBeenLastCalledWith(
      expect.any(Object),
      expect.objectContaining({ notMerge: true, lazyUpdate: false }),
    )
    result.current(null)
  })

  it('useCountUp 首帧起始值 <= 目标值，杜绝先满后跌再涨的倒退闪烁', () => {
    expect(resolveInitialFrom(2565, true, false)).toBeCloseTo(2565 * 0.62, 4)
    expect(resolveInitialFrom(2565, true, false)).toBeLessThan(2565)
    expect(resolveInitialFrom(1.2, true, false)).toBeCloseTo(1.2 * 0.72, 4)
    expect(resolveInitialFrom(1.2, true, false)).toBeLessThan(1.2)
    expect(resolveInitialFrom(2565, false, false)).toBe(2565)
    expect(resolveInitialFrom(0, true, false)).toBe(0)

    const origUa = navigator.userAgent
    Object.defineProperty(navigator, 'userAgent', { value: 'Mozilla/5.0 Chrome/130', configurable: true })
    try {
      const { result } = renderHook(() => useCountUp(2565, 560, true))
      expect(result.current).toBeLessThanOrEqual(2565)
      expect(result.current).toBeCloseTo(2565 * 0.62, 2)
    } finally {
      Object.defineProperty(navigator, 'userAgent', { value: origUa, configurable: true })
    }
  })

  it('components 目录下不再残留 animationDuration: 300/320/360 硬编码', () => {
    const modules = import.meta.glob('../components/**/*.{ts,tsx}', {
      query: '?raw',
      import: 'default',
      eager: true,
    }) as Record<string, string>
    const pattern = /animationDuration:\s*3[0-6]0\b/
    const hits = Object.entries(modules)
      .filter(([, content]) => pattern.test(content))
      .map(([file]) => file)
    expect(Object.keys(modules).length).toBeGreaterThan(10)
    expect(hits).toEqual([])
  })
})
