// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'

const sources = import.meta.glob(
  [
    '../components/views/UserManageView.tsx',
    '../components/detail-matrix/index.tsx',
    '../styles/base/motion.css',
    '../styles/base/responsive-shell/desktop-shell.css',
  ],
  { query: '?raw', import: 'default', eager: true },
) as Record<string, string>

describe('Round 18 导出权限、账号页样式抽离、图层与文案收口', () => {
  it('UserManageView 内联 style={{ 数量 <= 8 且不存在非标字号 fontSize: 13.5', () => {
    const src = sources['../components/views/UserManageView.tsx'] ?? ''
    const inlineCount = (src.match(/style=\{\{/g) ?? []).length
    expect(inlineCount, `当前内联 style 数量为 ${inlineCount}`).toBeLessThanOrEqual(8)
    expect(src).not.toContain('fontSize: 13.5')
  })

  it('motion.css 顶部流光条 z-index 严格高于 desktop-shell.css 的 1200', () => {
    const motion = sources['../styles/base/motion.css'] ?? ''
    const desktop = sources['../styles/base/responsive-shell/desktop-shell.css'] ?? ''
    expect(desktop.length, `sources keys=${Object.keys(sources).join(',')}`).toBeGreaterThan(0)
    expect(motion.length).toBeGreaterThan(0)
    const bannerMatch = desktop.match(/\.network-status-banner\s*\{[\s\S]*?z-index:\s*(\d+)/)
    const sweepMatch = motion.match(/\.app-main\[aria-busy='true'\]::before[\s\S]*?z-index:\s*(\d+)/)
    expect(bannerMatch).not.toBeNull()
    expect(sweepMatch).not.toBeNull()
    expect(Number(sweepMatch?.[1])).toBeGreaterThan(Number(bannerMatch?.[1]))
  })

  it('detail-matrix/index.tsx 顶部 KPI 已统一为园所口径', () => {
    const src = sources['../components/detail-matrix/index.tsx'] ?? ''
    expect(src).not.toContain('管辖机构总数')
    expect(src).not.toContain('有核心产出机构')
    expect(src).toContain('管辖园所总数')
    expect(src).toContain('有核心产出园所')
  })
})
