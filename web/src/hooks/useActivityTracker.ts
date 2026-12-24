import { useEffect, useRef } from 'react'
import { reportActivityHeartbeat, reportActivityLeave } from '../api/statistics'
import { getAuthToken } from '../api/http'

const HEARTBEAT_INTERVAL_MS = 60_000
const INTERACTION_WINDOW_MS = 60_000
const SESSION_IDLE_MS = 30 * 60_000
const DASHBOARD_APP_CODE = 10000
const VISIT_SESSION_KEY = 'dashboard.visit.session'
const VISIT_SESSION_TS_KEY = 'dashboard.visit.session.ts'

/** 生成新的前端访问会话ID */
export function resetVisitSessionId(): string {
  const id = `vs_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  try {
    window.sessionStorage.setItem(VISIT_SESSION_KEY, id)
    window.sessionStorage.setItem(VISIT_SESSION_TS_KEY, String(Date.now()))
  } catch {
    // 忽略存储异常
  }
  return id
}

/** 获取或按 30 分钟空闲窗口轮换前端访问会话ID */
export function getOrRotateVisitSessionId(): string {
  try {
    const existing = window.sessionStorage.getItem(VISIT_SESSION_KEY)
    const lastTs = Number(window.sessionStorage.getItem(VISIT_SESSION_TS_KEY) || 0)
    const now = Date.now()
    if (existing && lastTs > 0 && now - lastTs <= SESSION_IDLE_MS) {
      window.sessionStorage.setItem(VISIT_SESSION_TS_KEY, String(now))
      return existing
    }
  } catch {
    // 忽略存储异常
  }
  return resetVisitSessionId()
}

let featureStartMs: number | null = null
let currentFeature: { featureKey: string; featureName: string; moduleName?: string } | null = null
// 共享鉴权熔断标记：心跳或页面上报收到 401/403 后同步停止上报（见 issues/114 INV-13）
let sharedAuthBroken = false
let sharedAuthBrokenToken: string | null = null

function isAuthBrokenForCurrentToken(): boolean {
  const token = getAuthToken()
  if (sharedAuthBroken) {
    if (sharedAuthBrokenToken && token && sharedAuthBrokenToken !== token) {
      sharedAuthBroken = false
      sharedAuthBrokenToken = null
      return false
    }
    return true
  }
  return false
}

function markAuthBrokenIfUnauthorized(err: unknown): void {
  const code = err && typeof err === 'object' && 'code' in err ? Number((err as { code?: unknown }).code) : 0
  if (code === 401 || code === 403) {
    sharedAuthBroken = true
    sharedAuthBrokenToken = getAuthToken()
  }
}

/** 上报功能级页面切换：结算上一功能块停留时长并上报新功能块 PAGE_VIEW */
export function trackFeatureView(featureKey: string, featureName: string, moduleName?: string): void {
  if (typeof window === 'undefined' || !featureKey || !getAuthToken() || isAuthBrokenForCurrentToken()) return
  const now = Date.now()
  const sessionId = getOrRotateVisitSessionId()
  const basePath = `${window.location.pathname}${window.location.search}`.slice(0, 160)
  if (featureStartMs !== null && currentFeature) {
    const stayed = Math.min(1800, Math.round((now - featureStartMs) / 1000))
    if (stayed > 0) {
      reportActivityLeave({
        appCode: DASHBOARD_APP_CODE,
        durationSeconds: stayed,
        pagePath: `${basePath}#feature=${encodeURIComponent(currentFeature.featureKey)}`.slice(0, 180),
        pageTitle: currentFeature.featureName.slice(0, 100),
        eventType: 'LEAVE',
        sessionId,
        bizName: currentFeature.featureName.slice(0, 100),
        extraJson: JSON.stringify({
          featureKey: currentFeature.featureKey,
          featureName: currentFeature.featureName,
          moduleName: currentFeature.moduleName,
          sessionId,
        }),
      })
    }
  }
  featureStartMs = now
  currentFeature = { featureKey, featureName, moduleName }
  reportActivityHeartbeat({
    appCode: DASHBOARD_APP_CODE,
    pagePath: `${basePath}#feature=${encodeURIComponent(featureKey)}`.slice(0, 180),
    pageTitle: featureName.slice(0, 100),
    eventType: 'PAGE_VIEW',
    sessionId,
    bizName: featureName.slice(0, 100),
    extraJson: JSON.stringify({ featureKey, featureName, moduleName, sessionId }),
  }).catch((err: unknown) => {
    markAuthBrokenIfUnauthorized(err)
  })
}

