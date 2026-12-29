import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import AppSidebar from '../components/AppSidebar'
import { useEChart } from '../components/dashboard/echarts'

const mockResize = vi.fn()
const mockDispose = vi.fn()

vi.mock('echarts/core', async (importOriginal) => {
  const actual = await importOriginal<typeof import('echarts/core')>()
  return {
    ...actual,
    init: () => ({
      setOption: vi.fn(),
      resize: mockResize,
      dispose: mockDispose,
      isDisposed: () => false,
      on: vi.fn(),
      off: vi.fn(),
      clear: vi.fn(),
      getOption: () => ({}),
    }),
  }
})

function ChartHarness() {
  const ref = useEChart({ series: [{ type: 'bar', data: [1, 2, 3] }] })
  return (
    <div
      ref={(el) => {
        if (el) {
          Object.defineProperty(el, 'clientWidth', { configurable: true, value: 400 })
          Object.defineProperty(el, 'clientHeight', { configurable: true, value: 240 })
        }
        ref(el)
      }}
    />
  )
}

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  mockResize.mockClear()
  mockDispose.mockClear()
})

describe('侧边栏丝滑折叠动效与图表防抖', () => {
  it('折叠态保留文字 DOM 并标记 aria-hidden，菜单按钮保留 aria-label', () => {
    const { container } = render(
      <AppSidebar
        viewMode="overview"
        onViewModeChange={vi.fn()}
        collapsed
        onToggleCollapse={vi.fn()}
        mobileOpen={false}
        onMobileClose={vi.fn()}
        isSmallScreen={false}
      />,
    )
    const brandText = container.querySelector('.app-sidebar__brand-text')
    const collapseLabel = container.querySelector('.app-sidebar__collapse-label')
    const itemLabels = container.querySelectorAll('.app-sidebar__item-label')
    const menuButtons = container.querySelectorAll<HTMLButtonElement>('.app-sidebar__item')

    expect(brandText?.getAttribute('aria-hidden')).toBe('true')
    expect(collapseLabel?.getAttribute('aria-hidden')).toBe('true')
    expect(itemLabels.length).toBeGreaterThan(0)
    itemLabels.forEach((node) => expect(node.getAttribute('aria-hidden')).toBe('true'))
    menuButtons.forEach((btn) => expect(btn.getAttribute('aria-label')).toBeTruthy())
  })

  it('折叠态保留 5 个分组标题且禁用聚焦与点击切换', () => {
    const { container } = render(
      <AppSidebar
        viewMode="overview"
        onViewModeChange={vi.fn()}
        collapsed
        onToggleCollapse={vi.fn()}
        mobileOpen={false}
        onMobileClose={vi.fn()}
        isSmallScreen={false}
      />,
    )
    const headers = container.querySelectorAll<HTMLButtonElement>('.app-sidebar__group-title')
    expect(headers).toHaveLength(5)
    headers.forEach((header) => {
      expect(header.getAttribute('tabindex')).toBe('-1')
      expect(header.getAttribute('aria-hidden')).toBe('true')
    })
    fireEvent.click(headers[1])
    expect(window.localStorage.getItem('eval-dash-sidebar-collapsed-groups')).toBe('[]')
  })

  it('一级分组手风琴使用 Grid 折叠类且禁用隐藏子项 Tab 聚焦', () => {
    const { container } = render(
      <AppSidebar
        viewMode="overview"
        onViewModeChange={vi.fn()}
        collapsed={false}
        onToggleCollapse={vi.fn()}
        mobileOpen={false}
        onMobileClose={vi.fn()}
        isSmallScreen={false}
      />,
    )
    const headers = container.querySelectorAll<HTMLButtonElement>('.app-sidebar__group-title')
    fireEvent.click(headers[1])
    const collapses = container.querySelectorAll('.app-sidebar__group-collapse')
    expect(collapses[1].classList.contains('app-sidebar__group-collapse--closed')).toBe(true)
    expect(collapses[1].getAttribute('aria-hidden')).toBe('true')
    expect(collapses[1].hasAttribute('hidden')).toBe(false)
    const hiddenButtons = collapses[1].querySelectorAll<HTMLButtonElement>('.app-sidebar__item')
    expect(hiddenButtons.length).toBeGreaterThan(0)
    hiddenButtons.forEach((btn) => expect(btn.getAttribute('tabindex')).toBe('-1'))
  })

  it('移动端抽屉不受桌面折叠样式影响，文字可读且菜单可点击', () => {
    const onSelect = vi.fn()
    const onClose = vi.fn()
    render(
      <AppSidebar
        viewMode="overview"
        onViewModeChange={onSelect}
        collapsed
        onToggleCollapse={vi.fn()}
        mobileOpen
        onMobileClose={onClose}
        isSmallScreen
      />,
    )
    const drawer = document.querySelector('.app-sidebar--mobile') as HTMLElement
    expect(drawer).toBeTruthy()
    expect(drawer.querySelector('.app-sidebar__brand-text')?.getAttribute('aria-hidden')).not.toBe('true')
    const item = drawer.querySelector<HTMLButtonElement>('[data-view-key="risk"]') as HTMLButtonElement
    expect(item.querySelector('.app-sidebar__item-label')?.getAttribute('aria-hidden')).not.toBe('true')
    fireEvent.click(item)
    expect(onSelect).toHaveBeenCalledWith('risk')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('ECharts ResizeObserver 连续触发 10 次按单帧 rAF 合并且卸载时清理帧句柄', () => {
    vi.useFakeTimers()
    let observerCallback: ResizeObserverCallback | null = null
    class MockResizeObserver {
      constructor(cb: ResizeObserverCallback) {
        observerCallback = cb
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    }
    vi.stubGlobal('ResizeObserver', MockResizeObserver)
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
      window.setTimeout(() => cb(performance.now()), 16),
    )
    vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id))

    const { unmount } = render(<ChartHarness />)
    expect(observerCallback).not.toBeNull()

    for (let i = 0; i < 10; i += 1) {
      act(() => {
        observerCallback?.([], {} as ResizeObserver)
      })
    }
    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(mockResize).toHaveBeenCalledTimes(0)

    act(() => {
      vi.advanceTimersByTime(10)
    })
    expect(mockResize).toHaveBeenCalledTimes(1)
    expect(mockResize).toHaveBeenCalledWith({ animation: { duration: 0 } })

    for (let i = 0; i < 5; i += 1) {
      act(() => {
        observerCallback?.([], {} as ResizeObserver)
      })
    }
    unmount()
    act(() => {
      vi.advanceTimersByTime(100)
    })
    expect(mockResize).toHaveBeenCalledTimes(1)
    expect(mockDispose).toHaveBeenCalledTimes(1)
  })
})
