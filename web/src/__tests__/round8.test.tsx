import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { message } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as httpModule from '../api/http'
import * as statsApi from '../api/statistics'
import { CSS_PALETTE, DARK_PALETTE } from '../constants/theme'
import { ThemeModeProvider } from '../hooks/useThemeMode'
import type { OrganMatrixRowVO } from '../types/statistics'
import { downloadCsv } from '../utils/download'
import { captureElementAsPng } from '../utils/screenshot'
import PrincipalKpiStrip from '../components/principal/components/PrincipalKpiStrip'
import { usePrincipalData } from '../components/principal/hooks/usePrincipalData'
import PrincipalDashboardView from '../components/principal'
import { computeHealthMeta } from '../components/principal/utils/principalMetrics'
import RiskAlertPanel, { validateWebhookUrl } from '../components/RiskAlertPanel'
import ScreenView from '../components/screen'
import { exportScreenSnapshot } from '../components/screen/screenExport'

vi.mock('../components/dashboard/echarts', () => ({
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

vi.mock('../utils/screenshot', () => ({
  captureElementAsPng: vi.fn().mockResolvedValue(true),
}))

vi.mock('../components/screen/screenExport', () => ({
  exportScreenSnapshot: vi.fn(),
}))

vi.mock('../utils/download', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/download')>()
  return {
    ...actual,
    downloadCsv: vi.fn(),
    downloadBlob: vi.fn(),
  }
})

const mockScope = {
  organId: 1001,
  organName: '测试幼教集团',
  defaultGardenId: 10,
  defaultGardenName: '分园A',
  canSwitchGarden: true,
  gardens: [
    { gardenId: 10, gardenName: '分园A' },
    { gardenId: 20, gardenName: '分园B' },
  ],
}

const makeOrganRow = (id: number, gardenId: number, score = 25): OrganMatrixRowVO => ({
  organId: id,
  gardenId,
  organName: `=集团${id}`,
  gardenName: `园所${gardenId}`,
  provinceName: '浙江省',
  cityName: '杭州市',
  areaName: '西湖区',
  createByName: '管理员',
  salesperson: '张三',
  branchGardenQuantity: 1,
  healthScore: score,
  healthTier: score < 40 ? 'D' : 'A',
  teacherCount: 15,
  studentCount: 120,
  boundStudentCount: 90,
  activeTeachers: 10,
  loginCount: 5,
  zhjxCount: 12,
  tysgRecordCount: 8,
  tysgPhotoCount: 20,
  tysgVideoCount: 3,
  jncPageCount: 6,
  jncAiCount: 4,
  gcjlCount: 7,
})

function stubPrincipalApis() {
  vi.spyOn(statsApi, 'fetchPrincipalScope').mockResolvedValue(mockScope)
  vi.spyOn(statsApi, 'fetchOrganMatrixRow').mockResolvedValue(makeOrganRow(1001, 10, 75))
  vi.spyOn(statsApi, 'fetchModuleTrend').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchUserActivityTrend').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchUserActivitySummary').mockResolvedValue({
    statDate: '2026-12-27',
    dau: 10,
    wau: 20,
    mau: 30,
    activeTeachers: 8,
    activeParents: 2,
    onlineUserCount: 3,
    avgDurationMinutes: 12.5,
  } as never)
  vi.spyOn(statsApi, 'fetchUserActivityRetention').mockResolvedValue(null as never)
  vi.spyOn(statsApi, 'fetchHourlyActivity').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchOnlineUserCount').mockResolvedValue(3)
  vi.spyOn(statsApi, 'fetchParentEngagement').mockResolvedValue(null as never)
  vi.spyOn(statsApi, 'fetchParentEngagementTrend').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchClassSummary').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchPrincipalModuleBoard').mockResolvedValue(null as never)
  vi.spyOn(statsApi, 'fetchPrincipalGardenCompare').mockResolvedValue([])
  vi.spyOn(statsApi, 'fetchTeacherDailyStats').mockResolvedValue({ rows: [], total: 0 })
}

