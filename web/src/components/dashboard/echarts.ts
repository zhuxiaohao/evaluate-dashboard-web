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
import {
  DARK_HEATMAP_BLUE_SCALE,
  DARK_PALETTE,
  HEATMAP_BLUE_SCALE,
  PALETTE,
  hexToRgba,
} from '../../constants/theme'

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

/**
 * 中心化注入 ECharts 入场与筛选更新动效（按 series.type 精准编排，避免折线点线分离与柱图后半砸墙）；
 * 仅当调用方显式写了 animation === false 时保持关闭。
 * tooltip / axis / legend / grid / markLine / markArea / dataZoom 等配置原样透传。
 */
function isCoarsePointer(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(pointer: coarse)').matches
    : false
}

/** 浅色中性色在深色模式下的高对比度映射表（仅转换中性色与轴线底色，不影响大屏专属色） */
const DARK_COLOR_MAP: Record<string, string> = {
  [PALETTE.ink.toLowerCase()]: DARK_PALETTE.ink,
  [PALETTE.ink2.toLowerCase()]: DARK_PALETTE.slate,
  [PALETTE.slate.toLowerCase()]: DARK_PALETTE.slate,
  [PALETTE.muted.toLowerCase()]: DARK_PALETTE.muted,
  [PALETTE.faint.toLowerCase()]: DARK_PALETTE.muted,
  [PALETTE.line.toLowerCase()]: DARK_PALETTE.line,
  [PALETTE.lineSoft.toLowerCase()]: DARK_PALETTE.surfaceSubtle,
  [PALETTE.lineStrong.toLowerCase()]: DARK_PALETTE.lineStrong,
  [PALETTE.surface.toLowerCase()]: DARK_PALETTE.surface,
  [PALETTE.canvas.toLowerCase()]: DARK_PALETTE.canvas,
  [HEATMAP_BLUE_SCALE[0].toLowerCase()]: DARK_HEATMAP_BLUE_SCALE[0],
  [HEATMAP_BLUE_SCALE[1].toLowerCase()]: DARK_HEATMAP_BLUE_SCALE[1],
  [HEATMAP_BLUE_SCALE[4].toLowerCase()]: DARK_HEATMAP_BLUE_SCALE[4],
}

const DARK_SKIP_COLOR_KEYS = new Set(['borderColor'])

/** 识别浅色五档蓝阶热力色带，暗色模式需整组替换（含 [2]/[3] 位置互换）而不是逐色映射 */
function isHeatmapBlueScaleArray(arr: unknown[]): boolean {
  return (
    arr.length === HEATMAP_BLUE_SCALE.length &&
    arr.every(
      (item, idx) => typeof item === 'string' && item.toLowerCase() === HEATMAP_BLUE_SCALE[idx].toLowerCase(),
    )
  )
}

function isDocumentDarkMode(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'
}

