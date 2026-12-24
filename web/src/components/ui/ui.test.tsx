// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PALETTE } from '../../constants/theme'
import ChartErrorBoundary from './ChartErrorBoundary'
import KpiCard from './KpiCard'
import MetricGlossaryDrawer from './MetricGlossaryDrawer'
import SectionHeading from './SectionHeading'
import Sparkline from './Sparkline'
import { EmptyBlock, SkeletonRows } from './StateBlocks'
import { usePanelZoom } from './usePanelZoom'

beforeEach(() => {
  // AntD Drawer / 响应式断点依赖 matchMedia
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

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

describe('Sparkline', () => {
  it('渲染趋势 SVG 与末端纯圆标记，全等值居中绘制不贴底', () => {
    const { container } = render(<Sparkline values={[10, 10, 10]} color={PALETTE.brand} height={40} fill />)
    const svg = screen.getByRole('img', { name: '周期趋势迷你图' })
    expect(svg).toBeTruthy()
    expect(svg.querySelector('linearGradient')).toBeTruthy()
    const path = svg.querySelector('path')
    expect(path?.getAttribute('d')).toContain('20.00')
    const dot = container.querySelector('span[aria-hidden="true"]') as HTMLElement | null
    expect(dot?.style.top).toBe('50%')
  })

  it('空数组或 NaN 序列兜底渲染且不抛出异常', () => {
    render(<Sparkline values={[Number.NaN, Number.NaN]} color={PALETTE.brand} />)
    expect(screen.getByRole('img', { name: '周期趋势迷你图' })).toBeTruthy()
  })
})

describe('KpiCard', () => {
  it('支持渲染指标值、涨跌徽标与键盘无障碍触发', () => {
    const onClick = vi.fn()
    render(
      <KpiCard
        label="活跃机构"
        value="128"
        unit="家"
        caption="较上期增长"
        icon={<span>I</span>}
        accent={PALETTE.brand}
        delta={{ dir: 'up', pct: 12.5, text: '较上期 +12.5%' }}
        onClick={onClick}
      />,
    )
    const card = screen.getByRole('button')
    expect(screen.getByText('128')).toBeTruthy()
    expect(screen.getByText('+12.5%')).toBeTruthy()
    fireEvent.keyDown(card, { key: 'Enter' })
    fireEvent.keyDown(card, { key: ' ' })
    expect(onClick).toHaveBeenCalledTimes(2)
  })

  it('无 onClick 时非可点击态，正确渲染下降与持平态', () => {
    render(
      <KpiCard
        label="静态指标"
        value="50"
        caption="较上期下降"
        icon={<span>I</span>}
        accent={PALETTE.info}
        delta={{ dir: 'down', pct: -5, text: '较上期 -5.0%' }}
      />,
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('-5.0%')).toBeTruthy()
  })
})

describe('StateBlocks & SectionHeading', () => {
  it('正确渲染空态、骨架屏播报状态与区块标题', () => {
    render(
      <>
        <SectionHeading
          eyebrow="OVERVIEW"
          title="核心概览"
          description="描述信息"
          extra={<span>操作</span>}
        />
        <EmptyBlock title="暂无数据" description="请调整筛选" compact />
        <SkeletonRows rows={3} live />
      </>,
    )
    expect(screen.getByRole('heading', { level: 2, name: '核心概览' })).toBeTruthy()
    expect(screen.getByText('暂无数据')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('数据加载中…')
  })
})

describe('ChartErrorBoundary', () => {
  it('捕获子组件异常展示错误兜底并支持触发 onRetry', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const onRetry = vi.fn()
    let shouldThrow = true
    function BrokenChild() {
      if (shouldThrow) throw new Error('chunk failed')
      return <div>图表已恢复</div>
    }

    render(
      <ChartErrorBoundary onRetry={onRetry}>
        <BrokenChild />
      </ChartErrorBoundary>,
    )

    expect(screen.getByRole('alert')).toBeTruthy()
    expect(screen.getByText('图表模块加载失败')).toBeTruthy()
    shouldThrow = false
    fireEvent.click(screen.getByRole('button', { name: '局部重试' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(screen.getByText('图表已恢复')).toBeTruthy()
    consoleSpy.mockRestore()
  })

  it('chunk 加载失败时仅展示刷新页面，不展示无效的局部重试', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    function ChunkBroken() {
      const broken = true
      if (broken) throw new Error('Failed to fetch dynamically imported module: /assets/ScreenView.js')
      return null
    }
    render(
      <ChartErrorBoundary>
        <ChunkBroken />
      </ChartErrorBoundary>,
    )
    expect(screen.getByRole('button', { name: '刷新页面' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: '局部重试' })).toBeNull()
    consoleSpy.mockRestore()
  })
})

describe('usePanelZoom', () => {
  function ZoomHarness() {
    const zoom = usePanelZoom()
    return (
      <>
        {zoom.wrap(() => (
          <div className="zoom-harness-panel" data-zoomed={String(zoom.zoomed)}>
            {zoom.zoomButton}
          </div>
        ))}
        <button type="button" onClick={zoom.close}>
          外部收起
        </button>
      </>
    )
  }

  it('放大只是多开一份弹窗副本，原位置内容不动、不收窄页面，收起后回到单份', () => {
    render(<ZoomHarness />)
    expect(screen.getAllByRole('button', { name: '放大模块' })).toHaveLength(1)
    expect(document.querySelectorAll('.zoom-harness-panel')).toHaveLength(1)

    fireEvent.click(screen.getAllByRole('button', { name: '放大模块' })[0])
    expect(screen.getByRole('dialog')).toBeTruthy()
    // 摘要位那一份仍然留在页面上（不再搬走、也不留白块占位），弹窗里是第二份
    expect(document.querySelectorAll('.zoom-harness-panel')).toHaveLength(2)
    expect(document.querySelector('.panel-zoom-ghost')).toBeNull()
    // 弹窗期间锁住背景滚动：手机端滚动落在 html 上，antd 默认只锁 body
    expect(document.documentElement.classList.contains('zoom-scroll-locked')).toBe(true)
    // 起锁前量好滚动条宽度写进 --zoom-sb-comp，CSS 用它把 body 收窄同样的量，
    // 抵消滚动条消失带来的宽度跳变（否则 auto-fit 网格会重排）
    expect(document.documentElement.style.getPropertyValue('--zoom-sb-comp')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: '外部收起' }))
    // 摘要位那份从头到尾没动过：放大状态回到 false，页面内容不会被卸载再重挂
    expect(document.querySelector('.zoom-harness-panel')?.getAttribute('data-zoomed')).toBe('false')
    expect(document.documentElement.classList.contains('zoom-scroll-locked')).toBe(false)
    expect(document.documentElement.style.getPropertyValue('--zoom-sb-comp')).toBe('')
    // 摘要位的放大按钮一直在（放大期间也不卸载），面板头部高度不会因此变化
    expect(document.querySelector('.zoom-harness-panel .panel-zoom-btn')).toBeTruthy()
  })
})

describe('MetricGlossaryDrawer', () => {
  it('支持打开抽屉、按来源检索、无匹配空态与清空筛选', () => {
    render(<MetricGlossaryDrawer />)
    fireEvent.click(screen.getByRole('button', { name: '指标口径说明' }))
    const clearBtn = screen.getByRole('button', { name: '清空筛选' }) as HTMLButtonElement
    expect(clearBtn.disabled).toBe(true)

    const input = screen.getByPlaceholderText('搜索指标，例如「健康分」「操作量」')
    fireEvent.change(input, { target: { value: 'sys_organ_module_daily_stat' } })
    expect(clearBtn.disabled).toBe(false)

    fireEvent.change(input, { target: { value: '不存在的指标关键词XYZ' } })
    expect(screen.getByText('没有匹配的指标')).toBeTruthy()

    fireEvent.click(clearBtn)
    expect((input as HTMLInputElement).value).toBe('')
    expect(clearBtn.disabled).toBe(true)
  })
})
