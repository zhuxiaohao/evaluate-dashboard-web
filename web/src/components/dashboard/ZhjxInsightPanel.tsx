import { Tag } from 'antd'
import { BookOutlined } from '@ant-design/icons'
import { CSS_PALETTE } from '../../constants/theme'
import type { OrganMatrixRowVO, OrganModuleStatsQuery } from '../../types/statistics'
import ZhjxUsageTabs from './ZhjxUsageTabs'

interface ZhjxInsightPanelProps {
  queryParams: OrganModuleStatsQuery
  onSelectOrgan?: (organ: OrganMatrixRowVO) => void
}

/** 健康诊断页内嵌「智慧教学使用明细」懒加载诊断面板 */
export default function ZhjxInsightPanel({ queryParams, onSelectOrgan }: ZhjxInsightPanelProps) {
  return (
    <div className="cockpit-panel">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">
            <BookOutlined style={{ color: CSS_PALETTE.info, marginRight: 6 }} />
            智慧教学使用明细诊断
            <Tag color="blue" style={{ marginLeft: 8, fontWeight: 400 }}>
              内容结构 · 园所 · 教师 · 时段 · 流水
            </Tag>
          </div>
          <div className="cockpit-panel__subtitle">
            随顶部筛选条件实时统计哪些园所、哪些老师在什么时间使用智慧教学课程与课件及停留时长
          </div>
        </div>
      </div>

      <ZhjxUsageTabs queryParams={queryParams} active onSelectOrgan={onSelectOrgan} />
    </div>
  )
}
