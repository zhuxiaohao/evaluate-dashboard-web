import axios, { type AxiosError } from 'axios'
import {
  AUTH_BASE_URL,
  ApiError,
  clearAuthToken,
  getAuthToken,
  resolveAxiosApiError,
  setAuthToken,
  startAuthTokenAutoRenew,
  type RequestConfig,
} from './http'

interface AuthApiResult<T> {
  code: number
  msg?: string
  data: T
}

export type DashboardUserRole = 'SUPER_ADMIN' | 'ADMIN' | 'OPERATOR' | 'VIEWER' | 'PRINCIPAL'

/** 独立账号用户信息（不含密码哈希） */
export interface AuthUserVO {
  id: number
  username: string
  displayName: string
  role: DashboardUserRole
  status: 0 | 1
  menuPermissions: string[]
  organId?: number | null
  gardenId?: number | null
  remark?: string
  mustChangePassword?: boolean
  lastLoginAt?: string | null
  lastLoginIp?: string | null
  createdBy?: string
  createdAt?: string | null
  updatedAt?: string | null
}

export interface LoginResponseVO {
  token: string
  expiresIn: number
  user: AuthUserVO
}

const authHttp = axios.create({
  baseURL: AUTH_BASE_URL,
  timeout: 15000,
})

authHttp.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
      return Promise.reject(error)
    }
    return Promise.reject(await resolveAxiosApiError(error))
  },
)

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

function authHeaders(): Record<string, string> | undefined {
  const token = getAuthToken()
  if (!token) return undefined
  return { Authorization: token.replace(/^Bearer\s+/i, '') }
}

function persistLoginToken(token: string): void {
  if (!token) return
  setAuthToken(token)
  startAuthTokenAutoRenew()
}

/** 独立账号密码登录并保存令牌 */
export async function pwdLogin(params: { username: string; password: string }): Promise<AuthUserVO> {
  try {
    const { data } = await authHttp.post<AuthApiResult<LoginResponseVO>>('/login', {
      username: params.username.trim(),
      password: params.password,
    })
    const res = unwrapAuth(data)
    persistLoginToken(res.token)
    return res.user
  } catch (err) {
    if (!(err instanceof ApiError) && axios.isAxiosError(err)) {
      throw await resolveAxiosApiError(err)
    }
    throw err
  }
}

/** 获取当前登录用户的最新资料与实时菜单权限 */
export async function fetchCurrentUser(config?: RequestConfig): Promise<AuthUserVO> {
  const { data } = await authHttp.get<AuthApiResult<AuthUserVO>>('/me', {
    headers: authHeaders(),
    signal: config?.signal,
  })
  return unwrapAuth(data)
}

/** 注销当前登录账号并清理本地令牌 */
export async function logoutAccount(): Promise<void> {
  const headers = authHeaders()
  try {
    if (headers) {
      await authHttp.post('/logout', {}, { headers })
    }
  } catch {
    // 忽略登出网络异常，确保本地令牌必清理
  } finally {
    clearAuthToken()
  }
}

/** 当前登录用户修改密码 */
export async function changeMyPassword(params: {
  oldPassword: string
  newPassword: string
}): Promise<AuthUserVO> {
  try {
    const { data } = await authHttp.post<AuthApiResult<AuthUserVO>>('/changePassword', params, {
      headers: authHeaders(),
    })
    return unwrapAuth(data)
  } catch (err) {
    if (!(err instanceof ApiError) && axios.isAxiosError(err)) {
      throw await resolveAxiosApiError(err)
    }
    throw err
  }
}

/** 刷新当前登录令牌 */
export async function refreshAuthToken(): Promise<string> {
  const { data } = await authHttp.post<AuthApiResult<LoginResponseVO | string>>(
    '/refreshToken',
    {},
    { headers: authHeaders() },
  )
  const payload = unwrapAuth(data)
  const next = typeof payload === 'string' ? payload : payload?.token
  if (next) setAuthToken(next)
  return next || ''
}
