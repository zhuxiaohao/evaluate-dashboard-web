import { expect, test } from '@playwright/test'
import { attachErrorCollector, expectNoHorizontalOverflow } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'
import { VIEWPORTS } from '../fixtures/viewports'

test.describe('登录页 7 档视口响应式与登录流程', () => {
  for (const vp of VIEWPORTS) {
    test(`登录页无横向溢出 (${vp.id}: ${vp.width}x${vp.height})`, async ({ page }) => {
      const errors = attachErrorCollector(page)
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setupMockApi(page, { authenticated: false })
      await page.goto('/')
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(250)

      await expectNoHorizontalOverflow(page, `login-${vp.id}`)
      await expect(page.locator('input[type="password"]')).toBeVisible()
      await expect(page.getByRole('button', { name: /登\s*录/ })).toBeVisible()
      expect(errors).toEqual([])
    })
  }

  test('输入账号密码后进入主驾驶舱', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await setupMockApi(page, { authenticated: false })
    await page.goto('/')
    await page.locator('input[type="text"], input[placeholder*="账号"], input[placeholder*="手机"]').first().fill('admin')
    await page.locator('input[type="password"]').fill('123456')
    await page.getByRole('button', { name: /登\s*录/ }).click()
    await expect(page.locator('#main-content')).toBeVisible()
  })
})
