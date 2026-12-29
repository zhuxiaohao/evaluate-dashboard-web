import { useState } from 'react'
import { Alert, Button, DatePicker, Segmented, Space, message } from 'antd'
import dayjs from 'dayjs'
import { clearAuthToken } from '../../api/http'
import { DARK_PALETTE, PALETTE } from '../../constants/theme'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'
import { useThemeMode } from '../../hooks/useThemeMode'
import type { ClassSummaryVO, TeacherDailyStatVO, TimeUnit } from '../../types/statistics'
import { captureElementAsPng } from '../../utils/screenshot'
import { ClassComparisonCard } from '../dashboard/ClassComparisonCard'
import ParentEngagementBand from '../dashboard/ParentEngagementBand'
import { PrincipalModuleBoards } from '../dashboard/PrincipalModuleBoards'
import TrendWorkbenchCard from '../dashboard/TrendWorkbenchCard'
import { SkeletonRows } from '../ui/StateBlocks'
import GardenCompareTable from './components/GardenCompareTable'
import PrincipalHeader from './components/PrincipalHeader'
import PrincipalKpiStrip from './components/PrincipalKpiStrip'
import PrincipalModals from './components/PrincipalModals'
import TeacherWorkloadCard from './components/TeacherWorkloadCard'
import { usePrincipalData } from './hooks/usePrincipalData'
import { computePrincipalSummaryMetrics, getPresetRange } from './utils/principalMetrics'
import '../../styles/cockpit.css'

const { RangePicker } = DatePicker

export interface PrincipalDashboardViewProps {
  onLogout: () => void
  onSwitchPlatform?: () => void
}

