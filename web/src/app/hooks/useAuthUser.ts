import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchCurrentUser, type AuthUserVO } from '../../api/auth'
import { NAV_GROUPS, type ViewMode } from '../../constants/nav'

const ALL_VIEW_MODES: ViewMode[] = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.key))
const ALL_VIEW_SET = new Set<ViewMode>(ALL_VIEW_MODES)

/** 管理当前独立账号资料、实时菜单权限集合与强制改密状态 */
export function useAuthUser(hasToken: boolean) {
  const [currentUser, setCurrentUser] = useState<AuthUserVO | null>(null)
  const [userLoading, setUserLoading] = useState(false)

  const refreshCurrentUser = useCallback(
    async (signal?: AbortSignal) => {
      if (!hasToken) {
        setCurrentUser(null)
        return null
      }
      setUserLoading(true)
      try {
        const user = await fetchCurrentUser({ signal })
        setCurrentUser(user)
        return user
      } catch {
        return null
      } finally {
        setUserLoading(false)
      }
    },
    [hasToken],
  )

  useEffect(() => {
    if (!hasToken) {
      setCurrentUser(null)
      return
    }
    const controller = new AbortController()
    void refreshCurrentUser(controller.signal)
    return () => controller.abort()
  }, [hasToken, refreshCurrentUser])

  const allowedViews = useMemo<Set<ViewMode>>(() => {
    if (!currentUser) return new Set<ViewMode>(ALL_VIEW_MODES)
    if (currentUser.role === 'SUPER_ADMIN') return new Set<ViewMode>(ALL_VIEW_MODES)
    const set = new Set<ViewMode>()
    for (const key of currentUser.menuPermissions ?? []) {
      if (ALL_VIEW_SET.has(key as ViewMode)) {
        set.add(key as ViewMode)
      }
    }
    return set
  }, [currentUser])

  const canAccessView = useCallback((mode: ViewMode) => allowedViews.has(mode), [allowedViews])

  const firstAllowedView = useMemo<ViewMode | null>(() => {
    for (const mode of ALL_VIEW_MODES) {
      if (allowedViews.has(mode)) return mode
    }
    return null
  }, [allowedViews])

  return {
    currentUser,
    setCurrentUser,
    userLoading,
    allowedViews,
    canAccessView,
    firstAllowedView,
    refreshCurrentUser,
  }
}
