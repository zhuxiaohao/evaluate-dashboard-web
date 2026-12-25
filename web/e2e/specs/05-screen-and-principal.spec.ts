import { expect, test } from '@playwright/test'
import { attachErrorCollector, expectNoHorizontalOverflow } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

test.describe('运营大屏与园长端看板回归', () => {
  for (const vp of [
    { width: 1920, height: 1080, id: '1920x1080' },
    { width: 1280, height: 720, id: '1280x720' },
  ]) {
    test(`运营大屏无溢出且可返回看板 (${vp.id})`, async ({ page }) => {
      const errors = attachErrorCollector(page)
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setupMockApi(page, { authenticated: true })
      await page.goto('/?view=screen')
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(350)

      await expectNoHorizontalOverflow(page, `screen-${vp.id}`)
      await page.getByRole('button', { name: /返回看板/ }).click()
      await page.waitForTimeout(250)
      await expect(page.locator('.app-sidebar')).toBeVisible()
      expect(errors).toEqual([])
    })
  }

  for (const vp of [
    { width: 375, height: 812, id: '375x812' },
    { width: 1280, height: 720, id: '1280x720' },
  ]) {
    test(`园长工作台无溢出且月报弹窗正常 (${vp.id})`, async ({ page }) => {
      const errors = attachErrorCollector(page)
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setupMockApi(page, { authenticated: true, portal: 'principal' })
      await page.goto('/?portal=principal')
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(300)

      await expectNoHorizontalOverflow(page, `principal-${vp.id}`)
      if (vp.width >= 768) {
        await page.getByRole('button', { name: /导出月度 PDF 报告/ }).click()
        await expect(page.locator('.principal-print-sheet')).toBeVisible()
        await page.getByRole('button', { name: /关\s*闭/ }).first().click()
      }
      expect(errors).toEqual([])
    })
  }
})
