import { Alert, Button, Drawer, Modal, Space, Tag, Timeline, Tooltip, Typography } from 'antd'
import { PRINCIPAL_GLOSSARY_ITEMS } from '../../../constants/principalGlossary'
import { CSS_PALETTE } from '../../../constants/theme'
import type {
  ClassSummaryVO,
  OrganMatrixRowVO,
  ParentEngagementVO,
  TeacherDailyStatVO,
  TeacherTimelineItemVO,
} from '../../../types/statistics'
import { ClassStudentDrawer } from '../../dashboard/ClassStudentDrawer'
import { EmptyBlock, SkeletonRows } from '../../ui/StateBlocks'
import PrincipalMonthlyReportModal from '../PrincipalMonthlyReportModal'
import { getPresetRange } from '../utils/principalMetrics'

const { Text } = Typography

interface PrincipalModalsProps {
  glossaryOpen: boolean
  onCloseGlossary: () => void
  reportOpen: boolean
  onCloseReport: () => void
  activeGardenName: string
  dateRange: [string, string]
  organRow: OrganMatrixRowVO | null
  classRows: ClassSummaryVO[]
  teacherRows: TeacherDailyStatVO[]
  parentEngagement: ParentEngagementVO | null
  timelineTeacher: TeacherDailyStatVO | null
  timelineItems: TeacherTimelineItemVO[]
  timelineLoading: boolean
  timelineError: string | null
  timelineRange: [string, string]
  onOpenTimeline: (teacher: TeacherDailyStatVO, range?: [string, string]) => void
  onCloseTimeline: () => void
  selectedClass: ClassSummaryVO | null
  organId?: number
  gardenId?: number
  onCloseClass: () => void
}

/** 园长工作台弹窗与抽屉集合 */
export default function PrincipalModals({
  glossaryOpen,
  onCloseGlossary,
  reportOpen,
  onCloseReport,
  activeGardenName,
  dateRange,
  organRow,
  classRows,
  teacherRows,
  parentEngagement,
  timelineTeacher,
  timelineItems,
  timelineLoading,
  timelineError,
  timelineRange,
  onOpenTimeline,
  onCloseTimeline,
  selectedClass,
  organId,
  gardenId,
  onCloseClass,
}: PrincipalModalsProps) {
  return (
    <>
      <Drawer
        title="指标口径（园长版）"
        open={glossaryOpen}
        onClose={onCloseGlossary}
        width="min(480px, 100vw)"
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          {PRINCIPAL_GLOSSARY_ITEMS.map((item) => (
            <div key={item.term} className="principal-glossary-item">
              <Text strong>{item.term}</Text>
              <div style={{ marginTop: 4, color: CSS_PALETTE.slate }}>{item.plainMeaning}</div>
              {item.formula && (
                <div style={{ marginTop: 4, fontSize: 12, color: CSS_PALETTE.brand }}>
                  公式：{item.formula}
                </div>
              )}
              <div style={{ marginTop: 2, fontSize: 12.5, color: CSS_PALETTE.muted }}>
                来源：{item.source}
              </div>
            </div>
          ))}
        </Space>
      </Drawer>

      <Modal
        title={timelineTeacher ? `${timelineTeacher.teacherName} · 周期操作流水` : '操作流水'}
        open={Boolean(timelineTeacher)}
        destroyOnHidden
        onCancel={onCloseTimeline}
        footer={null}
        width="min(680px, calc(100vw - 24px))"
        styles={{ body: { maxHeight: '65vh', overflowY: 'auto', paddingTop: 12 } }}
      >
        <Space direction="vertical" size="middle" style={{ width: '100%' }}>
          <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
            <Text type="secondary" style={{ fontSize: 12.5 }}>
              查询区间：{timelineRange[0]} 至 {timelineRange[1]} · 共 {timelineItems.length} 条
            </Text>
            {timelineTeacher && (
              <Space size={6}>
                <Button size="small" onClick={() => onOpenTimeline(timelineTeacher, getPresetRange('7d'))}>
                  近 7 天
                </Button>
                <Button size="small" onClick={() => onOpenTimeline(timelineTeacher, getPresetRange('30d'))}>
                  近 30 天
                </Button>
              </Space>
            )}
          </Space>
          {timelineError ? (
            <Alert
              type="error"
              showIcon
              message={timelineError}
              action={
                timelineTeacher ? (
                  <Button size="small" onClick={() => onOpenTimeline(timelineTeacher, timelineRange)}>
                    重试
                  </Button>
                ) : undefined
              }
            />
          ) : timelineLoading ? (
            <SkeletonRows rows={4} />
          ) : timelineItems.length === 0 ? (
            <EmptyBlock
              title="该教师选定周期内暂无操作记录"
              description="可切换为「近 30 天」扩大查询范围"
              compact
            />
          ) : (
            <Timeline
              items={timelineItems.slice(0, 80).map((item, idx) => ({
                key: `${item.actionTime ?? ''}-${idx}`,
                children: (
                  <div>
                    <Space size="small" wrap>
                      <Tag color="processing">{item.moduleName || '系统'}</Tag>
                      <Text strong>{item.actionType}</Text>
                      <Tooltip title={item.actionTime}>
                        <Text type="secondary" style={{ fontSize: 12 }}>
                          {item.actionTime}
                        </Text>
                      </Tooltip>
                    </Space>
                    {(item.title || item.detail) && (
                      <div
                        style={{
                          fontSize: 12.5,
                          color: CSS_PALETTE.slate,
                          marginTop: 2,
                          wordBreak: 'break-word',
                        }}
                      >
                        {item.title || item.detail}
                      </div>
                    )}
                  </div>
                ),
              }))}
            />
          )}
        </Space>
      </Modal>

      <ClassStudentDrawer
        cls={selectedClass}
        organId={organId}
        gardenId={gardenId}
        startDate={dateRange[0]}
        endDate={dateRange[1]}
        authOnly
        onClose={onCloseClass}
      />

      <PrincipalMonthlyReportModal
        open={reportOpen}
        gardenName={activeGardenName}
        dateRange={dateRange}
        organRow={organRow}
        classRows={classRows}
        teacherRows={teacherRows}
        parentEngagement={parentEngagement}
        onClose={onCloseReport}
      />
    </>
  )
}
