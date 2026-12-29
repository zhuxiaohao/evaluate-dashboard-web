import { expect, test, type Page, type Route } from '@playwright/test'
import { attachErrorCollector, expectNoHorizontalOverflow } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

const MOCK_ADMIN_USER = {
  id: 1,
  username: 'admin',
  displayName: '超级管理员',
  role: 'SUPER_ADMIN',
  status: 1,
  menuPermissions: [
    'overview',
    'compare',
    'content',
    'zhjx',
    'crossModule',
    'featureHot',
    'activity',
    'gardenLogin',
    'onboarding',
    'region',
    'risk',
    'ownerBoard',
    'detail',
    'screen',
    'principal',
    'ops',
    'userManage',
  ],
}

const MOCK_USER_LIST = {
  rows: [
    {
      ...MOCK_ADMIN_USER,
      lastLoginAt: '2026-12-29 09:00:00',
      createdAt: '2026-12-01 10:00:00',
    },
    {
      id: 2,
      username: 'ops_user',
      displayName: '运营专员',
      role: 'OPERATOR',
      status: 1,
      menuPermissions: ['overview', 'content'],
      lastLoginAt: '2026-12-28 18:00:00',
      createdAt: '2026-12-05 11:00:00',
    },
  ],
  total: 2,
  summary: {
    totalCount: 12,
    enabledCount: 10,
    disabledCount: 2,
    adminCount: 3,
  },
}

const MOCK_CATALOG = {
  groups: [
    {
      key: 'global',
      title: '全局概览',
      items: [
        { key: 'overview', label: '运营总览', description: '核心指标总览' },
        { key: 'userManage', label: '账号与权限管理', description: '独立账号管理' },
      ],
    },
  ],
  allMenuKeys: MOCK_ADMIN_USER.menuPermissions,
  roleDefaults: {
    SUPER_ADMIN: MOCK_ADMIN_USER.menuPermissions,
    ADMIN: MOCK_ADMIN_USER.menuPermissions,
    OPERATOR: ['overview', 'content'],
    VIEWER: ['overview'],
    PRINCIPAL: ['principal'],
  },
}

function fulfillOk(route: Route, data: unknown) {
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ code: 200, msg: 'ok', data }),
  })
}

async function setupMotionMocks(page: Page, userDelayMs = 0) {
  await setupMockApi(page, { authenticated: true })
  await page.route(/\/api\/auth\/me$/, (route) => fulfillOk(route, MOCK_ADMIN_USER))
  await page.route(/\/api\/(?:system\/)?users\/menuCatalog$/, (route) => fulfillOk(route, MOCK_CATALOG))
  await page.route(/\/api\/(?:system\/)?users(\?.*)?$/, async (route) => {
    if (userDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, userDelayMs))
    }
    return fulfillOk(route, MOCK_USER_LIST)
  })
}

async function navigateToView(page: Page, view: string, isMobile: boolean) {
  if (isMobile) {
    await page.getByRole('button', { name: '打开导航菜单' }).click()
    await page.locator(`.app-sidebar-drawer [data-view-key="${view}"]`).click()
  } else {
    await page.locator(`.app-sidebar [data-view-key="${view}"]`).click()
  }
  await expect(page).toHaveURL(new RegExp(`view=${view}`), { timeout: 5000 })
}

const CORE_VIEWS = ['overview', 'featureHot', 'onboarding', 'ownerBoard', 'crossModule', 'userManage']

test.describe('Round 14 全站加载动画与数据填充动效验收', () => {
  for (const viewport of [
    { name: '1440x900', width: 1440, height: 900, isMobile: false },
    { name: '390x844', width: 390, height: 844, isMobile: true },
  ]) {
    test(`核心视图具备 viewEnter、stagger-in 且无横向溢出 (${viewport.name})`, async ({ page }) => {
      const errors = attachErrorCollector(page)
      await page.setViewportSize({ width: viewport.width, height: viewport.height })
      await setupMotionMocks(page, 0)
      await page.goto('/')
      await page.waitForLoadState('networkidle')

      for (const view of CORE_VIEWS) {
        if (view !== 'overview') {
          await navigateToView(page, view, viewport.isMobile)
        }
        const stage = page.locator('.app-main > .view-stage').first()
        await expect(stage).toBeVisible()
        const animName = await stage.evaluate((el) => window.getComputedStyle(el).animationName)
        expect(animName, `${view} (${viewport.name}) 应挂载 viewEnter`).toContain('viewEnter')

        await page.waitForLoadState('networkidle')
        await expect(page.locator('.stagger-in').nth(2)).toBeAttached({ timeout: 5000 })
        const staggerMeta = await page.locator('.stagger-in').evaluateAll((nodes) =>
          nodes.map((node) => (node as HTMLElement).style.getPropertyValue('--stagger-i').trim()),
        )
        expect(
          staggerMeta.length,
          `${view} (${viewport.name}) 至少应有 3 张 stagger-in 卡片`,
        ).toBeGreaterThanOrEqual(3)
        expect(staggerMeta.slice(0, 3).every((v) => v !== ''), `${view} 应设置 --stagger-i`).toBe(true)

        await expectNoHorizontalOverflow(page, `motion-${view}-${viewport.name}`)
      }
      expect(errors).toEqual([])
    })
  }

  test('账号管理页首屏慢请求期间展示 ant-skeleton，返回后平滑渲染真实数值', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMotionMocks(page, 800)

    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await navigateToView(page, 'userManage', false)

    const skeleton = page.locator('.kpi-grid .ant-skeleton').first()
    await expect(skeleton).toBeVisible({ timeout: 3000 })

    await expect(page.locator('.kpi-grid')).toContainText('12', { timeout: 5000 })
    await expect(page.locator('.kpi-grid .ant-skeleton')).toHaveCount(0)
    expect(errors).toEqual([])
  })

  test('切换时间范围触发顶部扫光加载态，且不清空已有内容', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMotionMocks(page, 0)

    let shouldDelay = false
    await page.route(/\/api\/(?:system\/)?organ\/statistics\/trend/, async (route) => {
      if (shouldDelay) {
        await new Promise((resolve) => setTimeout(resolve, 600))
      }
      await route.fallback()
    })

    await page.goto('/')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('.clean-kpi-card').first()).toBeVisible()

    shouldDelay = true
    await page.getByText('近7天', { exact: true }).click()

    await expect(page.locator('.app-main[aria-busy="true"]')).toBeVisible({ timeout: 2000 })
    await expect(page.locator('.clean-kpi-card').first()).toBeVisible()
    await expect(page.locator('.app-main[aria-busy="false"]')).toBeVisible({ timeout: 5000 })
    expect(errors).toEqual([])
  })
})
