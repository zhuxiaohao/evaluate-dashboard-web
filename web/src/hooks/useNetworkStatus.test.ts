import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useNetworkStatus } from './useNetworkStatus'

describe('useNetworkStatus', () => {
  it('监听 offline/online 事件并在重连时触发回调', () => {
    const onReconnect = vi.fn()
    const { result } = renderHook(() => useNetworkStatus(onReconnect))
    expect(result.current.isOnline).toBe(true)

    act(() => {
      window.dispatchEvent(new Event('offline'))
    })
    expect(result.current.isOnline).toBe(false)
    expect(result.current.wasOffline).toBe(true)
    expect(onReconnect).not.toHaveBeenCalled()

    act(() => {
      window.dispatchEvent(new Event('online'))
    })
    expect(result.current.isOnline).toBe(true)
    expect(result.current.lastOnlineAt).toBeInstanceOf(Date)
    expect(onReconnect).toHaveBeenCalledTimes(1)
  })
})
