import { afterEach, describe, expect, it, vi } from 'vitest'

const trackerModule = await import('./activity-tracker.js')
const ActivityTracker = trackerModule.default ?? globalThis.ActivityTracker

function mockFetch(status = 200, code = 200) {
  const fetchMock = vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    headers: { get: () => 'application/json' },
    clone: () => ({ json: async () => ({ code }) }),
  })
  globalThis.fetch = fetchMock
  return fetchMock
}

afterEach(() => {
  ActivityTracker.stop()
  vi.restoreAllMocks()
  window.localStorage.clear()
  window.sessionStorage.clear()
  delete globalThis.fetch
})

describe('activity-tracker.js', () => {
  it('会话 ID 优先存 sessionStorage，实现多标签页隔离', () => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    const fetchMock = mockFetch()
    window.sessionStorage.setItem('token', 'token-1')
    ActivityTracker.init({ apiPrefix: '/api', heartbeatIntervalMs: 60000 })
    expect(fetchMock.mock.calls.length).toBeGreaterThan(0)
    const first = JSON.parse(fetchMock.mock.calls[0][1].body).sessionId
    expect(first).toMatch(/^vs_/)
    window.localStorage.setItem('__activity_visit_session__', 'other-tab-session')
    window.sessionStorage.removeItem('__activity_visit_session__')
    ActivityTracker.trackLoginEnter()
    const lastBody = JSON.parse(fetchMock.mock.calls[fetchMock.mock.calls.length - 1][1].body)
    expect(lastBody.sessionId).not.toBe('other-tab-session')
  })

  it('pagehide 使用 keepalive fetch 携带 Authorization，而不是 sendBeacon', async () => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    const fetchMock = mockFetch()
    const beacon = vi.fn().mockReturnValue(true)
    Object.defineProperty(navigator, 'sendBeacon', { value: beacon, configurable: true })
    window.sessionStorage.setItem('token', 'token-1')
    ActivityTracker.init({ apiPrefix: '/api', heartbeatIntervalMs: 60000 })
    await new Promise((resolve) => setTimeout(resolve, 1100))
    fetchMock.mockClear()
    window.dispatchEvent(new Event('pagehide'))
    const leaveCall = fetchMock.mock.calls.find(
      ([, cfg]) => cfg.keepalive && cfg.body?.includes('"LEAVE"'),
    )
    expect(leaveCall).toBeTruthy()
    expect(leaveCall[1].headers.Authorization).toBe('token-1')
    expect(beacon).not.toHaveBeenCalled()
  })

  it('收到 401/403 后熔断，令牌更换后自动恢复', async () => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    const fetchMock = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      headers: { get: () => 'application/json' },
      clone: () => ({ json: async () => ({ code: 403 }) }),
    })
    globalThis.fetch = fetchMock
    window.sessionStorage.setItem('token', 'token-expired')
    ActivityTracker.init({ apiPrefix: '/api', heartbeatIntervalMs: 60000 })
    await Promise.resolve()
    await Promise.resolve()
    ActivityTracker.trackLoginEnter()
    const callCountAfterForbidden = fetchMock.mock.calls.length
    ActivityTracker.trackLoginEnter()
    expect(fetchMock.mock.calls.length).toBe(callCountAfterForbidden)

    window.sessionStorage.setItem('token', 'token-fresh')
    ActivityTracker.trackLoginEnter()
    expect(fetchMock.mock.calls.length).toBeGreaterThan(callCountAfterForbidden)
  })

  it('畸形 URL 参数不会抛出 URIError 中断采集', () => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    const origSearch = window.location.search
    window.history.replaceState(null, '', '/?organName=%E0%A4%A&appCode=10005')
    const fetchMock = mockFetch()
    window.sessionStorage.setItem('token', 'token-1')
    expect(() => ActivityTracker.init({ apiPrefix: '/api', heartbeatIntervalMs: 60000 })).not.toThrow()
    expect(fetchMock.mock.calls.length).toBeGreaterThan(0)
    window.history.replaceState(null, '', origSearch || '/')
  })

  it('stop() 后清理待触发路由定时器，且不覆盖外部二次劫持的 pushState', async () => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    const fetchMock = mockFetch()
    window.sessionStorage.setItem('token', 'token-1')
    ActivityTracker.init({ apiPrefix: '/api', heartbeatIntervalMs: 60000 })
    const trackerWrapped = history.pushState
    const externalWrapper = function (...args) {
      return trackerWrapped.apply(this, args)
    }
    history.pushState = externalWrapper
    fetchMock.mockClear()
    history.pushState({}, '', '/next-route')
    ActivityTracker.stop()
    expect(history.pushState).toBe(externalWrapper)
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetchMock).not.toHaveBeenCalled()
    history.pushState = Object.getPrototypeOf(history).pushState
    window.history.replaceState(null, '', '/')
  })

  it('HTTP 200 且响应体 code=401 时重试失败不会触发未捕获 Promise 拒绝', async () => {
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
    let n = 0
    globalThis.fetch = vi.fn().mockImplementation(() => {
      n += 1
      if (n === 1) {
        return Promise.resolve({
          ok: true,
          status: 200,
          headers: { get: () => 'application/json' },
          clone: () => ({ json: async () => ({ code: 401 }) }),
        })
      }
      return Promise.reject(new Error('network down'))
    })
    window.sessionStorage.setItem('token', 'token-1')
    ActivityTracker.init({ apiPrefix: '/api', heartbeatIntervalMs: 60000 })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(n).toBeGreaterThanOrEqual(2)
  })
})
