import { Alert, Button, Drawer, Tag, Timeline } from 'antd'
import { APP_COLOR_MAP } from '../../constants/modules'
import { CSS_PALETTE } from '../../constants/theme'
import type { TeacherDailyStatVO, TeacherTimelineItemVO } from '../../types/statistics'
import { displayText } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'

interface TeacherTimelineDrawerProps {
  teacher: TeacherDailyStatVO | null
  items: TeacherTimelineItemVO[]
  range: [string, string] | null
  loading: boolean
  error: string | null
  hasGlobalDate: boolean
  onClose: () => void
  onQuickRange: (days: 7 | 30) => void
}

/** 单教师教研行为时间轴抽屉（从 OrganDetailDrawer 拆出，见 issues/77 B-3） */
export default function TeacherTimelineDrawer({
  teacher,
  items,
  range,
  loading,
  error,
  hasGlobalDate,
  onClose,
  onQuickRange,
}: TeacherTimelineDrawerProps) {
  return (
    <Drawer
      title={`${displayText(teacher?.teacherName)} · 教研行为时间轴`}
      width="min(420px, 100vw)"
      open={!!teacher}
      zIndex={1300}
      onClose={onClose}
    >
      <div style={{ marginBottom: 12, fontSize: 12, color: CSS_PALETTE.muted }}>
        记录该教师在选定周期内于各大业务模块的具体操作流水与时间点。
        {range && (
          <div style={{ marginTop: 6, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Tag
              bordered={false}
              style={{
                color: CSS_PALETTE.brand,
                background: 'var(--brand-soft)',
              }}
            >
              {range[0]} ~ {range[1]}
              {!hasGlobalDate ? '（默认近30天）' : ''}
            </Tag>
            {teacher && (
              <>
                <Button size="small" onClick={() => onQuickRange(7)}>
                  近7天
                </Button>
                <Button size="small" onClick={() => onQuickRange(30)}>
                  近30天
                </Button>
              </>
            )}
          </div>
        )}
      </div>
      {loading ? (
        <SkeletonRows rows={4} live />
      ) : error ? (
        <Alert type="error" showIcon message="行为时间轴加载失败" description={error} />
      ) : items.length === 0 ? (
        <EmptyBlock
          title="暂无详细流水记录"
          description="该教师在选定时间范围内没有更细颗粒度的动作日志"
          compact
        />
      ) : (
        <Timeline
          mode="left"
          items={items.map((item) => ({
            label: item.actionTime,
            color:
              (item.appCode !== undefined ? APP_COLOR_MAP[item.appCode] : undefined) ?? CSS_PALETTE.muted,
            children: (
              <div style={{ marginBottom: 8 }}>
                <div style={{ fontWeight: 600, color: CSS_PALETTE.ink, fontSize: 12.5 }}>
                  <Tag style={{ marginInlineEnd: 4 }}>{item.moduleName}</Tag> {item.title}
                </div>
                <div style={{ fontSize: 12.5, color: CSS_PALETTE.muted, marginTop: 2 }}>{item.detail}</div>
              </div>
            ),
          }))}
        />
      )}
    </Drawer>
  )
}
