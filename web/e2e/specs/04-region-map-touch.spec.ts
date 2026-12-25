import { expect, test } from '@playwright/test'
import { attachErrorCollector, expectNoHorizontalOverflow } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

test.describe('区域分布页移动端触控兼容', () => {
  test('375x812 视口地图允许纵向滑屏且无溢出', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 375, height: 812 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/?view=region')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(300)

    await expectNoHorizontalOverflow(page, 'region-mobile-375')
    const hasPanY = await page.evaluate(() => {
      const candidates = Array.from(document.querySelectorAll('.region-map-chart, .region-map-grid, .cockpit-panel'))
      return candidates.some((el) => {
        const ta = window.getComputedStyle(el).touchAction || ''
        return ta.includes('pan-y') || ta === 'auto'
      })
    })
    expect(hasPanY).toBe(true)
    expect(errors).toEqual([])
  })
})
