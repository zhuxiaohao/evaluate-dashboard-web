import { API_BASE_URL, getAuthToken } from '../api/http'

/** 前端线上可观测性：崩溃与 LCP/慢接口经轻量埋点通道上报（issues/125 O-01） */
const REPORT_URL = `${API_BASE_URL}/activity/heartbeat`
const MAX_REPORTS_PER_SESSION = 20
let reportCount = 0
let initialized = false

interface ObservabilityPayload {
  kind: 'ERROR' | 'PERF'
  eventType: string
  message: string
  detail?: string
  durationMs?: number
}

function sendTelemetry(payload: ObservabilityPayload): void {
  if (reportCount >= MAX_REPORTS_PER_SESSION) return
  const token = getAuthToken()
  if (!token) return
  reportCount += 1
  const body = {
    appCode: 10000,
    eventType: 'ACTION',
    bizType: payload.kind === 'ERROR' ? 'DASHBOARD_ERROR' : 'DASHBOARD_PERF',
    bizName: payload.eventType.slice(0, 100),
    pagePath: `${window.location.pathname}${window.location.search}`.slice(0, 180),
    pageTitle: (document.title || window.location.pathname).slice(0, 100),
    extraJson: JSON.stringify({
      kind: payload.kind,
      eventType: payload.eventType,
      message: payload.message.slice(0, 300),
      detail: payload.detail?.slice(0, 800),
      durationMs: payload.durationMs,
      href: window.location.href.slice(0, 200),
    }),
  }
  try {
    void fetch(REPORT_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: token.replace(/^Bearer\s+/i, '') },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {})
  } catch {
    // 可观测上报不可影响业务页面
  }
}

/** 渲染异常由 ErrorBoundary 捕获后主动上报 */
export function reportFrontendError(error: Error, componentStack?: string): void {
  sendTelemetry({
    kind: 'ERROR',
    eventType: 'DASHBOARD_RENDER_ERROR',
    message: error.message || String(error),
    detail: componentStack || error.stack,
  })
}

/** 初始化全局错误、未处理拒绝与 LCP 性能观测（幂等） */
export function initFrontendObservability(): void {
  if (initialized || typeof window === 'undefined') return
  initialized = true

  window.addEventListener('error', (event) => {
    if (event.target && event.target !== window) return
    sendTelemetry({
      kind: 'ERROR',
      eventType: 'DASHBOARD_WINDOW_ERROR',
      message: event.message || '未知运行时错误',
      detail: `${event.filename || ''}:${event.lineno || 0}`,
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason as { message?: string; stack?: string } | string | undefined
    const message = typeof reason === 'string' ? reason : reason?.message || '未处理的 Promise 拒绝'
    sendTelemetry({
      kind: 'ERROR',
      eventType: 'DASHBOARD_UNHANDLED_REJECTION',
      message,
      detail: typeof reason === 'string' ? undefined : reason?.stack,
    })
  })

  try {
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.entryType === 'largest-contentful-paint') {
          sendTelemetry({
            kind: 'PERF',
            eventType: 'DASHBOARD_LCP',
            message: 'LCP',
            durationMs: Math.round(entry.startTime),
          })
        }
      }
    })
    observer.observe({ type: 'largest-contentful-paint', buffered: true })
  } catch {
    // 浏览器不支持 PerformanceObserver 时静默降级
  }

  // 监控慢接口 P95：记录超过 3s 的资源加载作为线上排障线索
  try {
    const resourceObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const resource = entry as PerformanceResourceTiming
        if (resource.duration > 3000 && /\/system\/|\/auth\//.test(resource.name)) {
          sendTelemetry({
            kind: 'PERF',
            eventType: 'DASHBOARD_SLOW_API',
            message: resource.name.slice(0, 200),
            durationMs: Math.round(resource.duration),
          })
        }
      }
    })
    resourceObserver.observe({ type: 'resource', buffered: true })
  } catch {
    // 浏览器不支持时静默降级
  }
}
