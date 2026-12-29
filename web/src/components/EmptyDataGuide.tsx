import { Alert, Button, Space, Tag } from 'antd'
import { DatabaseOutlined, ReloadOutlined } from '@ant-design/icons'

export interface EmptyDataGuideProps {
  loading: boolean
  /** 宽表数据与实时明细是否都为空 */
  isEmpty: boolean
  /** 当前是否有筛选条件（有筛选时属于正常空结果） */
  hasFilter: boolean
  onRefresh: () => void
  onResetFilters: () => void
}

export default function EmptyDataGuide({
  loading,
  isEmpty,
  hasFilter,
  onRefresh,
  onResetFilters,
}: EmptyDataGuideProps) {
  if (loading || !isEmpty) return null

  if (hasFilter) {
    return (
      <Alert
        className="empty-data-guide"
        type="info"
        showIcon
        message="当前筛选范围内没有数据"
        description="这是正常的空结果。可以清空筛选后查看全盘数据。"
        action={
          <Button size="small" onClick={onResetFilters}>
            清空筛选
          </Button>
        }
      />
    )
  }

  return (
    <Alert
      className="empty-data-guide"
      type="warning"
      showIcon
      icon={<DatabaseOutlined />}
      message="统计汇总数据可能尚未同步"
      description={
        <div className="empty-data-guide__body">
          <div>
            部分趋势、漏斗与负责人汇总来源于每日汇总统计，且仅覆盖近期已完成统计的日期（不含今日）。
            汇总为空时，对应图表将暂不显示数据。
          </div>
          <div className="empty-data-guide__steps">
            <Space size={6} wrap>
              <Tag bordered={false}>1 · 点击「刷新」确认是否为临时缓存</Tag>
              <Tag bordered={false}>
                2 · 联系管理员在「大屏与系统管理 → 数据同步与运维」重新同步近 7 日数据
              </Tag>
              <Tag bordered={false}>3 · 同步完成后自动更新近期数据（不含今日）</Tag>
            </Space>
          </div>
        </div>
      }
      action={
        <Button size="small" icon={<ReloadOutlined />} onClick={onRefresh}>
          刷新
        </Button>
      }
    />
  )
}
