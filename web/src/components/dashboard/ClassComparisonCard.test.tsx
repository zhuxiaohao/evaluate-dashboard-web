/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { ClassComparisonCard } from './ClassComparisonCard'
import type { ClassSummaryVO } from '../../types/statistics'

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
    stageName: '大班',
    gardenId: 10,
    gardenName: '阳光总园',
    studentCount: 30,
    boundStudentCount: 27,
    teachers: [
      { classId: 1, teacherId: 101, teacherName: '张老师', director: 1 },
      { classId: 1, teacherId: 102, teacherName: '李老师', director: 0 },
    ],
    tysgRecordCount: 20,
    tysgPhotoCount: 45,
    tysgVideoCount: 5,
    jncPageCount: 15,
    gcjlCount: 10,
    totalOutput: 45,
  },
  {
    classId: 2,
    className: '小二班',
    stageName: '小班',
    gardenId: 10,
    gardenName: '阳光总园',
    studentCount: 25,
    boundStudentCount: 10,
    teachers: [],
    tysgRecordCount: 0,
    tysgPhotoCount: 0,
    tysgVideoCount: 0,
    jncPageCount: 0,
    gcjlCount: 0,
    totalOutput: 0,
  },
]

describe('ClassComparisonCard', () => {
  afterEach(() => {
    cleanup()
  })

  it('正确展示带班老师、未配老师提示、示范班级与待关注班级标记并支持按老师或班级过滤', () => {
    const onSelectTeacher = vi.fn()
    render(<ClassComparisonCard rows={MOCK_CLASSES} onSelectTeacher={onSelectTeacher} />)

    expect(screen.getByText('大一班')).toBeTruthy()
    expect(screen.getByText('小二班')).toBeTruthy()
    expect(screen.getByText('班主任 张老师')).toBeTruthy()
    expect(screen.getByText('李老师')).toBeTruthy()
    expect(screen.getByText('未配老师')).toBeTruthy()
    expect(screen.getByText('示范班级')).toBeTruthy()
    expect(screen.getByText('待关注')).toBeTruthy()

    fireEvent.click(screen.getByText('班主任 张老师'))
    expect(onSelectTeacher).toHaveBeenCalledWith(101, '张老师')

    fireEvent.change(screen.getByPlaceholderText('搜索班级或老师姓名'), {
      target: { value: '张老师' },
    })
    expect(screen.getByText('大一班')).toBeTruthy()
    expect(screen.queryByText('小二班')).toBeNull()
  })
})