/** 递归把浅色中性文字/网格/边框色适配到深色模式，保留业务主色与大屏专属色不变 */
function adaptOptionForDarkMode(node: unknown, key?: string): unknown {
  if (typeof node === 'string') {
    if (key === 'color' || key === 'areaColor' || key === 'shadowColor' || key === 'borderColor') {
      if (key === 'borderColor' && node.toLowerCase() === PALETTE.surface.toLowerCase()) {
        return DARK_PALETTE.surface
      }
      if (DARK_SKIP_COLOR_KEYS.has(key)) return node
      return DARK_COLOR_MAP[node.toLowerCase()] ?? node
    }
    return node
  }
  if (Array.isArray(node)) {
    if (isHeatmapBlueScaleArray(node)) {
      return [...DARK_HEATMAP_BLUE_SCALE]
    }
    return node.map((item) => adaptOptionForDarkMode(item, key))
  }
  if (!node || typeof node !== 'object') return node
  if (node instanceof Date || node instanceof RegExp) return node
  const proto = Object.getPrototypeOf(node)
  if (proto !== Object.prototype && proto !== null) return node
  const src = node as Record<string, unknown>
  const out: Record<string, unknown> = {}
  for (const k of Object.keys(src)) {
    if (k === 'tooltip' || k === 'formatter' || k === 'rich') {
      out[k] = src[k]
    } else if (k === 'dataZoom' && Array.isArray(src[k])) {
      out[k] = src[k].map((dz) => {
        if (!dz || typeof dz !== 'object') return dz
        const item = adaptOptionForDarkMode(dz, k) as Record<string, unknown>
        if (item.type === 'slider') {
          return {
            ...item,
            backgroundColor: hexToRgba(DARK_PALETTE.surface, 0.45),
            borderColor: DARK_PALETTE.lineStrong,
            fillerColor: hexToRgba(DARK_PALETTE.brand, 0.22),
            dataBackground: {
              lineStyle: { color: DARK_PALETTE.lineStrong },
              areaStyle: { color: hexToRgba(DARK_PALETTE.muted, 0.12) },
            },
            selectedDataBackground: {
              lineStyle: { color: DARK_PALETTE.brand },
              areaStyle: { color: hexToRgba(DARK_PALETTE.brand, 0.24) },
            },
            handleStyle: {
              color: DARK_PALETTE.surfaceSubtle,
              borderColor: DARK_PALETTE.brand,
            },
            moveHandleStyle: {
              color: DARK_PALETTE.lineStrong,
            },
            textStyle: {
              ...((item.textStyle as Record<string, unknown>) ?? {}),
              color: DARK_PALETTE.muted,
            },
          }
        }
        return item
      })
    } else if (k === 'splitArea' && src[k] && typeof src[k] === 'object') {
      const sa = src[k] as Record<string, unknown>
      out[k] = {
        ...sa,
        areaStyle: {
          color: ['rgba(148, 163, 184, 0.04)', 'rgba(148, 163, 184, 0.08)'],
        },
      }
    } else if (k === 'areaStyle' && src[k] && typeof src[k] === 'object') {
      out[k] = src[k]
    } else {
      out[k] = adaptOptionForDarkMode(src[k], k)
    }
  }
  return out
}

export interface MotionOptions {
  /** 切 Tab / 换视角时的轻量入场模式 */
  lightweight?: boolean
  /** 纯换色/放大弹窗等需要静默渲染的场景 */
  disableAnimation?: boolean
}

