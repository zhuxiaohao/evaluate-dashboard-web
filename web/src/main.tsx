import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, Result } from 'antd'
import { ThemeModeProvider } from './hooks/useThemeMode'
import { ThemedRoot } from './theme/ThemedRoot'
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

/** 应用根：Ant Design 主题配置（含暗色浮层/圆角/减弱动效）与错误边界 */
function ThemedApp() {
  return (
    <ThemedRoot>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </ThemedRoot>
  )
}

initFrontendObservability()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeModeProvider>
      <ThemedApp />
    </ThemeModeProvider>
  </StrictMode>,
)
