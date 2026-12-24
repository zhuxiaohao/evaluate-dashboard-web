import { Component, type ErrorInfo, type ReactNode } from 'react'
import { Button } from 'antd'
import { WarningOutlined } from '@ant-design/icons'

interface ChartErrorBoundaryProps {
  children: ReactNode
  onRetry?: () => void
}

interface ChartErrorBoundaryState {
  hasError: boolean
  isChunkError: boolean
}

/**
 * 图表 chunk 加载/渲染失败兜底。
 * 不包裹它时，lazy + Suspense 的 fallback 会因 rejected import 永久停留。
 * 视觉沿用 .empty-block / StateBlocks 的令牌，不额外引入样式令牌。
 */
export default class ChartErrorBoundary extends Component<ChartErrorBoundaryProps, ChartErrorBoundaryState> {
  state: ChartErrorBoundaryState = { hasError: false, isChunkError: false }

  static getDerivedStateFromError(error: Error): ChartErrorBoundaryState {
    const msg = error?.message || ''
    const isChunkError =
      error?.name === 'ChunkLoadError' ||
      /Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk/i.test(msg)
    return { hasError: true, isChunkError }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('图表模块加载失败', error, info.componentStack)
  }

  private handleRetry = () => {
    this.props.onRetry?.()
    this.setState({ hasError: false, isChunkError: false })
  }

  private handleReload = () => {
    window.location.reload()
  }

  render() {
    if (!this.state.hasError) return this.props.children
    return (
      <div className="empty-block" role="alert">
        <div className="empty-block__icon">
          <WarningOutlined />
        </div>
        <div className="empty-block__title">图表模块加载失败</div>
        <div className="empty-block__desc">
          {this.state.isChunkError
            ? '异步脚本加载失败（可能因版本更新或网络中断），请刷新页面重新加载。'
            : '图表渲染异常，可尝试局部重试或刷新页面。'}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Button type="primary" size="small" onClick={this.handleReload}>
            刷新页面
          </Button>
          {!this.state.isChunkError && (
            <Button size="small" onClick={this.handleRetry}>
              局部重试
            </Button>
          )}
        </div>
      </div>
    )
  }
}
