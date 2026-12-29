import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { clearAllClientCaches } from './queryCache'

const SUCCESS_CODE = 200

interface ApiResult<T> {
  code: number
  msg: string
  data: T
}

interface PageResult<T> {
  code?: number
  msg?: string
  total: number
  rows: T[]
}

export class ApiError extends Error {
  readonly code: number

  constructor(message: string, code: number) {
    super(message)
    this.name = 'ApiError'
    this.code = code
  }
}

export function extractErrorMessage(payload: unknown): string | undefined {
  if (payload && typeof payload === 'object') {
    const data = payload as Record<string, unknown>
    for (const key of ['msg', 'message', 'detail', 'error']) {
      const value = data[key]
      if (typeof value === 'string' && value.trim()) return value
    }
    return undefined
  }
  if (typeof payload === 'string') {
    const trimmed = payload.trim()
    if (trimmed && trimmed.length < 200 && !/^\s*</.test(trimmed)) return trimmed
  }
  return undefined
}

/** 统一映射 HTTP 状态码/网络错误为可读 ApiError（供 http 与 authHttp 共用） */
export function formatHttpErrorMessage(status: number, backendMessage?: string): string {
  if (backendMessage) return backendMessage
  if (status === 429) return '请求过于频繁，请稍后重试（429）'
  if (status >= 500) return `服务器异常，请稍后重试（HTTP ${status}）`
  return `请求失败（HTTP ${status}）`
}

export async function resolveAxiosApiError(error: AxiosError): Promise<ApiError> {
  const status = error.response?.status
  let rawPayload: unknown = error.response?.data
  if (typeof Blob !== 'undefined' && rawPayload instanceof Blob) {
    try {
      const text = await rawPayload.text()
      try {
        rawPayload = JSON.parse(text)
      } catch {
        rawPayload = text
      }
    } catch {
      rawPayload = undefined
    }
  }
  const backendMessage = extractErrorMessage(rawPayload)
  if (status !== undefined) {
    return new ApiError(formatHttpErrorMessage(status, backendMessage), status)
  }
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return new ApiError('请求超时，请稍后重试', 0)
  }
  return new ApiError('无法连接后端服务，请检查网关地址与网络', 0)
}

const rawGatewayBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '')
const GATEWAY_BASE_URL = rawGatewayBase.replace(/\/(system|auth)$/, '')
export const API_BASE_URL = `${GATEWAY_BASE_URL}/system`
export const AUTH_BASE_URL = `${GATEWAY_BASE_URL}/auth`

const TOKEN_STORAGE_KEY = 'dashboard.auth.token'
const TOKEN_ISSUED_AT_KEY = 'dashboard.auth.token.issuedAt'

/** 从任意未登录视图请求跳转到登录页 */
export function requestLogin(portal: 'admin' | 'principal' = 'admin'): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dashboard:request-login', { detail: { portal } }))
  }
}

/** 与后端 sa-token.timeout（86400 秒）对齐的令牌有效期 */
const AUTH_TOKEN_TTL_MS = 24 * 60 * 60 * 1000
/** 距过期不足该阈值时提前续签 */
const TOKEN_RENEW_AHEAD_MS = 30 * 60 * 1000
/** 定时检查间隔 */
const TOKEN_RENEW_CHECK_INTERVAL_MS = 60 * 1000
/** 续签失败后的重试冷却时间 */
const TOKEN_RENEW_RETRY_COOLDOWN_MS = 5 * 60 * 1000

/** 读取本地存储的登录令牌 */
export function getAuthToken(): string | null {
  try {
    const sessionToken = window.sessionStorage.getItem(TOKEN_STORAGE_KEY)
    if (sessionToken && sessionToken.trim()) return sessionToken.trim()
    const localToken =
      window.localStorage.getItem(TOKEN_STORAGE_KEY) || window.localStorage.getItem('satoken')
    if (localToken && localToken.trim()) return localToken.trim()
  } catch {
    return null
  }
  return null
}

