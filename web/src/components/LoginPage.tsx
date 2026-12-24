import { useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react'
import {
  Alert,
  Button,
  ConfigProvider,
  Form,
  Input,
  Segmented,
  Space,
  Spin,
  Typography,
  theme as antdTheme,
} from 'antd'
import {
  LockOutlined,
  MobileOutlined,
  QrcodeOutlined,
  ReloadOutlined,
  SafetyCertificateOutlined,
  UserOutlined,
} from '@ant-design/icons'
import {
  exchangeWxQrCode,
  fetchWxQrStatus,
  fetchWxQrUrl,
  pwdLogin,
  sendSmsCode,
  smsLogin,
  wxTicketBind,
  wxTicketLogin,
  type WxQrUrlVO,
} from '../api/auth'
import { resetVisitSessionId } from '../hooks/useActivityTracker'
import { messageOf } from '../utils/format'
import { PALETTE, SCREEN } from '../constants/theme'
import { LoginStarfieldCanvas } from './login/LoginStarfieldCanvas'
import {
  ADMIN_ORBITAL_MODULES,
  LoginOrbitalShowcase,
  PRINCIPAL_ORBITAL_MODULES,
} from './login/LoginOrbitalShowcase'
import '../styles/login.css'

const { Text } = Typography
const WX_TARGET_PORTAL_KEY = 'dash_wx_target_portal'
const WX_LOGIN_MSG_TYPE = 'dashboard:wx-login-callback'

interface WxCallbackMessage {
  type: typeof WX_LOGIN_MSG_TYPE
  status?: 'AUTHORIZED' | 'NEED_BIND' | 'ERROR'
  ticket?: string
  message?: string
}

function isInsideIframe(): boolean {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

function clearWxTargetPortal() {
  try {
    window.sessionStorage.removeItem(WX_TARGET_PORTAL_KEY)
  } catch {
    // 忽略存储访问异常
  }
}

type LoginTab = 'pwd' | 'sms' | 'wx'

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
  const [tab, setTab] = useState<LoginTab>('pwd')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [countdown, setCountdown] = useState(0)
  const [qrLoading, setQrLoading] = useState(false)
  const [qrData, setQrData] = useState<WxQrUrlVO | null>(null)
  const [qrStatusText, setQrStatusText] = useState('请使用微信扫一扫授权登录')
  const [pendingBindTicket, setPendingBindTicket] = useState<string | null>(null)
  const [bindMode, setBindMode] = useState<'pwd' | 'sms'>('pwd')
  const [pwdForm] = Form.useForm<{ username: string; password: string }>()
  const [smsForm] = Form.useForm<{ username: string; code: string }>()
  const [bindForm] = Form.useForm<{ username: string; password?: string; code?: string }>()
  const pollTimerRef = useRef<number | null>(null)
  const callbackHandledRef = useRef(false)
  const ticketConsumedRef = useRef(false)
  const pollErrorCountRef = useRef(0)
  const dockRef = useRef<HTMLDivElement | null>(null)

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current)
      pollTimerRef.current = null
    }
  }, [])

  const finishWxTicketLogin = useCallback(
    (ticket: string) => {
      if (ticketConsumedRef.current) return
      ticketConsumedRef.current = true
      stopPolling()
      setSubmitting(true)
      setError(null)
      setQrStatusText('已授权，正在进入看板…')
      void wxTicketLogin({ ticket, appTypeId })
        .then(() => {
          clearWxTargetPortal()
          resetVisitSessionId()
          onSuccess()
        })
        .catch((err) => {
          ticketConsumedRef.current = false
          const msg = messageOf(err) || '微信扫码登录失败，请重试'
          setError(msg)
          setQrStatusText(msg)
        })
        .finally(() => {
          setSubmitting(false)
        })
    },
    [appTypeId, onSuccess, stopPolling],
  )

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

  // 接收 iframe 内回跳转发的微信授权结果，实现扫码确认后父页面秒级登录跳转
  useEffect(() => {
    const onMessage = (event: MessageEvent<WxCallbackMessage>) => {
      if (event.origin !== window.location.origin) return
      const payload = event.data
      if (!payload || payload.type !== WX_LOGIN_MSG_TYPE) return
      if (payload.status === 'NEED_BIND' && payload.ticket) {
        stopPolling()
        setPendingBindTicket(payload.ticket)
        setTab('wx')
        return
      }
      if (payload.status === 'AUTHORIZED' && payload.ticket) {
        finishWxTicketLogin(payload.ticket)
        return
      }
      if (payload.status === 'ERROR') {
        stopPolling()
        const msg = payload.message || '微信扫码登录失败，请重试'
        setError(msg)
        setQrStatusText(msg)
      }
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [finishWxTicketLogin, stopPolling])

  useEffect(() => {
    const url = new URL(window.location.href)
    const ticket = url.searchParams.get('wxTicket')
    const status = url.searchParams.get('wxStatus')
    const code = url.searchParams.get('code')
    const state = url.searchParams.get('state')

    if (ticket) {
      callbackHandledRef.current = true
      url.searchParams.delete('wxTicket')
      url.searchParams.delete('wxStatus')
      window.history.replaceState(null, '', url.toString())
      // 若回调落在 iframe 内，交由父页面统一消费 ticket 并完成顶层跳转，避免抢消费
      if (isInsideIframe()) {
        setTab('wx')
        setQrStatusText(status === 'NEED_BIND' ? '已识别微信账号，正在跳转绑定…' : '已授权，正在进入看板…')
        window.parent.postMessage(
          {
            type: WX_LOGIN_MSG_TYPE,
            status: status === 'NEED_BIND' ? 'NEED_BIND' : 'AUTHORIZED',
            ticket,
          } satisfies WxCallbackMessage,
          window.location.origin,
        )
        return
      }
      if (status === 'NEED_BIND') {
        setPendingBindTicket(ticket)
        setTab('wx')
        return
      }
      finishWxTicketLogin(ticket)
      return
    }

    if (code && state && state.startsWith('dash_')) {
      callbackHandledRef.current = true
      url.searchParams.delete('code')
      url.searchParams.delete('state')
      window.history.replaceState(null, '', url.toString())
      setTab('wx')
      setSubmitting(true)
      setQrStatusText('正在验证微信授权…')
      const inFrame = isInsideIframe()
      void exchangeWxQrCode(code, state)
        .then((res) => {
          if (inFrame) {
            setQrStatusText(res.status === 'AUTHORIZED' ? '已授权，正在进入看板…' : res.message || '授权完成')
            window.parent.postMessage(
              {
                type: WX_LOGIN_MSG_TYPE,
                status:
                  res.status === 'AUTHORIZED'
                    ? 'AUTHORIZED'
                    : res.status === 'NEED_BIND'
                      ? 'NEED_BIND'
                      : 'ERROR',
                ticket: res.ticket,
                message: res.message,
              } satisfies WxCallbackMessage,
              window.location.origin,
            )
            return
          }
          if (res.status === 'AUTHORIZED' && res.ticket) {
            finishWxTicketLogin(res.ticket)
            return
          }
          if (res.status === 'NEED_BIND' && res.ticket) {
            setPendingBindTicket(res.ticket)
            return
          }
          setError(res.message || '微信扫码登录失败，请重试')
          setQrStatusText(res.message || '微信扫码授权失败，请点击刷新二维码')
        })
        .catch((err) => {
          const msg = messageOf(err) || '微信扫码登录失败，请重试'
          if (inFrame) {
            window.parent.postMessage(
              { type: WX_LOGIN_MSG_TYPE, status: 'ERROR', message: msg } satisfies WxCallbackMessage,
              window.location.origin,
            )
          }
          setError(msg)
          setQrStatusText(msg)
        })
        .finally(() => {
          setSubmitting(false)
        })
    }
  }, [finishWxTicketLogin])

  useEffect(() => {
    if (countdown <= 0) return
    const id = window.setTimeout(() => setCountdown((c) => Math.max(0, c - 1)), 1000)
    return () => window.clearTimeout(id)
  }, [countdown])

  const loadQrCode = useCallback(async () => {
    ticketConsumedRef.current = false
    pollErrorCountRef.current = 0
    setQrLoading(true)
    setError(null)
    setQrStatusText('正在生成微信扫码授权…')
    try {
      window.sessionStorage.setItem(WX_TARGET_PORTAL_KEY, portal)
    } catch {
      // 忽略存储访问异常
    }
    try {
      const res = await fetchWxQrUrl()
      setQrData(res)
      setQrStatusText('请使用微信扫描下方二维码')
    } catch (err) {
      setQrData(null)
      setError(messageOf(err) || '微信二维码加载失败，点击重试；若持续异常请联系管理员')
    } finally {
      setQrLoading(false)
    }
  }, [portal])

  useEffect(() => {
    if (tab !== 'wx' || pendingBindTicket) {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
      return
    }
    if (callbackHandledRef.current) {
      callbackHandledRef.current = false
      return
    }
    void loadQrCode()
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearInterval(pollTimerRef.current)
        pollTimerRef.current = null
      }
    }
  }, [tab, pendingBindTicket, loadQrCode])

  useEffect(() => {
    if (tab !== 'wx' || !qrData?.state || pendingBindTicket) return
    stopPolling()
    pollTimerRef.current = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      void fetchWxQrStatus(qrData.state)
        .then((res) => {
          pollErrorCountRef.current = 0
          if (res.status === 'AUTHORIZED' && res.ticket) {
            finishWxTicketLogin(res.ticket)
          } else if (res.status === 'NEED_BIND' && res.ticket) {
            stopPolling()
            setPendingBindTicket(res.ticket)
          } else if (res.status === 'EXPIRED' || res.status === 'ERROR') {
            stopPolling()
            setQrStatusText(res.message || '二维码已过期，请点击刷新')
          }
        })
        .catch(() => {
          pollErrorCountRef.current += 1
          if (pollErrorCountRef.current >= 3) {
            setQrStatusText('状态同步异常，请刷新二维码或新窗口打开')
          }
        })
    }, 2000)
    return stopPolling
  }, [tab, qrData, pendingBindTicket, finishWxTicketLogin, stopPolling])

  const handleSendCode = async (phone?: string) => {
    const target = (phone || '').trim()
    if (!target) {
      setError('请先输入手机号')
      return
    }
    if (!/^1\d{10}$/.test(target)) {
      setError('请输入正确的11位手机号')
      return
    }
    setError(null)
    try {
      await sendSmsCode(target)
      setCountdown(60)
    } catch (err) {
      setError(messageOf(err) || '发送验证码失败')
    }
  }

  const handlePwdSubmit = async (values: { username: string; password: string }) => {
    setSubmitting(true)
    setError(null)
    try {
      await pwdLogin({ ...values, appTypeId })
      resetVisitSessionId()
      onSuccess()
    } catch (err) {
      setError(messageOf(err) || '登录失败，请检查账号或密码')
    } finally {
      setSubmitting(false)
    }
  }

  const handleSmsSubmit = async (values: { username: string; code: string }) => {
    setSubmitting(true)
    setError(null)
    try {
      await smsLogin({ ...values, appTypeId })
      resetVisitSessionId()
      onSuccess()
    } catch (err) {
      setError(messageOf(err) || '验证码登录失败')
    } finally {
      setSubmitting(false)
    }
  }

  const handleBindSubmit = async (values: { username: string; password?: string; code?: string }) => {
    if (!pendingBindTicket) return
    setSubmitting(true)
    setError(null)
    try {
      await wxTicketBind({
        ticket: pendingBindTicket,
        username: values.username,
        password: bindMode === 'pwd' ? values.password : undefined,
        code: bindMode === 'sms' ? values.code : undefined,
        appTypeId,
      })
      window.sessionStorage.removeItem(WX_TARGET_PORTAL_KEY)
      resetVisitSessionId()
      onSuccess()
    } catch (err) {
      setError(messageOf(err) || '微信绑定失败，请核对手机号与凭证')
    } finally {
      setSubmitting(false)
    }
  }

  // 直接写 CSS 自定义属性驱动卡片棱镜聚光，避免高频 setState 重渲染
  const handleDockMouseMove = useCallback((event: MouseEvent<HTMLDivElement>) => {
    const el = dockRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--spot-x', `${event.clientX - rect.left}px`)
    el.style.setProperty('--spot-y', `${event.clientY - rect.top}px`)
  }, [])

  const darkThemeConfig = useMemo(
    () => ({
      algorithm: antdTheme.darkAlgorithm,
      token: {
        colorPrimary: PALETTE.brand,
        colorInfo: SCREEN.cyan,
        colorSuccess: SCREEN.green,
        colorWarning: SCREEN.orange,
        colorError: SCREEN.red,
        colorText: SCREEN.text,
        colorTextSecondary: SCREEN.textMuted,
        colorTextTertiary: SCREEN.textFaint,
        colorTextPlaceholder: SCREEN.textFaint,
        colorBgContainer: SCREEN.canvas,
        colorBgElevated: SCREEN.panel,
        colorBorder: SCREEN.line,
        borderRadius: 10,
      },
    }),
    [],
  )

  return (
    <ConfigProvider theme={darkThemeConfig}>
      <main className="login-gateway" data-tone={activeModule.tone}>
        <div className="login-gateway__aurora" aria-hidden="true" />
        <div className="login-gateway__grid" aria-hidden="true" />
        <LoginStarfieldCanvas accentHex={activeModule.accentHex} />

        <div className="login-stage">
          <LoginOrbitalShowcase
            portal={portal}
            modules={modules}
            activeIndex={activeModuleIdx}
            onSelectIndex={setActiveModuleIdx}
            onHoverChange={setShowcaseHovered}
          />

          <div className="login-dock-wrap">
            <div ref={dockRef} className="login-dock" onMouseMove={handleDockMouseMove}>
              <div className="login-dock__spotlight" aria-hidden="true" />

              <div className="login-dock__header">
                <div className="login-dock__heading">
                  <span className="login-dock__shield" aria-hidden="true">
                    <SafetyCertificateOutlined />
                  </span>
                  <div>
                    <h2 className="login-dock__title">{pendingBindTicket ? '绑定已有账号' : '身份认证'}</h2>
                    <p className="login-dock__sub">
                      {pendingBindTicket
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

              {pendingBindTicket ? (
                <div className="login-bind-box">
                  <Alert
                    type="info"
                    showIcon
                    message="首次扫码请绑定已有手机号账号"
                    description="绑定成功后下次即可直接微信扫码登录"
                  />
                  <Segmented
                    block
                    className="login-segmented"
                    value={bindMode}
                    onChange={(v) => setBindMode(v as 'pwd' | 'sms')}
                    options={[
                      { label: '密码验证绑定', value: 'pwd' },
                      { label: '短信验证码绑定', value: 'sms' },
                    ]}
                  />
                  <Form form={bindForm} layout="vertical" onFinish={handleBindSubmit}>
                    <Form.Item
                      name="username"
                      label="手机号"
                      rules={[
                        { required: true, message: '请输入手机号' },
                        { pattern: /^1\d{10}$/, message: '请输入正确的11位手机号' },
                      ]}
                    >
                      <Input
                        prefix={<MobileOutlined />}
                        placeholder="请输入已开通账号的手机号"
                        size="large"
                        autoComplete="tel"
                      />
                    </Form.Item>
                    {bindMode === 'pwd' ? (
                      <Form.Item
                        name="password"
                        label="登录密码"
                        rules={[{ required: true, message: '请输入密码' }]}
                      >
                        <Input.Password
                          prefix={<LockOutlined />}
                          placeholder="请输入账号密码"
                          size="large"
                          autoComplete="current-password"
                        />
                      </Form.Item>
                    ) : (
                      <Form.Item
                        name="code"
                        label="短信验证码"
                        rules={[{ required: true, message: '请输入验证码' }]}
                      >
                        <Space.Compact style={{ width: '100%' }}>
                          <Input placeholder="6 位验证码" size="large" autoComplete="one-time-code" />
                          <Button
                            size="large"
                            className="login-sms-btn"
                            disabled={countdown > 0}
                            onClick={() => void handleSendCode(bindForm.getFieldValue('username'))}
                          >
                            {countdown > 0 ? `${countdown}s 后重发` : '获取验证码'}
                          </Button>
                        </Space.Compact>
                      </Form.Item>
                    )}
                    <div className="login-bind-actions">
                      <Button onClick={() => setPendingBindTicket(null)}>返回扫码</Button>
                      <Button
                        type="primary"
                        htmlType="submit"
                        loading={submitting}
                        size="large"
                        className="login-submit-btn"
                      >
                        确认绑定并登录
                      </Button>
                    </div>
                  </Form>
                </div>
              ) : (
                <>
                  <Segmented
                    block
                    className="login-segmented"
                    value={tab}
                    onChange={(v) => {
                      setError(null)
                      setTab(v as LoginTab)
                    }}
                    options={[
                      { label: '账号密码', value: 'pwd', icon: <UserOutlined /> },
                      { label: '短信登录', value: 'sms', icon: <MobileOutlined /> },
                      { label: '微信扫码', value: 'wx', icon: <QrcodeOutlined /> },
                    ]}
                  />

                  {tab === 'pwd' && (
                    <Form form={pwdForm} layout="vertical" onFinish={handlePwdSubmit}>
                      <Form.Item
                        name="username"
                        label="账号 / 手机号"
                        rules={[{ required: true, message: '请输入账号或手机号' }]}
                      >
                        <Input
                          prefix={<UserOutlined />}
                          placeholder="请输入账号或手机号"
                          size="large"
                          autoComplete="username"
                        />
                      </Form.Item>
                      <Form.Item
                        name="password"
                        label="密码"
                        rules={[{ required: true, message: '请输入密码' }]}
                      >
                        <Input.Password
                          prefix={<LockOutlined />}
                          placeholder="请输入密码"
                          size="large"
                          autoComplete="current-password"
                        />
                      </Form.Item>
                      <Button
                        type="primary"
                        htmlType="submit"
                        block
                        size="large"
                        loading={submitting}
                        className="login-submit-btn"
                      >
                        登录
                      </Button>
                    </Form>
                  )}

                  {tab === 'sms' && (
                    <Form form={smsForm} layout="vertical" onFinish={handleSmsSubmit}>
                      <Form.Item
                        name="username"
                        label="手机号"
                        rules={[
                          { required: true, message: '请输入手机号' },
                          { pattern: /^1\d{10}$/, message: '请输入正确的11位手机号' },
                        ]}
                      >
                        <Input
                          prefix={<MobileOutlined />}
                          placeholder="请输入已开通的手机号"
                          size="large"
                          autoComplete="tel"
                        />
                      </Form.Item>
                      <Form.Item
                        name="code"
                        label="短信验证码"
                        rules={[{ required: true, message: '请输入短信验证码' }]}
                      >
                        <Space.Compact style={{ width: '100%' }}>
                          <Input placeholder="请输入6位验证码" size="large" autoComplete="one-time-code" />
                          <Button
                            size="large"
                            className="login-sms-btn"
                            disabled={countdown > 0}
                            onClick={() => void handleSendCode(smsForm.getFieldValue('username'))}
                          >
                            {countdown > 0 ? `${countdown}s` : '获取验证码'}
                          </Button>
                        </Space.Compact>
                      </Form.Item>
                      <Button
                        type="primary"
                        htmlType="submit"
                        block
                        size="large"
                        loading={submitting}
                        className="login-submit-btn"
                      >
                        验证码登录
                      </Button>
                    </Form>
                  )}

                  {tab === 'wx' && (
                    <div className="login-wx-box">
                      {qrLoading ? (
                        <div className="login-wx-box__loading">
                          <Spin />
                          <Text type="secondary">正在加载微信扫码…</Text>
                        </div>
                      ) : qrData ? (
                        <div className="login-wx-stage">
                          <div className="login-wx-reticle">
                            <span
                              className="login-wx-reticle__corner login-wx-reticle__corner--tl"
                              aria-hidden="true"
                            />
                            <span
                              className="login-wx-reticle__corner login-wx-reticle__corner--tr"
                              aria-hidden="true"
                            />
                            <span
                              className="login-wx-reticle__corner login-wx-reticle__corner--bl"
                              aria-hidden="true"
                            />
                            <span
                              className="login-wx-reticle__corner login-wx-reticle__corner--br"
                              aria-hidden="true"
                            />
                            <span className="login-wx-reticle__scan" aria-hidden="true" />
                            <div className="login-wx-box__viewport">
                              <iframe
                                title="微信扫码授权"
                                src={qrData.qrUrl}
                                className="login-wx-box__frame"
                              />
                            </div>
                          </div>
                          <div className="login-wx-side">
                            <div className="login-wx-status" role="status">
                              <span className="login-live-pulse" aria-hidden="true" />
                              <span>{qrStatusText}</span>
                            </div>
                            <p className="login-wx-side__hint">
                              打开手机微信扫一扫，授权后将自动进入看板
                            </p>
                            <div className="login-wx-actions">
                              <Button
                                size="small"
                                block
                                icon={<ReloadOutlined />}
                                onClick={() => void loadQrCode()}
                              >
                                刷新二维码
                              </Button>
                              <Button
                                size="small"
                                type="link"
                                href={qrData.qrUrl}
                                target="_blank"
                                rel="noreferrer"
                              >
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
        </div>
      </main>
    </ConfigProvider>
  )
}
