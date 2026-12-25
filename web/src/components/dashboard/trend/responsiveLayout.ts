import { hexToRgba } from '../../../constants/theme'
import type { TrendThemeTokens } from './types'

export interface TrendLayoutConfig {
  isNarrow: boolean
  axisRotate: number
  labelFontSize: number
  grid: {
    left: number
    right: number
    top: number
    bottom: number
    containLabel?: boolean
  }
}

/** 按容器宽度自适应计算边距、字号与 X 轴旋转角度 */
export function resolveResponsiveGrid(
  options: {
    containerWidth?: number
    left: number
    right: number
    top: number
    bottom: number
    containLabel?: boolean
  },
): TrendLayoutConfig {
  const isNarrow = typeof options.containerWidth === 'number' && options.containerWidth < 480
  return {
    isNarrow,
    axisRotate: isNarrow ? 30 : 0,
    labelFontSize: isNarrow ? 10 : 11,
    grid: {
      left: isNarrow ? Math.min(options.left, 16) : options.left,
      right: isNarrow ? Math.min(options.right, 16) : options.right,
      top: isNarrow ? Math.max(options.top, 56) : options.top,
      bottom: isNarrow ? Math.max(options.bottom, 48) : options.bottom,
      ...(options.containLabel || isNarrow ? { containLabel: true } : {}),
    },
  }
}

/** 生成趋势图缩放滑块配置，数据点超过 31 时自动展示底部滑条 */
export function buildDataZoom(len: number, tokens: TrendThemeTokens, forceSlider = false) {
  const zStart = len > 31 ? Math.round(((len - 30) / len) * 100) : 0
  return [
    { type: 'inside' as const, start: forceSlider ? 0 : zStart, end: 100 },
    ...(len > 31 || forceSlider
      ? [
          {
            type: 'slider' as const,
            start: forceSlider ? 0 : zStart,
            end: 100,
            height: forceSlider ? 14 : 18,
            bottom: forceSlider ? 8 : 6,
            borderColor: tokens.line,
            fillerColor: hexToRgba(tokens.info, 0.12),
            handleSize: '85%',
            textStyle: { color: tokens.muted, fontSize: 10 },
          },
        ]
      : []),
  ]
}