/** 保存登录令牌到本地会话存储并记录签发时间 */
export function setAuthToken(token: string): void {
  try {
    window.sessionStorage.setItem(TOKEN_STORAGE_KEY, token)
    window.sessionStorage.setItem(TOKEN_ISSUED_AT_KEY, String(Date.now()))
  } catch {
    // 忽略存储配额或隐私模式异常
  }
}

/** 清理本地登录令牌 */
export function clearAuthToken(): void {
  try {
    window.sessionStorage.removeItem(TOKEN_STORAGE_KEY)
    window.sessionStorage.removeItem(TOKEN_ISSUED_AT_KEY)
    window.sessionStorage.removeItem('satoken')
    window.localStorage.removeItem(TOKEN_STORAGE_KEY)
    window.localStorage.removeItem('satoken')
  } catch {
    // 忽略存储异常
  }
  lastRenewFailedAt = 0
  // 登出 / 401 统一入口：立即清空所有内存与持久化快照，防止切换账号后命中上一账号数据（issues/125 S-01）
  clearAllClientCaches()
}

function readTokenIssuedAt(): number {
  try {
    const raw = window.sessionStorage.getItem(TOKEN_ISSUED_AT_KEY)
    const parsed = raw ? Number(raw) : NaN
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0
  } catch {
    return 0
  }
}

/** 读取令牌距过期剩余毫秒数；无令牌返回 null，本地缺少签发时间按已到期处理（启动后立即续签一次并补记签发时间） */
export function getTokenRemainingMs(token: string | null = getAuthToken()): number | null {
  if (!token) return null
  const issuedAt = readTokenIssuedAt()
  if (!issuedAt) return 0
  return issuedAt + AUTH_TOKEN_TTL_MS - Date.now()
}

/** 判断本地令牌是否已进入续签窗口 */
export function isAuthTokenDueForRenew(token: string | null = getAuthToken()): boolean {
  const remaining = getTokenRemainingMs(token)
  return remaining !== null && remaining <= TOKEN_RENEW_AHEAD_MS
}

export const http = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
})

interface RetryableConfig extends InternalAxiosRequestConfig {
  _retried?: boolean
  _refreshed?: boolean
}

let refreshPromise: Promise<string | null> | null = null
let lastRenewFailedAt = 0
let tokenRenewTimer: ReturnType<typeof setInterval> | null = null

/** 从续签接口响应体提取新令牌（兼容字符串与对象两种返回结构） */
function extractRefreshedToken(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null
  const record = body as { code?: number; data?: unknown }
  if (record.code !== SUCCESS_CODE) return null
  const data = record.data
  if (typeof data === 'string' && data.trim()) return data.trim()
  if (data && typeof data === 'object') {
    const tokenData = data as { access_token?: string; token?: string }
    const next = tokenData.access_token || tokenData.token || ''
    if (next.trim()) return next.trim()
  }
  return null
}

/** 单飞调用 /auth/refreshToken 换取新令牌并写回本地存储 */
async function tryRefreshAuthToken(currentToken: string): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = axios
      .post<{ code?: number; data?: { access_token?: string; token?: string } | string }>(
        `${AUTH_BASE_URL}/refreshToken`,
        {},
        {
          timeout: 10000,
          headers: { Authorization: currentToken.replace(/^Bearer\s+/i, '') },
        },
      )
      .then((res) => {
        const next = extractRefreshedToken(res.data)
        if (next) {
          setAuthToken(next)
          lastRenewFailedAt = 0
          return next
        }
        lastRenewFailedAt = Date.now()
        return null
      })
      .catch(() => {
        lastRenewFailedAt = Date.now()
        return null
      })
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

