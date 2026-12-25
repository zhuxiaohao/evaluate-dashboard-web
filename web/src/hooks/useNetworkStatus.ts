import { useEffect, useRef, useState } from 'react'

export interface NetworkStatusState {
  isOnline: boolean
  wasOffline: boolean
  lastOnlineAt: Date | null
}

/** 监听浏览器 online/offline 事件并在断网恢复时触发静默重连回调 */
export function useNetworkStatus(onReconnect?: () => void): NetworkStatusState {
  const [state, setState] = useState<NetworkStatusState>(() => {
    const online = typeof navigator !== 'undefined' ? navigator.onLine !== false : true
    return {
      isOnline: online,
      wasOffline: !online,
      lastOnlineAt: online ? new Date() : null,
    }
  })
  const reconnectRef = useRef(onReconnect)
  reconnectRef.current = onReconnect
  const isOnlineRef = useRef(state.isOnline)

  useEffect(() => {
    const handleOffline = () => {
      isOnlineRef.current = false
      setState((prev) => ({ ...prev, isOnline: false, wasOffline: true }))
    }
    const handleOnline = () => {
      const shouldNotify = !isOnlineRef.current
      isOnlineRef.current = true
      setState((prev) => ({
        isOnline: true,
        wasOffline: prev.wasOffline || shouldNotify,
        lastOnlineAt: new Date(),
      }))
      if (shouldNotify) reconnectRef.current?.()
    }
    window.addEventListener('offline', handleOffline)
    window.addEventListener('online', handleOnline)
    return () => {
      window.removeEventListener('offline', handleOffline)
      window.removeEventListener('online', handleOnline)
    }
  }, [])

  return state
}