/**
 * 用户实际活跃与在线时长采集 Hook（依据《用户实际活跃与在线时长采集方案.md》4.3 节）：
 * 1. 仅当页面可见且近 60 秒内发生过真实交互时，每 60 秒发送一次低频有效心跳；
 * 2. 切后台或关闭页签时，通过 sendBeacon 上报本次可见区间停留秒数。
 */
export function useActivityTracker(appCode = DASHBOARD_APP_CODE, enabled = true) {
  const lastInteractionRef = useRef<number>(Date.now())
  const segmentStartRef = useRef<number | null>(
    typeof document !== 'undefined' && document.visibilityState === 'visible' ? Date.now() : null,
  )

  useEffect(() => {
    if (!enabled) return
    let hasInteracted = false
    lastInteractionRef.current = 0
    segmentStartRef.current =
      typeof document !== 'undefined' && document.visibilityState === 'visible' ? Date.now() : null

    const getPageMeta = () => ({
      pagePath: `${window.location.pathname}${window.location.search}`.slice(0, 180),
      pageTitle: (document.title || window.location.pathname).slice(0, 100),
      sessionId: getOrRotateVisitSessionId(),
    })

    const markInteraction = () => {
      const now = Date.now()
      hasInteracted = true
      getOrRotateVisitSessionId()
      if (segmentStartRef.current === null && document.visibilityState === 'visible') {
        segmentStartRef.current = now
      }
      if (now - lastInteractionRef.current > 1000) {
        lastInteractionRef.current = now
      }
    }

    const flushSegment = () => {
      if (isAuthBrokenForCurrentToken() || !hasInteracted || segmentStartRef.current === null) {
        segmentStartRef.current = null
        return
      }
      const now = Date.now()
      const windowEnd = Math.min(now, lastInteractionRef.current + INTERACTION_WINDOW_MS)
      const elapsedSec = Math.round((windowEnd - segmentStartRef.current) / 1000)
      segmentStartRef.current = null
      if (elapsedSec > 0) {
        reportActivityLeave({
          appCode,
          durationSeconds: Math.min(elapsedSec, 1800),
          ...getPageMeta(),
          eventType: 'LEAVE',
        })
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        segmentStartRef.current = Date.now()
        hasInteracted = false
      } else {
        flushSegment()
      }
    }

    const onPageHide = () => {
      flushSegment()
    }

    const events: Array<keyof WindowEventMap> = ['click', 'keydown', 'scroll', 'touchstart']
    events.forEach((evt) =>
      window.addEventListener(
        evt,
        markInteraction,
        evt === 'scroll' ? { passive: true, capture: true } : { passive: true },
      ),
    )
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pagehide', onPageHide)

    const timer = window.setInterval(() => {
      if (isAuthBrokenForCurrentToken() || document.visibilityState !== 'visible') return
      const now = Date.now()
      if (
        !hasInteracted ||
        segmentStartRef.current === null ||
        now - lastInteractionRef.current >= INTERACTION_WINDOW_MS
      ) {
        segmentStartRef.current = null
        return
      }
      const durationSeconds = Math.min(60, Math.max(1, Math.round((now - segmentStartRef.current) / 1000)))
      segmentStartRef.current = now
      reportActivityHeartbeat({
        appCode,
        durationSeconds,
        ...getPageMeta(),
        eventType: 'HEARTBEAT',
      }).catch((err: unknown) => {
        markAuthBrokenIfUnauthorized(err)
      })
    }, HEARTBEAT_INTERVAL_MS)

    return () => {
      flushSegment()
      window.clearInterval(timer)
      events.forEach((evt) =>
        window.removeEventListener(evt, markInteraction, evt === 'scroll' ? { capture: true } : undefined),
      )
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pagehide', onPageHide)
    }
  }, [appCode, enabled])
}
