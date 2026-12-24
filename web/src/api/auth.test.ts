import axios, { type AxiosInstance } from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clearAuthToken, getAuthToken, stopAuthTokenAutoRenew } from './http'

// 捕获 auth.ts 通过 axios.create 生成的独立实例（http.ts 先静态初始化，不受 spy 影响）
let authHttp: AxiosInstance
const realCreate = axios.create.bind(axios)
vi.spyOn(axios, 'create').mockImplementation((config) => {
  authHttp = realCreate(config)
  return authHttp
})
const {
  exchangeWxQrCode,
  fetchWxQrStatus,
  fetchWxQrUrl,
  pwdLogin,
  refreshAuthToken,
  sendSmsCode,
  smsLogin,
  wxTicketBind,
  wxTicketLogin,
} = await import('./auth')

afterEach(() => {
  stopAuthTokenAutoRenew()
  clearAuthToken()
})

function mockAuthAdapter(handler: (config: { url?: string; method?: string; data?: unknown }) => unknown) {
  authHttp.defaults.adapter = async (config) => ({
    data: handler(config),
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  })
}

describe('auth api', () => {
  it('账号密码登录与短信登录均保存令牌并附设备参数', async () => {
    mockAuthAdapter((cfg) => ({
      code: 200,
      msg: 'ok',
      data: cfg.url === '/pwdLogin' ? 'token-pwd' : 'token-sms',
    }))
    await expect(pwdLogin({ username: 'admin', password: '123', appTypeId: 10000 })).resolves.toBe(
      'token-pwd',
    )
    expect(getAuthToken()).toBe('token-pwd')
    await expect(smsLogin({ username: '13800000000', code: '123456', appTypeId: 10000 })).resolves.toBe(
      'token-sms',
    )
    expect(getAuthToken()).toBe('token-sms')
  })

  it('业务失败码统一抛 ApiError 且不覆盖令牌', async () => {
    setTokenForTest('token-keep')
    mockAuthAdapter(() => ({ code: 500, msg: '密码错误', data: null }))
    await expect(pwdLogin({ username: 'admin', password: 'bad', appTypeId: 10000 })).rejects.toThrow(
      '密码错误',
    )
    expect(getAuthToken()).toBe('token-keep')
  })

  it('短信验证码、微信二维码与轮询接口解包业务数据', async () => {
    mockAuthAdapter((cfg) => {
      if (cfg.url === '/sendCode') return { code: 200, data: '123456' }
      if (cfg.url === '/wxQrUrl')
        return { code: 200, data: { state: 'st-1', qrUrl: 'https://wx/qr', expireSeconds: 120 } }
      if (cfg.url === '/wxQrStatus') return { code: 200, data: { status: 'AUTHORIZED', ticket: 'tk-1' } }
      return { code: 200, data: { status: 'NEED_BIND', ticket: 'tk-bind' } }
    })
    await expect(sendSmsCode('13800000000')).resolves.toBe('123456')
    await expect(fetchWxQrUrl('https://callback')).resolves.toEqual({
      state: 'st-1',
      qrUrl: 'https://wx/qr',
      expireSeconds: 120,
    })
    await expect(fetchWxQrStatus('st-1')).resolves.toEqual({ status: 'AUTHORIZED', ticket: 'tk-1' })
    await expect(exchangeWxQrCode('code-1', 'st-1')).resolves.toEqual({
      status: 'NEED_BIND',
      ticket: 'tk-bind',
    })
  })

  it('微信 Ticket 登录与首次绑定均保存令牌', async () => {
    mockAuthAdapter((cfg) => ({
      code: 200,
      data: cfg.url === '/wxTicketLogin' ? 'token-wx' : 'token-bind',
    }))
    await expect(wxTicketLogin({ ticket: 'tk-1', appTypeId: 10001 })).resolves.toBe('token-wx')
    expect(getAuthToken()).toBe('token-wx')
    await expect(
      wxTicketBind({ ticket: 'tk-bind', username: '13800000000', code: '123456', appTypeId: 10001 }),
    ).resolves.toBe('token-bind')
    expect(getAuthToken()).toBe('token-bind')
  })

  it('refreshAuthToken 携带当前令牌并写回新令牌', async () => {
    setTokenForTest('token-old')
    mockAuthAdapter((cfg) => {
      expect((cfg as { headers?: Record<string, string> }).headers?.Authorization).toBe('token-old')
      return { code: 200, data: 'token-refreshed' }
    })
    await expect(refreshAuthToken()).resolves.toBe('token-refreshed')
    expect(getAuthToken()).toBe('token-refreshed')
  })
})

function setTokenForTest(token: string) {
  window.sessionStorage.setItem('dashboard.auth.token', token)
}
