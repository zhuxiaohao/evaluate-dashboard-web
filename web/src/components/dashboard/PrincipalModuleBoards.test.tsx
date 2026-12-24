/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { PrincipalModuleBoards } from './PrincipalModuleBoards'
import type { ClassSummaryVO, PrincipalModuleBoardVO } from '../../types/statistics'

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  })
})

const MOCK_CLASSES: ClassSummaryVO[] = [
  {
    classId: 1,
    className: '大一班',
    gardenId: 10,
    gardenName: '阳光总园',
    studentCount: 30,
    boundStudentCount: 27,
    tysgRecordCount: 12,
    tysgGardenShareCount: 9,
    tysgHomeShareCount: 3,
    tysgPhotoCount: 30,
    tysgVideoCount: 2,
    jncPageCount: 20,
    jncEditedPages: 16,
    jncPublishBatches: 2,
    jncAiUseCount: 5,
    gcjlCount: 15,
    gcjlCoveredStudents: 18,
    gcjlParentVisibleCount: 12,
    gcjlAiUseCount: 7,
    totalOutput: 47,
  },
]

const MOCK_BOARD: PrincipalModuleBoardVO = {
  tysgTrend: [],
  gcjlTrend: [],
  jncTrend: [],
}

describe('PrincipalModuleBoards', () => {
  afterEach(() => {
    cleanup()
  })

  it('支持在童影拾光、观察记录与成长档案三大模块看板之间切换展示对应核心指标', () => {
    render(<PrincipalModuleBoards classRows={MOCK_CLASSES} board={MOCK_BOARD} />)

    expect(screen.getByText('动态发布总数')).toBeTruthy()
    expect(screen.getByText('12 条')).toBeTruthy()

    fireEvent.click(screen.getByText('观察记录看板'))
    expect(screen.getByText('观察记录总篇数')).toBeTruthy()
    expect(screen.getByText('15 篇')).toBeTruthy()

    fireEvent.click(screen.getByText('成长档案看板'))
    expect(screen.getByText('成长档案总页数')).toBeTruthy()
    expect(screen.getByText('20 页')).toBeTruthy()
  })
})
