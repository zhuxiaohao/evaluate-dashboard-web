import { getAuthToken, type RequestConfig } from '../http'

export const STATS_BASE = '/organ/statistics'
export const ACTIVITY_BASE = '/activity/stat'

/**
 * 统计接口路径解析：有登录态或显式 authOnly 时优先走鉴权主路径（完整明文 + 数据范围收口），
 * 仅未登录的访客态回退 /open 兼容通道（issues/125 S-02）。
 */
export function withOpenAccess(path: string, authOnly?: boolean): string {
  return authOnly || getAuthToken() ? path : `${path}/open`
}

/** 判断实际请求路径是否走了 /open 通道，用于缓存 key 区分口径 */
export function accessTag(path: string): 'auth' | 'open' {
  return /\/open(?:$|\?)/.test(path) ? 'open' : 'auth'
}

export function stripSignal(config?: RequestConfig): RequestConfig | undefined {
  if (!config || !('signal' in config)) return config
  const rest = { ...config }
  delete rest.signal
  return rest
}

export function withInnerSignal(config: RequestConfig | undefined, signal: AbortSignal): RequestConfig {
  return { ...stripSignal(config), signal }
}

export interface ActivityScopeQuery {
  organId?: number
  gardenId?: number
  salesperson?: string
  cityName?: string
  organName?: string
  gardenName?: string
}
