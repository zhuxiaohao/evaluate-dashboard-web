import { afterEach, describe, expect, it, vi } from 'vitest'
import { hexToRgba } from '../constants/theme'
import { NAV_GROUPS, VIEW_LABELS } from '../constants/nav'
import { VIEW_META } from '../utils/dashboardInit'
import { formatCompactAxis } from '../utils/format'
import { apiClient, http } from '../api/http'

function makeRng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 0x100000000
  }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Round 14 历史 Bug 属性测试（纯 Vitest，零新增依赖）', () => {
  it('PT-08: NAV_GROUPS / VIEW_LABELS / VIEW_META 三处视图中文标题完全一致', () => {
    const navItems = NAV_GROUPS.flatMap((g) => g.items)
    expect(navItems.length).toBeGreaterThanOrEqual(15)
    for (const item of navItems) {
      expect(VIEW_LABELS[item.key], `VIEW_LABELS.${item.key}`).toBe(item.label)
      if (item.key !== 'screen') {
        expect(VIEW_META[item.key].title, `VIEW_META.${item.key}.title`).toBe(item.label)
      }
    }
  })

  it('PT-09: hexToRgba 200 轮随机十六进制与越界 alpha 输出恒合法 rgba', () => {
    const rng = makeRng(20261229)
    const hexChars = '0123456789abcdefABCDEF'
    const alphas = [-10, -0.1, 0, 0.25, 0.5, 1, 1.5, 99, Number.NaN, Number.POSITIVE_INFINITY]
    for (let i = 0; i < 200; i += 1) {
      const len = rng() < 0.5 ? 3 : 6
      let hex = rng() < 0.5 ? '#' : ''
      for (let j = 0; j < len; j += 1) {
        hex += hexChars[Math.floor(rng() * hexChars.length)]
      }
      const alpha = alphas[Math.floor(rng() * alphas.length)]
      const out = hexToRgba(hex, alpha)
      const m = /^rgba\((\d+),\s*(\d+),\s*(\d+),\s*([0-9.]+)\)$/.exec(out)
      expect(m, `${hex} / ${alpha} => ${out}`).not.toBeNull()
      const [, r, g, b, a] = m!
      expect(Number(r)).toBeGreaterThanOrEqual(0)
      expect(Number(r)).toBeLessThanOrEqual(255)
      expect(Number(g)).toBeGreaterThanOrEqual(0)
      expect(Number(g)).toBeLessThanOrEqual(255)
      expect(Number(b)).toBeGreaterThanOrEqual(0)
      expect(Number(b)).toBeLessThanOrEqual(255)
      expect(Number(a)).toBeGreaterThanOrEqual(0)
      expect(Number(a)).toBeLessThanOrEqual(1)
    }
    expect(hexToRgba('invalid-color', 0.4)).toBe('rgba(0, 0, 0, 0.4)')
  })

  it('PT-17: unwrapApiResult 不因 error: null/""/false 误判报错，getPage 夹紧非法 total', async () => {
    for (const errVal of [null, '', false]) {
      vi.spyOn(http, 'get').mockResolvedValueOnce({
        data: { code: 200, msg: 'ok', data: { ok: true }, error: errVal },
      } as never)
      const res = await apiClient.get<{ ok: boolean }>('/test/ok')
      expect(res).toEqual({ ok: true })
    }

    for (const badTotal of [-10, -1, 3.7, Number.NaN, Number.POSITIVE_INFINITY, 'bad']) {
      vi.spyOn(http, 'get').mockResolvedValueOnce({
        data: { code: 200, rows: [{ id: 1 }], total: badTotal },
      } as never)
      const page = await apiClient.getPage<{ id: number }>('/test/page')
      expect(Number.isInteger(page.total)).toBe(true)
      expect(page.total).toBeGreaterThanOrEqual(0)
    }
  })

  it('PT-20: postBlob 拦截 5 类非法 MIME 与空文件流', async () => {
    const cases: Array<{ contentType: string; body: string; expectedMsg: RegExp }> = [
      { contentType: 'text/html; charset=utf-8', body: '<html>bad gateway</html>', expectedMsg: /异常页面/ },
      { contentType: 'application/json', body: '{"code":500,"msg":"导出异常"}', expectedMsg: /导出异常/ },
      { contentType: 'text/plain', body: 'plain failure', expectedMsg: /plain failure/ },
      { contentType: 'application/xml', body: '<error>bad</error>', expectedMsg: /异常页面/ },
      {
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        body: '',
        expectedMsg: /空文件/,
      },
    ]
    for (const c of cases) {
      vi.spyOn(http, 'post').mockResolvedValueOnce({
        data: new Blob([c.body], { type: c.contentType }),
        headers: { 'content-type': c.contentType },
      } as never)
      await expect(apiClient.postBlob('/test/export', {})).rejects.toThrow(c.expectedMsg)
    }
    // 合法 .xlsx MIME（含 openxml 子串）不得被误判为非法 XML 响应
    const xlsxMime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet;charset=UTF-8'
    const validBlob = new Blob([new Uint8Array([0x50, 0x4b, 0x03, 0x04])], { type: xlsxMime })
    vi.spyOn(http, 'post').mockResolvedValueOnce({
      data: validBlob,
      headers: { 'content-type': xlsxMime },
    } as never)
    await expect(apiClient.postBlob('/test/export', {})).resolves.toBe(validBlob)
  })

  it('PT-18: 无 window.matchMedia 环境下 echarts 工具模块可安全导入', async () => {
    const orig = window.matchMedia
    Object.defineProperty(window, 'matchMedia', { value: undefined, configurable: true, writable: true })
    try {
      const mod = await import('../components/dashboard/echarts')
      expect(typeof mod.useEChart).toBe('function')
    } finally {
      Object.defineProperty(window, 'matchMedia', { value: orig, configurable: true, writable: true })
    }
  }, 15000)

  it('Round 13: formatCompactAxis 200 轮随机数值满足非空、符号守恒与紧凑单位', () => {
    const rng = makeRng(131313)
    expect(formatCompactAxis(0)).toBe('0')
    expect(formatCompactAxis(-0)).toBe('0')
    expect(formatCompactAxis(Number.NaN)).toBe('0')
    expect(formatCompactAxis(Number.POSITIVE_INFINITY)).toBe('0')
    expect(formatCompactAxis(9999)).toBe('9,999')
    expect(formatCompactAxis(500000)).toBe('50万')
    expect(formatCompactAxis(12500)).toBe('1.3万')
    expect(formatCompactAxis(150000000)).toBe('1.5亿')
    for (let i = 0; i < 200; i += 1) {
      const mag = Math.pow(10, rng() * 10)
      const val = (rng() < 0.5 ? -1 : 1) * Math.round(mag)
      const out = formatCompactAxis(val)
      expect(out.length).toBeGreaterThan(0)
      expect(out).not.toMatch(/NaN|Infinity/)
      if (val < 0) expect(out.startsWith('-')).toBe(true)
      if (Math.abs(val) >= 1e8) expect(out.endsWith('亿')).toBe(true)
      else if (Math.abs(val) >= 1e4) expect(out.endsWith('万')).toBe(true)
    }
  })

  it('INV-BE-02/08 & Arch-A: 4 个非散点视图均显式传 includeScatter: false，ClassStudentDrawer CSV 防公式注入', () => {
    const rawSources = import.meta.glob<string>('../**/*.{ts,tsx}', {
      query: '?raw',
      import: 'default',
      eager: true,
    })
    for (const view of [
      '../components/views/RegionView.tsx',
      '../components/views/ContentView.tsx',
      '../components/views/ZhjxView.tsx',
      '../components/screen/index.tsx',
    ]) {
      expect(rawSources[view], view).toContain('includeScatter: false')
    }
    expect(rawSources['../components/dashboard/ClassStudentDrawer.tsx']).toContain('/^[=+\\-@\\t\\r]/')
  })
})
