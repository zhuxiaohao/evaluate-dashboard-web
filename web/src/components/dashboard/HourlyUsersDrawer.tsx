import { useMemo, useState } from 'react'
import { Drawer, Input, Segmented, Select, Table, type TableProps } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { fetchHourlyActiveUsers } from '../../api/statistics'
import type { HourlyActiveUserVO } from '../../types/statistics'
import { PALETTE } from '../../constants/theme'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'
import { usePagedDrawerQuery } from '../../hooks/usePagedDrawerQuery'
import { displayText, formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import type { ActiveUsersScope } from './ActiveUsersDrawer'
import UserTrajectoryDrawer from './UserTrajectoryDrawer'

type Columns<T> = NonNullable<TableProps<T>['columns']>
type HourlyRole = 'ALL' | 'TEACHER' | 'PARENT'

interface HourlyUsersDrawerProps {
  open: boolean
  onClose: () => void
  statDate?: string
  hour: string
  onHourChange: (hour: string) => void
  scope?: ActiveUsersScope
  scopeLabel?: string
}

const ROLE_COPY: Record<string, string> = {
  TEACHER: '教师',
  PARENT: '家长',
  UNKNOWN: '未分类',
}

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, idx) => {
  const value = String(idx).padStart(2, '0')
  return { label: `${value}:00 ~ ${value}:59`, value }
})

const PAGE_SIZE_OPTIONS = ['10', '20', '50']
const DEFAULT_PAGE_SIZE = 20

function roleTextColor(roleType?: string) {
  if (roleType === 'PARENT') return PALETTE.violet
  if (roleType === 'TEACHER') return PALETTE.teal
  return PALETTE.muted
}