/** 园长视角专属数据看板（严格隔离本园权限与口语化保教指标） */
export function PrincipalDashboardView({ onLogout, onSwitchPlatform }: PrincipalDashboardViewProps) {
  const state = usePrincipalData()
  const isSmallScreen = useIsSmallScreen()
  const { isDark } = useThemeMode()
  const [capturing, setCapturing] = useState(false)
  const [glossaryOpen, setGlossaryOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [selectedClass, setSelectedClass] = useState<ClassSummaryVO | null>(null)

  const metrics = computePrincipalSummaryMetrics(state.organRow, state.hourly)

  const handleLogout = () => {
    clearAuthToken()
    onLogout()
  }

  const handleSaveScreenshot = async () => {
    if (capturing) return
    setCapturing(true)
    const hide = message.loading('正在生成页面截图…', 0)
    try {
      const target = document.querySelector<HTMLElement>('.principal-shell')
      const ok = await captureElementAsPng(
        target,
        `${state.activeGardenName}-园长数据工作台`,
        isDark ? DARK_PALETTE.canvas : PALETTE.canvas,
      )
      hide()
      if (ok) message.success('已保存当前页面截图')
      else message.warning('未找到可截图的页面区域')
    } catch (err) {
      console.error('[screenshot] capture failed:', err)
      hide()
      message.error('截图生成失败，请重试')
    } finally {
      setCapturing(false)
    }
  }

  if (state.scopeLoading) {
    return (
      <div className="app-shell">
        <div className="app-main">
          <SkeletonRows rows={6} />
        </div>
      </div>
    )
  }

  if (state.scopeError) {
    return (
      <div className="app-shell principal-shell">
        <div className="app-main">
          <Alert
            type="error"
            showIcon
            message="无法进入园长数据工作台"
            description={state.scopeError}
            action={
              <Space>
                <Button onClick={state.refresh}>重试</Button>
                <Button type="primary" onClick={handleLogout}>
                  重新登录
                </Button>
              </Space>
            }
          />
        </div>
      </div>
    )
  }

  return (
    <div className="app-shell principal-shell">
      <a className="skip-link" href="#principal-main">
        跳到主内容
      </a>
      <PrincipalHeader
        activeGardenName={state.activeGardenName}
        scope={state.scope}
        selectedGardenId={state.selectedGardenId}
        dateRange={state.dateRange}
        peakHourLabel={metrics.peakHourLabel}
        isSmallScreen={isSmallScreen}
        capturing={capturing}
        onSwitchGarden={state.switchGarden}
        onSaveScreenshot={() => void handleSaveScreenshot()}
        onOpenReport={() => setReportOpen(true)}
        onRefresh={state.refresh}
        onOpenGlossary={() => setGlossaryOpen(true)}
        onSwitchPlatform={onSwitchPlatform}
        onLogout={handleLogout}
      />

      <main id="principal-main" className="app-main" tabIndex={-1}>
        <div className="cockpit-panel principal-filter-bar">
          <div className="principal-filter-bar__group">
            <Segmented
              aria-label="统计周期快捷切换"
              block={isSmallScreen}
              value={state.preset === 'custom' ? undefined : state.preset}
              onChange={(v) => {
                const next = v as 'today' | '7d' | '30d' | 'month'
                state.setPreset(next)
                state.setDateRange(getPresetRange(next))
                state.setTeacherPage(1)
              }}
              options={[
                { label: '今日', value: 'today' },
                { label: '近 7 天', value: '7d' },
                { label: '近 30 天', value: '30d' },
                { label: '本月', value: 'month' },
              ]}
            />
            <RangePicker
              aria-label="统计周期日期范围"
              className={state.preset === 'custom' ? 'principal-range-picker--active' : undefined}
              value={[dayjs(state.dateRange[0]), dayjs(state.dateRange[1])]}
              allowClear={false}
              onChange={(dates) => {
                if (dates && dates[0] && dates[1]) {
                  state.setPreset('custom')
                  state.setDateRange([dates[0].format('YYYY-MM-DD'), dates[1].format('YYYY-MM-DD')])
                  state.setTeacherPage(1)
                }
              }}
            />
          </div>
          <Segmented
            aria-label="趋势粒度"
            block={isSmallScreen}
            value={state.timeUnit}
            onChange={(v) => state.setTimeUnit(v as TimeUnit)}
            options={[
              { label: '按日', value: 'DAY' },
              { label: '按月', value: 'MONTH' },
              { label: '按年', value: 'YEAR' },
            ]}
          />
        </div>

        {state.loadError && (
          <Alert
            type="warning"
            showIcon
            closable
            message={state.loadError}
            action={
              <Button size="small" onClick={state.refresh}>
                重试
              </Button>
            }
          />
        )}

        <PrincipalKpiStrip
          loading={state.loading}
          organRow={state.organRow}
          classRows={state.classRows}
          onlineCount={state.onlineCount}
          activitySummary={state.activitySummary}
          retention={state.retention}
          totalOutput={metrics.totalOutput}
          teacherActiveRate={metrics.teacherActiveRate}
          parentBindRate={metrics.parentBindRate}
        />

        {state.scope?.canSwitchGarden && (
          <GardenCompareTable
            rows={state.gardenCompareRows}
            selectedGardenId={state.selectedGardenId}
            onSwitchGarden={state.switchGarden}
          />
        )}

        <TrendWorkbenchCard
          trend={state.trend}
          activityTrend={state.activityTrend}
          queryParams={state.queryParams}
          refreshKey={state.refreshKey}
          timeUnit={state.timeUnit}
          loading={state.loading}
          authOnly
          onRefresh={state.refresh}
        />

        <ClassComparisonCard
          rows={state.classRows}
          loading={state.loading}
          onSelectTeacher={(teacherId, teacherName) =>
            state.openTimeline({ teacherId, teacherName } as TeacherDailyStatVO)
          }
          onSelectClass={setSelectedClass}
        />

        <PrincipalModuleBoards
          classRows={state.classRows}
          board={state.moduleBoard}
          loading={state.loading}
          onSelectClass={setSelectedClass}
        />

        <TeacherWorkloadCard
          rows={state.teacherRows}
          total={state.teacherTotal}
          page={state.teacherPage}
          loading={state.teacherLoading}
          error={state.teacherError}
          searchInput={state.teacherSearchInput}
          searchText={state.teacherSearch}
          onSearchInputChange={state.setTeacherSearchInput}
          onSearchCommit={(val) => {
            state.setTeacherSearch(val)
            state.setTeacherPage(1)
          }}
          onPageChange={state.setTeacherPage}
          onRetry={state.retryTeachers}
          onOpenTimeline={(t) => state.openTimeline(t)}
        />

        <ParentEngagementBand
          engagement={state.parentEngagement}
          trend={state.parentTrend}
          loading={state.loading}
          fallbackActiveParents={state.activitySummary?.activeParents ?? 0}
        />
      </main>

      <PrincipalModals
        glossaryOpen={glossaryOpen}
        onCloseGlossary={() => setGlossaryOpen(false)}
        reportOpen={reportOpen}
        onCloseReport={() => setReportOpen(false)}
        activeGardenName={state.activeGardenName}
        dateRange={state.dateRange}
        organRow={state.organRow}
        classRows={state.classRows}
        teacherRows={state.teacherRows}
        parentEngagement={state.parentEngagement}
        timelineTeacher={state.timelineTeacher}
        timelineItems={state.timelineItems}
        timelineLoading={state.timelineLoading}
        timelineError={state.timelineError}
        timelineRange={state.timelineRange}
        onOpenTimeline={state.openTimeline}
        onCloseTimeline={state.closeTimeline}
        selectedClass={selectedClass}
        organId={state.scope?.organId}
        gardenId={state.selectedGardenId}
        onCloseClass={() => setSelectedClass(null)}
      />
    </div>
  )
}

export default PrincipalDashboardView
