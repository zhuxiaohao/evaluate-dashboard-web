/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import ContentInsightCard, { type InsightMetric, type InsightRow } from './ContentInsightCard'
import { PALETTE } from '../../constants/theme'

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
})

afterEach(cleanup)

const METRICS: InsightMetric[] = [
  { label: '记录次数', value: '680 次', sub: '上学期同期 560 次' },
  { label: '覆盖园所', value: '28 园', sub: '渗透率 23.3%（全平台 120 园）', onClick: vi.fn() },
  { label: '覆盖班级', value: '12 班', sub: '在册 16 班 · 覆盖 75.0%' },
  { label: '覆盖幼儿', value: '180 人', sub: '按素材圈定的幼儿' },
  { label: '班均次数', value: '56.7 次', sub: '上学期同期 51.2 次' },
  { label: '生均次数', value: '3.8 次', sub: '680 次 ÷ 180 人' },
]

const ROWS: InsightRow[] = [
  { label: '在园分享', value: '64.7%', ratio: 64.7, barTip: '在园 440 次 · 在家 240 次' },
  { label: '照片', value: '900', ratio: 75, barTip: '照片 900 张 · 素材合计 1,200 个' },
  { label: '沉默园所', value: '4 园', ratio: null, warn: true, clickHint: '查看沉默园所名单' },
  { label: '零记录班级', value: '2', ratio: null, warn: true },
]

const WEEKS = [60, 72, 80, 88, 96, 104, 84, 96]
const PREV_WEEKS = [50, 60, 64, 70, 78, 84, 74, 80]

describe('ContentInsightCard 三卡共用骨架', () => {
  it('极端同比收敛为 >999%，柱图刻度移到独立横轴', () => {
    const { container } = render(
      <ContentInsightCard
        title="童影拾光学期覆盖"
        color={PALETTE.moduleTysg}
        sub="按学期统计"
        delta={185262.5}
        deltaHint="完整同比 185262.5%"
        metrics={METRICS}
        trendTitle="最近 8 周记录数"
        weekly={WEEKS}
        prevWeekly={PREV_WEEKS}
        rows={ROWS}
        footLeft="最近一次记录 2026-12-24"
        onExpand={vi.fn()}
      />,
    )
    expect(container.querySelector('.insight-delta')?.textContent).toContain('>999%')
    expect(screen.queryByText(/185262/)).toBeNull()
    expect(container.querySelectorAll('.insight-bar__tick')).toHaveLength(0)
    expect(container.querySelectorAll('.insight-bars__axis')).toHaveLength(1)
    expect(container.querySelector('.insight-bars__axis')?.textContent).toContain('7 周前')
    expect(container.querySelector('.insight-bars__axis')?.textContent).toContain('最近一周')
  })

  it('6 格指标拆成顶部 2 格主 KPI 与下方 2×2 紧凑四格', () => {
    const { container } = render(
      <ContentInsightCard title="卡" color={PALETTE.moduleTysg} sub="副标题" metrics={METRICS} rows={ROWS} />,
    )
    expect(container.querySelectorAll('.insight-metrics__hero .insight-metric')).toHaveLength(2)
    expect(container.querySelectorAll('.insight-metrics__hero .insight-metric--hero')).toHaveLength(2)
    expect(container.querySelectorAll('.insight-metrics__subgrid .insight-metric')).toHaveLength(4)

    cleanup()
    const four = render(
      <ContentInsightCard title="卡" color={PALETTE.moduleTysg} sub="副标题" metrics={METRICS.slice(0, 4)} />,
    )
    expect(four.container.querySelectorAll('.insight-metrics__hero')).toHaveLength(0)
    expect(four.container.querySelectorAll('.insight-metrics__subgrid .insight-metric')).toHaveLength(4)
  })

  it('摘要态将无分母项收拢为胶囊区，页脚提供查看全量入口且无重复口径文案', () => {
    const onExpand = vi.fn()
    const { container } = render(
      <ContentInsightCard
        title="卡"
        color={PALETTE.moduleTysg}
        sub="副标题"
        metrics={METRICS}
        rows={ROWS}
        footLeft="最近一次记录 2026-12-24"
        onExpand={onExpand}
      />,
    )
    expect(container.querySelectorAll('.insight-rows .insight-r')).toHaveLength(2)
    expect(container.querySelectorAll('.insight-summary-pills .insight-pill')).toHaveLength(2)
    expect(container.querySelectorAll('.insight-summary-pills .insight-pill--warn')).toHaveLength(2)
    expect(container.textContent).not.toContain('学期口径不受顶部时间筛选影响')

    const more = screen.getByRole('button', { name: /查看全量/ })
    fireEvent.click(more)
    expect(onExpand).toHaveBeenCalledTimes(1)
  })

  it('放大态保留完整明细与 meta，不再渲染胶囊与查看全量入口', () => {
    const { container } = render(
      <ContentInsightCard
        title="卡"
        color={PALETTE.moduleTysg}
        sub="副标题"
        metrics={METRICS}
        rows={ROWS.map((row) => ({ ...row, meta: row.ratio == null ? '占在册 16 班' : undefined }))}
        footLeft="最近一次记录 2026-12-24"
        expanded
      />,
    )
    expect(container.querySelectorAll('.insight-rows .insight-r')).toHaveLength(4)
    expect(container.querySelectorAll('.insight-summary-pills')).toHaveLength(0)
    expect(container.querySelector('.insight-card__foot-more')).toBeNull()
  })
})
