import type { ReactNode } from 'react'
import { ConfigProvider } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { useThemeMode } from '../hooks/useThemeMode'
import { buildAntdTheme } from './antdTheme'

/** 根据浅色/深色主题动态配置 Ant Design 5 算法、浮层与语义令牌 */
export function ThemedRoot({ children }: { children?: ReactNode }) {
  const { isDark } = useThemeMode()
  return (
    <ConfigProvider locale={zhCN} theme={buildAntdTheme({ isDark })}>
      {children}
    </ConfigProvider>
  )
}
