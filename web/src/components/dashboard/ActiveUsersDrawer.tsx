import { useMemo, useState } from 'react'
import { Button, Drawer, Input, Segmented, Table, Tooltip, type TableProps } from 'antd'
import { HistoryOutlined, RightOutlined, SearchOutlined } from '@ant-design/icons'
import { fetchActiveUserDetail } from '../../api/statistics'
import type { ActiveUserRange, UserActiveDetailVO } from '../../types/statistics'
import { PALETTE } from '../../constants/theme'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'
import { usePagedDrawerQuery } from '../../hooks/usePagedDrawerQuery'
import { asNumber, displayText, formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import UserTrajectoryDrawer from './UserTrajectoryDrawer'

type Columns<T> = NonNullable<TableProps<T>['columns']>
type ActiveRole = 'ALL' | 'TEACHER' | 'PARENT'
type ActiveSortField = 'activeDays' | 'loginCount' | 'durationMinutes'
type ActiveSortOrder = 'ascend' | 'descend'

export interface ActiveUsersScope {
  organId?: number
  gardenId?: number
  salesperson?: string
  cityName?: string
  organName?: string
  gardenName?: string
}

interface ActiveUsersDrawerProps {
  open: boolean
  onClose: () => void
  range: ActiveUserRange
  statDate?: string
  scope?: ActiveUsersScope
  /** 顶部筛选文案，仅用于副标题说明 */
  scopeLabel?: string
}

const RANGE_COPY: Record<ActiveUserRange, { title: string; days: number; hint: string }> = {
  DAY: { title: '日活', days: 0, hint: '统计日当天去重' },
  WEEK: { title: '周活', days: 6, hint: '截至统计日近 7 天去重' },
  MONTH: { title: '月活', days: 29, hint: '截至统计日近 30 天去重' },
}

const ROLE_COPY: Record<string, string> = {
  TEACHER: '教师',
  PARENT: '家长',
  UNKNOWN: '未分类',
}

const PAGE_SIZE_OPTIONS = ['10', '20', '50']
const DEFAULT_PAGE_SIZE = 20

function roleTextColor(roleType?: string) {
  if (roleType === 'PARENT') return PALETTE.violet
  if (roleType === 'TEACHER') return PALETTE.teal
  return PALETTE.muted
}

function shiftDate(date: string, days: number): string {
  const base = new Date(`${date}T00:00:00`)
  if (Number.isNaN(base.getTime())) return date
  base.setDate(base.getDate() - days)
  const y = base.getFullYear()
  const m = String(base.getMonth() + 1).padStart(2, '0')
  const d = String(base.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function todayStamp(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** 日活/周活/月活明细名单：支持角色切换、关键字搜索与分页，登录次数分角色取不同数据源 */
export default function ActiveUsersDrawer({
  open,
  onClose,
  range,
  statDate,
  scope,
  scopeLabel,
}: ActiveUsersDrawerProps) {
  const [role, setRole] = useState<ActiveRole>('ALL')
  const [sortField, setSortField] = useState<ActiveSortField | null>(null)
  const [sortOrder, setSortOrder] = useState<ActiveSortOrder | null>(null)
  const [trajectoryTarget, setTrajectoryTarget] = useState<{ userId: number; userName?: string } | null>(null)
  const isSmallScreen = useIsSmallScreen()

  const copy = RANGE_COPY[range]
  const endDate = statDate || todayStamp()
  const startDate = shiftDate(endDate, copy.days)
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
  } = usePagedDrawerQuery<UserActiveDetailVO>(
    ({ pageNum, pageSize: size, keyword: kw, signal }) => {
      const parsedScope = JSON.parse(scopeKey) as ActiveUsersScope
      return fetchActiveUserDetail(
        {
          ...parsedScope,
          statDate: endDate,
          range,
          roleType: role === 'ALL' ? undefined : role,
          keyword: kw || undefined,
          pageNum,
          pageSize: size,
          orderByColumn: sortField ?? undefined,
          isAsc: sortOrder === 'ascend' ? 'asc' : sortOrder === 'descend' ? 'desc' : undefined,
        },
        { signal },
      )
    },
    {
      defaultPageSize: DEFAULT_PAGE_SIZE,
      enabled: open,
      resetKey: `${range}|${scopeKey}`,
      queryKey: `${endDate}|${range}|${role}|${scopeKey}|${sortField}|${sortOrder}`,
    },
  )

  const columns = useMemo<Columns<UserActiveDetailVO>>(() => {
    const base: Columns<UserActiveDetailVO> = [
      {
        title: '姓名',
        dataIndex: 'userName',
        width: isSmallScreen ? 102 : 96,
        ellipsis: true,
        render: (value: string, row) => {
          const canDrill = row.userId != null
          const roleLine = (
            <span style={{ fontSize: 12, color: roleTextColor(row.roleType) }}>
              {ROLE_COPY[row.roleType ?? 'UNKNOWN'] ?? '未分类'}
              {isSmallScreen && row.userPhone ? ` · ${displayText(row.userPhone)}` : ''}
            </span>
          )
          if (canDrill) {
            return (
              <button
                type="button"
                title="点击查看访问轨迹与停留时长"
                aria-label={`查看 ${displayText(value)} 的访问轨迹`}
                onClick={() => setTrajectoryTarget({ userId: row.userId, userName: row.userName })}
                style={{
                  display: 'inline-flex',
                  flexDirection: 'column',
                  alignItems: 'flex-start',
                  justifyContent: 'center',
                  gap: 2,
                  maxWidth: '100%',
                  minHeight: 44,
                  padding: '4px 0',
                  border: 0,
                  background: 'transparent',
                  color: PALETTE.info,
                  textAlign: 'left',
                  font: 'inherit',
                  cursor: 'pointer',
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    maxWidth: '100%',
                  }}
                >
                  <span
                    style={{
                      fontWeight: 600,
                      textDecoration: 'underline',
                      textDecorationStyle: 'dashed',
                      textUnderlineOffset: 3,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {displayText(value)}
                  </span>
                  <RightOutlined style={{ fontSize: 10, opacity: 0.78, flexShrink: 0 }} />
                </span>
                {roleLine}
              </button>
            )
          }
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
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
              {roleLine}
            </div>
          )
        },
      },
      {
        title: isSmallScreen ? '活跃天' : '活跃天数',
        dataIndex: 'activeDays',
        width: isSmallScreen ? 74 : 88,
        align: 'right',
        sorter: true,
        sortDirections: ['descend', 'ascend'],
        sortOrder: sortField === 'activeDays' ? sortOrder : null,
        render: (value: number) => (
          <span className="tabular-nums">
            {formatNumber(value)}
            {isSmallScreen ? '' : ' 天'}
          </span>
        ),
      },
      {
        title: isSmallScreen ? '登录' : '登录次数',
        dataIndex: 'loginCount',
        width: isSmallScreen ? 70 : 88,
        align: 'right',
        sorter: true,
        sortDirections: ['descend', 'ascend'],
        sortOrder: sortField === 'loginCount' ? sortOrder : null,
        render: (value: number, row) => (
          <Tooltip
            title={
              row.roleType === 'PARENT'
                ? '家长端登录埋点次数（仅覆盖已接入埋点的园所）；0 不代表未登录'
                : '教师/管理端登录成功次数（登录日志口径）'
            }
          >
            <span
              className="tabular-nums"
              style={{
                color: asNumber(value) > 0 ? PALETTE.ink : PALETTE.muted,
                fontWeight: asNumber(value) > 0 ? 600 : 400,
              }}
            >
              {formatNumber(value)}
              {isSmallScreen ? '' : ' 次'}
            </span>
          </Tooltip>
        ),
      },
    ]
    if (isSmallScreen) return base
    return [
      ...base,
      {
        title: '手机',
        dataIndex: 'userPhone',
        width: 112,
        render: (value: string) => <span className="tabular-nums">{displayText(value)}</span>,
      },
      {
        title: '园所',
        dataIndex: 'gardenName',
        width: 210,
        ellipsis: true,
        render: (value: string) => (
          <Tooltip title={displayText(value)}>
            <span>{displayText(value)}</span>
          </Tooltip>
        ),
      },
      {
        title: <Tooltip title="来自心跳/带登录态请求累计的有效时长">活跃时长</Tooltip>,
        dataIndex: 'durationMinutes',
        width: 96,
        align: 'right',
        sorter: true,
        sortDirections: ['descend', 'ascend'],
        sortOrder: sortField === 'durationMinutes' ? sortOrder : null,
        render: (value: number) => <span className="tabular-nums">{formatNumber(value)} 分钟</span>,
      },
      {
        title: '首次活跃',
        dataIndex: 'firstActiveTime',
        width: 134,
        render: (value: string) => <span className="tabular-nums">{displayText(value).slice(0, 16)}</span>,
      },
      {
        title: '最后活跃',
        dataIndex: 'lastActiveTime',
        width: 134,
        render: (value: string) => <span className="tabular-nums">{displayText(value).slice(0, 16)}</span>,
      },
      {
        title: '轨迹',
        width: 76,
        align: 'center',
        fixed: 'right',
        render: (_, row) =>
          row.userId != null ? (
            <Button
              type="link"
              size="small"
              icon={<HistoryOutlined />}
              onClick={() => setTrajectoryTarget({ userId: row.userId, userName: row.userName })}
              style={{ paddingInline: 4 }}
            >
              轨迹
            </Button>
          ) : (
            <span style={{ color: PALETTE.muted }}>—</span>
          ),
      },
    ]
  }, [isSmallScreen, sortField, sortOrder])

  const showSkeleton = loading && !loaded && rows.length === 0

  return (
    <Drawer
      width="min(1080px, 100%)"
      open={open}
      title={`${copy.title}用户明细`}
      styles={{ body: { padding: '16px 20px 24px' } }}
      onClose={onClose}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          flexWrap: 'wrap',
        }}
      >
        <Segmented
          size="small"
          value={role}
          onChange={(value) => {
            setRole(value as ActiveRole)
            setPage(1)
          }}
          options={[
            { label: '全部', value: 'ALL' },
            { label: '教师', value: 'TEACHER' },
            { label: '家长', value: 'PARENT' },
          ]}
        />
        <Input
          allowClear
          size="small"
          prefix={<SearchOutlined />}
          placeholder="按姓名 / 手机号搜索"
          value={keywordInput}
          onChange={(event) => setKeywordInput(event.target.value)}
          aria-label="搜索活跃用户"
          style={{ width: isSmallScreen ? '100%' : 220 }}
        />
      </div>

      <div style={{ marginTop: 10, fontSize: 12.5, color: PALETTE.muted, lineHeight: 1.7 }}>
        {copy.hint} · 窗口 {startDate} ~ {endDate}
        {scopeLabel ? ` · 范围：${scopeLabel}` : ''} ·
        登录次数：教师取登录日志、家长取家长端登录埋点（仅覆盖已接入埋点的园所） ·{' '}
        <span style={{ color: PALETTE.info }}>
          点击用户姓名或<span style={{ whiteSpace: 'nowrap' }}>「轨迹」</span>可查看访问明细与停留时长
        </span>
      </div>

      {error ? (
        <div style={{ marginTop: 16 }}>
          <EmptyBlock title="活跃明细加载失败" description={error} compact />
        </div>
      ) : showSkeleton ? (
        <div style={{ marginTop: 16 }}>
          <SkeletonRows rows={5} />
        </div>
      ) : total === 0 && !loading ? (
        <div style={{ marginTop: 16 }}>
          <EmptyBlock
            title={keyword ? '未找到匹配的用户' : '该窗口内暂无活跃用户'}
            description={
              keyword
                ? '试试其他关键字，或清空搜索查看全部名单'
                : '日活埋点自 2026-11-26 起采集；若刚上线，等待心跳与网关请求写入后再查看'
            }
            compact
          />
        </div>
      ) : (
        <div style={{ marginTop: 12 }}>
          <Table<UserActiveDetailVO>
            rowKey={(row) => `${row.roleType ?? 'UNKNOWN'}-${row.userId}`}
            size="small"
            loading={loading}
            dataSource={rows}
            columns={columns}
            tableLayout={isSmallScreen ? undefined : 'fixed'}
            scroll={{ x: isSmallScreen ? 'max-content' : 1034 }}
            onChange={(_, __, sorter) => {
              const single = Array.isArray(sorter) ? sorter[0] : sorter
              const field =
                single?.field === 'activeDays' ||
                single?.field === 'loginCount' ||
                single?.field === 'durationMinutes'
                  ? single.field
                  : null
              const order = single?.order === 'ascend' || single?.order === 'descend' ? single.order : null
              if (field !== sortField || order !== sortOrder) {
                setSortField(order ? field : null)
                setSortOrder(order)
                setPage(1)
              }
            }}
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
        defaultRange={[startDate, endDate]}
        onClose={() => setTrajectoryTarget(null)}
      />
    </Drawer>
  )
}
