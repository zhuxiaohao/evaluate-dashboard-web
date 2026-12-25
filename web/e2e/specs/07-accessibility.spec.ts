import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'
import { setupMockApi } from '../fixtures/mockApi'

async function runA11yAudit(page: Page, label: string) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa'])
    .disableRules(['color-contrast'])
    .analyze()
  const critical = results.violations.filter((v) => v.impact === 'critical')
  const serious = results.violations.filter((v) => v.impact === 'serious')
  if (serious.length > 0) {
    console.warn(`[a11y serious] ${label}:`, serious.map((v) => `${v.id}(${v.nodes.length})`).join(', '))
  }
  expect(
    critical,
    `[${label}] 发现 critical 无障碍违规: ${JSON.stringify(critical.map((v) => ({ id: v.id, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.html) })))}`,
  ).toEqual([])
}

test.describe('WCAG A/AA 无障碍自动化扫描', () => {
  test('登录页无 critical 违规', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await setupMockApi(page, { authenticated: false })
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(250)
    await runA11yAudit(page, 'login-1280')
  })

  for (const vp of [
    { width: 1280, height: 720, id: '1280x720' },
    { width: 375, height: 812, id: '375x812' },
  ]) {
    test(`主驾驶舱无 critical 违规 (${vp.id})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setupMockApi(page, { authenticated: true })
      await page.goto('/')
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(300)
      await runA11yAudit(page, `overview-${vp.id}`)
    })
  }

  test('园长工作台无 critical 违规', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await setupMockApi(page, { authenticated: true, portal: 'principal' })
    await page.goto('/?portal=principal')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(300)
    await runA11yAudit(page, 'principal-1280')
  })

  test('园所详情抽屉打开态无 critical 违规', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/?view=detail')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(300)
    await page.getByRole('button', { name: /查看.*模块明细|查看详情/ }).first().click()
    await expect(page.getByTestId('organ-detail-drawer')).toBeVisible()
    await page.waitForTimeout(250)
    await runA11yAudit(page, 'organ-drawer-1280')
  })
})
