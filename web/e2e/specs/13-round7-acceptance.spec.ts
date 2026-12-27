import fs from 'node:fs'
import { expect, test, type Page, type Route } from '@playwright/test'
import { attachErrorCollector } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

function ok(route: Route, data: unknown) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 200, msg: 'ok', data }),
  })
}

function okPage(route: Route, rows: unknown[], total = rows.length) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 200, msg: 'ok', rows, total }),
  })
}

function fail(route: Route, msg: string, status = 500) {
  return route.fulfill({
    status,
    contentType: 'application/json',
    body: JSON.stringify({ code: status, msg }),
  })
}

const GARDEN_SUMMARY = [
  {
    gardenId: 2001,
    gardenName: '第一分园',
    salesperson: '张三',
    teacherLoginCount: 12,
    parentLoginCount: 30,
    teacherLoginDays: 48,
    parentLoginDays: 90,
    firstLoginDate: '2026-11-15',
    lastLoginDate: '2026-12-12',
  },
  {
    gardenId: 2002,
    gardenName: '第二分园',
    salesperson: '李四',
    teacherLoginCount: 6,
    parentLoginCount: 12,
    teacherLoginDays: 20,
    parentLoginDays: 30,
    firstLoginDate: '2026-12-01',
    lastLoginDate: '2026-12-10',
  },
]

const GARDEN_USERS = [
  {
    userId: 11,
    userName: '李*',
    userPhone: '138****1234',
    roleType: 'TEACHER',
    activeDays: 9,
    firstActiveTime: '2026-11-15 08:10:00',
    lastActiveTime: '2026-12-12 17:30:00',
  },
  {
    userId: 12,
    userName: '王*',
    userPhone: '139****5678',
    roleType: 'PARENT',
    activeDays: 3,
    firstActiveTime: '2026-12-01 09:00:00',
    lastActiveTime: '2026-12-10 20:00:00',
  },
]

const ACTIVE_USERS = [
  {
    userId: 21,
    userName: '张*',
    userPhone: '138****1111',
    roleType: 'TEACHER',
    gardenName: '第一分园',
    activeDays: 7,
    activeCount: 42,
    durationMinutes: 96,
    loginCount: 9,
    loginDays: 6,
  },
  {
    userId: 22,
    userName: '赵*',
    userPhone: '139****2222',
    roleType: 'PARENT',
    gardenName: '第一分园',
    activeDays: 2,
    activeCount: 5,
    durationMinutes: 12,
    loginCount: 2,
    loginDays: 2,
  },
]

async function expectToast(page: Page, text: string) {
  await expect(page.locator('.ant-message-notice').filter({ hasText: text }).last()).toBeVisible()
}

