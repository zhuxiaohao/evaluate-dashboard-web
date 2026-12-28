import axios from 'axios'
import {
  AUTH_BASE_URL,
  ApiError,
  getAuthToken,
  setAuthToken,
  startAuthTokenAutoRenew,
  type RequestConfig,
} from './http'

interface AuthApiResult<T> {
  code: number
  msg?: string
  data: T
}

export interface WxQrUrlVO {
  state: string
  qrUrl: string
  expireSeconds: number
}

export interface WxQrStatusVO {
  status: 'PENDING' | 'AUTHORIZED' | 'NEED_BIND' | 'EXPIRED' | 'ERROR'
  ticket?: string
  message?: string
}

const authHttp = axios.create({
  baseURL: AUTH_BASE_URL,
  timeout: 15000,
})

function unwrapAuth<T>(payload: AuthApiResult<T> | T): T {
  if (payload && typeof payload === 'object' && 'code' in payload) {
    const res = payload as AuthApiResult<T>
    if (res.code !== 200) {
      throw new ApiError(res.msg || `认证请求失败（code ${res.code}）`, res.code)
    }
    return res.data
  }
  return payload as T
}

/** 登录成功后保存令牌并启动临期自动续签 */
function persistLoginToken(token: string): void {
  if (!token) return
  setAuthToken(token)
  startAuthTokenAutoRenew()
}

/** 账号密码登录并保存令牌 */
export async function pwdLogin(params: {
  username: string
  password: string
  appTypeId: number
}): Promise<string> {
  const { data } = await authHttp.post<AuthApiResult<string>>('/pwdLogin', {
    ...params,
    deviceType: 'pc',
    portType: 1,
  })
  const token = unwrapAuth(data)
  persistLoginToken(token)
  return token
}

/** 短信验证码登录并保存令牌 */
export async function smsLogin(params: {
  username: string
  code: string
  appTypeId: number
}): Promise<string> {
  const { data } = await authHttp.post<AuthApiResult<string>>('/smsLogin', {
    ...params,
    deviceType: 'pc',
    portType: 1,
  })
  const token = unwrapAuth(data)
  persistLoginToken(token)
  return token
}

/** 发送短信验证码 */
export async function sendSmsCode(phoneNumber: string): Promise<string> {
  const { data } = await authHttp.post<AuthApiResult<string>>('/sendCode', { phoneNumber })
  return unwrapAuth(data)
}

/** 获取微信扫码授权二维码 */
export async function fetchWxQrUrl(callbackUrl?: string, config?: RequestConfig): Promise<WxQrUrlVO> {
  const { data } = await authHttp.get<AuthApiResult<WxQrUrlVO>>('/wxQrUrl', {
    params: callbackUrl ? { callbackUrl } : undefined,
    signal: config?.signal,
  })
  return unwrapAuth(data)
}

/** 轮询微信扫码状态 */
export async function fetchWxQrStatus(
  state: string,
  config?: RequestConfig,
): Promise<WxQrStatusVO> {
  const { data } = await authHttp.get<AuthApiResult<WxQrStatusVO>>('/wxQrStatus', {
    params: { state },
    signal: config?.signal,
  })
  return unwrapAuth(data)
}

/** 前端回跳携带 code 与 state 换取微信扫码状态与 Ticket */
export async function exchangeWxQrCode(code: string, state: string): Promise<WxQrStatusVO> {
  const { data } = await authHttp.get<AuthApiResult<WxQrStatusVO>>('/wxQrCallback', {
    params: { code, state },
  })
  return unwrapAuth(data)
}

/** 使用一次性微信Ticket登录 */
export async function wxTicketLogin(params: { ticket: string; appTypeId: number }): Promise<string> {
  const { data } = await authHttp.post<AuthApiResult<string>>('/wxTicketLogin', {
    ...params,
    deviceType: 'pc',
    portType: 1,
  })
  const token = unwrapAuth(data)
  persistLoginToken(token)
  return token
}

/** 使用待绑定Ticket绑定手机号并直接登录 */
export async function wxTicketBind(params: {
  ticket: string
  username: string
  code?: string
  password?: string
  appTypeId: number
}): Promise<string> {
  const { data } = await authHttp.post<AuthApiResult<string>>('/wxTicketBind', {
    ...params,
    deviceType: 'pc',
    portType: 1,
  })
  const token = unwrapAuth(data)
  persistLoginToken(token)
  return token
}

/** 刷新当前登录令牌 */
export async function refreshAuthToken(): Promise<string> {
  const token = getAuthToken()
  const { data } = await authHttp.post<AuthApiResult<string>>(
    '/refreshToken',
    {},
    token ? { headers: { Authorization: token.replace(/^Bearer\s+/i, '') } } : undefined,
  )
  const next = unwrapAuth(data)
  if (next) setAuthToken(next)
  return next
}
