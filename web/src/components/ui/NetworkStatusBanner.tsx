import { Button } from 'antd'
import { WifiOutlined } from '@ant-design/icons'

interface NetworkStatusBannerProps {
  isOnline: boolean
  onRetry: () => void
}

/** 弱网/断网全局提示横幅，在线时不渲染任何 DOM */
export default function NetworkStatusBanner({ isOnline, onRetry }: NetworkStatusBannerProps) {
  if (isOnline) return null
  return (
    <div
      role="alert"
      aria-live="assertive"
      className="network-status-banner"
      data-testid="network-offline-banner"
    >
      <span className="network-status-banner__text">
        <WifiOutlined aria-hidden="true" /> 当前网络已断开，恢复后将自动刷新数据
      </span>
      <Button size="small" type="primary" onClick={onRetry}>
        立即重试
      </Button>
    </div>
  )
}
