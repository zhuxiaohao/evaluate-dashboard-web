import { useCallback, useEffect, useRef } from 'react'
import { getMap, init, registerMap, use as registerECharts, type EChartsType } from 'echarts/core'
import { BarChart, HeatmapChart, LineChart, MapChart, PieChart, ScatterChart } from 'echarts/charts'
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkAreaComponent,
  MarkLineComponent,
  MarkPointComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'

// 同步一次性注册全部所需图表与组件，避免异步分片注册导致 BarView 等 layout 处理器未就绪报错
registerECharts([
  BarChart,
  LineChart,
  PieChart,
  ScatterChart,
  HeatmapChart,
  MapChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  DataZoomComponent,
  MarkLineComponent,
  MarkPointComponent,
  MarkAreaComponent,
  TitleComponent,
  CanvasRenderer,
])

export { getMap, init, registerMap }

export type EChartOption = Parameters<EChartsType['setOption']>[0]

/** 兼容旧调用点：所有模块已在模块初始化阶段同步注册完毕 */
export async function ensureEChartsFeatures(_option: EChartOption | null): Promise<void> {
  return Promise.resolve()
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false
}

/**
 * 入场动画默认关闭；仅当调用方显式写了 animation === true 才保留。
 * 只改 animation 开关，tooltip / axis / legend / grid / markLine / markArea / dataZoom
 * 等其它 option 字段原样透传，函数签名与调用点保持不变。
 */
function isCoarsePointer(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(pointer: coarse)').matches
    : false
}

export function withMotionPreference(option: EChartOption): EChartOption {
  const raw = option as Record<string, unknown>
  const base =
    prefersReducedMotion() || raw.animation !== true
      ? ({ ...raw, animation: false } as Record<string, unknown>)
      : { ...raw }
  if (isCoarsePointer() && base.tooltip && typeof base.tooltip === 'object' && !Array.isArray(base.tooltip)) {
    base.tooltip = {
      ...(base.tooltip as Record<string, unknown>),
      triggerOn: 'click',
      confine: true,
    }
  }
  return base as EChartOption
}

/** 给 canvas 容器补读屏等价描述；调用方自带 aria-label 时不覆盖。 */
function ensureAccessibleLabel(element: HTMLDivElement, option: EChartOption | null): void {
  if (element.hasAttribute('aria-label')) return
  const raw = (option ?? {}) as Record<string, unknown>
  const aria = raw.aria as { description?: unknown; label?: unknown } | undefined
  const title = raw.title as { text?: unknown } | string | undefined
  const candidate = aria?.description ?? aria?.label ?? (typeof title === 'string' ? title : title?.text)
  const label = typeof candidate === 'string' && candidate.trim() ? candidate.trim() : '数据图表'
  element.setAttribute('aria-label', label)
  if (!element.hasAttribute('role')) element.setAttribute('role', 'img')
}

interface ChartRuntime {
  observer: ResizeObserver | null
  rafId: number
  handleClick: (params: unknown) => void
  handleResize: () => void
}

export interface UseEChartConfig {
  preserveZoom?: boolean
  zoomKey?: string | number
}

function mergePreservedDataZoom(instance: EChartsType, nextOption: EChartOption): EChartOption {
  const raw = nextOption as Record<string, unknown>
  if (!Array.isArray(raw.dataZoom) || raw.dataZoom.length === 0) return nextOption
  const prevOpt = instance.getOption() as Record<string, unknown> | undefined
  const prevZooms = Array.isArray(prevOpt?.dataZoom)
    ? (prevOpt.dataZoom as Array<Record<string, unknown>>)
    : []
  if (prevZooms.length === 0) return nextOption
  const mergedZooms = raw.dataZoom.map((dz, idx) => {
    const prev = prevZooms[idx]
    if (!dz || typeof dz !== 'object' || !prev) return dz
    const nextItem = { ...(dz as Record<string, unknown>) }
    if (typeof prev.start === 'number') nextItem.start = prev.start
    if (typeof prev.end === 'number') nextItem.end = prev.end
    return nextItem
  })
  return { ...raw, dataZoom: mergedZooms } as EChartOption
}

