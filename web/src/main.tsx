import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, ConfigProvider, Result, theme as antdTheme } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { DARK_PALETTE, PALETTE } from './constants/theme'
import { ThemeModeProvider, useThemeMode } from './hooks/useThemeMode'
import App from './App.tsx'
import './api/swrCache' // 注册 SWR 快照清理钩子（issues/125 S-01 / C-02）
import { initFrontendObservability, reportFrontendError } from './utils/observability'
import './index.css'

interface ErrorBoundaryState {
  hasError: boolean
}

class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Dashboard render error:', error, info)
    reportFrontendError(error, info.componentStack ?? undefined)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 24,
            background: 'var(--bg-canvas)',
            color: 'var(--ink)',
          }}
        >
          <Result
            status="error"
            title="页面异常，请刷新"
            subTitle="看板组件渲染发生意外错误，刷新页面即可恢复。"
            extra={
              <Button type="primary" onClick={() => window.location.reload()}>
                刷新页面
              </Button>
            }
          />
        </div>
      )
    }
    return this.props.children
  }
}

/** 根据浅色/深色主题动态配置 Ant Design 5 算法与语义令牌 */
function ThemedRoot() {
  const { isDark } = useThemeMode()
  const active = isDark ? DARK_PALETTE : PALETTE
  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          colorPrimary: active.brand,
          colorInfo: active.info,
          colorSuccess: active.success,
          colorWarning: active.warning,
          colorError: active.danger,
          colorText: active.ink,
          colorTextSecondary: active.slate,
          colorTextTertiary: active.muted,
          colorTextPlaceholder: active.muted,
          colorBgLayout: active.canvas,
          colorBgContainer: active.surface,
          colorBorderSecondary: active.line,
          borderRadius: 10,
          borderRadiusLG: 16,
          fontSize: 13,
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
          controlHeight: 32,
        },
        components: {
          Card: {
            headerFontSize: 13,
            paddingLG: 18,
          },
          Table: {
            cellPaddingBlockSM: 9,
            headerBg: isDark ? DARK_PALETTE.surfaceSubtle : PALETTE.lineSoft,
            rowHoverBg: isDark ? DARK_PALETTE.surfaceSubtle : PALETTE.lineSoft,
          },
          Segmented: {
            itemSelectedBg: active.surface,
            itemSelectedColor: active.ink,
          },
          Tabs: {
            itemColor: active.slate,
            itemSelectedColor: active.brand,
            inkBarColor: active.brand,
          },
        },
      }}
    >
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </ConfigProvider>
  )
}

initFrontendObservability()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeModeProvider>
      <ThemedRoot />
    </ThemeModeProvider>
  </StrictMode>,
)
