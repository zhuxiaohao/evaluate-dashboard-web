// @vitest-environment jsdom
import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { http, setAuthToken, clearAuthToken } from '../api/http'

const styleFiles = import.meta.glob('../styles/**/*.css', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>
const seriesBuildersSource = import.meta.glob('../components/dashboard/trend/seriesBuilders.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

afterEach(() => {
  clearAuthToken()
  vi.restoreAllMocks()
})

describe('Round 17 全栈权限收口、动效合成与令牌对齐', () => {
  it('/auth/changePassword 返回 401 时不触发续签也不派发 dashboard:unauthorized', async () => {
    setAuthToken('existing-token')
    const unauthorizedListener = vi.fn()
    window.addEventListener('dashboard:unauthorized', unauthorizedListener)

    const refreshSpy = vi.spyOn(axios, 'post').mockResolvedValue({ data: { code: 200, data: 'new-tok' } })
    const origAdapter = http.defaults.adapter
    http.defaults.adapter = async () => {
      const err = new axios.AxiosError('Unauthorized', 'ERR_BAD_RESPONSE', undefined, undefined, {
        status: 401,
        statusText: 'Unauthorized',
        headers: {},
        config: {} as never,
        data: { code: 401, msg: '原密码不正确' },
      })
      err.config = { url: '/auth/changePassword', method: 'post', headers: {} } as never
      throw err
    }

    try {
      await expect(http.post('/auth/changePassword', {})).rejects.toThrow('原密码不正确')
      expect(refreshSpy).not.toHaveBeenCalled()
      expect(unauthorizedListener).not.toHaveBeenCalled()
    } finally {
      http.defaults.adapter = origAdapter
      window.removeEventListener('dashboard:unauthorized', unauthorizedListener)
    }
  })

  it('CSS 无非 GPU 的 top/margin-top 过渡，desktop-shell 无裸写 rgba，seriesBuilders 无硬编码 borderRadius: 6', () => {
    for (const [file, content] of Object.entries(styleFiles)) {
      expect(content, `${file} 不应存在 transition: top/margin-top`).not.toMatch(
        /transition:\s*(?:top|margin-top)\b/,
      )
    }

    const desktopShell = styleFiles['../styles/base/responsive-shell/desktop-shell.css'] ?? ''
    expect(desktopShell).not.toContain('rgba(148, 163, 184')
    expect(desktopShell).not.toContain('rgba(255, 122, 133')

    const seriesBuilders = seriesBuildersSource['../components/dashboard/trend/seriesBuilders.ts'] ?? ''
    expect(seriesBuilders).not.toMatch(/borderRadius:\s*6\b/)
  })
})
