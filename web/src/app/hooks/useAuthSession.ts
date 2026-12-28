import { useCallback, useEffect, useState } from 'react'
import { message } from 'antd'
import { clearAuthToken, getAuthToken, startAuthTokenAutoRenew, stopAuthTokenAutoRenew } from '../../api/http'
import { logoutAccount } from '../../api/auth'
import { resolveInitialLoginTargetPortal, resolveInitialPortalMode } from '../../utils/dashboardInit'

export type PortalMode = 'platform' | 'principal' | 'login'
export type TargetPortal = 'admin' | 'principal'

/** 管理登录态、门户切换、游客只读态与令牌自动续签 */
export function useAuthSession() {
  const [hasToken, setHasToken] = useState(() => Boolean(getAuthToken()))
  const [portalMode, setPortalMode] = useState<PortalMode>(() =>
    resolveInitialPortalMode(Boolean(getAuthToken())),
  )
  const [loginTargetPortal, setLoginTargetPortal] = useState<TargetPortal>(resolveInitialLoginTargetPortal)
  const [guestReadOnly, setGuestReadOnly] = useState(false)

  useEffect(() => {
    const onUnauthorized = () => {
      setHasToken((prev) => {
        if (prev) message.warning('登录状态已过期，请重新登录')
        return false
      })
      setLoginTargetPortal(portalMode === 'principal' ? 'principal' : 'admin')
      setPortalMode('login')
    }
    const onRequestLogin = (event: Event) => {
      const detail = (event as CustomEvent<{ portal?: TargetPortal }>).detail
      setLoginTargetPortal(detail?.portal ?? (portalMode === 'principal' ? 'principal' : 'admin'))
      setPortalMode('login')
    }
    const onGuestReadOnly = () => setGuestReadOnly(true)
    window.addEventListener('dashboard:unauthorized', onUnauthorized)
    window.addEventListener('dashboard:request-login', onRequestLogin)
    window.addEventListener('dashboard:guest-readonly', onGuestReadOnly)
    return () => {
      window.removeEventListener('dashboard:unauthorized', onUnauthorized)
      window.removeEventListener('dashboard:request-login', onRequestLogin)
      window.removeEventListener('dashboard:guest-readonly', onGuestReadOnly)
    }
  }, [portalMode])

  useEffect(() => {
    if (!hasToken) {
      stopAuthTokenAutoRenew()
      return
    }
    startAuthTokenAutoRenew()
    return () => stopAuthTokenAutoRenew()
  }, [hasToken])

  const updateLoginPortal = useCallback((next: TargetPortal) => {
    setLoginTargetPortal(next)
    const url = new URL(window.location.href)
    if (next === 'principal') url.searchParams.set('portal', 'principal')
    else url.searchParams.delete('portal')
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`)
  }, [])

  const handleLoginSuccess = useCallback((target: TargetPortal) => {
    setHasToken(true)
    setGuestReadOnly(false)
    setPortalMode(target === 'principal' ? 'principal' : 'platform')
  }, [])

  const handleLogout = useCallback((target: TargetPortal, silent = false) => {
    void logoutAccount()
    clearAuthToken()
    setHasToken(false)
    setGuestReadOnly(false)
    setLoginTargetPortal(target)
    setPortalMode('login')
    if (!silent) message.success('已退出登录')
  }, [])

  return {
    hasToken,
    portalMode,
    setPortalMode,
    loginTargetPortal,
    guestReadOnly,
    updateLoginPortal,
    handleLoginSuccess,
    handleLogout,
  }
}