/** 从响应头同步网关续期回传的新令牌 */
function syncTokenFromResponseHeaders(headers: unknown): void {
  if (!headers || typeof headers !== 'object') return
  const getHeader = (name: string): string | undefined => {
    const record = headers as Record<string, unknown> & { get?: (key: string) => unknown }
    if (typeof record.get === 'function') {
      const value = record.get(name)
      return typeof value === 'string' ? value : undefined
    }
    for (const key of Object.keys(record)) {
      if (key.toLowerCase() === name.toLowerCase()) {
        const value = record[key]
        return typeof value === 'string' ? value : undefined
      }
    }
    return undefined
  }
  const refreshed = getHeader('X-Token-Refreshed')
  if (!refreshed || refreshed.toLowerCase() !== 'true') return
  const next = (getHeader('satoken') || getHeader('Authorization') || '').replace(
    /^(?:Bearer|Token|Satoken)\s+/i,
    '',
  )
  if (!next.trim()) return
  const current = getAuthToken()
  if (current !== next.trim()) setAuthToken(next.trim())
}

/** 尝试在令牌临近过期前主动续签；成功返回新令牌，失败返回 null */
export async function refreshAuthTokenIfNeeded(force = false): Promise<string | null> {
  const token = getAuthToken()
  if (!token) return null
  if (!force && !isAuthTokenDueForRenew(token)) return null
  if (!force && lastRenewFailedAt > 0 && Date.now() - lastRenewFailedAt < TOKEN_RENEW_RETRY_COOLDOWN_MS) {
    return null
  }
  return tryRefreshAuthToken(token)
}

let tokenRenewListenersAttached = false

function tokenRenewTick(): void {
  if (tokenRenewTimer === null) return
  void refreshAuthTokenIfNeeded()
}

function attachTokenRenewListeners(): void {
  if (tokenRenewListenersAttached) return
  tokenRenewListenersAttached = true
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') tokenRenewTick()
    })
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('focus', tokenRenewTick)
  }
}

/** 启动令牌自动续签定时器（幂等），在登录成功后或应用启动时调用 */
export function startAuthTokenAutoRenew(): void {
  if (typeof window === 'undefined') return
  attachTokenRenewListeners()
  if (tokenRenewTimer !== null) return
  tokenRenewTimer = setInterval(tokenRenewTick, TOKEN_RENEW_CHECK_INTERVAL_MS)
  tokenRenewTick()
}

/** 停止令牌自动续签定时器（保留页面可见性监听，仅停止轮询） */
export function stopAuthTokenAutoRenew(): void {
  if (tokenRenewTimer !== null) {
    clearInterval(tokenRenewTimer)
    tokenRenewTimer = null
  }
}

http.interceptors.request.use((config) => {
  // 有登录态时统一鉴权主路径；/open 兼容路径不再主动剥离 Authorization（issues/125 S-02）
  const token = getAuthToken()
  if (token) {
    config.headers.Authorization = token.replace(/^Bearer\s+/i, '')
  }
  return config
})

/** 识别 HTTP 200 包装体中的业务状态码 */
function extractBusinessCode(payload: unknown): number | undefined {
  if (payload && typeof payload === 'object' && !Array.isArray(payload) && 'code' in payload) {
    const code = (payload as Record<string, unknown>).code
    if (typeof code === 'number') return code
  }
  return undefined
}

/** HTTP 401 与业务 code=401 共用的单飞续签 + 登出回退处理 */
async function handleUnauthorized<T = unknown>(
  reqConfig: RetryableConfig | undefined,
  backendMessage?: string,
): Promise<T> {
  const existingToken = getAuthToken()
  const sentToken = String(reqConfig?.headers?.Authorization ?? '')
    .replace(/^Bearer\s+/i, '')
    .trim()
  const url = reqConfig?.url ?? ''
  if (/\/auth\/(login|changePassword)(?:$|\?)/.test(url)) {
    return Promise.reject(new ApiError(backendMessage ?? '认证失败（401）', 401))
  }
  if (existingToken && reqConfig && !reqConfig._refreshed && !/\/open(?:$|\?)/.test(url)) {
    reqConfig._refreshed = true
    const cleanExisting = existingToken.replace(/^Bearer\s+/i, '').trim()
    // 并发 401：若其他请求已完成续签并写入新令牌，直接复用新令牌重放，不再重复请求 /refreshToken
    const nextToken =
      sentToken && sentToken !== cleanExisting ? existingToken : await tryRefreshAuthToken(existingToken)
    if (nextToken) {
      if (reqConfig.signal?.aborted) {
        return Promise.reject(new axios.CanceledError('Request aborted during token refresh'))
      }
      reqConfig.headers.Authorization = nextToken.replace(/^Bearer\s+/i, '')
      return http.request(reqConfig) as Promise<T>
    }
  }
  clearAuthToken()
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('dashboard:unauthorized'))
  }
  return Promise.reject(new ApiError(backendMessage ?? '登录态已失效或未授权（401），请先登录', 401))
}

