// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as statsApi from '../api/statistics'
import OnboardingView from '../components/views/OnboardingView'
import { withMotionPreference } from '../components/dashboard/echarts'
import { buildChartPalette } from '../hooks/useChartPalette'
import { DARK_PALETTE } from '../constants/theme'
import { TIER_LABELS } from '../constants/copy'
import { buildCompareMetricRow } from '../utils/comparePeriod'
import { captureElementAsPng } from '../utils/screenshot'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  delete document.documentElement.dataset.theme
})

describe('Round 21 前端健壮性、深色对比度与口径回归', () => {
  it('T10: buildCompareMetricRow 对 NaN/Infinity 输入净化为 0 与 flat', () => {
    const row = buildCompareMetricRow({
      key: 'k',
      groupKey: 'g',
      name: '指标',
      unit: '次',
      kind: 'count',
      curr: Number.NaN,
      prev: Number.POSITIVE_INFINITY,
      calcMode: 'total',
      currDays: 7,
      prevDays: 7,
    })
    expect(row.curr).toBe(0)
    expect(row.prev).toBe(0)
    expect(row.dir).toBe('flat')
  })

  it('T10/T11/T12: OnboardingView 兼容未知枚举与 NaN 百分比，刷新失败保留旧数据且局部重试不触发全局 onRefresh', async () => {
    const globalRefresh = vi.fn()
    const spy = vi
      .spyOn(statsApi, 'fetchOrganOnboarding')
      .mockResolvedValueOnce({
        totalNewOrgans: 1,
        day7ActivatedRate: 100,
        day30FullModuleRate: 100,
        stalledOrganCount: 0,
        milestones: [
          { stepKey: 'class_setup', stepLabel: 'D1 建班', reachedCount: 1, totalCount: 1, rate: Number.NaN },
          { stepKey: 'teacher_login', stepLabel: '教师登录', reachedCount: 0, totalCount: 1, rate: -5 },
        ],
        retentionCompare: [],
        gardens: [
          {
            organId: 101,
            organName: '测试新园',
            province: '浙江省',
            city: '杭州市',
            salesperson: '张三',
            openedAt: '2026-12-20',
            openedDays: 9,
            classSetupDone: true,
            parentBindDone: false,
            firstContentDone: false,
            firstZhjxDone: false,
            stageStatus: 'UNKNOWN_FUTURE_STAGE' as unknown as 'IN_PROGRESS',
          },
        ],
      })
      .mockRejectedValueOnce(new Error('模拟超时'))
      .mockResolvedValueOnce({
        totalNewOrgans: 2,
        day7ActivatedRate: 50,
        day30FullModuleRate: 50,
        stalledOrganCount: 1,
        milestones: [],
        retentionCompare: [],
        gardens: [],
      })

    const { rerender } = render(<OnboardingView queryParams={{}} refreshKey={0} onRefresh={globalRefresh} />)
    expect(await screen.findByText('测试新园')).toBeTruthy()
    expect(screen.getByText('UNKNOWN_FUTURE_STAGE')).toBeTruthy()
    const bars = screen.getAllByRole('progressbar')
    expect(bars[0].getAttribute('aria-valuenow')).toBe('0')
    expect(bars[1].getAttribute('aria-valuenow')).toBe('0')

    rerender(<OnboardingView queryParams={{}} refreshKey={1} onRefresh={globalRefresh} />)
    expect(await screen.findByText(/模拟超时/)).toBeTruthy()
    expect(screen.getByText('测试新园')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '重 试' }))
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(3))
    expect(globalRefresh).not.toHaveBeenCalled()
  })

  it('T13: captureElementAsPng 对 0x0 节点返回 false', async () => {
    const el = document.createElement('div')
    expect(await captureElementAsPng(el, 'zero-size')).toBe(false)
  })

  it('T14/T17/T20: 深色 teal/lineSoft、全局 confine:true 与 TIER_LABELS 格式正确', () => {
    const dark = buildChartPalette(true)
    expect(dark.palette.teal).toBe(DARK_PALETTE.teal)
    expect(dark.palette.teal).not.toBe(buildChartPalette(false).palette.teal)
    expect(dark.palette.lineSoft).toContain('rgba(')

    const opt = withMotionPreference({ tooltip: { trigger: 'axis' }, series: [] }) as {
      tooltip: { confine?: boolean }
    }
    expect(opt.tooltip.confine).toBe(true)

    const optExplicitFalse = withMotionPreference({
      tooltip: { trigger: 'axis', confine: false },
      series: [],
    }) as { tooltip: { confine?: boolean } }
    expect(optExplicitFalse.tooltip.confine).toBe(false)

    expect(TIER_LABELS.A).toBe('A 级 · 优秀')
    expect(TIER_LABELS.D).toBe('D 级 · 待跟进')
  })
})
