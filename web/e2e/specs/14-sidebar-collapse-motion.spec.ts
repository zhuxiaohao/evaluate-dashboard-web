import { expect, test } from '@playwright/test'
import { attachErrorCollector, expectNoHorizontalOverflow } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

test.describe('侧边栏丝滑折叠动效回归', () => {
  test('固定图标轨道零横向跳动，展开后文字恢复且无溢出', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    const sidebar = page.locator('.app-sidebar')
    const logo = page.locator('.app-sidebar__logo')
    const firstIcon = page.locator('.app-sidebar__item-icon').first()
    const centerOf = (box: { x: number; width: number } | null) => (box ? box.x + box.width / 2 : 0)

    const logoCenterBefore = centerOf(await logo.boundingBox())
    const iconCenterBefore = centerOf(await firstIcon.boundingBox())

    await page.getByRole('button', { name: '收起菜单' }).click()

    await expect
      .poll(async () => (await sidebar.boundingBox())?.width ?? 0, { timeout: 1500 })
      .toBeLessThanOrEqual(70)
    const collapsedWidth = (await sidebar.boundingBox())?.width ?? 0
    expect(Math.abs(collapsedWidth - 68)).toBeLessThanOrEqual(2)
    const logoCenterAfter = centerOf(await logo.boundingBox())
    const iconCenterAfter = centerOf(await firstIcon.boundingBox())
    expect(Math.abs(logoCenterAfter - logoCenterBefore)).toBeLessThanOrEqual(1.5)
    expect(Math.abs(iconCenterAfter - iconCenterBefore)).toBeLessThanOrEqual(1.5)

    await page.getByRole('button', { name: '展开菜单' }).click()

    await expect
      .poll(async () => (await sidebar.boundingBox())?.width ?? 0, { timeout: 1500 })
      .toBeGreaterThanOrEqual(226)
    const expandedWidth = (await sidebar.boundingBox())?.width ?? 0
    expect(Math.abs(expandedWidth - 228)).toBeLessThanOrEqual(2)
    await expect
      .poll(
        () =>
          page
            .locator('.app-sidebar__item-label')
            .first()
            .evaluate((el) => window.getComputedStyle(el).opacity),
        { timeout: 1500 },
      )
      .toBe('1')
    await expectNoHorizontalOverflow(page, 'sidebar-expand-1440')
    expect(errors).toEqual([])
  })

  test('一级分组手风琴 Grid 展开收起与折叠后图表自适应重绘', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(250)

    const targetGroupHeader = page.locator('.app-sidebar__group-title').nth(1)
    const targetCollapse = page.locator('.app-sidebar__group-collapse').nth(1)

    await targetGroupHeader.click()
    await expect(targetCollapse).toHaveClass(/app-sidebar__group-collapse--closed/)
    await expect
      .poll(async () => (await targetCollapse.boundingBox())?.height ?? -1, { timeout: 1500 })
      .toBeLessThanOrEqual(1)

    await targetGroupHeader.click()
    await expect(targetCollapse).not.toHaveClass(/app-sidebar__group-collapse--closed/)
    await targetCollapse.locator('[data-view-key="zhjx"]').click()
    await page.waitForTimeout(250)
    await expect(page).toHaveURL(/view=zhjx/)

    await page.locator('.app-sidebar [data-view-key="overview"]').click()
    await page.waitForTimeout(300)
    const canvas = page.locator('.trend-workbench-chart canvas').first()
    await expect(canvas).toBeVisible()
    const widthBefore = (await canvas.boundingBox())?.width ?? 0
    await page.getByRole('button', { name: '收起菜单' }).click()
    await expect
      .poll(async () => (await canvas.boundingBox())?.width ?? 0, { timeout: 2500 })
      .toBeGreaterThan(widthBefore + 80)
    await expectNoHorizontalOverflow(page, 'sidebar-chart-resize-1440')
    expect(errors).toEqual([])
  })
})
