import { expect, test } from '@playwright/test'
import { attachErrorCollector, expectVisibleChartsRendered } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

test.describe('Round 6 必测验收清单', () => {
  test('必测1 幽灵筛选框消失：overview/content/zhjx/region 无健康等级，detail 可选并生效', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })

    const openFilterDrawer = async () => {
      await page.locator('.filter-inline__actions button').filter({ hasText: '筛选' }).click()
      const drawer = page.locator('.ant-drawer').filter({ has: page.locator('.filter-drawer') })
      await expect(drawer).toBeVisible()
      return drawer
    }

    for (const view of ['overview', 'content', 'zhjx', 'region'] as const) {
      await page.goto(view === 'overview' ? '/' : `/?view=${view}`)
      await page.waitForLoadState('networkidle')
      const drawer = await openFilterDrawer()
      await expect(drawer.locator('.filter-field').filter({ hasText: '负责人' })).toBeVisible()
      await expect(drawer.locator('.filter-field').filter({ hasText: '健康等级' })).toHaveCount(0)
      await drawer.locator('.ant-drawer-close').click()
      await expect(drawer.locator('.filter-drawer')).toBeHidden()
    }

    await page.goto('/?view=detail')
    await page.waitForLoadState('networkidle')
    const detailDrawer = await openFilterDrawer()
    const healthField = detailDrawer.locator('.filter-field').filter({ hasText: '健康等级' })
    await expect(healthField).toHaveCount(1)
    await healthField.locator('.ant-select-selector').click()
    await page
      .locator('.ant-select-dropdown:visible .ant-select-item-option')
      .filter({ hasText: /D/ })
      .last()
      .click()
    await expect.poll(() => new URL(page.url()).searchParams.get('tier')).toBe('D')
    await expect(healthField.locator('.ant-select-selection-item')).toContainText('D')
    expect(errors).toEqual([])
  })

  test('必测2 暗色主题下区域地图与智慧教学页面正常渲染（热力图色阶单调由 echarts.dark.test.ts 断言）', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.addInitScript(() => {
      window.localStorage.setItem('eval-dash-theme', 'dark')
    })

    await page.goto('/?view=region')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expect(page.locator('canvas').first()).toBeVisible()
    await expectVisibleChartsRendered(page)

    await page.goto('/?view=zhjx')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await expectVisibleChartsRendered(page)
    expect(errors).toEqual([])
  })

  test('必测3 直达 ?view=zhjx 向下滚动后切换视图自动回顶', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1280, height: 720 })
    await setupMockApi(page, { authenticated: true })

    await page.goto('/?view=zhjx')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('header.app-topbar h1')).toHaveText('智慧教学与雷达')

    const scrollable = await page.evaluate(
      () => document.documentElement.scrollHeight > window.innerHeight + 200,
    )
    expect(scrollable).toBe(true)
    await page.evaluate(() => window.scrollTo(0, 600))
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0)

    await page.locator('.app-sidebar [data-view-key="risk"]').click()
    await expect(page).toHaveURL(/view=risk/)
    await expect.poll(() => page.evaluate(() => window.scrollY), { timeout: 8000 }).toBe(0)
    expect(errors).toEqual([])
  })

  test('必测4 已保存视图中文化：摘要显示 视图:四模块交叉渗透 而非英文 key', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })

    await page.goto('/?view=crossModule')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('header.app-topbar h1')).toHaveText('四模块交叉渗透')

    const presetButton = page.getByRole('button', { name: '常用筛选预设' })
    await presetButton.click()
    await page
      .locator('.ant-dropdown:visible .ant-dropdown-menu-item')
      .filter({ hasText: '保存当前筛选为视图' })
      .click()
    const modal = page.locator('.ant-modal').filter({ hasText: '保存筛选视图' })
    await expect(modal).toBeVisible()
    await modal.getByLabel('视图名称').fill('交叉渗透视图')
    await modal.getByRole('button', { name: /保\s*存/ }).click()
    await expect(modal).toBeHidden()

    await presetButton.click()
    const dropdown = page.locator('.ant-dropdown:visible')
    await expect(dropdown).toContainText('交叉渗透视图')
    await expect(dropdown).toContainText('视图:四模块交叉渗透')
    await expect(dropdown).not.toContainText('crossModule')
    await page.keyboard.press('Escape')
    expect(errors).toEqual([])
  })

  test('必测5 游客只读态禁用重新同步并提示只读，埋点接口失败弹出告警与重试', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })

    let sdkCalls = 0
    await page.route(/\/activity\/stat\/sdkHealth(\?|$)/, async (route) => {
      sdkCalls += 1
      if (sdkCalls === 1) {
        return route.fulfill({
          status: 403,
          contentType: 'application/json',
          body: JSON.stringify({ code: 403, msg: '当前为游客只读体验模式，仅可查看数据' }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          code: 200,
          msg: 'ok',
          data: [
            {
              appCode: 10001,
              activeUsers: 10,
              pageViewCount: 20,
              pageViewUsers: 5,
              durationMinutes: 3,
              lastActiveTime: '2026-12-27 10:00:00',
            },
          ],
        }),
      })
    })

    await page.goto('/?view=ops')
    await page.waitForLoadState('networkidle')

    const sdkErrorAlert = page
      .locator('.ant-alert')
      .filter({ hasText: '埋点健康数据加载失败：当前为游客只读体验模式，仅可查看数据' })
    await expect(sdkErrorAlert).toBeVisible()
    await expect(sdkErrorAlert.getByRole('button', { name: /重\s*试/ })).toBeVisible()

    const readonlyAlert = page
      .locator('.ant-alert')
      .filter({ hasText: '当前为游客只读体验模式，登录正式管理员账号后可触发补算' })
    await expect(readonlyAlert).toBeVisible()

    const syncButton = page.getByRole('button', { name: '重新同步' })
    await expect(syncButton).toBeDisabled()

    await sdkErrorAlert.getByRole('button', { name: /重\s*试/ }).click()
    await expect(sdkErrorAlert).toBeHidden()
    await expect.poll(() => sdkCalls).toBe(2)
    await expect(page.locator('tbody tr.ant-table-row').filter({ hasText: '10001' })).toBeVisible()
    await expect(syncButton).toBeDisabled()
    // 模拟的 403 会触发浏览器资源错误日志，属预期内的告警场景
    expect(errors.filter((item) => !item.includes('status of 403'))).toEqual([])
  })
})
