/* @vitest-environment jsdom */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import ParentEngagementBand from './ParentEngagementBand'
import type { ParentEngagementVO } from '../../types/statistics'

vi.mock('./echarts', () => ({
  init: () => ({
    setOption: vi.fn(),
    resize: vi.fn(),
    dispose: vi.fn(),
    isDisposed: () => false,
    on: vi.fn(),
    off: vi.fn(),
  }),
  useEChart: () => ({ current: null }),
  withMotionPreference: (opt: unknown) => opt,
}))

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

afterEach(cleanup)

/** 统计范围内无家长端行为：埋点与网关日活都没有记录 */
const PENDING: ParentEngagementVO = {
  studentCount: 349,
  boundStudentCount: 306,
  boundParentCount: 294,
  bindRate: 87.7,
  parentVisibleRecordCount: 48,
  publishedPageCount: 1491,
  homeShareCount: 8,
  parentMau: 0,
  contentViewCount: 0,
  viewRate: 0,
  dataStatus: 'PENDING_TRACKING',
  behaviorSource: 'NONE',
}

describe('ParentEngagementBand 家长行为口径', () => {
  it('无任何家长端行为时保留四张行为卡（值为 —），并说明「不是没统计」', () => {
    render(<ParentEngagementBand engagement={PENDING} trend={[]} loading={false} />)

    // 四个指标骨架必须常驻，否则会被读成「这个板块没有统计」
    for (const label of ['活跃家长数', '内容打开次数', '内容打开率', '人均浏览篇数']) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(screen.getByText('暂无家长端行为')).toBeTruthy()
    // 旧文案把「范围内没人用家长端」说成埋点待接入，会误导成功能缺失
    expect(screen.queryByText('行为数据待接入')).toBeNull()
    expect(screen.queryByText(/数据积累中/)).toBeNull()
    expect(screen.getByText(/这四项只统计家长端产生的登录与内容浏览记录/)).toBeTruthy()
  })

  it('埋点缺位但有家长日活时按日活口径展示活跃家长数，打开类指标留空', () => {
    render(
      <ParentEngagementBand
        engagement={{
          ...PENDING,
          parentMau: 30,
          dataStatus: 'READY',
          behaviorSource: 'DAILY_ACTIVE',
        }}
        trend={[]}
        loading={false}
      />,
    )

    expect(screen.getByText('日活口径')).toBeTruthy()
    expect(screen.getByText('30')).toBeTruthy()
    expect(screen.queryByText(/这四项只统计家长端产生的登录与内容浏览记录/)).toBeNull()
  })

  it('无 engagement 时不渲染行为卡，走空态', () => {
    render(<ParentEngagementBand engagement={null} trend={[]} loading={false} />)
    expect(screen.getByText('暂无家长参与数据')).toBeTruthy()
    expect(screen.queryByText('活跃家长数')).toBeNull()
  })
})
