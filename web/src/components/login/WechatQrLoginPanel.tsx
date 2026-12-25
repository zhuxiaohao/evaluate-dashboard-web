import { Button, Spin, Typography } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import type { WxQrUrlVO } from '../../api/auth'

const { Text } = Typography

interface Props {
  qrLoading: boolean
  qrData: WxQrUrlVO | null
  qrStatusText: string
  loadQrCode: () => Promise<void>
}

export default function WechatQrLoginPanel({ qrLoading, qrData, qrStatusText, loadQrCode }: Props) {
  return (
    <div className="login-wx-box">
      {qrLoading ? (
        <div className="login-wx-box__loading">
          <Spin />
          <Text type="secondary">正在加载微信扫码…</Text>
        </div>
      ) : qrData ? (
        <div className="login-wx-stage">
          <div className="login-wx-reticle">
            <span className="login-wx-reticle__corner login-wx-reticle__corner--tl" aria-hidden="true" />
            <span className="login-wx-reticle__corner login-wx-reticle__corner--tr" aria-hidden="true" />
            <span className="login-wx-reticle__corner login-wx-reticle__corner--bl" aria-hidden="true" />
            <span className="login-wx-reticle__corner login-wx-reticle__corner--br" aria-hidden="true" />
            <span className="login-wx-reticle__scan" aria-hidden="true" />
            <div className="login-wx-box__viewport">
              <iframe title="微信扫码授权" src={qrData.qrUrl} className="login-wx-box__frame" />
            </div>
          </div>
          <div className="login-wx-side">
            <div className="login-wx-status" role="status">
              <span className="login-live-pulse" aria-hidden="true" />
              <span>{qrStatusText}</span>
            </div>
            <p className="login-wx-side__hint">打开手机微信扫一扫，授权后将自动进入看板</p>
            <div className="login-wx-actions">
              <Button size="small" block icon={<ReloadOutlined />} onClick={() => void loadQrCode()}>
                刷新二维码
              </Button>
              <Button size="small" type="link" href={qrData.qrUrl} target="_blank" rel="noreferrer">
                新窗口打开扫码
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <Button icon={<ReloadOutlined />} onClick={() => void loadQrCode()}>
          重新获取微信二维码
        </Button>
      )}
    </div>
  )
}
