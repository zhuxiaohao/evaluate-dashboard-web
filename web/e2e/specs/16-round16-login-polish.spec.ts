import { expect, test } from '@playwright/test'
import { attachErrorCollector, expectNoHorizontalOverflow } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

test.describe('Round 16 登录页视觉与动效验收', () => {
  for (const vp of [
    { name: '1440x900', width: 1440, height: 900 },
    { name: '390x844', width: 390, height: 844 },
  ]) {
    test(`双视口渲染无溢出、装饰层到位且登录表单可用 (${vp.name})`, async ({ page }) => {
      const errors = attachErrorCollector(page)
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setupMockApi(page, { authenticated: false })
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      await expectNoHorizontalOverflow(page, `round16-login-${vp.name}`)
      await expect(page.locator('.login-aurora-orb')).toHaveCount(2)
      await expect(page.locator('.login-dock__border-glow')).toHaveCount(1)
      await expect(page.locator('.login-svg-energy-beam')).toHaveCount(1)
      await expect(page.locator('input[type="password"]')).toBeVisible()
      await expect(page.getByRole('button', { name: /登\s*录/ })).toBeVisible()

      if (vp.width >= 1024) {
        const greenTab = page.getByRole('tab', { name: '童影拾光' })
        await greenTab.click()
        await expect(page.locator('.login-gateway')).toHaveAttribute('data-tone', 'green')
        await expect(page.locator('.login-module-pill__progress')).toHaveCount(1)
      }

      expect(errors).toEqual([])
    })
  }
})
