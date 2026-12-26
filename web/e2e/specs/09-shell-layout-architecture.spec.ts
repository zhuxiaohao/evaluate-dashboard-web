import { expect, test } from '@playwright/test'
import { attachErrorCollector, expectNoHorizontalOverflow } from '../fixtures/assertions'
import { setupMockApi } from '../fixtures/mockApi'

const CHECK_VIEWS = ['overview', 'content', 'region', 'detail'] as const

const OVERFLOW_VIEWPORTS = [
  { width: 1920, height: 1080, id: '1920x1080' },
  { width: 1440, height: 900, id: '1440x900' },
  { width: 1280, height: 800, id: '1280x800' },
  { width: 1024, height: 768, id: '1024x768' },
  { width: 768, height: 1024, id: '768x1024' },
  { width: 390, height: 844, id: '390x844' },
] as const

test.describe('全站页面布局体系架构回归', () => {
  test('单一 h1 且顶部双头合并为轻工具条', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })

    for (const view of CHECK_VIEWS) {
      await page.goto(view === 'overview' ? '/' : `/?view=${view}`)
      await page.waitForLoadState('networkidle')
      await expect(page.locator('h1')).toHaveCount(1)
      await expect(page.locator('header.app-topbar h1')).toHaveCount(1)
      await expect(page.locator('.page-head__title')).toHaveCount(0)

      const topbarBox = await page.locator('header.app-topbar').boundingBox()
      const toolbarBox = await page.locator('.workspace-toolbar').boundingBox()
      expect(topbarBox && toolbarBox).toBeTruthy()
      expect(topbarBox?.height ?? 0).toBeLessThanOrEqual(64)
      expect(toolbarBox?.height ?? 0).toBeLessThanOrEqual(56)
      expect((topbarBox?.height ?? 0) + (toolbarBox?.height ?? 0)).toBeLessThanOrEqual(124)
    }
    expect(errors).toEqual([])
  })

  test('桌面端顶栏右侧操作区收口且更多菜单完整', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    const visibleBtns = page.locator('.app-topbar__right button:visible')
    const btnCount = await visibleBtns.count()
    expect(btnCount).toBeLessThanOrEqual(3)

    await page.getByRole('button', { name: '更多操作' }).click()
    const menu = page.locator('.ant-dropdown-menu:visible')
    await expect(menu).toBeVisible()
    await expect(menu).toContainText('指标口径说明')
    await expect(menu).toContainText('保存当前页面为图片')
    expect(errors).toEqual([])
  })

  test('超宽屏主区限宽居中且运营大屏保持全宽', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1920, height: 1080 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    const workspaceBox = await page.locator('.app-workspace').boundingBox()
    const mainBox = await page.locator('.app-main').boundingBox()
    expect(workspaceBox && mainBox).toBeTruthy()
    expect(mainBox?.width ?? 0).toBeLessThanOrEqual(1560.5)
    const leftGap = (mainBox?.x ?? 0) - (workspaceBox?.x ?? 0)
    const rightGap =
      (workspaceBox?.x ?? 0) + (workspaceBox?.width ?? 0) - ((mainBox?.x ?? 0) + (mainBox?.width ?? 0))
    expect(Math.abs(leftGap - rightGap)).toBeLessThanOrEqual(2)

    await page.goto('/?view=screen')
    await page.waitForLoadState('networkidle')
    await page.waitForTimeout(300)
    const screenBox = await page.locator('.app-main--screen').boundingBox()
    expect(screenBox?.width ?? 0).toBeGreaterThanOrEqual(1900)
    expect(errors).toEqual([])
  })

  test('1280x800 折叠侧边栏无溢出且布局档位稳定', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1280, height: 800 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    const colsBefore = await page
      .locator('.cockpit-hero-grid')
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)
    await page.getByRole('button', { name: '收起菜单' }).click()
    await page.waitForTimeout(300)

    await expectNoHorizontalOverflow(page, '1280x800-collapsed-overview')
    const colsAfter = await page
      .locator('.cockpit-hero-grid')
      .evaluate((el) => getComputedStyle(el).gridTemplateColumns.trim().split(/\s+/).length)
    expect(colsAfter).toBe(colsBefore)

    const chartHeights = await page
      .locator('.cockpit-panel .chart-box--standard, .cockpit-panel .trend-workbench-chart')
      .evaluateAll((els) => els.map((el) => el.getBoundingClientRect().height))
    if (chartHeights.length >= 2) {
      expect(Math.max(...chartHeights) - Math.min(...chartHeights)).toBeLessThanOrEqual(2)
    }
    expect(errors).toEqual([])
  })

  for (const vp of [
    { width: 1440, height: 900, id: '1440x900' },
    { width: 1920, height: 1080, id: '1920x1080' },
  ]) {
    test(`区域地图与柱图同排等高 (${vp.id})`, async ({ page }) => {
      const errors = attachErrorCollector(page)
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setupMockApi(page, { authenticated: true })
      await page.goto('/?view=region')
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(250)

      const mapBox = await page.locator('.region-map-chart').boundingBox()
      const barBox = await page.locator('.region-bar-chart').boundingBox()
      expect(mapBox && barBox).toBeTruthy()
      expect(Math.abs((mapBox?.height ?? 0) - (barBox?.height ?? 0))).toBeLessThanOrEqual(1)
      expect(errors).toEqual([])
    })
  }

  test('筛选栏空态隐藏清空按钮，输入后出现且点击后恢复隐藏', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    const resetBtn = page.locator('.workspace-toolbar').getByRole('button', { name: '清空筛选' })
    await expect(resetBtn).toHaveCount(0)

    const searchInput = page.locator('#filter-garden-name')
    await searchInput.fill('示范')
    await expect(resetBtn).toBeVisible()

    await resetBtn.click()
    await expect(resetBtn).toHaveCount(0)
    expect(errors).toEqual([])
  })

  for (const vp of OVERFLOW_VIEWPORTS) {
    test(`六组视口零横向溢出 (${vp.id})`, async ({ page }) => {
      const errors = attachErrorCollector(page)
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setupMockApi(page, { authenticated: true })

      for (const view of CHECK_VIEWS) {
        await page.goto(view === 'overview' ? '/' : `/?view=${view}`)
        await page.waitForLoadState('networkidle')
        await page.waitForTimeout(250)
        await expectNoHorizontalOverflow(page, `${vp.id}-${view}`)
      }
      expect(errors).toEqual([])
    })
  }

  test('左上角品牌区接缝对齐、粘性副栏零缝隙与 12 列栅格比例', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.goto('/')
    await page.waitForLoadState('networkidle')

    const brandBox = await page.locator('.app-sidebar__brand').boundingBox()
    const topbarBox = await page.locator('header.app-topbar').boundingBox()
    expect(brandBox && topbarBox).toBeTruthy()
    expect(
      Math.abs((brandBox?.y ?? 0) + (brandBox?.height ?? 0) - ((topbarBox?.y ?? 0) + (topbarBox?.height ?? 0))),
    ).toBeLessThanOrEqual(1)

    const heroGridBox = await page.locator('.cockpit-hero-grid').boundingBox()
    const heroAnchorBox = await page.locator('.cockpit-hero-anchor').boundingBox()
    const heroKpisBox = await page.locator('.cockpit-hero-kpis').boundingBox()
    expect(heroGridBox && heroAnchorBox && heroKpisBox).toBeTruthy()
    const anchorRatio = (heroAnchorBox?.width ?? 0) / Math.max(heroGridBox?.width ?? 1, 1)
    expect(anchorRatio).toBeGreaterThanOrEqual(0.31)
    expect(anchorRatio).toBeLessThanOrEqual(0.35)
    expect(
      Math.abs(
        (heroAnchorBox?.y ?? 0) +
          (heroAnchorBox?.height ?? 0) -
          ((heroKpisBox?.y ?? 0) + (heroKpisBox?.height ?? 0)),
      ),
    ).toBeLessThanOrEqual(2)

    const mainGrid = page.locator('.overview-main-grid')
    const mainGridBox = await mainGrid.boundingBox()
    const mainLeftBox = await mainGrid.locator(':scope > *').nth(0).boundingBox()
    const mainRightBox = await mainGrid.locator(':scope > *').nth(1).boundingBox()
    expect(mainGridBox && mainLeftBox && mainRightBox).toBeTruthy()
    const funnelRatio = (mainRightBox?.width ?? 0) / Math.max(mainGridBox?.width ?? 1, 1)
    expect(funnelRatio).toBeGreaterThanOrEqual(0.31)
    expect(funnelRatio).toBeLessThanOrEqual(0.35)
    expect(
      Math.abs(
        (mainLeftBox?.y ?? 0) +
          (mainLeftBox?.height ?? 0) -
          ((mainRightBox?.y ?? 0) + (mainRightBox?.height ?? 0)),
      ),
    ).toBeLessThanOrEqual(2)

    const pills = await page
      .locator('.cockpit-telemetry-strip .cockpit-telemetry-pill')
      .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
    expect(pills).toHaveLength(4)
    expect(Math.max(...pills) - Math.min(...pills)).toBeLessThanOrEqual(2)

    const trendHead = page.locator('.overview-main-grid .cockpit-panel__header').first()
    const trendHeadBox = await trendHead.boundingBox()
    expect(trendHeadBox?.height ?? 0).toBeLessThanOrEqual(76)

    await page.evaluate(() => window.scrollTo(0, 500))
    await page.waitForTimeout(150)
    const scrolledTopbar = await page.locator('header.app-topbar').boundingBox()
    const scrolledSubbar = await page.locator('.workspace-subbar').boundingBox()
    expect(scrolledTopbar && scrolledSubbar).toBeTruthy()
    expect(
      Math.abs((scrolledSubbar?.y ?? 0) - ((scrolledTopbar?.y ?? 0) + (scrolledTopbar?.height ?? 0))),
    ).toBeLessThanOrEqual(1)
    expect(errors).toEqual([])
  })

  test('RegionView 画布摘要条与 OpsView 四视口零溢出', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await setupMockApi(page, { authenticated: true })
    for (const vp of [
      { width: 1440, height: 900, id: '1440x900' },
      { width: 1280, height: 800, id: '1280x800' },
      { width: 768, height: 1024, id: '768x1024' },
      { width: 390, height: 844, id: '390x844' },
    ]) {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.goto('/?view=region')
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(200)
      await expect(page.locator('.view-summary-strip')).toHaveCount(1)
      await expectNoHorizontalOverflow(page, `region-${vp.id}`)

      await page.goto('/?view=ops')
      await page.waitForLoadState('networkidle')
      await page.waitForTimeout(200)
      await expectNoHorizontalOverflow(page, `ops-${vp.id}`)
    }
    expect(errors).toEqual([])
  })
})