http.interceptors.response.use(
  (response) => {
    syncTokenFromResponseHeaders(response.headers)
    // 网关/业务接口按 RuoYi 惯例返回 HTTP 200 + code=401 时，与 HTTP 401 走同一续签/登出链路（issues/125 S-03）
    if (extractBusinessCode(response.data) === 401) {
      return handleUnauthorized<typeof response>(
        response.config as RetryableConfig | undefined,
        extractErrorMessage(response.data),
      )
    }
    return response
  },
  async (error: AxiosError) => {
    if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
      return Promise.reject(error)
    }
    syncTokenFromResponseHeaders(error.response?.headers)
    const status = error.response?.status
    const resolved = await resolveAxiosApiError(error)

    const reqConfig = error.config as RetryableConfig | undefined
    const method = (reqConfig?.method || 'get').toLowerCase()
    const isTransient =
      status === 502 ||
      status === 503 ||
      status === 504 ||
      error.code === 'ECONNABORTED' ||
      error.code === 'ETIMEDOUT'
    const isOnline = typeof navigator === 'undefined' || navigator.onLine !== false
    if (
      reqConfig &&
      method === 'get' &&
      isTransient &&
      isOnline &&
      !reqConfig._retried &&
      !reqConfig.signal?.aborted
    ) {
      reqConfig._retried = true
      const backoffMs = 300 + Math.floor(Math.random() * 250)
      await new Promise((resolve) => setTimeout(resolve, backoffMs))
      if (!reqConfig.signal?.aborted) {
        return http.request(reqConfig)
      }
    }

    if (status === 401) {
      return handleUnauthorized(
        reqConfig,
        resolved.message.startsWith('请求失败（HTTP ') ? undefined : resolved.message,
      )
    }
    return Promise.reject(resolved)
  },
)

export interface RequestConfig {
  signal?: AbortSignal
}

function unwrapApiResult<T>(data: ApiResult<T> | T): T {
  if (data === null || data === undefined) {
    throw new ApiError('服务返回空响应，请稍后重试', 0)
  }
  if (typeof data === 'string') {
    const trimmed = data.trim()
    const msg =
      trimmed && trimmed.length < 160 && !/^\s*</.test(trimmed)
        ? trimmed
        : '服务返回异常响应，请检查接口代理或网关状态'
    throw new ApiError(msg, 0)
  }
  if (typeof data === 'object' && !Array.isArray(data) && 'code' in data) {
    const res = data as ApiResult<T>
    if (typeof res.code !== 'number') {
      throw new ApiError(res.msg || '服务返回状态码格式异常，请稍后重试', 0)
    }
    if (res.code !== SUCCESS_CODE) throw new ApiError(res.msg || `请求失败（code ${res.code}）`, res.code)
    return res.data
  }
  if (
    typeof data === 'object' &&
    !Array.isArray(data) &&
    'error' in data &&
    (data as Record<string, unknown>).error != null &&
    (data as Record<string, unknown>).error !== '' &&
    (data as Record<string, unknown>).error !== false
  ) {
    throw new ApiError(extractErrorMessage(data) || '服务返回异常响应，请稍后重试', 0)
  }
  return data as T
}

async function get<T>(url: string, params?: object, config?: RequestConfig): Promise<T> {
  const { data } = await http.get<ApiResult<T>>(url, { params, signal: config?.signal })
  return unwrapApiResult(data)
}