beforeEach(() => {
  window.localStorage.clear()
})

afterEach(() => {
  cleanup()
  message.destroy()
  vi.restoreAllMocks()
  vi.clearAllMocks()
  window.localStorage.clear()
})

describe('Round 8 深度细节打磨回归测试', () => {
  it('R8-1 园长工作台深色模式截图传入 DARK_PALETTE.canvas', async () => {
    window.localStorage.setItem('eval-dash-theme', 'dark')
    stubPrincipalApis()
    render(
      <ThemeModeProvider>
        <PrincipalDashboardView onLogout={vi.fn()} />
      </ThemeModeProvider>,
    )
    const shotBtn = (await screen.findByText('保存截图')).closest('button') as HTMLButtonElement
    fireEvent.click(shotBtn)
    await waitFor(() =>
      expect(captureElementAsPng).toHaveBeenCalledWith(
        expect.anything(),
        expect.stringContaining('园长数据工作台'),
        DARK_PALETTE.canvas,
      ),
    )
  }, 15000)

  it('R8-2 PrincipalKpiStrip 与 computeHealthMeta 零静态浅色 PALETTE 泄漏', () => {
    expect(computeHealthMeta(85).level.stroke).toBe(CSS_PALETTE.success)
    expect(computeHealthMeta(65).level.stroke).toBe(CSS_PALETTE.info)
    expect(computeHealthMeta(45).level.stroke).toBe(CSS_PALETTE.warning)

    const { container } = render(
      <PrincipalKpiStrip
        loading={false}
        organRow={makeOrganRow(1001, 10, 82)}
        classRows={[]}
        onlineCount={2}
        activitySummary={null}
        retention={null}
        totalOutput={33}
        teacherActiveRate={67}
        parentBindRate={75}
      />,
    )
    const cards = Array.from(container.querySelectorAll<HTMLElement>('.kpi-card'))
    expect(cards).toHaveLength(6)
    cards.forEach((card) => {
      const accent = card.style.getPropertyValue('--kpi-accent')
      expect(accent.startsWith('var(--')).toBe(true)
      expect(accent).not.toContain('#')
    })
  })

  it('R8-3 RiskAlertPanel CSV 含四模块与辅教字段，且未登录时统一拦截并引导登录', async () => {
    const loginSpy = vi.spyOn(httpModule, 'requestLogin').mockImplementation(vi.fn())
    const row = makeOrganRow(1001, 2001, 28)
    const { rerender } = render(
      <RiskAlertPanel
        matrix={[row]}
        loading={false}
        queryParams={{}}
        isLoggedIn={false}
        onSelectOrgan={vi.fn()}
        onPriorityView={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByText('导出清单'))
    expect(downloadCsv).not.toHaveBeenCalled()
    expect(loginSpy).toHaveBeenCalledWith('admin')

    rerender(
      <RiskAlertPanel
        matrix={[row]}
        loading={false}
        queryParams={{}}
        isLoggedIn
        onSelectOrgan={vi.fn()}
        onPriorityView={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByText('导出清单'))
    await waitFor(() => expect(downloadCsv).toHaveBeenCalledTimes(1))
    const [, cols] = vi.mocked(downloadCsv).mock.calls[0] as unknown as [
      OrganMatrixRowVO[],
      Array<{ title: string; render: (r: OrganMatrixRowVO) => unknown }>,
      string,
    ]
    expect(cols.map((c) => c.title)).toEqual([
      '所属机构',
      '园所',
      '负责人',
      '城市',
      '健康分',
      '健康等级',
      '登录次数',
      '在职教师',
      '童影拾光动态',
      '观察记录',
      '成长档案页',
      '智慧教学访问',
      '智能辅教调用',
    ])
    expect(cols.slice(8).map((c) => c.render(row))).toEqual([8, 7, 6, 12, 4])
  })

  it('R8-4 集团园长切换分园后点击刷新保留当前分园且汇总多接口失败', async () => {
    stubPrincipalApis()
    vi.spyOn(statsApi, 'fetchModuleTrend').mockRejectedValue(new Error('趋势接口异常'))
    vi.spyOn(statsApi, 'fetchClassSummary').mockRejectedValue(new Error('班级接口异常'))
    const { result } = renderHook(() => usePrincipalData())
    await waitFor(() => expect(result.current.selectedGardenId).toBe(10))
    await waitFor(() => expect(result.current.loadError).toContain('2 项本园数据加载失败'))

    act(() => result.current.switchGarden(20))
    expect(result.current.selectedGardenId).toBe(20)
    act(() => result.current.refresh())
    await waitFor(() => expect(result.current.refreshKey).toBe(1))
    await waitFor(() => expect(result.current.scopeLoading).toBe(false))
    expect(result.current.selectedGardenId).toBe(20)
  })

  it('R8-5 园长工作台自定义日期区间清空 Segmented 激活项并高亮 RangePicker', async () => {
    stubPrincipalApis()
    const { container } = render(
      <ThemeModeProvider>
        <PrincipalDashboardView onLogout={vi.fn()} />
      </ThemeModeProvider>,
    )
    await screen.findByText('保存截图')
    const inputs = container.querySelectorAll<HTMLInputElement>('.principal-filter-bar .ant-picker input')
    expect(inputs.length).toBe(2)
    fireEvent.mouseDown(inputs[0])
    fireEvent.click(inputs[0])
    const dayStart = (await screen.findAllByTitle('2026-12-01'))[0]
    fireEvent.click(dayStart)
    const dayEnd = (await screen.findAllByTitle('2026-12-15'))[0]
    fireEvent.click(dayEnd)
    await waitFor(() => {
      const picker = container.querySelector('.principal-range-picker--active')
      expect(picker).toBeTruthy()
    })
    const segmented = container.querySelector('[aria-label="统计周期快捷切换"]')
    expect(segmented?.querySelector('.ant-segmented-item-selected')).toBeNull()
  }, 15000)

  it('R8-6 批量标记已处理并发限流上限为 3 且仅成功园所写入 localStorage', async () => {
    const rows = [1, 2, 3, 4, 5].map((n) => makeOrganRow(3000 + n, 4000 + n, 20))
    let inFlight = 0
    let maxInFlight = 0
    vi.spyOn(statsApi, 'addOrganFollowUp').mockImplementation(async (dto) => {
      inFlight += 1
      maxInFlight = Math.max(maxInFlight, inFlight)
      await new Promise((r) => setTimeout(r, 15))
      inFlight -= 1
      if (dto.organId === 3004 || dto.organId === 3005) {
        throw new Error('写入失败')
      }
      return {
        id: `f-${dto.organId}`,
        organId: dto.organId,
        gardenId: dto.gardenId ?? 0,
        status: dto.status,
        operator: '运营',
        remark: dto.remark,
        createTime: '2026-12-28 10:00:00',
      }
    })
    render(
      <RiskAlertPanel
        matrix={rows}
        loading={false}
        queryParams={{}}
        isLoggedIn
        onSelectOrgan={vi.fn()}
        onPriorityView={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByText('配置与分派'))
    fireEvent.click(screen.getByText('张三'))
    const markBtn = await screen.findByText('全部标记已处理')
    fireEvent.click(markBtn)
    await waitFor(() => {
      const saved = JSON.parse(window.localStorage.getItem('dashboard.risk-alert.v1') || '{}') as {
        handled?: string[]
      }
      expect(saved.handled).toHaveLength(3)
      expect(saved.handled).toEqual(['3001-4001', '3002-4002', '3003-4003'])
    })
    expect(maxInFlight).toBeLessThanOrEqual(3)
    expect(screen.getByText('2 家待跟进')).toBeTruthy()
  })

  it('R8-7 Webhook URL 校验拦截空串与 http:// 且空配置禁用测试推送按钮', async () => {
    expect(validateWebhookUrl('', true)).toBeTruthy()
    expect(validateWebhookUrl('http://example.com/hook', true)).toBeTruthy()
    expect(validateWebhookUrl('not-a-url', false)).toBeTruthy()
    expect(validateWebhookUrl('https://qyapi.weixin.qq.com/cgi-bin/webhook/send?key=abc', true)).toBeNull()
    expect(validateWebhookUrl('', false)).toBeNull()

    const saveSpy = vi.spyOn(statsApi, 'saveRiskWebhookConfig').mockResolvedValue({
      enabled: true,
      webhookUrl: '',
      configured: true,
    })
    vi.spyOn(statsApi, 'fetchRiskDigest').mockResolvedValue([])
    vi.spyOn(statsApi, 'fetchRiskWebhookConfig').mockResolvedValue({
      enabled: false,
      webhookUrl: '',
      configured: false,
    })
    render(
      <RiskAlertPanel
        matrix={[makeOrganRow(1001, 2001, 28)]}
        loading={false}
        queryParams={{}}
        isLoggedIn
        onSelectOrgan={vi.fn()}
        onPriorityView={vi.fn()}
      />,
    )
    fireEvent.click(screen.getByText('当前范围 D 级预警'))
    await waitFor(() => expect(screen.getByText(/企微 \/ 钉钉群每日定时推送配置/)).toBeTruthy())
    fireEvent.click(screen.getByText(/企微 \/ 钉钉群每日定时推送配置/))
    const input = await screen.findByPlaceholderText('请输入企微 / 钉钉群机器人 Webhook 地址')
    const pushBtn = screen.getByText('立即推送一次').closest('button') as HTMLButtonElement
    expect(pushBtn.disabled).toBe(true)

    fireEvent.change(input, { target: { value: 'http://insecure.example.com/webhook' } })
    fireEvent.click(screen.getByText('保存配置'))
    expect(saveSpy).not.toHaveBeenCalled()
  })

  it('R8-8 运营大屏截图防连点且局部重试重新拉取 fetchCockpitInsights', async () => {
    const insSpy = vi
      .spyOn(statsApi, 'fetchCockpitInsights')
      .mockRejectedValueOnce(new Error('洞察异常'))
      .mockResolvedValue({
        sampleCount: 1,
        activeOrgans: 1,
        globalHealthAvg: 80,
        activeHealthAvg: 80,
        totalTysgPhoto: 0,
        totalTysgVideo: 0,
        healthySampleSize: 1,
        riskSampleSize: 0,
        healthyLoginAvg: 1,
        riskLoginAvg: 0,
        healthyZhjxAvg: 1,
        riskZhjxAvg: 0,
        healthyTysgAvg: 1,
        riskTysgAvg: 0,
        healthyJncAvg: 1,
        riskJncAvg: 0,
        healthyGcjlAvg: 1,
        riskGcjlAvg: 0,
        healthyAiAvg: 0,
        riskAiAvg: 0,
        cities: [],
        riskOrgans: [],
        benchmarkOrgans: [],
        scatterPoints: [],
      })
    vi.spyOn(statsApi, 'fetchUserActivitySummary').mockResolvedValue(null as never)
    let resolveShot!: () => void
    vi.mocked(exportScreenSnapshot).mockReturnValue(
      new Promise<void>((resolve) => {
        resolveShot = resolve
      }) as never,
    )

    render(
      <ScreenView
        trend={[]}
        funnel={null}
        spList={[]}
        matrix={[]}
        matrixTotal={0}
        timeUnit="DAY"
        queryParams={{}}
        onSelectOrgan={vi.fn()}
      />,
    )
    expect(await screen.findByText(/大盘洞察数据加载失败/)).toBeTruthy()
    fireEvent.click(screen.getByText('重试'))
    await waitFor(() => expect(insSpy).toHaveBeenCalledTimes(2))

    const shotBtn = screen.getByText('导出截图').closest('button') as HTMLButtonElement
    fireEvent.click(shotBtn)
    fireEvent.click(shotBtn)
    expect(exportScreenSnapshot).toHaveBeenCalledTimes(1)
    await act(async () => {
      resolveShot()
    })
    await waitFor(() => expect(shotBtn.disabled).toBe(false))
  })
})
