// @vitest-environment jsdom
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as statsApi from '../api/statistics'
import { useActivityTracker } from './useActivityTracker'
import { useIsSmallScreen, useMediaQuery } from './useMediaQuery'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('useMediaQuery & useIsSmallScreen', () => {
  it('响应 matchMedia 状态与 change 事件', () => {
    let matches = true
    const listeners = new Set<() => void>()
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: vi.fn().mockImplementation((query: string) => ({
        get matches() {
          return matches
        },
        media: query,
        addEventListener: (_: string, cb: () => void) => listeners.add(cb),
        removeEventListener: (_: string, cb: () => void) => listeners.delete(cb),
      })),
    })

    function Probe() {
      const custom = useMediaQuery('(min-width: 1024px)')
      const small = useIsSmallScreen()
      return (
        <div>
          <span data-testid="custom">{String(custom)}</span>
          <span data-testid="small">{String(small)}</span>
        </div>
      )
    }

    render(<Probe />)
    expect(screen.getByTestId('custom').textContent).toBe('true')
    expect(screen.getByTestId('small').textContent).toBe('true')

    act(() => {
      matches = false
      listeners.forEach((cb) => cb())
    })
    expect(screen.getByTestId('custom').textContent).toBe('false')
  })
})

describe('useActivityTracker', () => {
  it('在 StrictMode 下正常发送交互心跳与切后台停留时长', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 8, 10, 0, 0))
    const heartbeatSpy = vi.spyOn(statsApi, 'reportActivityHeartbeat').mockResolvedValue(undefined)
    const leaveSpy = vi.spyOn(statsApi, 'reportActivityLeave').mockImplementation(() => {})

    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      value: 'visible',
    })

    function TrackerHost() {
      useActivityTracker(10000)
      return <div>active</div>
    }

    render(
      <StrictMode>
        <TrackerHost />
      </StrictMode>,
    )

    // 发生真实交互后推进 60s，应触发心跳
    act(() => {
      vi.advanceTimersByTime(2000)
      fireEvent.click(window)
      vi.advanceTimersByTime(60000)
    })
    expect(heartbeatSpy).toHaveBeenCalled()

    // 切后台应上报有效停留秒数
    act(() => {
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        value: 'hidden',
      })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(leaveSpy).toHaveBeenCalled()
    expect(leaveSpy.mock.calls[0][0].eventType).toBe('LEAVE')
    expect(leaveSpy.mock.calls[0][0].durationSeconds).toBeGreaterThan(0)
  })

  it('心跳返回 401 时熔断后续心跳与 LEAVE 上报', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 8, 10, 0, 0))
    const heartbeatSpy = vi
      .spyOn(statsApi, 'reportActivityHeartbeat')
      .mockRejectedValue({ code: 401, message: 'unauthorized' })
    const leaveSpy = vi.spyOn(statsApi, 'reportActivityLeave').mockImplementation(() => {})

    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    function TrackerHost() {
      useActivityTracker(10000)
      return <div>active</div>
    }
    render(<TrackerHost />)

    await act(async () => {
      vi.advanceTimersByTime(2000)
      fireEvent.click(window)
      vi.advanceTimersByTime(60000)
      await Promise.resolve()
    })
    expect(heartbeatSpy).toHaveBeenCalledTimes(1)

    act(() => {
      vi.advanceTimersByTime(60000)
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(heartbeatSpy).toHaveBeenCalledTimes(1)
    expect(leaveSpy).not.toHaveBeenCalled()
  })

  it('enabled=false 时不发送心跳，切回前台后无新交互不触发心跳', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 8, 10, 0, 0))
    const heartbeatSpy = vi.spyOn(statsApi, 'reportActivityHeartbeat').mockResolvedValue(undefined)
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })

    function DisabledHost() {
      useActivityTracker(10000, false)
      return <div>anon</div>
    }
    const { unmount } = render(<DisabledHost />)
    act(() => {
      fireEvent.click(window)
      vi.advanceTimersByTime(65000)
    })
    expect(heartbeatSpy).not.toHaveBeenCalled()
    unmount()

    function EnabledHost() {
      useActivityTracker(10000, true)
      return <div>auth</div>
    }
    render(<EnabledHost />)
    act(() => {
      fireEvent.click(window)
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
      document.dispatchEvent(new Event('visibilitychange'))
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
      document.dispatchEvent(new Event('visibilitychange'))
      vi.advanceTimersByTime(60000)
    })
    expect(heartbeatSpy).not.toHaveBeenCalled()
  })
})
