import { expect, test } from '@playwright/test'
import { setupMockApi } from '../fixtures/mockApi'

const DESKTOP_VIEWPORTS = [
  { width: 1280, height: 720, id: '1280x720' },
  { width: 1920, height: 1080, id: '1920x1080' },
] as const

test.describe('内容生产与使用三卡排版', () => {
  for (const vp of DESKTOP_VIEWPORTS) {
    test(`三卡：零柱图滚动条且桌面三列垂直基准线对齐 (${vp.id})`, async ({ page }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await setupMockApi(page, { authenticated: true })
      await page.goto('/?view=content')
      await page.waitForLoadState('networkidle')

      const bars = page.locator('.insight-panel .insight-bars')
      await expect(bars).toHaveCount(3)

      const metrics = await bars.evaluateAll((els) =>
        els.map((el) => ({
          top: Math.round(el.getBoundingClientRect().top),
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        })),
      )

      // 1. 三张卡柱状图均无横向溢出/滚动条
      for (const m of metrics) {
        expect(m.scrollWidth).toBeLessThanOrEqual(m.clientWidth + 1)
      }
      // 2. 三张卡柱状图起点 Y 坐标严格对齐（误差 <= 2px）
      const tops = metrics.map((m) => m.top)
      expect(Math.max(...tops) - Math.min(...tops)).toBeLessThanOrEqual(2)

      // 3. 三张卡确实并排在同一行，而不是 2+1 换行导致基准线错位
      const cardTops = await page
        .locator('.insight-panel .insight-card')
        .evaluateAll((els) => els.map((el) => Math.round(el.getBoundingClientRect().top)))
      expect(cardTops).toHaveLength(3)
      expect(Math.max(...cardTops) - Math.min(...cardTops)).toBeLessThanOrEqual(2)

      // 4. 上半区结构：2 格主 KPI + 2×2 紧凑四格、独立横轴刻度、无旧口径脚注
      await expect(page.locator('.insight-panel .insight-metrics__hero')).toHaveCount(3)
      await expect(page.locator('.insight-panel .insight-metrics__subgrid .insight-metric')).toHaveCount(12)
      await expect(page.locator('.insight-panel .insight-bars__axis')).toHaveCount(3)
      await expect(page.locator('.insight-panel__note')).toHaveCount(0)
      await expect(page.locator('.insight-panel__info-btn')).toHaveCount(1)

      // 5. 风格卡：版本/维度控件与列表标题同行（不整组换行）
      const styleHead = page.locator('.insight-panel .insight-card').nth(2).locator('.insight-block').nth(1).locator('.insight-block__head')
      const headBox = await styleHead.boundingBox()
      const titleBox = await styleHead.locator('.insight-list-title--with-filter').boundingBox()
      const actsBox = await styleHead.locator('.insight-block__acts').boundingBox()
      expect(headBox && titleBox && actsBox).toBeTruthy()
      const topDiff = Math.abs((titleBox?.y ?? 0) - (actsBox?.y ?? 0))
      const boxes = JSON.stringify({ headBox, titleBox, actsBox, topDiff })
      expect(topDiff, boxes).toBeLessThanOrEqual(14)
      expect(
        (actsBox?.x ?? 0) + (actsBox?.width ?? 0),
        boxes,
      ).toBeLessThanOrEqual((headBox?.x ?? 0) + (headBox?.width ?? 0) + 1)

      // 6. 拆分后保留智慧教学独立入口卡与分园四模块产出对比矩阵
      await expect(page.getByText('智慧教学周期概况（独立下钻入口）')).toBeVisible()
      await expect(page.getByText('分园四模块产出对比矩阵')).toBeVisible()
    })
  }
})
