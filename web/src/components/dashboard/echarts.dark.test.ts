import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DARK_HEATMAP_BLUE_SCALE, DARK_PALETTE, HEATMAP_BLUE_SCALE, PALETTE } from '../../constants/theme'
import { withMotionPreference, type EChartOption } from './echarts'

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '')
  const channels = [0, 2, 4].map((idx) => {
    const value = parseInt(clean.slice(idx, idx + 2), 16) / 255
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}

describe('withMotionPreference 暗色热力图色阶', () => {
  beforeEach(() => {
    document.documentElement.dataset.theme = 'dark'
  })

  afterEach(() => {
    delete document.documentElement.dataset.theme
  })

  it('整组替换 HEATMAP_BLUE_SCALE 为 DARK_HEATMAP_BLUE_SCALE，亮度单调递增且普通蓝色不变', () => {
    const option = {
      animation: false,
      visualMap: {
        min: 0,
        max: 100,
        inRange: { color: [...HEATMAP_BLUE_SCALE] },
      },
      series: [
        {
          type: 'map',
          itemStyle: { areaColor: PALETTE.lineSoft, borderColor: PALETTE.surface },
        },
        {
          type: 'bar',
          itemStyle: { color: PALETTE.info },
        },
      ],
    } as unknown as EChartOption

    const themed = withMotionPreference(option) as unknown as {
      visualMap: { inRange: { color: string[] } }
      series: Array<{ itemStyle: { color?: string; areaColor?: string; borderColor?: string } }>
    }

    expect(themed.visualMap.inRange.color).toEqual([...DARK_HEATMAP_BLUE_SCALE])
    const lums = themed.visualMap.inRange.color.map(relativeLuminance)
    for (let i = 1; i < lums.length; i += 1) {
      expect(lums[i], `第 ${i} 档亮度应高于前一档`).toBeGreaterThan(lums[i - 1])
    }
    expect(themed.series[1].itemStyle.color).toBe(PALETTE.info)
    expect(themed.series[0].itemStyle.borderColor).toBe(DARK_PALETTE.surface)
  })

  it('浅色主题保持原始 HEATMAP_BLUE_SCALE 不变', () => {
    delete document.documentElement.dataset.theme
    const option = {
      animation: false,
      visualMap: { inRange: { color: [...HEATMAP_BLUE_SCALE] } },
    } as unknown as EChartOption
    const themed = withMotionPreference(option) as unknown as {
      visualMap: { inRange: { color: string[] } }
    }
    expect(themed.visualMap.inRange.color).toEqual([...HEATMAP_BLUE_SCALE])
  })
})