function enhanceSeriesMotion(seriesList: unknown[], mode: { lightweight: boolean }): unknown[] {
  const hasBar = seriesList.some(
    (item) => item && typeof item === 'object' && (item as Record<string, unknown>).type === 'bar',
  )
  const hasLine = seriesList.some(
    (item) => item && typeof item === 'object' && (item as Record<string, unknown>).type === 'line',
  )
  const isCombo = hasBar && hasLine
  const baseDur = mode.lightweight ? 420 : isCombo ? 520 : 560
  const updateDur = 380
  return seriesList.map((item) => {
    if (!item || typeof item !== 'object') return item
    const s = item as Record<string, unknown>
    if (s.animation === false) return s
    if (s.type === 'bar') {
      const count = Array.isArray(s.data) ? s.data.length : 0
      const barStep =
        isCombo || mode.lightweight || count <= 1 ? 0 : Math.min(12, Math.floor(140 / (count - 1)))
      return {
        ...s,
        animationDuration: s.animationDuration ?? baseDur,
        animationEasing: s.animationEasing ?? 'cubicOut',
        animationDelay: s.animationDelay ?? (barStep > 0 ? (idx: number) => idx * barStep : 0),
        animationDurationUpdate: s.animationDurationUpdate ?? updateDur,
        animationEasingUpdate: s.animationEasingUpdate ?? 'cubicInOut',
        animationDelayUpdate: s.animationDelayUpdate ?? 0,
      }
    }
    if (s.type === 'line') {
      return {
        ...s,
        animationDuration: s.animationDuration ?? baseDur,
        animationEasing: s.animationEasing ?? 'cubicOut',
        animationDelay: s.animationDelay ?? 0,
        animationDurationUpdate: s.animationDurationUpdate ?? updateDur,
        animationEasingUpdate: s.animationEasingUpdate ?? 'cubicInOut',
        animationDelayUpdate: s.animationDelayUpdate ?? 0,
      }
    }
    if (s.type === 'pie') {
      return {
        ...s,
        animationType: s.animationType ?? 'scale',
        animationDuration: s.animationDuration ?? (mode.lightweight ? 420 : 540),
        animationEasing: s.animationEasing ?? 'cubicOut',
        animationDurationUpdate: s.animationDurationUpdate ?? updateDur,
        animationEasingUpdate: s.animationEasingUpdate ?? 'cubicInOut',
        animationDelay: s.animationDelay ?? 0,
        animationDelayUpdate: s.animationDelayUpdate ?? 0,
      }
    }
    if (s.type === 'scatter') {
      return {
        ...s,
        animationDuration: s.animationDuration ?? (mode.lightweight ? 400 : 520),
        animationEasing: s.animationEasing ?? 'cubicOut',
        animationDelay:
          s.animationDelay ?? (mode.lightweight || s.large ? 0 : (idx: number) => Math.min(idx * 4, 100)),
        animationDurationUpdate: s.animationDurationUpdate ?? updateDur,
        animationEasingUpdate: s.animationEasingUpdate ?? 'cubicInOut',
        animationDelayUpdate: s.animationDelayUpdate ?? 0,
      }
    }
    if (s.type === 'heatmap' || s.type === 'map') {
      return {
        ...s,
        animationDuration: s.animationDuration ?? (mode.lightweight ? 400 : 520),
        animationEasing: s.animationEasing ?? 'cubicOut',
        animationDelay: s.animationDelay ?? 0,
        animationDurationUpdate: s.animationDurationUpdate ?? updateDur,
        animationEasingUpdate: s.animationEasingUpdate ?? 'cubicInOut',
        animationDelayUpdate: s.animationDelayUpdate ?? 0,
      }
    }
    return s
  })
}

