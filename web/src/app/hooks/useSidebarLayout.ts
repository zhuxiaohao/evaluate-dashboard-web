import { useCallback, useEffect, useRef, useState } from 'react'
import { useIsCompactDesktop, useIsDrawerNav, useIsSmallScreen } from '../../hooks/useMediaQuery'

/** 管理侧边栏折叠、移动端抽屉与响应式断点状态 */
export function useSidebarLayout() {
  const isSmallScreen = useIsSmallScreen()
  const isDrawerNav = useIsDrawerNav()
  const isCompactDesktop = useIsCompactDesktop()
  const userToggledSidebarRef = useRef(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(
    () => typeof window !== 'undefined' && window.innerWidth <= 1279 && window.innerWidth > 1023,
  )
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    if (isDrawerNav) return
    if (!userToggledSidebarRef.current) {
      setSidebarCollapsed(isCompactDesktop)
    }
  }, [isCompactDesktop, isDrawerNav])

  const toggleSidebarCollapse = useCallback(() => {
    userToggledSidebarRef.current = true
    setSidebarCollapsed((prev) => !prev)
  }, [])

  return {
    isSmallScreen,
    isDrawerNav,
    sidebarCollapsed,
    toggleSidebarCollapse,
    mobileMenuOpen,
    setMobileMenuOpen,
  }
}
