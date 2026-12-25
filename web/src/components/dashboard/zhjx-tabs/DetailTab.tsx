import { Alert, Table } from 'antd'
import type { TableProps } from 'antd'
import type { ZhjxHourlyHeatmapVO, ZhjxHourlyVO, ZhjxUsageRecordVO } from '../../../types/statistics'
import { EmptyBlock, SkeletonRows } from '../../ui/StateBlocks'
import { useEChart, type EChartOption } from '../echarts'

interface DetailTabProps {
  mode: 'hourly' | 'records'
  isMobile: boolean
  hourly: ZhjxHourlyVO[]
  hourlyHeatmap: ZhjxHourlyHeatmapVO | null
  hourlyViewMode: 'all' | 'workdayWeekend' | 'heatmap'
  hourlyLoading: boolean
  hourlyError: string | null
  hourlyChartOption: EChartOption
  records: ZhjxUsageRecordVO[]
  recordsTotal: number
  recordPage: number
  recordsLoading: boolean
  recordsError: string | null
  recordColumns: TableProps<ZhjxUsageRecordVO>['columns']
  onRecordPageChange: (page: number) => void
}

/** 智慧教学明细类页签（时段分布图 / 访问流水表） */
export default function DetailTab(props: DetailTabProps) {
  const hourlyChartRef = useEChart(props.hourlyChartOption)

  if (props.mode === 'hourly') {
    if (props.hourlyError) return <Alert type="error" showIcon message={props.hourlyError} />
    if (props.hourlyLoading) return <SkeletonRows rows={4} />
    const emptyAll =
      props.hourlyViewMode === 'all' && !props.hourly.some((h) => h.clickCount > 0 || h.durationSeconds > 0)
    const emptyHeat =
      props.hourlyViewMode !== 'all' &&
      (!props.hourlyHeatmap ||
        !(props.hourlyHeatmap.heatmap || []).some((h) => h.clickCount > 0 || h.durationSeconds > 0))
    if (emptyAll || emptyHeat) {
      return <EmptyBlock title="暂无时段分布数据" description="当前筛选范围内暂无智慧教学访问记录" compact />
    }
    return <div ref={hourlyChartRef} style={{ width: '100%', height: props.isMobile ? 240 : 280 }} />
  }

  return props.recordsError ? (
    <Alert type="error" showIcon message={props.recordsError} />
  ) : (
    <Table
      size="small"
      rowKey={(r, idx) => `${r.id ?? r.behaviorTime ?? 'rec'}-${idx}`}
      loading={props.recordsLoading}
      dataSource={props.records}
      columns={props.recordColumns}
      scroll={{ x: 700 }}
      pagination={{
        current: props.recordPage,
        pageSize: 15,
        total: props.recordsTotal,
        showSizeChanger: false,
        onChange: props.onRecordPageChange,
      }}
    />
  )
}
