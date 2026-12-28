import { useCallback, useEffect, useMemo, useState } from 'react'
import { fetchCurrentUser, type AuthUserVO } from '../../api/auth'
import { NAV_GROUPS, type ViewMode } from '../../constants/nav'
import { isAbortLikeError, messageOf } from '../../utils/format'

const ALL_VIEW_MODES: ViewMode[] = NAV_GROUPS.flatMap((group) => group.items.map((item) => item.key))
const ALL_VIEW_SET = new Set<ViewMode>(ALL_VIEW_MODES)

/** 管理当前独立账号资料与实时菜单权限集合（Fail-Closed：未就绪或失败时不放行菜单） */
export function useAuthUser(hasToken: boolean) {
  const [currentUser, setCurrentUser] = useState<AuthUserVO | null>(null)
  const [userLoading, setUserLoading] = useState(false)
  const [userError, setUserError] = useState<string | null>(null)

  const refreshCurrentUser = useCallback(
    async (signal?: AbortSignal) => {
      if (!hasToken) {
        setCurrentUser(null)
        setUserError(null)
        return null
      }
      setUserLoading(true)
      try {
        const user = await fetchCurrentUser({ signal })
        if (!signal?.aborted) {
          setCurrentUser(user)
          setUserError(null)
        }
        return user
      } catch (err) {
        if (signal?.aborted || isAbortLikeError(err)) return null
        setUserError(messageOf(err) || '获取账号权限失败')
        return null
      } finally {
        if (!signal?.aborted) setUserLoading(false)
      }
    },
    [hasToken],
  )

  useEffect(() => {
    if (!hasToken) {
      setCurrentUser(null)
      setUserError(null)
      return
    }
    const controller = new AbortController()
    void refreshCurrentUser(controller.signal)
    return () => controller.abort()
  }, [hasToken, refreshCurrentUser])

  const allowedViews = useMemo<Set<ViewMode>>(() => {
    if (!currentUser) return new Set<ViewMode>()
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
    userError,
    allowedViews,
    canAccessView,
    firstAllowedView,
    refreshCurrentUser,
  }
}
