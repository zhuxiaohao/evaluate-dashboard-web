import { describe, expect, it } from 'vitest'
import { asNumber, formatDurationSeconds } from './format'

describe('format 属性测试（PT-04 / PT-05）', () => {
  const dirtyInputs: unknown[] = [
    null,
    undefined,
    '',
    '   ',
    'NaN',
    'Infinity',
    '-Infinity',
    'abc',
    NaN,
    Infinity,
    -Infinity,
    -0,
    0,
    true,
    false,
    [],
    [1],
    {},
    new Date(),
    Symbol('s'),
    -42.5,
    42.5,
    '1234.56',
  ]

  it.each(dirtyInputs)('PT-04：asNumber(%j) 永远返回有限且非 -0 的数字', (input) => {
    const result = asNumber(input)
    expect(typeof result).toBe('number')
    expect(Number.isFinite(result)).toBe(true)
    expect(Object.is(result, -0)).toBe(false)
  })

  const durationInputs: Array<number | undefined> = [
    undefined,
    -1e9,
    -1,
    -0,
    0,
    0.4,
    0.6,
    59,
    60,
    61,
    3599,
    3600,
    3661,
    1e8,
    NaN,
    Infinity,
    -Infinity,
  ]

  it.each(durationInputs)('PT-05：formatDurationSeconds(%j) 永远非负且不含 NaN/undefined', (input) => {
    const text = formatDurationSeconds(input)
    expect(text.length).toBeGreaterThan(0)
    expect(text).not.toMatch(/^-|NaN|Infinity|undefined|null/)
  })
})
