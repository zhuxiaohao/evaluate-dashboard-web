/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ClassStudentDrawer } from './ClassStudentDrawer'
import * as statsApi from '../../api/statistics'
import type { ClassStudentStatVO, ClassSummaryVO } from '../../types/statistics'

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

const MOCK_CLASS: ClassSummaryVO = {
  classId: 1,
  className: '大一班',
  gardenId: 10,
  gardenName: '阳光总园',
  studentCount: 2,
  boundStudentCount: 1,
  tysgRecordCount: 3,
  tysgPhotoCount: 6,
  tysgVideoCount: 1,
  jncPageCount: 10,
  gcjlCount: 2,
  totalOutput: 15,
}

const MOCK_STUDENTS: ClassStudentStatVO[] = [
  {
    studentId: 101,
    studentName: '王小明',
    classId: 1,
    className: '大一班',
    parentBound: true,
    tysgRecordCount: 3,
    tysgPhotoCount: 6,
    tysgVideoCount: 1,
    gcjlCount: 2,
    lastObserveTime: '2026-12-09 10:20',
    jncPageCount: 10,
    jncEditedPages: 8,
    jncPublishBatches: 1,
    totalOutput: 15,
  },
  {
    studentId: 102,
    studentName: '李小红',
    classId: 1,
    className: '大一班',
    parentBound: false,
    tysgRecordCount: 0,
    tysgPhotoCount: 0,
    tysgVideoCount: 0,
    gcjlCount: 0,
    jncPageCount: 0,
    jncEditedPages: 0,
    jncPublishBatches: 0,
    totalOutput: 0,
  },
]

describe('ClassStudentDrawer', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('加载并展示班级每位幼儿的三模块保教明细，支持搜索过滤', async () => {
    vi.spyOn(statsApi, 'fetchClassStudentStats').mockResolvedValue(MOCK_STUDENTS)

    render(
      <ClassStudentDrawer
        cls={MOCK_CLASS}
        organId={1}
        gardenId={10}
        startDate="2026-11-11"
        endDate="2026-12-10"
        onClose={() => {}}
      />,
    )

    await waitFor(() => {
      expect(screen.getByText('王小明')).toBeTruthy()
      expect(screen.getByText('李小红')).toBeTruthy()
    })

    expect(screen.getByText('已绑定')).toBeTruthy()
    expect(screen.getByText('未绑定')).toBeTruthy()
    expect(screen.getByText('零记录')).toBeTruthy()

    fireEvent.change(screen.getByPlaceholderText('搜索幼儿姓名'), {
      target: { value: '小红' },
    })
    expect(screen.getByText('李小红')).toBeTruthy()
    expect(screen.queryByText('王小明')).toBeNull()
  })
})
