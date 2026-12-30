/* @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserActivitySummaryVO } from '../../../types/statistics'
import RetentionCard from './RetentionCard'

afterEach(() => {
  cleanup()
})

const baseSummary: UserActivitySummaryVO = {
  statDate: '2026-12-30',
  dau: 100,
  wau: 200,
  mau: 300,
  activeTeachers: 60,
  totalTeachers: 120,
  teacherActiveRate: 50,
  activeParents: 40,
  totalParents: 100,
  parentActiveRate: 40,
}

describe('RetentionCard 分端分布展示', () => {
  it('返回有效分端字段时渲染 PC、小程序、双端重合与未分端', () => {
    render(
      <RetentionCard
        summary={{
          ...baseSummary,
          pcDau: 55,
          mpDau: 45,
          dualDau: 15,
          pcOnlyDau: 40,
          mpOnlyDau: 30,
          unknownDau: 15,
        }}
        retention={null}
        moduleHot={[]}
        pageHot={[]}
        hasSummary
        retentionDays={30}
        retentionRole="ALL"
        onOpenOnlineDrawer={vi.fn()}
        onOpenActiveDrawer={vi.fn()}
      />,
    )
    expect(screen.getByText('按端分布（PC / 小程序）ⓘ')).toBeTruthy()
    expect(screen.getByText('55 人')).toBeTruthy()
    expect(screen.getByText('45 人')).toBeTruthy()
    expect(screen.getAllByText('15 人').length).toBe(2)
    expect(screen.getByText('未分端')).toBeTruthy()
  })

  it('旧后端未返回分端字段时优雅隐藏，不显示全 0 废条', () => {
    render(
      <RetentionCard
        summary={baseSummary}
        retention={null}
        moduleHot={[]}
        pageHot={[]}
        hasSummary
        retentionDays={30}
        retentionRole="ALL"
        onOpenOnlineDrawer={vi.fn()}
        onOpenActiveDrawer={vi.fn()}
      />,
    )
    expect(screen.queryByText('按端分布（PC / 小程序）ⓘ')).toBeNull()
  })
})