/**
 * ECharts 实例钩子。
 * 使用回调 ref 而非 useEffect([]) 初始化，确保图表容器在「加载完成 / 空态切换」后
 * 才挂载时也能正确初始化（此前条件渲染会导致图表空白）。
 */
export function useEChart(
  option: EChartOption | null,
  onClick?: (params: Record<string, unknown>) => void,
  config?: UseEChartConfig,
): (element: HTMLDivElement | null) => void {
  const chartRef = useRef<EChartsType | null>(null)
  const runtimeRef = useRef<ChartRuntime | null>(null)
  const optionRef = useRef(option)
  const clickHandlerRef = useRef(onClick)
  const lastZoomKeyRef = useRef<string | number | undefined>(config?.zoomKey)
  const renderGenerationRef = useRef(0)
  optionRef.current = option
  clickHandlerRef.current = onClick

  const applyOption = useCallback((instance: EChartsType, target: EChartOption, preserveZoom: boolean) => {
    renderGenerationRef.current += 1
    if (instance.isDisposed()) return
    const resolved = preserveZoom ? mergePreservedDataZoom(instance, target) : target
    instance.setOption(withMotionPreference(resolved), { notMerge: true, lazyUpdate: false })
  }, [])

  const disposeChart = useCallback(() => {
    const runtime = runtimeRef.current
    if (runtime) {
      if (runtime.rafId) cancelAnimationFrame(runtime.rafId)
      runtime.observer?.disconnect()
      window.removeEventListener('resize', runtime.handleResize)
      const instance = chartRef.current
      if (instance && !instance.isDisposed()) {
        instance.off('click', runtime.handleClick)
        instance.dispose()
      }
      runtimeRef.current = null
    }
    chartRef.current = null
  }, [])

  const attachChart = useCallback(
    (element: HTMLDivElement | null) => {
      disposeChart()
      if (!element) return

      const instance = init(element, undefined, { renderer: 'canvas' })
      ensureAccessibleLabel(element, optionRef.current)
      chartRef.current = instance

      const handleClick = (params: unknown) => {
        if (clickHandlerRef.current && params && typeof params === 'object') {
          clickHandlerRef.current(params as Record<string, unknown>)
        }
      }
      instance.on('click', handleClick)

      const runtime: ChartRuntime = { observer: null, rafId: 0, handleClick, handleResize: () => undefined }
      const handleResize = () => {
        if (element.clientWidth <= 0 || element.clientHeight <= 0) return
        if (runtime.rafId) cancelAnimationFrame(runtime.rafId)
        runtime.rafId = requestAnimationFrame(() => {
          runtime.rafId = 0
          if (!instance.isDisposed() && element.clientWidth > 0 && element.clientHeight > 0) {
            instance.resize()
          }
        })
      }
      runtime.handleResize = handleResize
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null
      runtime.observer = observer
      observer?.observe(element)
      window.addEventListener('resize', handleResize)
      runtimeRef.current = runtime

      if (optionRef.current) {
        applyOption(instance, optionRef.current, false)
      }
    },
    [applyOption, disposeChart],
  )

  const preserveZoom = Boolean(config?.preserveZoom)
  const zoomKey = config?.zoomKey

  useEffect(() => {
    const instance = chartRef.current
    if (!instance || instance.isDisposed()) return
    const keyChanged = zoomKey !== lastZoomKeyRef.current
    lastZoomKeyRef.current = zoomKey
    if (!option) {
      instance.clear()
      return
    }
    applyOption(instance, option, preserveZoom && !keyChanged)
  }, [applyOption, option, preserveZoom, zoomKey])

  // 不在 effect cleanup 里 dispose：StrictMode 会模拟执行一次 cleanup，
  // 若在此销毁实例，ref 回调不会随之重跑，数据已就绪的图表会永久空白
  // （容器残留 _echarts_instance_=""，且没有任何报错）。卸载清理交给 ref(null) 分支。
  return attachChart
}