export function withMotionPreference(option: EChartOption, motionOpts: MotionOptions = {}): EChartOption {
  const raw = option as Record<string, unknown>
  const lightweight = Boolean(motionOpts.lightweight)
  const disable = raw.animation === false || Boolean(motionOpts.disableAnimation)
  const rootDuration = lightweight ? 420 : 560
  const base = disable
    ? ({ ...raw, animation: false } as Record<string, unknown>)
    : ({
        ...raw,
        animation: true,
        animationDuration: raw.animationDuration ?? rootDuration,
        animationEasing: raw.animationEasing ?? 'cubicOut',
        animationDurationUpdate: raw.animationDurationUpdate ?? 380,
        animationEasingUpdate: raw.animationEasingUpdate ?? 'cubicInOut',
        animationDelay: raw.animationDelay ?? 0,
        animationDelayUpdate: raw.animationDelayUpdate ?? 0,
        ...(Array.isArray(raw.series) ? { series: enhanceSeriesMotion(raw.series, { lightweight }) } : {}),
      } as Record<string, unknown>)
  const themed = isDocumentDarkMode() ? (adaptOptionForDarkMode(base) as Record<string, unknown>) : base
  if (themed.tooltip && typeof themed.tooltip === 'object' && !Array.isArray(themed.tooltip)) {
    const tooltipObj = themed.tooltip as Record<string, unknown>
    themed.tooltip = {
      ...tooltipObj,
      confine: tooltipObj.confine ?? true,
      ...(isCoarsePointer() ? { triggerOn: 'click' } : {}),
    }
  }
  return themed as EChartOption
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

interface GeoRoamSeriesState {
  zoom?: number
  center?: unknown[]
}

interface ChartRuntime {
  observer: ResizeObserver | null
  rafId: number
  handleClick: (params: unknown) => void
  handleGeoRoam: () => void
  handleResize: () => void
  geoRoamState: Record<number, GeoRoamSeriesState> | null
}

export interface UseEChartConfig {
  preserveZoom?: boolean
  zoomKey?: string | number
  disableAnimation?: boolean
}

function getAxisCount(axis: unknown): number {
  if (Array.isArray(axis)) return axis.length
  return axis ? 1 : 0
}

function canMorphUpdate(instance: EChartsType, nextOption: EChartOption): boolean {
  const prevOpt = instance.getOption() as Record<string, unknown> | undefined
  const nextRaw = nextOption as Record<string, unknown>
  const prevSeries = Array.isArray(prevOpt?.series) ? (prevOpt.series as Array<Record<string, unknown>>) : []
  const nextSeries = Array.isArray(nextRaw.series) ? (nextRaw.series as Array<Record<string, unknown>>) : []
  if (prevSeries.length === 0 || prevSeries.length !== nextSeries.length) return false
  if (Boolean(prevOpt?.dataset) !== Boolean(nextRaw.dataset)) return false
  if (getAxisCount(prevOpt?.yAxis) !== getAxisCount(nextRaw.yAxis)) return false
  return prevSeries.every(
    (series, idx) => series?.type === nextSeries[idx]?.type && series?.name === nextSeries[idx]?.name,
  )
}

function mergePreservedZoom(
  instance: EChartsType,
  nextOption: EChartOption,
  geoRoamState: Record<number, GeoRoamSeriesState> | null,
): EChartOption {
  const raw = nextOption as Record<string, unknown>
  let result = raw
  const prevOpt = instance.getOption() as Record<string, unknown> | undefined

  if (Array.isArray(raw.dataZoom) && raw.dataZoom.length > 0) {
    const prevZooms = Array.isArray(prevOpt?.dataZoom)
      ? (prevOpt.dataZoom as Array<Record<string, unknown>>)
      : []
    if (prevZooms.length > 0) {
      const mergedZooms = raw.dataZoom.map((dz, idx) => {
        const prev = prevZooms[idx]
        if (!dz || typeof dz !== 'object' || !prev) return dz
        const nextItem = { ...(dz as Record<string, unknown>) }
        if (typeof prev.start === 'number') nextItem.start = prev.start
        if (typeof prev.end === 'number') nextItem.end = prev.end
        return nextItem
      })
      result = { ...result, dataZoom: mergedZooms }
    }
  }

  if (geoRoamState && Array.isArray(raw.series)) {
    let changed = false
    const mergedSeries = raw.series.map((series, idx) => {
      if (!series || typeof series !== 'object') return series
      const s = series as Record<string, unknown>
      const saved = geoRoamState[idx]
      if (s.type !== 'map' || !saved) return series
      changed = true
      return {
        ...s,
        ...(typeof saved.zoom === 'number' ? { zoom: saved.zoom } : {}),
        ...(Array.isArray(saved.center) ? { center: saved.center } : {}),
      }
    })
    if (changed) {
      result = { ...result, series: mergedSeries }
    }
  }

  return result as EChartOption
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
  const lastThemeRef = useRef<boolean>(isDocumentDarkMode())
  const renderGenerationRef = useRef(0)
  const disableAnimation = Boolean(config?.disableAnimation)
  optionRef.current = option
  clickHandlerRef.current = onClick

  const applyOption = useCallback(
    (instance: EChartsType, target: EChartOption, preserveZoom: boolean, silent = false) => {
      renderGenerationRef.current += 1
      if (instance.isDisposed()) return
      lastThemeRef.current = isDocumentDarkMode()
      const prevOpt = instance.getOption() as Record<string, unknown> | undefined
      const prevSeries = Array.isArray(prevOpt?.series) ? prevOpt.series : []
      const resolved = preserveZoom
        ? mergePreservedZoom(instance, target, runtimeRef.current?.geoRoamState ?? null)
        : target
      const morph = canMorphUpdate(instance, resolved)
      const effectiveDisable = silent || disableAnimation
      if (morph) {
        instance.setOption(withMotionPreference(resolved, { disableAnimation: effectiveDisable }), {
          notMerge: false,
          replaceMerge: ['series', 'xAxis', 'yAxis', 'legend'],
          lazyUpdate: false,
        })
        return
      }
      instance.setOption(
        withMotionPreference(resolved, {
          lightweight: prevSeries.length > 0,
          disableAnimation: effectiveDisable,
        }),
        { notMerge: true, lazyUpdate: false },
      )
    },
    [disableAnimation],
  )

  const disposeChart = useCallback(() => {
    const runtime = runtimeRef.current
    if (runtime) {
      if (runtime.rafId) cancelAnimationFrame(runtime.rafId)
      runtime.observer?.disconnect()
      window.removeEventListener('resize', runtime.handleResize)
      const instance = chartRef.current
      if (instance && !instance.isDisposed()) {
        instance.off('click', runtime.handleClick)
        instance.off('georoam', runtime.handleGeoRoam)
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

      const runtime: ChartRuntime = {
        observer: null,
        rafId: 0,
        handleClick,
        handleGeoRoam: () => undefined,
        handleResize: () => undefined,
        geoRoamState: null,
      }
      const handleGeoRoam = () => {
        if (instance.isDisposed()) return
        const opt = instance.getOption() as Record<string, unknown> | undefined
        const series = Array.isArray(opt?.series) ? (opt.series as Array<Record<string, unknown>>) : []
        const snapshot: Record<number, GeoRoamSeriesState> = {}
        series.forEach((s, idx) => {
          if (s?.type === 'map') {
            snapshot[idx] = {
              zoom: typeof s.zoom === 'number' ? s.zoom : undefined,
              center: Array.isArray(s.center) ? [...s.center] : undefined,
            }
          }
        })
        runtime.geoRoamState = snapshot
      }
      runtime.handleGeoRoam = handleGeoRoam
      instance.on('georoam', handleGeoRoam)
      const handleResize = () => {
        if (element.clientWidth <= 0 || element.clientHeight <= 0) return
        if (runtime.rafId) cancelAnimationFrame(runtime.rafId)
        runtime.rafId = requestAnimationFrame(() => {
          runtime.rafId = 0
          if (!instance.isDisposed() && element.clientWidth > 0 && element.clientHeight > 0) {
            instance.resize({ animation: { duration: 0 } })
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
    if (keyChanged && runtimeRef.current) {
      runtimeRef.current.geoRoamState = null
    }
    if (!option) {
      instance.clear()
      return
    }
    applyOption(instance, option, preserveZoom && !keyChanged)
  }, [applyOption, option, preserveZoom, zoomKey])

  // 监听根节点 data-theme 切换，静默刷新配色且同帧去重
  useEffect(() => {
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return
    const observer = new MutationObserver(() => {
      const instance = chartRef.current
      if (!instance || instance.isDisposed() || !optionRef.current) return
      const nextDark = isDocumentDarkMode()
      if (nextDark === lastThemeRef.current) return
      lastThemeRef.current = nextDark
      applyOption(instance, optionRef.current, preserveZoom, true)
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => observer.disconnect()
  }, [applyOption, preserveZoom])

  // 不在 effect cleanup 里 dispose：StrictMode 会模拟执行一次 cleanup，
  // 若在此销毁实例，ref 回调不会随之重跑，数据已就绪的图表会永久空白
  // （容器残留 _echarts_instance_=""，且没有任何报错）。卸载清理交给 ref(null) 分支。
  return attachChart
}
