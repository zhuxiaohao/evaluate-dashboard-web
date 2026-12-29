import { useEffect, useMemo, useState } from 'react'
import { CHART_TOOLTIP, DARK_PALETTE, hexToRgba, PALETTE } from '../constants/theme'

export interface ChartThemePalette {
  brand: string
  info: string
  teal: string
  success: string
  warning: string
  danger: string
  violet: string
  ink: string
  ink2: string
  slate: string
  muted: string
  line: string
  lineSoft: string
  lineStrong: string
  surface: string
  canvas: string
}

export interface ChartTooltipConfig {
  confine: boolean
  backgroundColor: string
  borderWidth: number
  padding: [number, number]
  extraCssText: string
  textStyle: { color: string; fontSize: number; lineHeight: number }
}

function readIsDarkMode(): boolean {
  return typeof document !== 'undefined' && document.documentElement.dataset.theme === 'dark'
}

/** 构造跟随深浅主题切换的 ECharts 调色板与提示框配置 */
export function buildChartPalette(isDark: boolean): {
  isDark: boolean
  palette: ChartThemePalette
  tooltip: ChartTooltipConfig
} {
  if (isDark) {
    return {
      isDark: true,
      palette: {
        brand: DARK_PALETTE.brand,
        info: DARK_PALETTE.info,
        teal: DARK_PALETTE.teal,
        success: DARK_PALETTE.success,
        warning: DARK_PALETTE.warning,
        danger: DARK_PALETTE.danger,
        violet: DARK_PALETTE.violet,
        ink: DARK_PALETTE.ink,
        ink2: DARK_PALETTE.slate,
        slate: DARK_PALETTE.slate,
        muted: DARK_PALETTE.muted,
        line: DARK_PALETTE.line,
        lineSoft: hexToRgba(DARK_PALETTE.slate, 0.14),
        lineStrong: DARK_PALETTE.lineStrong,
        surface: DARK_PALETTE.surface,
        canvas: DARK_PALETTE.canvas,
      },
      tooltip: {
        ...CHART_TOOLTIP,
        backgroundColor: 'rgba(15, 23, 42, 0.96)',
        extraCssText: `border-radius:8px;border:1px solid ${DARK_PALETTE.lineStrong};box-shadow:0 12px 28px rgba(0,0,0,.45);`,
      },
    }
  }
  return {
    isDark: false,
    palette: {
      brand: PALETTE.brand,
      info: PALETTE.info,
      teal: PALETTE.teal,
      success: PALETTE.success,
      warning: PALETTE.warning,
      danger: PALETTE.danger,
      violet: PALETTE.violet,
      ink: PALETTE.ink,
      ink2: PALETTE.ink2,
      slate: PALETTE.slate,
      muted: PALETTE.muted,
      line: PALETTE.line,
      lineSoft: PALETTE.lineSoft,
      lineStrong: PALETTE.lineStrong,
      surface: PALETTE.surface,
      canvas: PALETTE.canvas,
    },
    tooltip: CHART_TOOLTIP,
  }
}

/** 供 ECharts 图表组件使用的动态主题色钩子（兼容无 ThemeModeProvider 的独立挂载与单测） */
export function useChartPalette() {
  const [isDark, setIsDark] = useState<boolean>(readIsDarkMode)

  useEffect(() => {
    if (typeof MutationObserver === 'undefined' || typeof document === 'undefined') return
    const sync = () => setIsDark(readIsDarkMode())
    const observer = new MutationObserver(sync)
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    sync()
    return () => observer.disconnect()
  }, [])

  return useMemo(() => buildChartPalette(isDark), [isDark])
}
