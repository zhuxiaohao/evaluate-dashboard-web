import { useMemo } from 'react'
import { Progress, Space, Tag, Tooltip } from 'antd'
import type { ClassSummaryVO } from '../../types/statistics'
import { PALETTE, CSS_PALETTE } from '../../constants/theme'
import { formatNumber } from '../../utils/format'
import { EmptyBlock } from '../ui/StateBlocks'

interface Prescription {
  cls: ClassSummaryVO
  items: Array<{ label: string; detail: string; priority: 'high' | 'medium' | 'low' }>
  bindRate: number
}

function buildPrescriptions(rows: ClassSummaryVO[]): Prescription[] {
  return rows
    .map((cls) => {
      const items: Prescription['items'] = []
      const studentCount = Number(cls.studentCount || 0)
      const bindRate = studentCount > 0 ? (Number(cls.boundStudentCount || 0) / studentCount) * 100 : 0

      if (bindRate < 60) {
        items.push({
          label: '家长绑定偏低',
          detail: `绑定率 ${bindRate.toFixed(0)}%，建议班主任逐一联系未绑定家长完成绑定`,
          priority: 'high',
        })
      }
      const uncovered = Math.max(0, studentCount - Number(cls.gcjlCoveredStudents || 0))
      if (studentCount > 0 && uncovered > studentCount * 0.4) {
        items.push({
          label: '观察覆盖不足',
          detail: `约 ${formatNumber(uncovered)} 名幼儿本周期无观察记录，建议优先补观察`,
          priority: 'medium',
        })
      }
      const pages = Number(cls.jncPageCount || 0)
      const edited = Number(cls.jncEditedPages || 0)
      if (pages > 0 && edited < pages * 0.7) {
        items.push({
          label: '档案待编辑',
          detail: `${formatNumber(Math.max(0, pages - edited))} 页档案未编辑，建议安排补录`,
          priority: 'medium',
        })
      }
      if (Number(cls.gcjlCount || 0) > 0 && Number(cls.gcjlAiUseCount || 0) === 0) {
        items.push({
          label: 'AI 辅教未启用',
          detail: '已有观察记录，未使用智能辅教（可提示教师使用润色功能）',
          priority: 'low',
        })
      }
      return { cls, items, bindRate }
    })
    .filter((p) => p.items.length > 0)
    .sort((a, b) => {
      const weight = { high: 3, medium: 2, low: 1 }
      const aw = Math.max(0, ...a.items.map((i) => weight[i.priority]))
      const bw = Math.max(0, ...b.items.map((i) => weight[i.priority]))
      return bw - aw || a.bindRate - b.bindRate
    })
}

/** NF-04 班级保教处方：基于班级四维数据生成可照做的下一步建议 */
export default function ClassPrescriptionCard({ rows }: { rows: ClassSummaryVO[] }) {
  const prescriptions = useMemo(() => buildPrescriptions(rows), [rows])

  return (
    <div className="cockpit-panel class-prescription">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">班级保教建议</div>
          <div className="cockpit-panel__subtitle">
            基于家长绑定、观察覆盖、档案编辑与 AI 使用情况，自动生成待办建议 · 共 {prescriptions.length}{' '}
            个班级需关注
          </div>
        </div>
      </div>
      {prescriptions.length === 0 ? (
        <EmptyBlock title="各班保教指标均衡，暂无待办建议" compact />
      ) : (
        <Space direction="vertical" size={10} style={{ width: '100%' }}>
          {prescriptions.slice(0, 12).map(({ cls, items, bindRate }) => (
            <div key={`${cls.gardenId}-${cls.classId}`} className="class-prescription__item">
              <div className="class-prescription__head">
                <strong style={{ color: CSS_PALETTE.ink }}>{cls.className || `班级#${cls.classId}`}</strong>
                <Tooltip title="已绑定家长幼儿数 / 在班幼儿数">
                  <span className="class-prescription__bind">
                    绑定率 {bindRate.toFixed(0)}%
                    <Progress
                      aria-label={`${cls.className || `班级#${cls.classId}`}家长绑定率`}
                      percent={Math.round(bindRate)}
                      showInfo={false}
                      size="small"
                      strokeColor={bindRate >= 60 ? PALETTE.success : PALETTE.warning}
                      style={{ width: 72, marginInlineStart: 8 }}
                    />
                  </span>
                </Tooltip>
              </div>
              <div className="class-prescription__items">
                {items.map((it) => (
                  <div key={it.label} className="class-prescription__advice">
                    <Tag
                      color={
                        it.priority === 'high' ? 'error' : it.priority === 'medium' ? 'warning' : 'processing'
                      }
                    >
                      {it.label}
                    </Tag>
                    <span>{it.detail}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </Space>
      )}
    </div>
  )
}
