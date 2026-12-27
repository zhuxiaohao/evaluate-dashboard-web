import { expect, test } from '@playwright/test'
import { attachErrorCollector, expectNoHorizontalOverflow } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

test.describe('Design System 2.0 与四模块合并验收', () => {
  test('侧栏升级为 5 组 16 项，?view=zhjx 直接渲染独立智慧教学与雷达页', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/?view=zhjx')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(300)

    await expect(page.locator('.app-sidebar__group')).toHaveCount(5)
    await expect(page.locator('.app-sidebar__item')).toHaveCount(16)
    await expect(page.locator('.app-sidebar [data-view-key="zhjx"]')).toHaveCount(1)
    await expect(page.locator('.app-sidebar [data-view-key="onboarding"]')).toHaveCount(1)
    await expect(page.locator('header.app-topbar h1')).toHaveText('智慧教学与雷达')
    await expect(page.getByText(/智慧教学使用明细诊断/)).toBeVisible()
    await expectNoHorizontalOverflow(page, 'zhjx-standalone-view')
    expect(errors).toEqual([])
  })

  test('双主题切换同步根节点 data-theme 且无横向溢出', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    await page.getByRole('button', { name: '切换为深色主题' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.waitForTimeout(200)
    await expectNoHorizontalOverflow(page, 'dark-overview')

    await page.goto('/?view=detail')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('.matrix-tier-pill')).toHaveCount(4)
    await expectNoHorizontalOverflow(page, 'dark-detail')

    await page.getByRole('button', { name: '切换为浅色主题' }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
    expect(errors).toEqual([])
  })

  test('⌘K 全局命令面板可打开、搜索分区并按 Esc 关闭', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    await page.getByRole('button', { name: '打开全局命令面板' }).click()
    const input = page.getByRole('textbox', { name: '全局命令搜索' })
    await expect(input).toBeVisible()
    await input.fill('智慧教学')
    await expect(page.getByRole('option', { name: /智慧教学与雷达/ }).first()).toBeVisible()
    await page.getByRole('option', { name: /智慧教学与雷达/ }).first().click()
    await page.waitForTimeout(400)
    await expect(page.locator('header.app-topbar h1')).toHaveText('智慧教学与雷达')
    await expect(page.getByText(/智慧教学使用明细诊断/)).toBeVisible()

    await page.keyboard.press('Control+k')
    await expect(input).toBeVisible()
    await page.keyboard.press('Escape')
    await expect(input).toBeHidden()
    expect(errors).toEqual([])
  })

  test('运营概览趋势工作台收口为 4 主 Tab + 更多视角下拉，英雄卡等级条支持点击下钻', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    await expect(page.locator('.trend-mode-bar .ant-segmented-item')).toHaveCount(4)
    await expect(page.locator('.trend-mode-bar__more')).toBeVisible()
    await page.locator('.cockpit-tier-legend-btn').first().click()
    await page.waitForTimeout(350)
    await expect(page).toHaveURL(/view=detail/)
    expect(errors).toEqual([])
  })
})
