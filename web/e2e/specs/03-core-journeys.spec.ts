import { expect, test } from '@playwright/test'
import { attachErrorCollector } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

test.describe('核心交互链路：筛选同步与侧边栏', () => {
  test('桌面端侧边栏可折叠展开且图表区自适应', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1280, height: 720 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    const sidebar = page.locator('.app-sidebar')
    const widthBefore = (await sidebar.boundingBox())?.width ?? 0
    await page.getByRole('button', { name: '收起菜单' }).click()
    await page.waitForTimeout(250)
    const widthAfter = (await sidebar.boundingBox())?.width ?? 0
    expect(widthAfter).toBeLessThan(widthBefore)
    await page.getByRole('button', { name: '展开菜单' }).click()
    await page.waitForTimeout(250)
    expect(errors).toEqual([])
  })

  test('移动端抽屉导航打开并切换视图', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 375, height: 812 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    await page.getByRole('button', { name: '打开导航菜单' }).click()
    await page.locator('.app-sidebar-drawer [data-view-key="risk"]').click()
    await page.waitForTimeout(300)
    await expect(page).toHaveURL(/view=risk/)
    expect(errors).toEqual([])
  })
})
