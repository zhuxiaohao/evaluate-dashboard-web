/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import CoveredGardensDrawer from './CoveredGardensDrawer'
import * as statsApi from '../../api/statistics'

vi.mock('../../api/statistics', () => ({
  fetchCoveredGardens: vi.fn(),
  fetchCoveredGardenClasses: vi.fn(),
}))

const fetchCoveredGardens = vi.mocked(statsApi.fetchCoveredGardens)
const fetchCoveredGardenClasses = vi.mocked(statsApi.fetchCoveredGardenClasses)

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

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('CoveredGardensDrawer 覆盖园所明细', () => {
  it('按模块与学期展示覆盖园所名称、负责人、覆盖孩子与使用量，并支持行展开看班级', async () => {
    fetchCoveredGardens.mockResolvedValue({
      total: 1,
      rows: [
        {
          gardenId: 10,
          gardenName: '示范第一幼儿园',
          organName: '未来教育集团',
          cityName: '杭州',
          salesperson: '张三',
          recordCount: 320,
          classCount: 12,
          studentCount: 245,
          lastRecordDate: '2026-12-13',
        },
      ],
    })
    fetchCoveredGardenClasses.mockResolvedValue([
      {
        classId: 1001,
        className: '大一班',
        recordCount: 48,
        studentCount: 28,
        lastRecordDate: '2026-12-13',
      },
    ])

    render(
      <CoveredGardensDrawer
        open
        onClose={() => {}}
        module="TYSG"
        semesterLabel="2026-2027 上学期"
        schoolYearId={4}
        semesterType={1}
      />,
    )

    expect(await screen.findByText('示范第一幼儿园')).toBeTruthy()
    expect(screen.getAllByText('负责人').length).toBeGreaterThan(0)
    expect(screen.getByText('320 次')).toBeTruthy()
    expect(screen.getByText('12 班')).toBeTruthy()
    expect(screen.getByText('245 人')).toBeTruthy()
    expect(fetchCoveredGardens).toHaveBeenLastCalledWith(
      expect.objectContaining({ module: 'TYSG', schoolYearId: 4, semesterType: 1, pageNum: 1, pageSize: 20 }),
      expect.anything(),
    )

    const expandButton = document.querySelector('.ant-table-row-expand-icon')
    expect(expandButton).toBeTruthy()
    if (expandButton) fireEvent.click(expandButton)

    expect(await screen.findByText('大一班')).toBeTruthy()
    expect(screen.getByText('28 人')).toBeTruthy()
    expect(screen.getByText('48 次')).toBeTruthy()
    expect(fetchCoveredGardenClasses).toHaveBeenCalledWith(
      expect.objectContaining({ module: 'TYSG', gardenId: 10, schoolYearId: 4, semesterType: 1 }),
      expect.objectContaining({ signal: expect.any(AbortSignal) }),
    )

    const classHeader = screen.getAllByText('覆盖班级')[0]
    fireEvent.click(classHeader)
    await waitFor(() => {
      expect(fetchCoveredGardens).toHaveBeenLastCalledWith(
        expect.objectContaining({ module: 'TYSG', orderByColumn: 'classCount', isAsc: 'desc', pageNum: 1 }),
        expect.anything(),
      )
    })
  })

  it('JNC 模块透传版本与深用口径并支持关键字搜索', async () => {
    fetchCoveredGardens.mockResolvedValue({ total: 0, rows: [] })

    render(
      <CoveredGardensDrawer
        open
        onClose={() => {}}
        module="JNC"
        semesterLabel="累计（全部学期）"
        archiveVersion={2}
        studentPageCountGt={6}
      />,
    )
    expect(await screen.findByText('当前口径下暂无覆盖园所')).toBeTruthy()

    fireEvent.change(screen.getByLabelText('搜索覆盖园所'), { target: { value: '杭州' } })
    await waitFor(() => {
      expect(fetchCoveredGardens).toHaveBeenLastCalledWith(
        expect.objectContaining({
          module: 'JNC',
          archiveVersion: 2,
          studentPageCountGt: 6,
          keyword: '杭州',
        }),
        expect.anything(),
      )
    })
  })

  it('接口报错时展示错误态', async () => {
    fetchCoveredGardens.mockRejectedValue(new Error('园所明细服务异常'))

    render(<CoveredGardensDrawer open onClose={() => {}} module="GCJL" semesterLabel="2026-2027 上学期" />)

    expect(await screen.findByText('覆盖园所明细加载失败')).toBeTruthy()
    expect(screen.getByText('园所明细服务异常')).toBeTruthy()
  })
})