test.describe('Round 7 必测验收清单', () => {
  test('必测1 园所登录页顶栏刷新重新拉取汇总并展示加载态与更新时间', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })

    let summaryCalls = 0
    await page.route(/\/activity\/stat\/gardenLoginSummary(\?|$)/, async (route) => {
      summaryCalls += 1
      await new Promise((resolve) => setTimeout(resolve, 700))
      await ok(route, GARDEN_SUMMARY)
    })

    await page.goto('/?view=gardenLogin')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('第一分园').first()).toBeVisible()
    const firstStatus = await page.locator('.topbar-status__text').textContent()
    expect(firstStatus).toContain('数据更新于')
    const beforeCalls = summaryCalls

    await page.waitForTimeout(1100)
    await page.getByRole('button', { name: '刷新', exact: true }).click()
    await expect(page.locator('.topbar-status__text')).toContainText('加载中…')
    await expect.poll(() => summaryCalls).toBeGreaterThan(beforeCalls)
    await expect(page.locator('.topbar-status__text')).toContainText('数据更新于')
    const secondStatus = await page.locator('.topbar-status__text').textContent()
    expect(secondStatus).not.toBe(firstStatus)
    expect(errors).toEqual([])
  })

  test('必测2 游客只读态三处导出均弹只读提示且不发后端导出请求', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    const exportRequests: string[] = []
    page.on('request', (request) => {
      if (/\/export/i.test(request.url())) exportRequests.push(request.url())
    })
    await page.route(/\/salespersonSummary(\?|$)/, (route) =>
      fail(route, '当前为游客体验模式（只读），暂不支持写操作', 403),
    )

    await page.goto('/')
    await page.waitForLoadState('networkidle')
    const guestAlert = page.locator('.ant-alert').filter({ hasText: '绑定正式账号后可导出' })
    await expect(guestAlert.first()).toBeVisible()

    const exportPack = page.locator('button[aria-label="导出汇报包 (.xlsx)"]')
    await expect(exportPack).toBeVisible()
    await exportPack.click()
    await expectToast(page, '游客体验模式暂不支持导出，请登录正式账号')

    await page.locator('.app-sidebar [data-view-key="detail"]').click()
    await expect(page).toHaveURL(/view=detail/)
    await expect(page.getByText('未来星第一幼儿园').first()).toBeVisible()
    await page.locator('button.matrix-toolbar__export-btn').click()
    await page
      .locator('.ant-dropdown:visible .ant-dropdown-menu-item')
      .filter({ hasText: '导出矩阵 Excel' })
      .click()
    await expectToast(page, '游客体验模式暂不支持导出，请登录正式账号')

    await page.locator('.app-sidebar [data-view-key="compare"]').click()
    await expect(page).toHaveURL(/view=compare/)
    await page.getByRole('button', { name: /导出对比 Excel/ }).click()
    await expectToast(page, '游客体验模式暂不支持导出，请登录正式账号')

    expect(exportRequests).toEqual([])
    expect(errors.filter((item) => !item.includes('status of 403'))).toEqual([])
  })

  test('必测3 明细矩阵导出当前页 CSV 表头含四大业务模块与 AI 字段', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })

    await page.goto('/?view=detail')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('未来星第一幼儿园').first()).toBeVisible()
    await page.locator('button.matrix-toolbar__export-btn').click()
    const downloadPromise = page.waitForEvent('download')
    await page
      .locator('.ant-dropdown:visible .ant-dropdown-menu-item')
      .filter({ hasText: '导出当前页 CSV' })
      .click()
    const download = await downloadPromise
    const filePath = await download.path()
    expect(filePath).toBeTruthy()
    const content = fs.readFileSync(filePath as string, 'utf8').replace(/^\uFEFF/, '')
    const header = content.split(/\r?\n/)[0]
    for (const title of [
      '童影拾光动态',
      '童影拾光照片',
      '童影拾光视频',
      '观察记录',
      '成长档案页数',
      '智慧教学互动',
      '智能辅教 AI',
    ]) {
      expect(header).toContain(title)
    }
    expect(errors).toEqual([])
  })

  test('必测4 暗色模式园所登录抽屉与活跃用户抽屉角色配色统一为 info/teal 语义变量', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.addInitScript(() => {
      window.localStorage.setItem('eval-dash-theme', 'dark')
    })
    await setupMockApi(page, { authenticated: true })
    await page.route(/\/activity\/stat\/gardenLoginSummary(\?|$)/, (route) => ok(route, GARDEN_SUMMARY))
    await page.route(/\/activity\/stat\/gardenLoginUsersPage(\?|$)/, (route) =>
      okPage(route, GARDEN_USERS, GARDEN_USERS.length),
    )
    await page.route(/\/activity\/stat\/activeUsers(\?|$)/, (route) =>
      okPage(route, ACTIVE_USERS, ACTIVE_USERS.length),
    )

    await page.goto('/?view=gardenLogin')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.getByRole('button', { name: '查看活跃名单' }).first().click()
    const gardenDrawer = page.locator('.ant-drawer').filter({ hasText: '登录名单' })
    await expect(gardenDrawer).toBeVisible()
    const gardenTeacher = gardenDrawer
      .locator('.ant-table-tbody span')
      .filter({ hasText: /^教师$/ })
      .first()
    const gardenParent = gardenDrawer
      .locator('.ant-table-tbody span')
      .filter({ hasText: /^家长$/ })
      .first()
    await expect(gardenTeacher).toBeVisible()
    await expect(gardenParent).toBeVisible()
    await expect(gardenTeacher).toHaveAttribute('style', /var\(--info\)/)
    await expect(gardenParent).toHaveAttribute('style', /var\(--teal\)/)

    await page.goto('/?view=overview')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
    await page.locator('.clean-kpi-card').filter({ hasText: '平台日均活跃' }).click()
    const activeDrawer = page.locator('.ant-drawer').filter({ hasText: '日活用户明细' })
    await expect(activeDrawer).toBeVisible()
    const activeTeacher = activeDrawer
      .locator('.ant-table-tbody span')
      .filter({ hasText: /^教师$/ })
      .first()
    const activeParent = activeDrawer
      .locator('.ant-table-tbody span')
      .filter({ hasText: /^家长$/ })
      .first()
    await expect(activeTeacher).toBeVisible()
    await expect(activeParent).toBeVisible()
    await expect(activeTeacher).toHaveAttribute('style', /var\(--info\)/)
    await expect(activeParent).toHaveAttribute('style', /var\(--teal\)/)
    expect(errors).toEqual([])
  })

  test('必测5 园所登录用户抽屉与分园异动榜出错时展示告警与重试而非空态', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.route(/\/activity\/stat\/gardenLoginSummary(\?|$)/, (route) => ok(route, GARDEN_SUMMARY))
    await page.route(/\/activity\/stat\/gardenLoginUsersPage(\?|$)/, (route) =>
      fail(route, '模拟用户明细服务异常'),
    )
    await page.route(/\/organComparePage(\?|$)/, (route) => fail(route, '模拟分园对比服务异常'))

    await page.goto('/?view=gardenLogin')
    await page.waitForLoadState('networkidle')
    await page.getByRole('button', { name: '查看活跃名单' }).first().click()
    const gardenDrawer = page.locator('.ant-drawer').filter({ hasText: '登录名单' })
    await expect(gardenDrawer).toBeVisible()
    await expect(gardenDrawer.getByText('登录用户明细加载失败：模拟用户明细服务异常')).toBeVisible()
    await expect(gardenDrawer.getByRole('button', { name: /重\s*试/ })).toBeVisible()
    await expect(gardenDrawer.getByText('该范围内暂无登录用户')).toHaveCount(0)

    await page.goto('/?view=compare')
    await page.waitForLoadState('networkidle')
    const comparePanel = page.locator('.cockpit-panel').filter({ hasText: '维度异动归因分析' })
    await expect(comparePanel.getByText('园所异动榜加载失败：模拟分园对比服务异常')).toBeVisible()
    await expect(comparePanel.getByRole('button', { name: /重\s*试/ })).toBeVisible()
    expect(errors.filter((item) => !item.includes('status of 500'))).toEqual([])
  })
})
