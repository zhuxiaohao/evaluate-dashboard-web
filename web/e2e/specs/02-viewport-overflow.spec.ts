import { expect, test } from '@playwright/test'
import {
  attachErrorCollector,
  expectNoHorizontalOverflow,
  expectVisibleChartsRendered,
} from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'
import { VIEWPORTS } from '../fixtures/viewports'

const CORE_VIEWS = ['overview', 'detail', 'region', 'compare', 'risk', 'content', 'zhjx'] as const

test.describe('全站核心视图 7 档视口零横向溢出', () => {
  for (const vp of VIEWPORTS) {
    test(`核心视图遍历 (${vp.id}: ${vp.width}x${vp.height})`, async ({ page }) => {
      const errors = attachErrorCollector(page)
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setupMockApi(page, { authenticated: true })

      for (const view of CORE_VIEWS) {
        const url = view === 'overview' ? '/' : `/?view=${view}`
        await page.goto(url)
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(300)
        await expectNoHorizontalOverflow(page, `${vp.id}-${view}`)
        await expectVisibleChartsRendered(page)
      }
      expect(errors).toEqual([])
    })
  }
})
