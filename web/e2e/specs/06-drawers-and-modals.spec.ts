import { expect, test } from '@playwright/test'
import { attachErrorCollector, expectNoHorizontalOverflow } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

test.describe('园所详情抽屉与简报弹窗多断点回归', () => {
  for (const vp of [
    { width: 375, height: 812, id: '375x812' },
    { width: 768, height: 1024, id: '768x1024' },
    { width: 1280, height: 720, id: '1280x720' },
  ]) {
    test(`园所抽屉 Tab 切换与简报打印态清理 (${vp.id})`, async ({ page }) => {
      const errors = attachErrorCollector(page)
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setupMockApi(page, { authenticated: true })
      await page.goto('/?view=detail')
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(300)

      await page.getByRole('button', { name: /查看.*模块明细|查看详情/ }).first().click()
      const drawer = page.getByTestId('organ-detail-drawer')
      await expect(drawer).toBeVisible()
      const box = await drawer.boundingBox()
      expect(box?.width ?? 0).toBeLessThanOrEqual(vp.width + 1)

      for (const tabKey of ['teachers', 'activity', 'parent', 'followUp']) {
        await page.getByTestId(`organ-tab-${tabKey}`).click()
        await page.waitForTimeout(150)
      }
      await expectNoHorizontalOverflow(page, `organ-drawer-${vp.id}`)

      await page.getByRole('button', { name: /运营简报/ }).click()
      await page.waitForTimeout(150)
      await page.keyboard.press('Escape')
      await page.waitForTimeout(150)
      const hasClass = await page.evaluate(() => document.documentElement.classList.contains('printing-brief'))
      expect(hasClass).toBe(false)
      expect(errors).toEqual([])
    })
  }
})
