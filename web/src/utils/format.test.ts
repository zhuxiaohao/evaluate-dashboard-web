// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  asNumber,
  copyText,
  decodeMaybeBase64,
  displayName,
  displayText,
  escapeHtml,
  formatLocalDate,
  formatNumber,
  getPresetDateRange,
  messageOf,
} from './format'

describe('asNumber', () => {
  it('把数字字符串转为数字', () => {
    expect(asNumber('123')).toBe(123)
    expect(asNumber('12.5')).toBe(12.5)
  })

  it('把无效值归零', () => {
    expect(asNumber(undefined)).toBe(0)
    expect(asNumber(null)).toBe(0)
    expect(asNumber('abc')).toBe(0)
    expect(asNumber(Number.NaN)).toBe(0)
    expect(asNumber(true)).toBe(0)
    expect(asNumber(false)).toBe(0)
    expect(asNumber([5])).toBe(0)
    expect(asNumber('')).toBe(0)
  })

  it('允许 0 与负数', () => {
    expect(asNumber(0)).toBe(0)
    expect(asNumber(-5)).toBe(-5)
  })
})

describe('formatNumber', () => {
  it('按中文习惯加千分位', () => {
    expect(formatNumber(1234567)).toBe('1,234,567')
  })
})

describe('messageOf', () => {
  it('读取 Error 的 message', () => {
    expect(messageOf(new Error('boom'))).toBe('boom')
  })

  it('非 Error 转为字符串', () => {
    expect(messageOf('plain')).toBe('plain')
  })
})

describe('decodeMaybeBase64', () => {
  it('非 base64 文本原样返回', () => {
    expect(decodeMaybeBase64('普通中文')).toBe('普通中文')
    expect(decodeMaybeBase64('')).toBe('')
  })

  it('解码包含中文的 Base64 字符串（含短单字4字节长度）', () => {
    const bytes = new TextEncoder().encode('测试园所')
    const encoded = btoa(String.fromCharCode(...bytes))
    expect(decodeMaybeBase64(encoded)).toBe('测试园所')

    const singleCharBytes = new TextEncoder().encode('园')
    const singleEncoded = btoa(String.fromCharCode(...singleCharBytes))
    expect(decodeMaybeBase64(singleEncoded)).toBe('园')
  })
})

describe('displayText', () => {
  it('空值显示连字符', () => {
    expect(displayText(undefined)).toBe('-')
    expect(displayText(null)).toBe('-')
    expect(displayText('')).toBe('-')
  })
})

describe('escapeHtml', () => {
  it('转义常见 HTML 特殊字符防止 XSS', () => {
    expect(escapeHtml('<script>alert("xss")</script>')).toBe(
      '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;',
    )
    expect(escapeHtml("A & B 'C'")).toBe('A &amp; B &#39;C&#39;')
    expect(escapeHtml(null)).toBe('')
  })
})

describe('displayName', () => {
  it('按 className -> courseName -> activityName -> classId 优先级回退', () => {
    expect(displayName({ className: '小一班', courseName: '课程A' })).toBe('小一班')
    expect(displayName({ courseName: '趣味科学', activityName: '活动B' })).toBe('趣味科学')
    expect(displayName({ activityName: '春季运动会', classId: 101 })).toBe('春季运动会')
    expect(displayName({ classId: 101 })).toBe('101')
    expect(displayName({})).toBe('-')
  })
})

describe('getPresetDateRange', () => {
  it('按本地日期生成今日、近7天、近30天与本月区间', () => {
    const fixed = new Date(2026, 11, 7) // 2026-12-07
    expect(getPresetDateRange('today', fixed)).toEqual(['2026-12-07', '2026-12-07'])
    expect(getPresetDateRange('7d', fixed)).toEqual(['2026-12-01', '2026-12-07'])
    expect(getPresetDateRange('30d', fixed)).toEqual(['2026-11-08', '2026-12-07'])
    expect(getPresetDateRange('month', fixed)).toEqual(['2026-12-01', '2026-12-07'])
  })
})

describe('formatLocalDate', () => {
  it('按 YYYY-MM-DD 格式输出并对单位数月日补零', () => {
    expect(formatLocalDate(new Date(2026, 0, 5))).toBe('2026-01-05')
    expect(formatLocalDate(new Date(2026, 11, 25))).toBe('2026-12-25')
  })
})

describe('copyText', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('优先使用 navigator.clipboard.writeText，失败时降级到 execCommand', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    await copyText('hello')
    expect(writeText).toHaveBeenCalledWith('hello')

    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
    const execCommand = vi.fn().mockReturnValue(true)
    Object.defineProperty(document, 'execCommand', {
      configurable: true,
      value: execCommand,
    })
    await copyText('fallback')
    expect(execCommand).toHaveBeenCalledWith('copy')
  })
})
