import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as statsApi from '../api/statistics'
import RiskAlertPanel from './RiskAlertPanel'
import type { OrganMatrixRowVO } from '../types/statistics'

const baseRow: OrganMatrixRowVO = {
  organId: 1001,
  gardenId: 2001,
  organName: '示范幼教集团',
  gardenName: '第一分园',
  provinceName: '浙江省',
  cityName: '杭州市',
  areaName: '西湖区',
  createByName: '管理员',
  branchGardenQuantity: 1,
  salesperson: '张三',
  healthScore: 80,
  healthTier: 'A',
  teacherCount: 10,
  loginCount: 3,
  zhjxCount: 0,
  tysgRecordCount: 0,
  tysgPhotoCount: 0,
  tysgVideoCount: 0,
  jncPageCount: 0,
  jncAiCount: 0,
  gcjlCount: 0,
}
const riskRow: OrganMatrixRowVO = { ...baseRow, healthScore: 28, healthTier: 'D' }

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  window.localStorage.clear()
})

describe('RiskAlertPanel', () => {
  it('零命中仍可调整阈值解除 UI 死锁（issues/125 B-01）', () => {
    render(
      <RiskAlertPanel
        matrix={[baseRow]}
        loading={false}
        queryParams={{}}
        isLoggedIn
        onSelectOrgan={vi.fn()}
        onPriorityView={vi.fn()}
      />,
    )
    expect(screen.getByText('当前页没有触发预警的机构')).toBeTruthy()
    fireEvent.click(screen.getByText('配置与分派'))
    const input = screen.getByLabelText('预警健康分阈值')
    expect(input).toBeTruthy()
    fireEvent.change(input, { target: { value: '90' } })
    expect(screen.getByText(/当前页有/)).toBeTruthy()
  })

  it('测试推送透传当前筛选并区分成功/失败反馈（issues/125 B-01）', async () => {
    const pushSpy = vi.spyOn(statsApi, 'testRiskWebhookPush').mockResolvedValue({
      enabled: true,
      webhookUrl: '',
      configured: true,
      lastPushStatus: 'FAIL',
      lastPushMsg: '机器人地址无效',
    })
    vi.spyOn(statsApi, 'fetchRiskDigest').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchRiskWebhookConfig').mockResolvedValue({
      enabled: true,
      webhookUrl: '',
      configured: true,
    })
    render(
      <RiskAlertPanel
        matrix={[riskRow]}
        loading={false}
        queryParams={{ cityName: '杭州市' }}
        isLoggedIn
        onSelectOrgan={vi.fn()}
        onPriorityView={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByText('当前范围 D 级预警'))
    await waitFor(() => expect(screen.getByText(/企微 \/ 钉钉群每日定时推送配置/)).toBeTruthy())
    fireEvent.click(screen.getByText(/企微 \/ 钉钉群每日定时推送配置/))
    await waitFor(() => expect(screen.getByText('立即推送一次')).toBeTruthy())
    fireEvent.click(screen.getByText('立即推送一次'))
    await waitFor(() => {
      expect(pushSpy).toHaveBeenCalledWith({ cityName: '杭州市' })
      expect(screen.getByText(/测试推送失败：机器人地址无效/)).toBeTruthy()
    })
  })

  it('标记已处理时同步写入后端跟进记录（issues/125 F-03）', async () => {
    const addSpy = vi.spyOn(statsApi, 'addOrganFollowUp').mockResolvedValue({
      id: 'f-1',
      organId: 1001,
      gardenId: 2001,
      status: 'OTHER',
      operator: '运营A',
      remark: '预警清单标记已处理',
      createTime: '2026-12-23 10:00:00',
    })
    render(
      <RiskAlertPanel
        matrix={[riskRow]}
        loading={false}
        queryParams={{}}
        isLoggedIn
        onSelectOrgan={vi.fn()}
        onPriorityView={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByText('配置与分派'))
    fireEvent.click(screen.getByText('张三'))
    await waitFor(() => expect(screen.getByText('全部标记已处理')).toBeTruthy())
    fireEvent.click(screen.getByText('全部标记已处理'))
    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith(
        expect.objectContaining({ organId: 1001, gardenId: 2001, status: 'OTHER' }),
      )
    })
  })
})
