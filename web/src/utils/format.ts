export type DetailRow = Record<string, unknown>

export function asNumber(value: unknown): number {
  if (
    typeof value === 'boolean' ||
    typeof value === 'symbol' ||
    value === null ||
    value === undefined ||
    value === '' ||
    Array.isArray(value) ||
    value instanceof Date
  ) {
    return 0
  }
  const n = Number(value)
  if (!Number.isFinite(n) || n === 0) return 0
  return n
}

export function formatNumber(value: unknown): string {
  return asNumber(value).toLocaleString('zh-CN')
}

/** 坐标轴与紧凑标签格式化（大数值转为 万/亿，避免窄屏刻度重叠） */
export function formatCompactAxis(value: number): string {
  const num = asNumber(value)
  const abs = Math.abs(num)
  if (abs >= 1e8) return `${Number((num / 1e8).toFixed(1))}亿`
  if (abs >= 1e4) return `${Number((num / 1e4).toFixed(abs >= 1e5 ? 0 : 1))}万`
  return formatNumber(num)
}

export function formatDurationSeconds(seconds?: number): string {
  const s = Math.max(0, Math.round(asNumber(seconds)))
  if (!s) return '0秒'
  if (s < 60) return `${s}秒`
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const rem = s % 60
  if (h > 0) return m > 0 ? `${h}小时${m}分` : `${h}小时`
  return rem > 0 ? `${m}分${rem}秒` : `${m}分钟`
}

/** 判断异常是否属于请求取消/中止错误（AbortError 或 axios ERR_CANCELED） */
export function isAbortLikeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const record = err as { name?: unknown; code?: unknown; __CANCEL__?: unknown }
  return (
    record.name === 'AbortError' ||
    record.name === 'CanceledError' ||
    record.code === 'ERR_CANCELED' ||
    record.__CANCEL__ === true
  )
}

export function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message
  if (err && typeof err === 'object') {
    const record = err as Record<string, unknown>
    for (const key of ['message', 'msg']) {
      if (typeof record[key] === 'string' && record[key].trim()) return record[key]
    }
  }
  try {
    return String(err)
  } catch {
    return '未知错误'
  }
}

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

// 兼容旧版本后端：名称列曾以二进制返回，被 Jackson 序列化成 Base64。
export function decodeMaybeBase64(raw: string): string {
  if (raw.length < 4 || raw.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) return raw
  try {
    const bytes = Uint8Array.from(atob(raw), (c) => c.charCodeAt(0))
    const decoded = new TextDecoder('utf-8').decode(bytes)
    return /[\u4e00-\u9fa5]/.test(decoded) && !decoded.includes('\uFFFD') ? decoded : raw
  } catch {
    return raw
  }
}

export function displayText(value: unknown): string {
  const text = String(value ?? '')
  return text ? decodeMaybeBase64(text) : '-'
}

export function displayName(row: DetailRow): string {
  const candidate = [row.className, row.courseName, row.activityName, row.classId].find(
    (item) => item !== null && item !== undefined && String(item).trim() !== '',
  )
  return displayText(candidate)
}

// http 环境下 navigator.clipboard 可能为 undefined，且访问属性本身不会抛异常；这里统一兜底。
export async function copyText(text: string): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return
    } catch {
      // 权限受限或非安全上下文时降级至 execCommand
    }
  }
  if (typeof document === 'undefined') throw new Error('当前环境不支持剪贴板')
  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.opacity = '0'
  const mountNode =
    document.activeElement instanceof HTMLElement && document.activeElement !== document.body
      ? document.activeElement
      : document.body
  mountNode.appendChild(textarea)
  let copied = false
  try {
    textarea.focus({ preventScroll: true })
    textarea.select()
    copied = document.execCommand('copy')
  } finally {
    textarea.remove()
  }
  if (!copied) throw new Error('复制失败，请手动选中文本复制')
}

export type PresetDateRangeKind = 'today' | '7d' | '30d' | 'month' | 'semester'

export function formatLocalDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 计算预设日期区间；本学期口径与内容学期统计一致（上学期 9/1 起、下学期 2/1 起） */
export function getPresetDateRange(kind: PresetDateRangeKind, now = new Date()): [string, string] {
  const end = formatLocalDate(now)
  if (kind === 'today') return [end, end]
  if (kind === 'month') {
    const start = formatLocalDate(new Date(now.getFullYear(), now.getMonth(), 1))
    return [start, end]
  }
  if (kind === 'semester') {
    const month = now.getMonth() + 1
    const startYear = month >= 9 ? now.getFullYear() : month === 1 ? now.getFullYear() - 1 : now.getFullYear()
    const startMonth = month >= 2 && month <= 8 ? 1 : 8
    return [formatLocalDate(new Date(startYear, startMonth, 1)), end]
  }
  const days = kind === '7d' ? 6 : 29
  const startDate = new Date(now)
  startDate.setDate(now.getDate() - days)
  return [formatLocalDate(startDate), end]
}
