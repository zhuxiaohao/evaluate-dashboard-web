import { useRef, useState } from 'react'
import { Alert, Button, Drawer, Space, Tabs } from 'antd'
import { MODULES, MODULE_KEYS } from '../../constants/modules'
import { displayText } from '../../utils/format'
import OrganActivityTab from '../organ-drawer/OrganActivityTab'
import OrganBriefModal from '../organ-drawer/OrganBriefModal'
import OrganFollowUpTab from '../organ-drawer/OrganFollowUpTab'
import OrganParentTab from '../organ-drawer/OrganParentTab'
import TeacherTimelineDrawer from '../organ-drawer/TeacherTimelineDrawer'
import OrganHeroHeader from './components/OrganHeroHeader'
import { useOrganBriefPrint } from './hooks/useOrganBriefPrint'
import { useOrganDetailData } from './hooks/useOrganDetailData'
import ModuleDetailTab from './tabs/ModuleDetailTab'
import TeachersTab from './tabs/TeachersTab'
import type { DrawerTabKey, OrganDetailDrawerProps } from './types'
import '../../styles/cockpit.css'

/** 园所详情诊断抽屉主外壳 */
export function OrganDetailDrawer({
  organ,
  timeUnit,
  startDate,
  endDate,
  refreshKey = 0,
  onClose,
  onSwitchGarden,
  onFollowUpSubmitted,
}: OrganDetailDrawerProps) {
  const [briefOpen, setBriefOpen] = useState(false)
  useOrganBriefPrint(briefOpen)

  const state = useOrganDetailData({ organ, timeUnit, startDate, endDate, refreshKey })
  const openTimelineRef = useRef(state.handleOpenTimeline)
  openTimelineRef.current = state.handleOpenTimeline

  const drawerTitle = organ
    ? (() => {
        const organLabel = displayText(organ.organName)
        const gardenRaw = organ.gardenName || organ.gardenNames
        const gardenLabel = gardenRaw ? displayText(gardenRaw) : ''
        return gardenLabel && gardenLabel !== '-' && gardenLabel !== organLabel
          ? `[#${organ.organId}] ${organLabel} - ${gardenLabel}`
          : `[#${organ.organId}] ${organLabel}`
      })()
    : ''

  const tabItems = [
    ...MODULE_KEYS.map((key) => ({
      key,
      label: <span data-testid={`organ-tab-${key}`}>{MODULES[key].label}</span>,
    })),
    { key: 'teachers', label: <span data-testid="organ-tab-teachers">教师活跃与行为明细</span> },
    { key: 'activity', label: <span data-testid="organ-tab-activity">实测活跃与分时</span> },
    { key: 'parent', label: <span data-testid="organ-tab-parent">家长参与</span> },
    { key: 'followUp', label: <span data-testid="organ-tab-followUp">跟进记录</span> },
  ]

  return (
    <Drawer
      width="min(860px, 100vw)"
      open={Boolean(organ)}
      title={drawerTitle}
      rootClassName="organ-detail-drawer-root"
      onClose={() => {
        state.resetOnClose()
        setBriefOpen(false)
        onClose()
      }}
    >
      <div data-testid="organ-detail-drawer">
        {organ && (
          <OrganHeroHeader
            organ={organ}
            benchmark={state.benchmark}
            siblingGardens={state.siblingGardens}
            organOnlineCount={state.organOnlineCount}
            onOpenBrief={() => setBriefOpen(true)}
            onSwitchGarden={onSwitchGarden}
          />
        )}

        <Tabs
          className="drawer-tabs"
          activeKey={state.detailTab}
          onChange={(key) => state.setDetailTab(key as DrawerTabKey)}
          items={tabItems}
        />
        {state.headerError && (
          <Alert
            type="warning"
            showIcon
            message={state.headerError}
            action={
              <Button size="small" onClick={state.retryHeader}>
                重试
              </Button>
            }
            style={{ marginBottom: 12 }}
          />
        )}
        {state.tabError && (
          <Alert
            type="error"
            showIcon
            message={state.tabError}
            action={
              <Button size="small" onClick={state.retryTab}>
                重试
              </Button>
            }
            style={{ marginBottom: 12 }}
          />
        )}

        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          {state.detailTab === 'followUp' ? (
            <OrganFollowUpTab
              key={state.organKey}
              organId={organ?.organId ?? 0}
              gardenId={organ?.gardenId}
              followUpLoading={state.followUpLoading}
              followUpError={state.followUpError}
              followUpList={state.followUpList}
              setFollowUpList={state.setFollowUpList}
              onFollowUpSubmitted={onFollowUpSubmitted}
            />
          ) : state.detailTab === 'parent' ? (
            <OrganParentTab
              parentLoading={state.parentLoading}
              parentEngagement={state.parentEngagement}
              parentTrend={state.parentTrend}
              error={state.tabError}
            />
          ) : state.detailTab === 'activity' ? (
            <OrganActivityTab
              organActLoading={state.organActLoading}
              organActSummary={state.organActSummary}
              organHourly={state.organHourly}
              endDate={endDate}
            />
          ) : state.detailTab === 'teachers' ? (
            <TeachersTab
              organ={organ}
              timeUnit={timeUnit}
              startDate={startDate}
              endDate={endDate}
              teacherRows={state.teacherRows}
              teacherTotal={state.teacherTotal}
              teacherPageNum={state.teacherPageNum}
              teacherLoading={state.teacherLoading}
              teacherSearchInput={state.teacherSearchInput}
              teacherSearchName={state.teacherSearchName}
              error={state.tabError}
              onSearchInputChange={state.setTeacherSearchInput}
              onSearchCommit={(val) => {
                state.setTeacherSearchName(val)
                state.setTeacherPageNum(1)
              }}
              onPageChange={state.setTeacherPageNum}
              openTimelineRef={openTimelineRef}
            />
          ) : (
            <ModuleDetailTab
              detailTab={state.detailTab}
              organ={organ}
              startDate={startDate}
              endDate={endDate}
              detailRows={state.detailRows}
              activityRows={state.activityRows}
              loading={state.loading}
              error={state.tabError}
              jncArchiveVersion={state.jncArchiveVersion}
              onJncArchiveVersionChange={state.setJncArchiveVersion}
              zhjxSubMode={state.zhjxSubMode}
              onZhjxSubModeChange={state.setZhjxSubMode}
              onSelectTeacher={(t) => state.handleOpenTimeline(t)}
            />
          )}
        </Space>

        <TeacherTimelineDrawer
          teacher={state.selectedTeacher}
          items={state.timelineItems}
          range={state.timelineRange}
          loading={state.timelineLoading}
          error={state.timelineError}
          hasGlobalDate={Boolean(startDate || endDate)}
          onClose={state.closeTimeline}
          onQuickRange={(days) => {
            if (state.selectedTeacher) state.handleOpenTimeline(state.selectedTeacher, days)
          }}
        />

        <OrganBriefModal
          organ={organ}
          timeUnit={timeUnit}
          startDate={startDate}
          endDate={endDate}
          open={briefOpen}
          onClose={() => setBriefOpen(false)}
        />
      </div>
    </Drawer>
  )
}

export default OrganDetailDrawer
