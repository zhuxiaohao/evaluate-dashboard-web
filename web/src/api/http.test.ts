import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ApiError,
  apiClient,
  clearAuthToken,
  getAuthToken,
  getTokenRemainingMs,
  httpClient,
  isAuthTokenDueForRenew,
  refreshAuthTokenIfNeeded,
  setAuthToken,
  startAuthTokenAutoRenew,
  stopAuthTokenAutoRenew,
} from './http'
import { fetchWithCache } from './queryCache'
import { withOpenAccess } from './stats/shared'

const originalAdapter = httpClient.defaults.adapter

afterEach(() => {
  httpClient.defaults.adapter = originalAdapter
  stopAuthTokenAutoRenew()
  clearAuthToken()
  vi.restoreAllMocks()
})

describe('http client & ApiError', () => {
  it('正确拆包标准 code=200 响应并拦截业务异常码', async () => {
    httpClient.defaults.adapter = async (config) => ({
      data: { code: 200, msg: 'ok', data: { count: 42 } },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
    await expect(apiClient.get<{ count: number }>('/test')).resolves.toEqual({ count: 42 })

    httpClient.defaults.adapter = async (config) => ({
      data: { code: 500, msg: '数据库异常', data: null },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
    await expect(apiClient.get('/test')).rejects.toThrowError(new ApiError('数据库异常', 500))
  })

  it('拦截 HTML 200 兜底页、纯文本错误与异常分页响应', async () => {
    httpClient.defaults.adapter = async (config) => ({
      data: '<!doctype html><html><body>502</body></html>',
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
    await expect(apiClient.get('/test')).rejects.toThrow('服务返回异常响应')

    httpClient.defaults.adapter = async (config) => ({
      data: '502 Bad Gateway',
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
    await expect(apiClient.getPage('/page')).rejects.toThrow('502 Bad Gateway')
  })

  it('透传 AbortController 取消错误而不误报为网络故障', async () => {
    httpClient.defaults.adapter = async (config) => {
      throw new axios.CanceledError('aborted', undefined, config)
    }
    await expect(apiClient.get('/cancel')).rejects.toMatchObject({ code: 'ERR_CANCELED' })
  })

  it('HTTP 401 状态码映射为明确未授权提示', async () => {
    httpClient.defaults.adapter = async (config) => {
      throw new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
        data: {},
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config,
      })
    }
    await expect(apiClient.get('/auth')).rejects.toThrowError(ApiError)
    await expect(apiClient.get('/auth')).rejects.toThrow('401')
  })

  it('getPage 拦截错误对象、数组与非有限 total，unwrapApiResult 校验数字 code', async () => {
    httpClient.defaults.adapter = async (config) => ({
      data: { error: 'Internal Server Error' },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
    await expect(apiClient.getPage('/page')).rejects.toThrow('Internal Server Error')

    httpClient.defaults.adapter = async (config) => ({
      data: [],
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
    await expect(apiClient.getPage('/page')).rejects.toThrow('服务返回数据格式异常')

    httpClient.defaults.adapter = async (config) => ({
      data: { rows: [], total: Number.POSITIVE_INFINITY },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
    await expect(apiClient.getPage('/page')).resolves.toEqual({ rows: [], total: 0 })

    httpClient.defaults.adapter = async (config) => ({
      data: { code: '200', data: {} },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
    await expect(apiClient.get('/bad-code')).rejects.toThrow('状态码格式异常')
  })

  it('幂等 GET 遇到 502 时自动重试一次并成功', async () => {
    let attempts = 0
    httpClient.defaults.adapter = async (config) => {
      attempts += 1
      if (attempts === 1) {
        throw new axios.AxiosError('Bad Gateway', 'ERR_BAD_RESPONSE', config, undefined, {
          data: {},
          status: 502,
          statusText: 'Bad Gateway',
          headers: {},
          config,
        })
      }
      return {
        data: { code: 200, msg: 'ok', data: { retried: true } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }
    await expect(apiClient.get<{ retried: boolean }>('/retry-test')).resolves.toEqual({ retried: true })
    expect(attempts).toBe(2)
  })
})

describe('auth token auto renew', () => {
  const mockRenew = (impl?: () => unknown) => {
    const spy = vi.spyOn(axios, 'post').mockImplementation(async () => {
      const value = impl ? impl() : { data: { code: 200, msg: 'ok', data: 'token-new' } }
      return value as never
    })
    return spy
  }

  const markDueSoon = () => {
    window.sessionStorage.setItem(
      'dashboard.auth.token.issuedAt',
      String(Date.now() - 23.75 * 60 * 60 * 1000),
    )
  }

  it('记录签发时间并计算剩余有效期与续签窗口', () => {
    setAuthToken('token-old')
    const remaining = getTokenRemainingMs('token-old')
    expect(remaining).not.toBeNull()
    expect(remaining! > 23 * 60 * 60 * 1000).toBe(true)
    expect(isAuthTokenDueForRenew('token-old')).toBe(false)
    markDueSoon()
    expect(isAuthTokenDueForRenew('token-old')).toBe(true)
  })

  it('无令牌时不进入续签；缺少签发时间的旧令牌按已到期处理', () => {
    expect(getTokenRemainingMs(null)).toBeNull()
    expect(isAuthTokenDueForRenew(null)).toBe(false)
    setAuthToken('token-legacy')
    window.sessionStorage.removeItem('dashboard.auth.token.issuedAt')
    expect(getTokenRemainingMs('token-legacy')).toBe(0)
    expect(isAuthTokenDueForRenew('token-legacy')).toBe(true)
  })

  it('临期时自动调用 refreshToken 换新并写回本地存储，未临期不发请求', async () => {
    const spy = mockRenew()
    setAuthToken('token-old')
    await expect(refreshAuthTokenIfNeeded()).resolves.toBeNull()
    expect(spy).not.toHaveBeenCalled()

    markDueSoon()
    await expect(refreshAuthTokenIfNeeded()).resolves.toBe('token-new')
    expect(spy).toHaveBeenCalledTimes(1)
    const [url, , config] = spy.mock.calls[0] as [string, unknown, { headers: { Authorization: string } }]
    expect(url).toContain('/auth/refreshToken')
    expect(config.headers.Authorization).toBe('token-old')
    expect(getAuthToken()).toBe('token-new')
    expect(isAuthTokenDueForRenew('token-new')).toBe(false)
  })

  it('兼容 data 为 access_token 对象结构的续签响应', async () => {
    const spy = vi.spyOn(axios, 'post').mockResolvedValue({
      data: { code: 200, msg: 'ok', data: { access_token: 'token-obj', token: 'token-other' } },
    } as never)
    setAuthToken('token-old')
    markDueSoon()
    await expect(refreshAuthTokenIfNeeded()).resolves.toBe('token-obj')
    expect(getAuthToken()).toBe('token-obj')
    spy.mockRestore()
  })

  it('并发临期请求只发起一次 refreshToken（单飞去重）', async () => {
    let resolveRenew: ((value: unknown) => void) | undefined
    const spy = vi.spyOn(axios, 'post').mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveRenew = resolve
        }) as never,
    )
    setAuthToken('token-old')
    markDueSoon()
    const pending = Promise.all([
      refreshAuthTokenIfNeeded(true),
      refreshAuthTokenIfNeeded(true),
      refreshAuthTokenIfNeeded(true),
    ])
    await Promise.resolve()
    expect(spy).toHaveBeenCalledTimes(1)
    resolveRenew?.({ data: { code: 200, msg: 'ok', data: 'token-new' } })
    await expect(pending).resolves.toEqual(['token-new', 'token-new', 'token-new'])
  })

  it('续签失败后进入冷却期，期间不再重复请求', async () => {
    const spy = vi.spyOn(axios, 'post').mockRejectedValue(new Error('network down'))
    setAuthToken('token-old')
    markDueSoon()
    await expect(refreshAuthTokenIfNeeded()).resolves.toBeNull()
    await expect(refreshAuthTokenIfNeeded()).resolves.toBeNull()
    expect(spy).toHaveBeenCalledTimes(1)
    expect(getAuthToken()).toBe('token-old')
  })

  it('响应体 code 非 200 时不覆盖本地令牌', async () => {
    vi.spyOn(axios, 'post').mockResolvedValue({
      data: { code: 500, msg: '会话上下文缺失', data: null },
    } as never)
    setAuthToken('token-old')
    markDueSoon()
    await expect(refreshAuthTokenIfNeeded()).resolves.toBeNull()
    expect(getAuthToken()).toBe('token-old')
  })

  it('响应头携带 X-Token-Refreshed 与 satoken 时同步本地令牌', async () => {
    httpClient.defaults.adapter = async (config) => ({
      data: { code: 200, msg: 'ok', data: { ok: true } },
      status: 200,
      statusText: 'OK',
      headers: { 'x-token-refreshed': 'true', satoken: 'token-from-gateway' },
      config,
    })
    setAuthToken('token-old')
    await apiClient.get('/header-sync')
    expect(getAuthToken()).toBe('token-from-gateway')
  })

  it('未标记 X-Token-Refreshed 时忽略响应头中的 token', async () => {
    httpClient.defaults.adapter = async (config) => ({
      data: { code: 200, msg: 'ok', data: { ok: true } },
      status: 200,
      statusText: 'OK',
      headers: { satoken: 'token-from-gateway' },
      config,
    })
    setAuthToken('token-old')
    await apiClient.get('/header-ignored')
    expect(getAuthToken()).toBe('token-old')
  })

  it('401 时用旧令牌换取新令牌并重试原请求', async () => {
    const postSpy = mockRenew()
    let attempts = 0
    httpClient.defaults.adapter = async (config) => {
      attempts += 1
      if (attempts === 1) {
        throw new axios.AxiosError('Unauthorized', 'ERR_BAD_REQUEST', config, undefined, {
          data: {},
          status: 401,
          statusText: 'Unauthorized',
          headers: {},
          config,
        })
      }
      return {
        data: { code: 200, msg: 'ok', data: { ok: true } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }
    setAuthToken('token-old')
    await expect(apiClient.get<{ ok: boolean }>('/needs-auth')).resolves.toEqual({ ok: true })
    expect(postSpy).toHaveBeenCalledTimes(1)
    expect(attempts).toBe(2)
    expect(getAuthToken()).toBe('token-new')
  })

  it('启动自动续签会立即检查一次，停止后不再轮询', async () => {
    vi.useFakeTimers()
    const spy = mockRenew()
    setAuthToken('token-old')
    markDueSoon()
    startAuthTokenAutoRenew()
    await vi.advanceTimersByTimeAsync(0)
    expect(spy).toHaveBeenCalledTimes(1)
    expect(getAuthToken()).toBe('token-new')
    markDueSoon()
    stopAuthTokenAutoRenew()
    await vi.advanceTimersByTimeAsync(3 * 60 * 1000)
    expect(spy).toHaveBeenCalledTimes(1)
    vi.useRealTimers()
  })

  it('HTTP 200 + 业务 code=401 触发单飞续签并重试原请求', async () => {
    const postSpy = mockRenew()
    let attempts = 0
    httpClient.defaults.adapter = async (config) => {
      attempts += 1
      if (attempts === 1) {
        return {
          data: { code: 401, msg: '登录已过期', data: null },
          status: 200,
          statusText: 'OK',
          headers: {},
          config,
        }
      }
      return {
        data: { code: 200, msg: 'ok', data: { ok: true } },
        status: 200,
        statusText: 'OK',
        headers: {},
        config,
      }
    }
    setAuthToken('token-old')
    await expect(apiClient.get<{ ok: boolean }>('/business-401')).resolves.toEqual({ ok: true })
    expect(postSpy).toHaveBeenCalledTimes(1)
    expect(attempts).toBe(2)
    expect(getAuthToken()).toBe('token-new')
  })

  it('业务 code=401 续签失败时清令牌并派发 dashboard:unauthorized', async () => {
    vi.spyOn(axios, 'post').mockRejectedValue(new Error('refresh failed'))
    const onUnauthorized = vi.fn()
    window.addEventListener('dashboard:unauthorized', onUnauthorized)
    httpClient.defaults.adapter = async (config) => ({
      data: { code: 401, msg: '会话失效', data: null },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    })
    setAuthToken('token-old')
    await expect(apiClient.get('/business-401-fail')).rejects.toThrow('会话失效')
    expect(getAuthToken()).toBeNull()
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    window.removeEventListener('dashboard:unauthorized', onUnauthorized)
  })

  it('登出清理查询缓存并隔离不同账号的同 key 数据', async () => {
    setAuthToken('token-a')
    let loaderCalls = 0
    const loader = async () => {
      loaderCalls += 1
      return getAuthToken()
    }
    await expect(fetchWithCache('shared-key', loader, 60_000)).resolves.toBe('token-a')
    await expect(fetchWithCache('shared-key', loader, 60_000)).resolves.toBe('token-a')
    expect(loaderCalls).toBe(1)

    clearAuthToken()
    await expect(fetchWithCache('shared-key', loader, 60_000)).resolves.toBeNull()
    expect(loaderCalls).toBe(2)

    setAuthToken('token-b')
    await expect(fetchWithCache('shared-key', loader, 60_000)).resolves.toBe('token-b')
    expect(loaderCalls).toBe(3)
  })

  it('有登录态时统计接口优先走鉴权主路径，未登录才回退 /open', () => {
    clearAuthToken()
    expect(withOpenAccess('/organ/statistics/followUp')).toBe('/organ/statistics/followUp/open')
    expect(withOpenAccess('/organ/statistics/followUp', true)).toBe('/organ/statistics/followUp')
    setAuthToken('token-auth')
    expect(withOpenAccess('/organ/statistics/followUp')).toBe('/organ/statistics/followUp')
    expect(withOpenAccess('/activity/stat/onlineUsersPage')).toBe('/activity/stat/onlineUsersPage')
  })
})
