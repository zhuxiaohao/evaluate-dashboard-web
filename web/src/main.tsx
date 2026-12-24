import { Component, StrictMode, type ErrorInfo, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, ConfigProvider, Result } from 'antd'
import zhCN from 'antd/locale/zh_CN'
import { PALETTE } from './constants/theme'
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
            background: PALETTE.canvas,
            color: PALETTE.ink,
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

initFrontendObservability()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: PALETTE.brand,
          colorInfo: PALETTE.info,
          colorSuccess: PALETTE.success,
          colorWarning: PALETTE.warning,
          colorError: PALETTE.danger,
          colorText: PALETTE.ink,
          colorTextSecondary: PALETTE.slate,
          colorTextTertiary: PALETTE.muted,
          colorTextPlaceholder: PALETTE.muted,
          colorBgLayout: PALETTE.canvas,
          colorBgContainer: PALETTE.surface,
          colorBorderSecondary: PALETTE.line,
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
            headerBg: PALETTE.lineSoft,
            rowHoverBg: PALETTE.lineSoft,
          },
          Segmented: {
            itemSelectedBg: PALETTE.surface,
            itemSelectedColor: PALETTE.ink,
          },
          Tabs: {
            itemColor: PALETTE.slate,
            itemSelectedColor: PALETTE.brand,
            inkBarColor: PALETTE.brand,
          },
        },
      }}
    >
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </ConfigProvider>
  </StrictMode>,
)
