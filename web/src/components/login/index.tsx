import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { Alert, Button, ConfigProvider, Segmented } from 'antd'
import { MobileOutlined, QrcodeOutlined, SafetyCertificateOutlined, UserOutlined } from '@ant-design/icons'
import { ADMIN_ORBITAL_MODULES, PRINCIPAL_ORBITAL_MODULES } from './LoginOrbitalShowcase'
import BrandTelemetryPanel from './BrandTelemetryPanel'
import PasswordLoginForm from './PasswordLoginForm'
import WechatQrLoginPanel from './WechatQrLoginPanel'
import AccountBindForm from './AccountBindForm'
import { darkThemeConfig, type LoginTab } from './helpers'
import { useSmsCode } from './useSmsCode'
import { useWxLoginSession } from './useWxLoginSession'
import '../../styles/login.css'

interface LoginPageProps {
  portal: 'admin' | 'principal'
  onSuccess: () => void
  onPortalChange?: (portal: 'admin' | 'principal') => void
}

/** 统一登录页（支持账号密码、短信验证码与微信扫码Ticket闭环，采用星轨智枢沉浸式双栏体验） */
export function LoginPage({ portal, onSuccess, onPortalChange }: LoginPageProps) {
  const appTypeId = portal === 'principal' ? 10001 : 10000
  const isPrincipal = portal === 'principal'
  const modules = isPrincipal ? PRINCIPAL_ORBITAL_MODULES : ADMIN_ORBITAL_MODULES

  const [activeModuleIdx, setActiveModuleIdx] = useState(0)
  const [showcaseHovered, setShowcaseHovered] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dockRef = useRef<HTMLDivElement | null>(null)

  const { countdown, handleSendCode } = useSmsCode(setError)
  const wx = useWxLoginSession({ portal, appTypeId, onSuccess, onError: setError })
  const activeModule = modules[activeModuleIdx] ?? modules[0]

  // 左侧智教星环每隔 4.8 秒柔和轮转聚焦模块，悬停或减弱动效模式下暂停
  useEffect(() => {
    const reduced =
      typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced || showcaseHovered) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      setActiveModuleIdx((prev) => (prev + 1) % modules.length)
    }, 4800)
    return () => window.clearInterval(timer)
  }, [modules.length, showcaseHovered])

  // 门户切换时复位星环焦点
  useEffect(() => {
    setActiveModuleIdx(0)
  }, [portal])

  // 直接写 CSS 自定义属性驱动卡片棱镜聚光，避免高频 setState 重渲染
  const handleDockMouseMove = useCallback((event: MouseEvent<HTMLDivElement>) => {
    const el = dockRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--spot-x', `${event.clientX - rect.left}px`)
    el.style.setProperty('--spot-y', `${event.clientY - rect.top}px`)
  }, [])

  return (
    <ConfigProvider theme={darkThemeConfig}>
      <main className="login-gateway" data-tone={activeModule.tone}>
        <BrandTelemetryPanel
          portal={portal}
          modules={modules}
          activeIndex={activeModuleIdx}
          onSelectIndex={setActiveModuleIdx}
          onHoverChange={setShowcaseHovered}
        >
          <div className="login-dock-wrap">
            <div ref={dockRef} className="login-dock" onMouseMove={handleDockMouseMove}>
              <div className="login-dock__spotlight" aria-hidden="true" />

              <div className="login-dock__header">
                <div className="login-dock__heading">
                  <span className="login-dock__shield" aria-hidden="true">
                    <SafetyCertificateOutlined />
                  </span>
                  <div>
                    <h2 className="login-dock__title">
                      {wx.pendingBindTicket ? '绑定已有账号' : '身份认证'}
                    </h2>
                    <p className="login-dock__sub">
                      {wx.pendingBindTicket
                        ? '完成手机号核验后下次即可直接扫码进入'
                        : isPrincipal
                          ? '请使用园所管理员或园长账号验证进入'
                          : '支持账号密码、短信验证码与微信扫码验证'}
                    </p>
                  </div>
                </div>
                <Button
                  type="text"
                  size="small"
                  className={`login-dock__portal-pill${
                    isPrincipal ? ' login-dock__portal-pill--principal' : ''
                  }`}
                  disabled={!onPortalChange}
                  title={onPortalChange ? '点击切换登录入口（平台运营 / 园长工作台）' : undefined}
                  onClick={() => onPortalChange?.(isPrincipal ? 'admin' : 'principal')}
                >
                  {isPrincipal ? '园长视角' : '平台运营'}
                  {onPortalChange ? ' · 切换' : ''}
                </Button>
              </div>

              {error && (
                <Alert type="error" showIcon message={error} closable onClose={() => setError(null)} />
              )}

              {wx.pendingBindTicket ? (
                <AccountBindForm
                  ticket={wx.pendingBindTicket}
                  appTypeId={appTypeId}
                  submitting={wx.submitting}
                  setSubmitting={wx.setSubmitting}
                  countdown={countdown}
                  handleSendCode={handleSendCode}
                  onError={setError}
                  onSuccess={onSuccess}
                  onCancel={() => wx.setPendingBindTicket(null)}
                />
              ) : (
                <>
                  <Segmented
                    block
                    className="login-segmented"
                    value={wx.tab}
                    onChange={(v) => {
                      setError(null)
                      wx.setTab(v as LoginTab)
                    }}
                    options={[
                      { label: '账号密码', value: 'pwd', icon: <UserOutlined /> },
                      { label: '短信登录', value: 'sms', icon: <MobileOutlined /> },
                      { label: '微信扫码', value: 'wx', icon: <QrcodeOutlined /> },
                    ]}
                  />

                  {(wx.tab === 'pwd' || wx.tab === 'sms') && (
                    <PasswordLoginForm
                      tab={wx.tab}
                      appTypeId={appTypeId}
                      submitting={wx.submitting}
                      setSubmitting={wx.setSubmitting}
                      countdown={countdown}
                      handleSendCode={handleSendCode}
                      onError={setError}
                      onSuccess={onSuccess}
                    />
                  )}

                  {wx.tab === 'wx' && (
                    <WechatQrLoginPanel
                      qrLoading={wx.qrLoading}
                      qrData={wx.qrData}
                      qrStatusText={wx.qrStatusText}
                      loadQrCode={wx.loadQrCode}
                    />
                  )}
                </>
              )}

              <div className="login-dock__footer">
                <span className="login-dock__security">
                  <SafetyCertificateOutlined aria-hidden="true" />
                  <span>令牌临期自动续签</span>
                </span>
                <span>{isPrincipal ? '仅限授权园所访问' : '角色权限严格隔离'}</span>
              </div>
            </div>
          </div>
        </BrandTelemetryPanel>
      </main>
    </ConfigProvider>
  )
}
