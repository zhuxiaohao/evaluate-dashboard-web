import { expect, type Page } from '@playwright/test'

/** 收集页面运行时未捕获异常与 console.error（忽略已知 ResizeObserver 非阻断告警） */
export function attachErrorCollector(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`))
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text()
      if (!text.includes('ResizeObserver loop') && !text.includes('Failed to load resource: net::ERR_FAILED')) {
        errors.push(`[console.error] ${text}`)
      }
    }
  })
  return errors
}

/** 断言视口级零横向溢出，并定位撑宽页面的 DOM 节点 */
export async function expectNoHorizontalOverflow(page: Page, contextLabel: string) {
  const result = await page.evaluate(() => {
    const innerWidth = window.innerWidth
    const docScrollWidth = document.documentElement.scrollWidth
    const bodyScrollWidth = document.body.scrollWidth
    const culprits: Array<{ tag: string; cls: string; right: number }> = []
    if (docScrollWidth > innerWidth + 1 || bodyScrollWidth > innerWidth + 1) {
      for (const el of Array.from(document.querySelectorAll('*'))) {
        const rect = el.getBoundingClientRect()
        if (rect.width > 0 && rect.right > innerWidth + 2) {
          const style = window.getComputedStyle(el)
          if (style.position !== 'fixed' && style.overflowX !== 'auto' && style.overflowX !== 'scroll') {
            culprits.push({
              tag: el.tagName.toLowerCase(),
              cls: typeof el.className === 'string' ? el.className.slice(0, 80) : '',
              right: Math.round(rect.right),
            })
            if (culprits.length >= 5) break
          }
        }
      }
    }
    return { innerWidth, docScrollWidth, bodyScrollWidth, culprits }
  })

  expect(
    result.docScrollWidth,
    `[${contextLabel}] documentElement.scrollWidth(${result.docScrollWidth}) > innerWidth(${result.innerWidth}), culprits=${JSON.stringify(result.culprits)}`,
  ).toBeLessThanOrEqual(result.innerWidth + 1)
}

/** 断言页面内所有可见 ECharts 画布尺寸正常 */
export async function expectVisibleChartsRendered(page: Page) {
  const charts = page.locator('canvas')
  const count = await charts.count()
  if (count === 0) return
  for (let i = 0; i < count; i++) {
    const canvas = charts.nth(i)
    if (await canvas.isVisible()) {
      const box = await canvas.boundingBox()
      expect(box?.width ?? 0, `第 ${i} 个可见图表宽度异常`).toBeGreaterThan(80)
      expect(box?.height ?? 0, `第 ${i} 个可见图表高度异常`).toBeGreaterThan(60)
    }
  }
}
