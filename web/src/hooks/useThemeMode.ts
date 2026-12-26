import {
  createContext,
  createElement,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { THEME_META_COLOR } from '../constants/theme'

/** 主题模式 */
export type ThemeMode = 'light' | 'dark'

const THEME_STORAGE_KEY = 'eval-dash-theme'

function readInitialThemeMode(): ThemeMode {
  if (typeof window === 'undefined') return 'light'
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    if (saved === 'dark' || saved === 'light') return saved
  } catch {
    // 隐私模式或存储受限时回退默认浅色主题
  }
  return 'light'
}

function applyThemeToDocument(mode: ThemeMode): void {
  if (typeof document === 'undefined') return
  document.documentElement.dataset.theme = mode
  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta) {
    meta.setAttribute('content', mode === 'dark' ? THEME_META_COLOR.dark : THEME_META_COLOR.light)
  }
}

export interface ThemeModeContextValue {
  themeMode: ThemeMode
  isDark: boolean
  setThemeMode: (mode: ThemeMode) => void
  toggleThemeMode: () => void
}

const ThemeModeContext = createContext<ThemeModeContextValue | null>(null)

/** 管理全站浅色/深色主题状态并同步至 localStorage 与根节点 data-theme */
export function useThemeModeState(): ThemeModeContextValue {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    const initial = readInitialThemeMode()
    applyThemeToDocument(initial)
    return initial
  })

  useEffect(() => {
    applyThemeToDocument(themeMode)
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, themeMode)
    } catch {
      // 忽略存储写入异常
    }
  }, [themeMode])

  const setThemeMode = useCallback((mode: ThemeMode) => {
    setThemeModeState(mode)
  }, [])

  const toggleThemeMode = useCallback(() => {
    setThemeModeState((prev) => (prev === 'dark' ? 'light' : 'dark'))
  }, [])

  return useMemo(
    () => ({ themeMode, isDark: themeMode === 'dark', setThemeMode, toggleThemeMode }),
    [themeMode, setThemeMode, toggleThemeMode],
  )
}

/** 主题模式上下文提供者 */
export function ThemeModeProvider({ children }: { children: ReactNode }) {
  const value = useThemeModeState()
  return createElement(ThemeModeContext.Provider, { value }, children)
}

/** 读取或切换全站浅色/深色主题模式 */
export function useThemeMode(): ThemeModeContextValue {
  const ctx = useContext(ThemeModeContext)
  if (!ctx) {
    throw new Error('useThemeMode must be used within ThemeModeProvider')
  }
  return ctx
}
