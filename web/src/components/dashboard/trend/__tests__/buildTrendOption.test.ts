import { describe, expect, it } from 'vitest'
import { buildTrendChartOption, type BuildTrendOptionParams } from '../buildTrendOption'
import type { OrganModuleTrendVO, UserActivityTrendVO } from '../../../../types/statistics'
import { computeDailyUserActivities } from '../../metrics'

function makeTrendRow(day: number): OrganModuleTrendVO {
  const statPeriod = `2026-12-${String(day).padStart(2, '0')}`
  return {
    statPeriod,
    loginOrganCount: 10 + day,
    activeOrganCount: 8 + day,
    activeTeachers: 20 + day,
    loginCount: 50 + day * 2,
    zhjxCount: 12 + day,
    tysgRecordCount: 8 + day,
    tysgPhotoCount: 100 + day,
    tysgVideoCount: 5,
    jncPageCount: 6,
    gcjlCount: 4,
    aiUseCount: 9,
  }
}

function makeActivityRow(day: number): UserActivityTrendVO {
  const statPeriod = `2026-12-${String(day).padStart(2, '0')}`
  return {
    statPeriod,
    activeUsers: 40 + day,
    activeTeachers: 25 + day,
    activeParents: 15,
    avgDurationMinutes: 12.5,
    totalDurationMinutes: 500,
  } as UserActivityTrendVO
}

function makeParams(
  rows: OrganModuleTrendVO[],
  overrides: Partial<BuildTrendOptionParams> = {},
): BuildTrendOptionParams {
  const activityTrend = rows.map((_, i) => makeActivityRow(i + 1))
  return {
    mode: 'output',
    sorted: rows,
    userActivities: computeDailyUserActivities(rows),
    activityTrend,
    parentActiveByPeriod: new Map(activityTrend.map((r) => [r.statPeriod, 15])),
    wowData: null,
    liveLoginData: rows.map((r) => ({
      statPeriod: r.statPeriod,
      loginPv: r.loginCount,
      activeTeacherUv: r.activeTeachers,
    })),
    allMergedPeriods: rows.map((r) => r.statPeriod),
    timeUnit: 'DAY',
    realDurationSummary: { map: new Map(activityTrend.map((r) => [r.statPeriod, r])), avgMinutes: 12.5 },
    ...overrides,
  }
}

describe('buildTrendChartOption', () => {
  it('空数据时返回 null', () => {
    expect(buildTrendChartOption(makeParams([]))).toBeNull()
  })

  it('单日数据可生成合法产出趋势配置', () => {
    const opt = buildTrendChartOption(makeParams([makeTrendRow(1)], { mode: 'output' }))
    expect(opt).not.toBeNull()
    expect(Array.isArray(opt?.series)).toBe(true)
    expect((opt?.series as unknown[]).length).toBe(5)
  })

  it('超过 31 天时自动开启 slider dataZoom', () => {
    const rows = Array.from({ length: 35 }, (_, i) => makeTrendRow((i % 28) + 1))
    const opt = buildTrendChartOption(makeParams(rows, { mode: 'behavior' }))
    const zooms = opt?.dataZoom as Array<{ type: string }>
    expect(zooms.some((z) => z.type === 'slider')).toBe(true)
  })

  it('移动端窄屏旋转 X 轴标签并启用 containLabel', () => {
    const opt = buildTrendChartOption(
      makeParams([makeTrendRow(1), makeTrendRow(2)], { mode: 'dauVsLogin', containerWidth: 340 }),
    )
    const xAxis = opt?.xAxis as { axisLabel?: { rotate?: number } }
    const grid = opt?.grid as { containLabel?: boolean }
    expect(xAxis.axisLabel?.rotate).toBeGreaterThan(0)
    expect(grid.containLabel).toBe(true)
  })

  it('深色大屏主题使用深色面板色板', () => {
    const opt = buildTrendChartOption(makeParams([makeTrendRow(1)], { mode: 'media', dark: true }))
    const legend = opt?.legend as { textStyle?: { color?: string } }
    expect(legend.textStyle?.color).toBeTruthy()
    expect(opt?.series).toHaveLength(4)
  })

  it('模块操作与产出峰值趋势图左对齐 Y 轴标题且避免左侧裁切', () => {
    for (const mode of ['behavior', 'output'] as const) {
      const opt = buildTrendChartOption(makeParams([makeTrendRow(1)], { mode }))
      const grid = opt?.grid as { containLabel?: boolean }
      const yAxis = opt?.yAxis as { name?: string; nameTextStyle?: { align?: string; padding?: number[] } }
      expect(grid.containLabel).toBe(true)
      expect(yAxis.name).toBe('操作次数（混合口径）')
      expect(yAxis.nameTextStyle?.align).toBe('left')
      expect(yAxis.nameTextStyle?.padding).toBeUndefined()
    }
  })
})
