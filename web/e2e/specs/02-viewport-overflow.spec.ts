import { expect, test } from '@playwright/test'
import {
  attachErrorCollector,
  expectNoHorizontalOverflow,
  expectVisibleChartsRendered,
} from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'
import { VIEWPORTS } from '../fixtures/viewports'

const CORE_VIEWS = [
  'overview',
  'detail',
  'region',
  'compare',
  'risk',
  'content',
  'activity',
  'gardenLogin',
  'parent',
] as const

test.describe('全站核心视图 7 档视口零横向溢出', () => {
  for (const vp of VIEWPORTS) {
    test(`核心视图遍历 (${vp.id}: ${vp.width}x${vp.height})`, async ({ page }) => {
      test.setTimeout(60_000)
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

  test('375x812 手机端关键交互控件无截断与无重复控件', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 375, height: 812 })
    await setupMockApi(page, { authenticated: true })

    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await expectNoHorizontalOverflow(page, '375-home')
    await expect(page.locator('.app-topbar__right').getByRole('button', { name: /切换为.*主题/ })).toHaveCount(0)

    await page.getByRole('button', { name: '打开全局命令面板' }).click()
    const modal = page.locator('.command-palette-modal')
    await expect(modal).toBeVisible()
    const modalBox = await modal.boundingBox()
    expect(modalBox).toBeTruthy()
    expect((modalBox?.x ?? 0) + (modalBox?.width ?? 0)).toBeLessThanOrEqual(375.5)
    const overflowItems = await page.locator('.cmd-palette__item-label:visible').evaluateAll((els) =>
      els
        .map((el) => el.getBoundingClientRect().right)
        .filter((right) => right > 375.5),
    )
    expect(overflowItems).toEqual([])
    await page.keyboard.press('Escape')
    await expect(modal).toBeHidden()

    await page.goto('/?view=content')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(250)
    await expectNoHorizontalOverflow(page, '375-content')
    const anchorBox = await page.locator('.content-scope-anchor-bar').boundingBox()
    expect(anchorBox?.height ?? 0).toBeLessThanOrEqual(48)
    const scopeTagWidths = await page
      .locator('.content-band__scope-tag')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().width))
    for (const width of scopeTagWidths) {
      expect(width).toBeLessThanOrEqual(375.5)
    }

    await page.goto('/?view=detail')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(250)
    await expectNoHorizontalOverflow(page, '375-detail')
    await expect(page.locator('.matrix-toolbar [aria-label="按健康等级筛选"]')).toHaveCount(0)
    await expect(page.locator('.matrix-tier-pill')).toHaveCount(4)
    expect(errors).toEqual([])
  })
})
