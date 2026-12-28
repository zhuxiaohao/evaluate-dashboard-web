import { render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import axios from 'axios'
import seriesBuilders from '../components/dashboard/trend/seriesBuilders.ts?raw'
import activityOpts from '../components/dashboard/activity/activityChartOptions.ts?raw'
import httpSrc from '../api/http.ts?raw'
import opsSrc from '../components/views/OpsView.tsx?raw'
import { CHART_BAR_RADIUS, CSS_PALETTE, DARK_PALETTE } from '../constants/theme'
import { buildChartPalette } from '../hooks/useChartPalette'
import { clearSwrCache, fetchWithSwr, getSwrStatus } from '../api/swrCache'
import { isAbortLikeError } from '../utils/format'
import ContentInsightCard from '../components/dashboard/ContentInsightCard'
import RiskView from '../components/views/RiskView'
import * as statsApi from '../api/statistics'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Round 9 动效、圆角、暗色模式与接口健壮性', () => {
  it('R9-5: 柱状图配置统一引用 CHART_BAR_RADIUS 常量', () => {
    expect(seriesBuilders).toContain('CHART_BAR_RADIUS')
    expect(activityOpts).toContain('CHART_BAR_RADIUS')
    expect(CHART_BAR_RADIUS.top).toEqual([4, 4, 0, 0])
    expect(CHART_BAR_RADIUS.right).toEqual([0, 4, 4, 0])
  })

  it('R9-6 / R9-7: 深色主题动态调色板与 DOM 组件零静态浅色色值泄漏', () => {
    const darkTheme = buildChartPalette(true)
    const lightTheme = buildChartPalette(false)
    expect(darkTheme.palette.ink).toBe(DARK_PALETTE.ink)
    expect(darkTheme.palette.line).toBe(DARK_PALETTE.line)
    expect(darkTheme.palette.muted).toBe(DARK_PALETTE.muted)
    expect(lightTheme.palette.ink).not.toBe(DARK_PALETTE.ink)

    const { container } = render(
      <ContentInsightCard
        title="测试卡片"
        sub="测试副标题"
        color={CSS_PALETTE.brand}
        metrics={[{ label: '总数', value: '12' }]}
        rows={[{ label: '沉默园所', value: '3 园', warn: true, ratio: 30 }]}
      />,
    )
    const valNode = container.querySelector('.insight-r__v') as HTMLElement | null
    expect(valNode?.style.color).toBe(CSS_PALETTE.warningStrong)
  })

  it('R9-8: SWR 后台刷新失败记录 lastRevalidateError，成功后清零', async () => {
    await clearSwrCache()
    const key = 'round9-swr-test'
    const first = await fetchWithSwr({
      key,
      ttlMs: 10,
      staleMaxMs: 60_000,
      loader: async () => ({ value: 1 }),
    })
    expect(first.data.value).toBe(1)

    await new Promise((resolve) => setTimeout(resolve, 25))
    const stale = await fetchWithSwr({
      key,
      ttlMs: 10,
      staleMaxMs: 60_000,
      loader: async () => {
        throw new Error('后端 500 异常')
      },
    })
    expect(stale.isStale).toBe(true)
    await waitFor(() => {
      expect(getSwrStatus().lastRevalidateError).toContain('后端 500 异常')
    })

    await fetchWithSwr({
      key,
      ttlMs: 10,
      staleMaxMs: 60_000,
      loader: async () => ({ value: 2 }),
    })
    await waitFor(() => {
      expect(getSwrStatus().lastRevalidateError).toBeNull()
    })
    await clearSwrCache()
  })

  it('R9-9: RiskView 子接口 fetchHealthDelta 失败时展示错误提示，取消错误保持静默', async () => {
    expect(isAbortLikeError(new DOMException('aborted', 'AbortError'))).toBe(true)
    expect(isAbortLikeError(new axios.CanceledError('canceled'))).toBe(true)
    expect(isAbortLikeError(new Error('500'))).toBe(false)

    vi.spyOn(statsApi, 'fetchCockpitInsights').mockResolvedValue(null as never)
    vi.spyOn(statsApi, 'fetchHealthDelta').mockRejectedValue(new Error('异动接口超时'))

    render(
      <RiskView
        active
        matrix={[]}
        matrixTotal={0}
        spList={[]}
        loading={false}
        queryParams={{}}
        onSelectOrgan={vi.fn()}
        onPriorityView={vi.fn()}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText(/健康分环比异动：异动接口超时/)).toBeTruthy()
    })
  })

  it('R9-10 / R9-11: http.ts 含离线跳过重试、抖动退避与 401 续签后 aborted 拦截', () => {
    expect(httpSrc).toContain('navigator.onLine !== false')
    expect(httpSrc).toContain('Math.random() * 250')
    expect(httpSrc).toContain('Request aborted during token refresh')
    expect(opsSrc).toContain('pollAbortRef')
    expect(opsSrc).toContain('consecutiveErrors >= 3')
    expect(opsSrc).not.toContain('setInterval(')
  })
})
