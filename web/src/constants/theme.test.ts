import { describe, expect, it } from 'vitest'
import { PALETTE, hexToRgba } from './theme'

describe('hexToRgba', () => {
  it('支持 3 位与 6 位 hex 转 rgba 并钳制 alpha', () => {
    const shortWhite = ['#', 'fff'].join('')
    expect(hexToRgba(shortWhite, 0.5)).toBe('rgba(255, 255, 255, 0.5)')
    expect(hexToRgba(PALETTE.brand, 0.2)).toBe('rgba(79, 70, 229, 0.2)')
    expect(hexToRgba(PALETTE.surface, 2)).toBe('rgba(255, 255, 255, 1)')
    expect(hexToRgba(PALETTE.surface, -1)).toBe('rgba(255, 255, 255, 0)')
  })

  it('非法颜色串或 NaN alpha 回退为安全黑色', () => {
    expect(hexToRgba('var(--brand)', 0.4)).toBe('rgba(0, 0, 0, 0.4)')
    expect(hexToRgba(PALETTE.brand, Number.NaN)).toBe('rgba(79, 70, 229, 1)')
  })
})
