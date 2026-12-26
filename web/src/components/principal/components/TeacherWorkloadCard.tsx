import { useMemo } from 'react'
import { Alert, Button, Input, Table, Tooltip, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { CSS_PALETTE } from '../../../constants/theme'
import type { TeacherDailyStatVO } from '../../../types/statistics'
import { formatNumber } from '../../../utils/format'
import { EmptyBlock, SkeletonRows } from '../../ui/StateBlocks'

const { Text } = Typography

interface TeacherWorkloadCardProps {
  rows: TeacherDailyStatVO[]
  total: number
  page: number
  loading: boolean
  error: string | null
  searchInput: string
  searchText: string
  onSearchInputChange: (val: string) => void
  onSearchCommit: (val: string) => void
  onPageChange: (page: number) => void
  onRetry: () => void
  onOpenTimeline: (teacher: TeacherDailyStatVO) => void
}

/** 园长工作台教师工作量与实测活跃明细表 */
export default function TeacherWorkloadCard({
  rows,
  total,
  page,
  loading,
  error,
  searchInput,
  searchText,
  onSearchInputChange,
  onSearchCommit,
  onPageChange,
  onRetry,
  onOpenTimeline,
}: TeacherWorkloadCardProps) {
  const columns = useMemo<ColumnsType<TeacherDailyStatVO>>(
    () => [
      {
        title: '教师姓名',
        dataIndex: 'teacherName',
        key: 'teacherName',
        width: 120,
        fixed: 'left',
        render: (val: string) => <Text strong>{val || '未命名教师'}</Text>,
      },
      {
        title: '所带班级',
        dataIndex: 'classNames',
        key: 'classNames',
        width: 150,
        ellipsis: true,
        render: (v: string) => (
          <Tooltip title={v || undefined}>
            <Text type="secondary">{v || '—'}</Text>
          </Tooltip>
        ),
      },
      {
        title: '登录次数',
        dataIndex: 'loginCount',
        key: 'loginCount',
        width: 96,
        align: 'right',
        sorter: (a, b) => (a.loginCount ?? 0) - (b.loginCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '实测活跃时长',
        dataIndex: 'realActiveMinutes',
        key: 'realActiveMinutes',
        width: 120,
        align: 'right',
        sorter: (a, b) => (a.realActiveMinutes ?? 0) - (b.realActiveMinutes ?? 0),
        render: (v: number) => {
          const minutes = Number(v || 0)
          return (
            <span
              className="tabular-nums"
              style={{ color: minutes > 0 ? CSS_PALETTE.ink : CSS_PALETTE.muted }}
            >
              {minutes.toFixed(1)} 分钟
            </span>
          )
        },
      },
      {
        title: '操作合计',
        dataIndex: 'totalOps',
        key: 'totalOps',
        width: 96,
        align: 'right',
        sorter: (a, b) => (a.totalOps ?? 0) - (b.totalOps ?? 0),
        render: (v: number) => (
          <Text strong className="tabular-nums">
            {formatNumber(v)}
          </Text>
        ),
      },
      {
        title: '智慧教学',
        dataIndex: 'zhjxCount',
        key: 'zhjxCount',
        width: 92,
        align: 'right',
        sorter: (a, b) => (a.zhjxCount ?? 0) - (b.zhjxCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '童影拾光',
        dataIndex: 'tysgRecordCount',
        key: 'tysgRecordCount',
        width: 92,
        align: 'right',
        sorter: (a, b) => (a.tysgRecordCount ?? 0) - (b.tysgRecordCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '成长档案',
        dataIndex: 'jncPageCount',
        key: 'jncPageCount',
        width: 92,
        align: 'right',
        sorter: (a, b) => (a.jncPageCount ?? 0) - (b.jncPageCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '观察记录',
        dataIndex: 'gcjlCount',
        key: 'gcjlCount',
        width: 92,
        align: 'right',
        sorter: (a, b) => (a.gcjlCount ?? 0) - (b.gcjlCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: 'AI 辅教',
        dataIndex: 'aiUseCount',
        key: 'aiUseCount',
        width: 86,
        align: 'right',
        sorter: (a, b) => (a.aiUseCount ?? 0) - (b.aiUseCount ?? 0),
        render: (v: number) => <span className="tabular-nums">{formatNumber(v ?? 0)}</span>,
      },
      {
        title: '高频操作',
        dataIndex: 'primaryAction',
        key: 'primaryAction',
        width: 120,
        ellipsis: true,
        render: (v: string) => (
          <Tooltip title={v || undefined}>
            <Text type="secondary">{v || '—'}</Text>
          </Tooltip>
        ),
      },
      {
        title: '首次登录',
        dataIndex: 'firstLoginTime',
        key: 'firstLoginTime',
        width: 110,
        render: (v: string) => <Text type="secondary">{v || '—'}</Text>,
      },
      {
        title: '最近活跃',
        dataIndex: 'lastActiveTime',
        key: 'lastActiveTime',
        width: 110,
        render: (v: string) => <Text type="secondary">{v || '—'}</Text>,
      },
      {
        title: '操作',
        key: 'action',
        width: 90,
        fixed: 'right',
        render: (_, record) => (
          <Button size="small" type="link" onClick={() => onOpenTimeline(record)}>
            查看行为明细
          </Button>
        ),
      },
    ],
    [onOpenTimeline],
  )

  return (
    <div className="cockpit-panel">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">教师工作量与实测活跃明细</div>
          <div className="cockpit-panel__subtitle">共 {total} 名教师 · 点击“行为明细”可查看每日操作流水</div>
        </div>
        <Input.Search
          aria-label="搜索教师姓名"
          allowClear
          placeholder="搜索教师姓名"
          value={searchInput}
          onChange={(e) => {
            onSearchInputChange(e.target.value)
            if (!e.target.value) onSearchCommit('')
          }}
          onSearch={(val) => onSearchCommit(val.trim())}
          style={{ width: '100%', maxWidth: 220 }}
        />
      </div>
      {error ? (
        <Alert
          type="error"
          showIcon
          message={error}
          action={
            <Button size="small" onClick={onRetry}>
              重试
            </Button>
          }
        />
      ) : loading ? (
        <SkeletonRows rows={5} />
      ) : rows.length === 0 ? (
        <EmptyBlock
          title={searchText.trim() ? `未找到匹配“${searchText.trim()}”的教师` : '暂无教师使用明细'}
          description={searchText.trim() ? '可清空搜索词后查看全部教师' : '选定周期内暂无教师产生操作记录'}
          compact
          action={
            searchText.trim() ? (
              <Button
                size="small"
                onClick={() => {
                  onSearchInputChange('')
                  onSearchCommit('')
                }}
              >
                清空搜索
              </Button>
            ) : undefined
          }
        />
      ) : (
        <Table<TeacherDailyStatVO>
          rowKey={(r) => `${r.teacherId}-${r.gardenId ?? 0}`}
          size="small"
          columns={columns}
          dataSource={rows}
          scroll={{ x: 1020 }}
          pagination={{ current: page, pageSize: 10, total, showSizeChanger: false, onChange: onPageChange }}
        />
      )}
    </div>
  )
}
