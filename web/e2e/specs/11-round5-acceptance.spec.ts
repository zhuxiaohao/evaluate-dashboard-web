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

function matrixRow(overrides: Record<string, unknown>) {
  return {
    organName: '测试集团',
    provinceName: '浙江省',
    cityName: '杭州市',
    areaName: '西湖区',
    createByName: '',
    salesperson: '张运营',
    branchGardenQuantity: 1,
    healthScore: 60,
    healthTier: 'C',
    loginCount: 10,
    zhjxCount: 0,
    tysgRecordCount: 0,
    tysgPhotoCount: 0,
    tysgVideoCount: 0,
    jncPageCount: 0,
    jncAiCount: 0,
    gcjlCount: 0,
    ...overrides,
  }
}

async function openSalespersonSelect(page: Page) {
  await page.locator('.filter-inline__actions button').filter({ hasText: '筛选' }).click()
  const drawer = page.locator('.ant-drawer').filter({ has: page.locator('.filter-drawer') })
  await expect(drawer).toBeVisible()
  await page.locator('.filter-field').filter({ hasText: '负责人' }).locator('.ant-select-selector').click()
  return drawer
}

test.describe('Round 5 必测验收清单', () => {
  test('直达 ?view=zhjx / ?view=onboarding：负责人下拉有数据、刷新有加载态、抽屉展示真实健康分', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })

    // zhjx 直达：独立页面也需初始化负责人下拉目录（不依赖总览 rewrite 请求）
    await page.goto('/?view=zhjx')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('header.app-topbar h1')).toHaveText('智慧教学与雷达')
    await openSalespersonSelect(page)
    await expect(page.locator('.ant-select-item-option').filter({ hasText: '张运营' }).first()).toBeVisible()
    await expect(page.locator('.ant-select-item-option').filter({ hasText: '李运营' }).first()).toBeVisible()
    await page.keyboard.press('Escape')

    // onboarding 直达：日期条被能力矩阵隐藏，刷新有 loading 与时间戳，抽屉命中真实矩阵行
    await page.route(/\/onboarding(\?|$)/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 700))
      await route.fallback()
    })
    await page.route(/\/organMatrix(\?|$)/, (route) =>
      okPage(
        route,
        [
          matrixRow({
            organId: 9001,
            gardenId: 8801,
            organName: '未来星新开园',
            gardenName: '未来星新开园',
            healthScore: 73,
            healthTier: 'B',
            tysgRecordCount: 12,
            zhjxCount: 4,
            jncPageCount: 2,
            gcjlCount: 3,
          }),
        ],
        1,
      ),
    )

    await page.goto('/?view=onboarding')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('header.app-topbar h1')).toHaveText('新园冷启动')

    await expect(page.locator('.filter-inline__hint')).toHaveText('当前视图使用页内观察窗口')
    await expect(page.locator('.filter-inline__presets')).toHaveCount(0)
    await expect(page.locator('button[aria-label="选择自定义日期范围"]')).toHaveCount(0)

    const drawer = await openSalespersonSelect(page)
    await expect(page.locator('.ant-select-item-option').filter({ hasText: '张运营' }).first()).toBeVisible()
    await page.keyboard.press('Escape')
    await drawer.locator('.ant-drawer-close').click()
    await expect(page.locator('.filter-drawer')).toBeHidden()

    // 顶栏刷新：自拉取视图通过 onLoadingChange/onLoaded 上报加载态与更新时间
    await expect(page.locator('.topbar-status__text')).toContainText('数据更新于')
    await page.getByRole('button', { name: '刷新', exact: true }).click()
    await expect(page.locator('.topbar-status__text')).toContainText('加载中…')
    await expect(page.locator('.topbar-status__text')).toContainText('数据更新于')

    // 新开园所抽屉命中矩阵真实行（73 分）而不是 0 值兜底
    await page.locator('.table-link-btn').first().click()
    const organDrawer = page.locator('[data-testid="organ-detail-drawer"]')
    await expect(organDrawer).toBeVisible()
    const organDrawerRoot = page
      .locator('.ant-drawer')
      .filter({ has: page.locator('[data-testid="organ-detail-drawer"]') })
    await expect(organDrawerRoot.locator('.ant-drawer-title')).toContainText('[#9001]')
    await expect(organDrawer).toContainText('健康评分')
    await expect(organDrawer).toContainText('73 分')
    expect(errors).toEqual([])
  })

  test('4×4 矩阵精准联动：仅高亮单格、名单按已用∩缺失过滤、KPI 卡 3 可点、分页失败显式告警', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })

    const rows = [
      matrixRow({
        organId: 2001,
        gardenId: 3001,
        organName: '童影缺智慧园',
        gardenName: '童影缺智慧园',
        healthScore: 33,
        healthTier: 'D',
        tysgRecordCount: 5,
      }),
      matrixRow({
        organId: 2002,
        gardenId: 3002,
        organName: '四模块全用园',
        gardenName: '四模块全用园',
        healthScore: 80,
        healthTier: 'A',
        tysgRecordCount: 5,
        gcjlCount: 2,
        jncPageCount: 1,
        zhjxCount: 3,
      }),
      matrixRow({
        organId: 2003,
        gardenId: 3003,
        organName: '无童影缺智慧园',
        gardenName: '无童影缺智慧园',
        healthScore: 40,
        healthTier: 'C',
        gcjlCount: 3,
        jncPageCount: 2,
      }),
    ]
    await page.route(/\/organMatrix(\?|$)/, (route) => okPage(route, rows, rows.length))

    await page.goto('/?view=crossModule')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('.cross-matrix')).toBeVisible()

    const promoPanel = page.locator('.cockpit-panel').filter({ hasText: '精准交叉推广名单' })
    const promoRows = promoPanel.locator('tbody tr.ant-table-row')
    await expect(promoRows).toHaveCount(2)

    const cell = page
      .locator('.cross-matrix tbody tr')
      .filter({ hasText: '童影拾光' })
      .locator('button.cross-matrix__cell')
      .nth(3)
    await expect(cell).toHaveAttribute('title', /已用童影拾光的 2 所园中，有 1 所同时使用智慧教学/)
    await expect(cell).toHaveAttribute('aria-pressed', 'false')
    await cell.click()

    await expect(page.locator('.cross-matrix__cell[aria-pressed="true"]')).toHaveCount(1)
    await expect(cell).toHaveAttribute('aria-pressed', 'true')
    await expect(cell).toHaveClass(/cross-matrix__cell--selected/)
    await expect(page.locator('.cross-combo-tag')).toContainText('已选交叉组合：已用童影拾光 · 缺智慧教学')
    await expect(promoRows).toHaveCount(1)
    await expect(promoRows.first()).toContainText('童影缺智慧园')
    await expect(promoRows.first()).not.toContainText('无童影缺智慧园')

    // 再次点击同一格清空选择，名单恢复
    await cell.click()
    await expect(page.locator('.cross-matrix__cell[aria-pressed="true"]')).toHaveCount(0)
    await expect(page.locator('.cross-combo-tag')).toHaveCount(0)
    await expect(promoRows).toHaveCount(2)

    // KPI 卡 3 快捷联动
    const photoNoZhjxCard = page
      .locator('button.clean-kpi-card--interactive')
      .filter({ hasText: '高潜推广（童影缺智慧教学）' })
    await photoNoZhjxCard.click()
    await expect(photoNoZhjxCard).toHaveClass(/clean-kpi-card--selected/)
    await expect(page.locator('.cross-combo-tag')).toContainText('已选交叉组合：已用童影拾光 · 缺智慧教学')
    await expect(page.locator('.cross-matrix__cell[aria-pressed="true"]')).toHaveCount(1)
    await expect(promoRows).toHaveCount(1)

    // 关闭组合标签可清空
    await page.locator('.cross-combo-tag .ant-tag-close-icon').click()
    await expect(page.locator('.cross-combo-tag')).toHaveCount(0)
    await expect(promoRows).toHaveCount(2)
    expect(errors).toEqual([])

    // 分页部分失败显式告警
    await page.unroute(/\/organMatrix(\?|$)/)
    await page.route(/\/organMatrix(\?|$)/, (route) => {
      const pageNum = new URL(route.request().url()).searchParams.get('pageNum')
      if (pageNum === '2') {
        return route.fulfill({
          status: 500,
          contentType: 'application/json',
          body: JSON.stringify({ code: 500, msg: 'mock page 2 failed' }),
        })
      }
      return okPage(route, rows, 401)
    })
    await page.goto('/?view=crossModule')
    await page.waitForLoadState('networkidle')
    await expect(page.locator('.cockpit-alert')).toContainText(
      '有 1 页矩阵明细拉取失败，当前聚合样本可能不完整，请点击重试',
    )
    // 模拟的 500 会触发浏览器资源错误日志，属预期内的告警场景
    expect(errors.filter((item) => !item.includes('status of 500'))).toEqual([])
  })

  test('新园冷启动筛选栏：请求只带生效字段、点击 KPI 卡筛出 STALLED 且第 2 页筛选后归 1', async ({
    page,
  }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })

    const onboardingUrls: string[] = []
    page.on('request', (req) => {
      if (/\/onboarding(\?|$)/.test(req.url())) onboardingUrls.push(req.url())
    })

    const gardens = Array.from({ length: 15 }, (_, index) => ({
      organId: 9100 + index,
      organName: `新开园${index + 1}`,
      province: '浙江省',
      city: '杭州市',
      salesperson: '张运营',
      openedAt: '2026-12-05',
      openedDays: 10 + index,
      classSetupDone: index >= 3,
      parentBindDone: index >= 3,
      firstContentDone: index >= 3,
      firstZhjxDone: index >= 3,
      stageStatus: index < 3 ? 'STALLED' : 'ACTIVATED',
    }))
    await page.route(/\/onboarding(\?|$)/, (route) =>
      ok(route, {
        totalNewOrgans: 15,
        day7ActivatedRate: 80,
        day30FullModuleRate: 80,
        stalledOrganCount: 3,
        milestones: [],
        retentionCompare: [],
        gardens,
      }),
    )

    await page.goto('/?view=onboarding')
    await page.waitForLoadState('networkidle')
    await expect(page.getByText('新开园所冷启动明细 (15)')).toBeVisible()

    const firstUrl = new URL(onboardingUrls[0])
    expect(firstUrl.searchParams.get('windowDays')).toBe('30')
    expect(firstUrl.searchParams.has('startDate')).toBe(false)
    expect(firstUrl.searchParams.has('endDate')).toBe(false)
    expect(firstUrl.searchParams.has('timeUnit')).toBe(false)

    const tablePanel = page.locator('.cockpit-panel').filter({ hasText: '新开园所冷启动明细' })
    const tableRows = tablePanel.locator('tbody tr.ant-table-row')

    await tablePanel.locator('.ant-pagination-item-2').click()
    await expect(tablePanel.locator('.ant-pagination-item-active')).toHaveText('2')

    const stalledCard = page
      .locator('button.clean-kpi-card--interactive')
      .filter({ hasText: '冷启动停滞预警' })
    await stalledCard.click()
    await expect(stalledCard).toHaveAttribute('aria-pressed', 'true')
    await expect(tablePanel.locator('.ant-pagination-item-active')).toHaveText('1')
    await expect(tablePanel.getByText('新开园所冷启动明细 (3)')).toBeVisible()
    await expect(tableRows).toHaveCount(3)

    // 切换页内观察窗口仅改变 windowDays，不带无关全局日期字段
    const before = onboardingUrls.length
    await page.locator('.view-intro-bar').getByText('近 14 天').click()
    await expect.poll(() => onboardingUrls.length).toBeGreaterThan(before)
    const nextUrl = new URL(onboardingUrls[onboardingUrls.length - 1])
    expect(nextUrl.searchParams.get('windowDays')).toBe('14')
    expect(nextUrl.searchParams.has('startDate')).toBe(false)
    expect(nextUrl.searchParams.has('endDate')).toBe(false)
    expect(nextUrl.searchParams.has('timeUnit')).toBe(false)
    expect(errors).toEqual([])
  })

  test('零假 0 闪烁与 ⌘K 去重：弱网首帧显示骨架占位，搜索「智慧教学」仅返回 1 条', async ({ page }) => {
    const errors = attachErrorCollector(page)
    await page.setViewportSize({ width: 1440, height: 900 })
    await setupMockApi(page, { authenticated: true })
    await page.route(/\/onboarding(\?|$)/, async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 800))
      await route.fallback()
    })

    await page.goto('/?view=onboarding')
    const skeletons = page.locator('.clean-kpi-card__value .ant-skeleton')
    await expect(skeletons.first()).toBeVisible({ timeout: 3000 })
    await expect(skeletons).toHaveCount(4)
    const kpiTextWhileLoading = await page.locator('.kpi-grid').innerText()
    expect(kpiTextWhileLoading).not.toContain('0 所')
    expect(kpiTextWhileLoading).not.toContain('0.0%')
    await page.waitForLoadState('networkidle')
    await expect(skeletons).toHaveCount(0)
    await expect(page.locator('.kpi-grid')).toContainText('3 所')

    await page.getByRole('button', { name: '打开全局命令面板' }).click()
    const input = page.getByRole('textbox', { name: '全局命令搜索' })
    await expect(input).toBeVisible()
    await input.fill('智慧教学')
    const matchedOptions = page.getByRole('option').filter({ hasText: '智慧教学' })
    await expect(matchedOptions.first()).toBeVisible()
    await expect(matchedOptions).toHaveCount(1)
    await expect(matchedOptions.first()).toContainText('智慧教学与雷达')
    await page.keyboard.press('Escape')
    expect(errors).toEqual([])
  })
})
