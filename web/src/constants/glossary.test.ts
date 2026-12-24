import { describe, expect, it } from 'vitest'
import { METRIC_GLOSSARY } from './glossary'

describe('指标口径说明', () => {
  it('至少覆盖核心指标分组', () => {
    const titles = METRIC_GLOSSARY.map((group) => group.title)
    expect(titles).toContain('产出与操作量')
    expect(titles).toContain('转化漏斗')
    expect(titles).toContain('数据时效')
  })

  it('每条口径都有术语、定义、单位、粒度和来源', () => {
    for (const group of METRIC_GLOSSARY) {
      expect(group.entries.length).toBeGreaterThan(0)
      for (const entry of group.entries) {
        expect(entry.term).toBeTruthy()
        expect(entry.definition).toBeTruthy()
        expect(entry.unit).toBeTruthy()
        expect(entry.scope).toBeTruthy()
        expect(entry.source).toBeTruthy()
      }
    }
  })

  it('术语不重复', () => {
    const terms = METRIC_GLOSSARY.flatMap((group) => group.entries.map((entry) => entry.term))
    expect(new Set(terms).size).toBe(terms.length)
  })

  it('对混合口径与两种操作量口径给出区分说明', () => {
    const all = METRIC_GLOSSARY.flatMap((group) => group.entries)
    const mixed = all.find((entry) => entry.term === '四大模块操作量（混合口径）')
    const full = all.find((entry) => entry.term === '全部操作量（含照片视频与 AI）')
    expect(mixed?.note).toContain('不含照片视频')
    expect(full?.note).toContain('四大模块操作量')
  })
})
