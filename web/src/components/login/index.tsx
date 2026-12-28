import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { Alert, Button, ConfigProvider } from 'antd'
import { SafetyCertificateOutlined } from '@ant-design/icons'
import { ADMIN_ORBITAL_MODULES, PRINCIPAL_ORBITAL_MODULES } from './LoginOrbitalShowcase'
import BrandTelemetryPanel from './BrandTelemetryPanel'
import PasswordLoginForm from './PasswordLoginForm'
import { darkThemeConfig } from './helpers'
import '../../styles/login.css'

interface LoginPageProps {
  portal: 'admin' | 'principal'
  onSuccess: () => void
  onPortalChange?: (portal: 'admin' | 'principal') => void
}

/** 统一独立账号登录页（仅保留账号 + 密码认证） */
export function LoginPage({ portal, onSuccess, onPortalChange }: LoginPageProps) {
  const isPrincipal = portal === 'principal'
  const modules = isPrincipal ? PRINCIPAL_ORBITAL_MODULES : ADMIN_ORBITAL_MODULES

  const [activeModuleIdx, setActiveModuleIdx] = useState(0)
  const [showcaseHovered, setShowcaseHovered] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const dockRef = useRef<HTMLDivElement | null>(null)
  const activeModule = modules[activeModuleIdx] ?? modules[0]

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

  useEffect(() => {
    setActiveModuleIdx(0)
  }, [portal])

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
                    <h2 className="login-dock__title">身份认证</h2>
                    <p className="login-dock__sub">请使用平台分配的账号与密码登录</p>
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

              <PasswordLoginForm
                submitting={submitting}
                setSubmitting={setSubmitting}
                onError={setError}
                onSuccess={onSuccess}
              />

              <div className="login-dock__footer">
                <span className="login-dock__security">
                  <SafetyCertificateOutlined aria-hidden="true" />
                  <span>令牌临期自动续签</span>
                </span>
                <span>{isPrincipal ? '仅限授权园所访问' : '独立账号与权限管理'}</span>
              </div>
            </div>
          </div>
        </BrandTelemetryPanel>
      </main>
    </ConfigProvider>
  )
}
