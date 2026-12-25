import { CHART_TOOLTIP, PALETTE, SCREEN, TOOLTIP_INK } from '../../../constants/theme'
import type { TrendThemeTokens } from './types'

/** 根据深浅色主题返回趋势图色板令牌 */
export function resolveTrendTheme(dark = false): TrendThemeTokens {
  if (dark) {
    return {
      ink: SCREEN.text,
      slate: SCREEN.textMuted,
      muted: SCREEN.textFaint,
      line: SCREEN.line,
      lineSoft: SCREEN.panelSoft,
      surface: SCREEN.panel,
      brand: SCREEN.brand,
      info: SCREEN.cyan,
      teal: SCREEN.cyan,
      success: SCREEN.green,
      warning: SCREEN.orange,
      violet: SCREEN.purple,
    }
  }
  return {
    ink: PALETTE.ink,
    slate: PALETTE.slate,
    muted: PALETTE.muted,
    line: PALETTE.line,
    lineSoft: PALETTE.lineSoft,
    surface: PALETTE.surface,
    brand: PALETTE.brand,
    info: PALETTE.info,
    teal: PALETTE.teal,
    success: PALETTE.success,
    warning: PALETTE.warning,
    violet: PALETTE.violet,
  }
}

/** 构造趋势图通用滚动图例配置 */
export function buildTrendLegend(tokens: TrendThemeTokens, data?: string[]) {
  return {
    type: 'scroll' as const,
    top: 0,
    left: 0,
    right: 0,
    itemWidth: 10,
    itemHeight: 10,
    itemGap: 10,
    textStyle: { color: tokens.slate, fontSize: 11.5 },
    ...(data ? { data } : {}),
  }
}

/** 构造趋势图通用 Tooltip 基础样式 */
export function buildBaseTooltip(trigger: 'axis', axisPointerType: 'shadow' | 'cross') {
  return {
    ...CHART_TOOLTIP,
    trigger,
    axisPointer: { type: axisPointerType },
  }
}

export const TREND_TOOLTIP_INK = TOOLTIP_INK