async function getPage<T>(
  url: string,
  params?: object,
  config?: RequestConfig,
): Promise<{ rows: T[]; total: number }> {
  const { data } = await http.get<PageResult<T>>(url, { params, signal: config?.signal })
  const raw: unknown = data
  if (typeof raw === 'string') {
    const trimmed = raw.trim()
    const msg =
      trimmed && trimmed.length < 160 && !/^\s*</.test(trimmed)
        ? trimmed
        : '服务返回异常响应，请检查接口代理或网关状态'
    throw new ApiError(msg, 0)
  }
  const payload = data as PageResult<T> | null
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new ApiError('服务返回数据格式异常，请稍后重试', 0)
  }
  if (
    'error' in payload &&
    (payload as unknown as Record<string, unknown>).error != null &&
    (payload as unknown as Record<string, unknown>).error !== '' &&
    (payload as unknown as Record<string, unknown>).error !== false
  ) {
    throw new ApiError(extractErrorMessage(payload) || '服务返回异常响应，请稍后重试', 0)
  }
  if (payload.code !== undefined) {
    if (typeof payload.code !== 'number') {
      throw new ApiError(payload.msg || '服务返回状态码格式异常，请稍后重试', 0)
    }
    if (payload.code !== SUCCESS_CODE) {
      throw new ApiError(payload.msg || `请求失败（code ${payload.code}）`, payload.code)
    }
  }
  const rawTotal = Number(payload.total)
  return {
    rows: Array.isArray(payload.rows) ? payload.rows : [],
    total: Number.isFinite(rawTotal) ? Math.max(0, Math.trunc(rawTotal)) : 0,
  }
}

async function post<T = void>(url: string, body?: object, config?: RequestConfig): Promise<T> {
  const { data } = await http.post<ApiResult<T>>(url, body, { signal: config?.signal })
  return unwrapApiResult(data)
}

async function postBlob(url: string, body?: object, config?: RequestConfig): Promise<Blob> {
  const response = await http.post<Blob>(url, body ?? {}, {
    responseType: 'blob',
    signal: config?.signal,
  })
  if (typeof Blob === 'undefined' || !(response.data instanceof Blob)) {
    throw new ApiError('导出失败：响应数据非有效文件流', 500)
  }
  const contentType = String(response.headers?.['content-type'] ?? '').toLowerCase()
  const blobType = String(response.data.type ?? '').toLowerCase()
  const isInvalidType =
    contentType.includes('application/json') ||
    contentType.includes('text/html') ||
    contentType.includes('text/plain') ||
    contentType.includes('text/xml') ||
    contentType.includes('application/xml') ||
    blobType.includes('application/json') ||
    blobType.includes('text/html') ||
    blobType.includes('text/plain') ||
    blobType.includes('text/xml') ||
    blobType.includes('application/xml')
  if (isInvalidType) {
    const message = await response.data.text()
    if (/^\s*</.test(message)) {
      throw new ApiError('导出失败：服务返回异常页面，请检查接口代理或网关状态', 500)
    }
    let extracted: string | undefined
    let parsedCode = 500
    try {
      const parsed = JSON.parse(message) as { code?: unknown }
      extracted = extractErrorMessage(parsed)
      if (typeof parsed?.code === 'number' && parsed.code !== SUCCESS_CODE) parsedCode = parsed.code
    } catch {
      extracted = message.trim().slice(0, 200)
    }
    if (parsedCode === 401) {
      const replayed = await handleUnauthorized<Blob>(
        response.config as RetryableConfig | undefined,
        extracted,
      )
      if (replayed instanceof Blob && replayed.size > 0) return replayed
    }
    throw new ApiError(extracted || '导出失败：后端返回了非文件响应', parsedCode)
  }
  if (response.data.size === 0) {
    throw new ApiError('导出失败：后端返回了空文件', 500)
  }
  return response.data
}

export const httpClient = http
export const apiClient = { get, getPage, post, postBlob }
