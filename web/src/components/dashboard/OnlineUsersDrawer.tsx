import { useEffect, useState } from 'react'
import { Button, Drawer, Input, Pagination, Segmented, Switch, Tooltip } from 'antd'
import { ReloadOutlined, SearchOutlined } from '@ant-design/icons'
import { fetchOnlineUsersPage } from '../../api/statistics'
import type { OnlineUserVO } from '../../types/statistics'
import { CSS_PALETTE } from '../../constants/theme'
import { usePagedDrawerQuery } from '../../hooks/usePagedDrawerQuery'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'
import { formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import UserTrajectoryDrawer from './UserTrajectoryDrawer'

type OnlineRole = 'ALL' | 'TEACHER' | 'PARENT'

interface OnlineUsersDrawerProps {
  open: boolean
  onClose: () => void
  gardenId?: number
  gardenName?: string
}

/** 在线窗口 90 秒，抽屉按 30 秒刷新一次，保证看到的名单不滞后于窗口 */
const REFRESH_MS = 30_000
const PAGE_SIZE_OPTIONS = ['10', '20', '50', '100']
const DEFAULT_PAGE_SIZE = 20

const ROLE_COPY: Record<string, string> = {
  TEACHER: '教师',
  PARENT: '家长',
  ADMIN: '管理端',
  UNKNOWN: '未分类',
}

function roleDotColor(roleType?: string) {
  return roleType === 'PARENT' ? CSS_PALETTE.violet : CSS_PALETTE.teal
}

function formatLastActive(seconds?: number) {
  if (seconds == null) return '—'
  if (seconds <= 5) return '刚刚'
  if (seconds < 60) return `${Math.round(seconds)} 秒前`
  return `${Math.floor(seconds / 60)} 分钟前`
}

/** 实时在线用户名单：教师来自心跳，家长由网关请求近似，90 秒窗口 */
export default function OnlineUsersDrawer({ open, onClose, gardenId, gardenName }: OnlineUsersDrawerProps) {
  const isSmallScreen = useIsSmallScreen()
  const [role, setRole] = useState<OnlineRole>('ALL')
  const [autoRefresh, setAutoRefresh] = useState(true)
  const [updatedAt, setUpdatedAt] = useState<string>('')
  const [trajectoryTarget, setTrajectoryTarget] = useState<{ userId: number; userName?: string } | null>(null)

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
    reload,
  } = usePagedDrawerQuery<OnlineUserVO>(
    async ({ pageNum, pageSize: size, keyword, signal }) => {
      const data = await fetchOnlineUsersPage(
        {
          gardenId,
          roleType: role === 'ALL' ? undefined : role,
          keyword: keyword || undefined,
          pageNum,
          pageSize: size,
        },
        { signal },
      )
      setUpdatedAt(
        new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
      )
      return data
    },
    {
      defaultPageSize: DEFAULT_PAGE_SIZE,
      enabled: open,
      resetKey: `${gardenId}|${role}`,
      queryKey: `${gardenId}|${role}`,
    },
  )

  useEffect(() => {
    if (!open || !autoRefresh) return
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return
      reload()
    }, REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [open, autoRefresh, reload])

  const showSkeleton = loading && !loaded && rows.length === 0

  return (
    <Drawer width="min(580px, 100vw)" open={open} title="当前在线用户" onClose={onClose}>
      <div className="flex-between-wrap">
        <Segmented
          size="small"
          value={role}
          onChange={(value) => {
            setRole(value as OnlineRole)
            setPage(1)
          }}
          options={[
            { label: '全部', value: 'ALL' },
            { label: '教师', value: 'TEACHER' },
            { label: '家长', value: 'PARENT' },
          ]}
        />
        <div className="flex-wrap-gap-8">
          <Input
            allowClear
            size="small"
            prefix={<SearchOutlined />}
            placeholder="按姓名 / 手机号搜索"
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
            aria-label="搜索在线用户"
            className={isSmallScreen ? 'drawer-note-input--full' : 'drawer-note-input'}
          />
          <Tooltip title="每 30 秒自动刷新在线名单">
            <span className="flex-row-center fs-label text-muted">
              <Switch size="small" checked={autoRefresh} onChange={setAutoRefresh} aria-label="自动刷新" />
              自动
            </span>
          </Tooltip>
          <Tooltip title="立即刷新">
            <Button
              size="small"
              icon={<ReloadOutlined spin={loading && loaded} />}
              onClick={reload}
              aria-label="立即刷新"
            />
          </Tooltip>
        </div>
      </div>

      <div className="flex-between-wrap drawer-hint">
        <span>
          最近 90 秒内有活跃的用户 · 教师按心跳、家长按请求计
          {autoRefresh ? ' · 每 30 秒自动刷新' : ' · 已暂停自动刷新'}
          {gardenName ? ` · 范围：${gardenName}` : ''}
        </span>
        <span>{loading && loaded ? '刷新中…' : updatedAt ? `${updatedAt} 更新` : ''}</span>
      </div>

      {error ? (
        <div className="mt-16">
          <EmptyBlock title="在线明细加载失败" description={error} compact />
        </div>
      ) : showSkeleton ? (
        <div className="mt-16">
          <SkeletonRows rows={5} />
        </div>
      ) : total === 0 && !loading ? (
        <div className="mt-16">
          <EmptyBlock
            title={keyword ? '未找到匹配的在线用户' : '当前无在线用户'}
            description={
              keyword
                ? '试试其他姓名或手机号关键字，或清空搜索查看全部在线用户'
                : '90 秒内没有教师心跳或家长请求；有人产生交互后这里会自动出现'
            }
            compact
          />
        </div>
      ) : (
        <div className="mt-12">
          <div className="fs-label text-slate mb-8">当前在线共 {formatNumber(total)} 人</div>
          <div role="list">
            {rows.map((row) => (
              <div key={row.userId} role="listitem" className="drawer-list-row">
                <span
                  aria-hidden="true"
                  className="drawer-list-row__dot"
                  style={{ background: roleDotColor(row.roleType) }}
                />
                <div className="drawer-list-row__main">
                  {row.userId != null ? (
                    <button
                      type="button"
                      onClick={() => setTrajectoryTarget({ userId: row.userId, userName: row.userName })}
                      className="drawer-user-btn"
                    >
                      {row.userName || '—'}
                    </button>
                  ) : (
                    <div className="table-cell-title--regular fs-body">{row.userName || '—'}</div>
                  )}
                  <div className="drawer-list-row__meta">
                    {ROLE_COPY[row.roleType ?? 'UNKNOWN'] ?? '未分类'}
                    {row.gardenName ? ` · ${row.gardenName}` : ''}
                    {row.userPhone ? ` · ${row.userPhone}` : ''}
                  </div>
                </div>
                <span className="tabular-nums drawer-list-row__time">
                  {formatLastActive(row.lastActiveSeconds)}
                </span>
              </div>
            ))}
          </div>
          <div className="mt-12 flex-end">
            <Pagination
              size="small"
              current={page}
              pageSize={pageSize}
              total={total}
              showSizeChanger
              pageSizeOptions={PAGE_SIZE_OPTIONS}
              showTotal={(value) => `共 ${formatNumber(value)} 人`}
              onChange={(nextPage, nextPageSize) => {
                setPage(nextPage)
                setPageSize(nextPageSize)
              }}
            />
          </div>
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
