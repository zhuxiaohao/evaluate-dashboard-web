import type { EChartOption } from '../echarts'
import {
  buildActivityOption,
  buildBehaviorOption,
  buildCompareOption,
  buildDauVsLoginOption,
  buildLiveLoginOption,
  buildMediaOption,
  buildOutputOption,
  buildWowOption,
} from './seriesBuilders'
import { resolveTrendTheme } from './themeTokens'
import type { BuildTrendOptionParams, TrendMode } from './types'

export type { BuildTrendOptionParams, TrendMode }

/** 趋势图 ECharts 配置统一编排入口，保持原有导出签名不变 */
export function buildTrendChartOption(params: BuildTrendOptionParams): EChartOption | null {
  const { mode, sorted, allMergedPeriods, dark } = params
  const activePointCount =
    mode === 'dauVsLogin' || mode === 'compare' ? allMergedPeriods.length : sorted.length
  if (mode !== 'wow' && activePointCount === 0) return null
  const tokens = resolveTrendTheme(dark)
  switch (mode) {
    case 'liveLogin':
      return buildLiveLoginOption(params, tokens)
    case 'dauVsLogin':
      return buildDauVsLoginOption(params, tokens)
    case 'wow':
      return buildWowOption(params, tokens)
    case 'behavior':
      return buildBehaviorOption(params, tokens)
    case 'output':
      return buildOutputOption(params, tokens)
    case 'activity':
      return buildActivityOption(params, tokens)
    case 'compare':
      return buildCompareOption(params, tokens)
    default:
      return buildMediaOption(params, tokens)
  }
}