function todayStamp(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 每小时活跃用户明细抽屉：支持小时切换、角色筛选、关键字搜索与分页 */
export default function HourlyUsersDrawer({
  open,
  onClose,
  statDate,
  hour,
  onHourChange,
  scope,
  scopeLabel,
}: HourlyUsersDrawerProps) {
  const [role, setRole] = useState<HourlyRole>('ALL')
  const [trajectoryTarget, setTrajectoryTarget] = useState<{ userId: number; userName?: string } | null>(null)
  const isSmallScreen = useIsSmallScreen()

  const targetDate = statDate || todayStamp()
  const scopeKey = useMemo(() => JSON.stringify(scope ?? {}), [scope])

  const {
    keywordInput,
    setKeywordInput,
    keyword,
    page,
    setPage,
    pageSize,
    setPageSize,
    rows,
    total,
    loading,
    loaded,
    error,
  } = usePagedDrawerQuery<HourlyActiveUserVO>(
    ({ pageNum, pageSize: size, keyword, signal }) => {
      const parsedScope = JSON.parse(scopeKey) as ActiveUsersScope
      return fetchHourlyActiveUsers(
        {
          ...parsedScope,
          statDate: targetDate,
          hour,
          roleType: role === 'ALL' ? undefined : role,
          keyword: keyword || undefined,
          pageNum,
          pageSize: size,
        },
        { signal },
      )
    },
    {
      defaultPageSize: DEFAULT_PAGE_SIZE,
      enabled: open,
      resetKey: `${hour}|${targetDate}|${scopeKey}`,
      queryKey: `${targetDate}|${hour}|${role}|${scopeKey}`,
    },
  )

  const columns = useMemo<Columns<HourlyActiveUserVO>>(() => {
    const base: Columns<HourlyActiveUserVO> = [
      {
        title: '姓名',
        dataIndex: 'userName',
        width: isSmallScreen ? 96 : 124,
        render: (value: string, row) => {
          const canDrill = row.userId != null
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              {canDrill ? (
                <button
                  type="button"
                  onClick={() => setTrajectoryTarget({ userId: row.userId, userName: row.userName })}
                  style={{
                    padding: 0,
                    border: 0,
                    background: 'transparent',
                    color: PALETTE.info,
                    textAlign: 'left',
                    cursor: 'pointer',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {displayText(value)}
                </button>
              ) : (
                <span
                  style={{
                    color: PALETTE.ink,
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {displayText(value)}
                </span>
              )}
              <span style={{ fontSize: 12, color: roleTextColor(row.roleType) }}>
                {ROLE_COPY[row.roleType ?? 'UNKNOWN'] ?? '未分类'}
                {isSmallScreen && row.userPhone ? ` · ${displayText(row.userPhone)}` : ''}
              </span>
            </div>
          )
        },
      },
      {
        title: isSmallScreen ? '操作' : '该小时操作',
        dataIndex: 'pv',
        width: isSmallScreen ? 72 : 104,
        align: 'right',
        render: (value: number) => <span className="tabular-nums">{formatNumber(value)} 次</span>,
      },
    ]
    if (isSmallScreen) {
      return [
        ...base,
        {
          title: '最后活跃',
          dataIndex: 'lastActiveTime',
          width: 90,
          render: (value: string) => <span className="tabular-nums">{displayText(value).slice(11, 19)}</span>,
        },
      ]
    }
    return [
      ...base,
      {
        title: '手机',
        dataIndex: 'userPhone',
        width: 128,
        render: (value: string) => <span className="tabular-nums">{displayText(value)}</span>,
      },
      {
        title: '园所',
        dataIndex: 'gardenName',
        width: 180,
        ellipsis: true,
        render: (value: string) => <span>{displayText(value)}</span>,
      },
      {
        title: '首次活跃',
        dataIndex: 'firstActiveTime',
        width: 150,
        render: (value: string) => <span className="tabular-nums">{displayText(value).slice(0, 19)}</span>,
      },
      {
        title: '最后活跃',
        dataIndex: 'lastActiveTime',
        width: 150,
        render: (value: string) => <span className="tabular-nums">{displayText(value).slice(0, 19)}</span>,
      },
    ]
  }, [isSmallScreen])

  const showSkeleton = loading && !loaded && rows.length === 0

  return (
    <Drawer
      width="min(880px, 100vw)"
      open={open}
      title={`每小时活跃用户明细 · ${hour}时`}
      styles={{ body: { padding: '16px 20px 24px' } }}
      onClose={onClose}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Select
            size="small"
            value={hour}
            onChange={(value) => onHourChange(value)}
            options={HOUR_OPTIONS}
            aria-label="选择小时"
            style={{ width: '100%', maxWidth: 136 }}
          />
          <Segmented
            size="small"
            value={role}
            onChange={(value) => {
              setRole(value as HourlyRole)
              setPage(1)
            }}
            options={[
              { label: '全部', value: 'ALL' },
              { label: '教师', value: 'TEACHER' },
              { label: '家长', value: 'PARENT' },
            ]}
          />
        </div>
        <Input
          allowClear
          size="small"
          prefix={<SearchOutlined />}
          placeholder="按姓名 / 手机号搜索"
          value={keywordInput}
          onChange={(event) => setKeywordInput(event.target.value)}
          aria-label="搜索分时活跃用户"
          style={{ width: isSmallScreen ? '100%' : 210 }}
        />
      </div>

      <div style={{ marginTop: 10, fontSize: 12.5, color: PALETTE.muted, lineHeight: 1.7 }}>
        日期 {targetDate} · 时段 {hour}:00 ~ {hour}:59
        {scopeLabel ? ` · 范围：${scopeLabel}` : ''} · 按行为日志统计该小时内有交互的用户
      </div>

      {error ? (
        <div style={{ marginTop: 16 }}>
          <EmptyBlock title="分时活跃明细加载失败" description={error} compact />
        </div>
      ) : showSkeleton ? (
        <div style={{ marginTop: 16 }}>
          <SkeletonRows rows={5} />
        </div>
      ) : total === 0 && !loading ? (
        <div style={{ marginTop: 16 }}>
          <EmptyBlock
            title={keyword ? '未找到匹配的活跃用户' : '该小时暂无活跃用户'}
            description={
              keyword ? '试试其他姓名或手机号关键字，或清空搜索查看全部' : '该时段内没有收到用户的行为上报'
            }
            compact
          />
        </div>
      ) : (
        <div style={{ marginTop: 12 }}>
          <Table<HourlyActiveUserVO>
            rowKey={(row) => `${row.roleType ?? 'UNKNOWN'}-${row.userId}`}
            size="small"
            loading={loading}
            dataSource={rows}
            columns={columns}
            scroll={{ x: isSmallScreen ? 'max-content' : 820 }}
            pagination={{
              current: page,
              pageSize,
              total,
              size: isSmallScreen ? 'small' : 'default',
              showSizeChanger: true,
              pageSizeOptions: PAGE_SIZE_OPTIONS,
              showTotal: (value) => `共 ${formatNumber(value)} 人`,
              onChange: (nextPage, nextPageSize) => {
                setPage(nextPage)
                setPageSize(nextPageSize)
              },
            }}
          />
        </div>
      )}
      <UserTrajectoryDrawer
        open={Boolean(trajectoryTarget)}
        userId={trajectoryTarget?.userId ?? null}
        userName={trajectoryTarget?.userName}
        onClose={() => setTrajectoryTarget(null)}
      />
    </Drawer>
  )
}
