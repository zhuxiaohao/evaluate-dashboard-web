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
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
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
        <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <Input
            allowClear
            size="small"
            prefix={<SearchOutlined />}
            placeholder="按姓名 / 手机号搜索"
            value={keywordInput}
            onChange={(event) => setKeywordInput(event.target.value)}
            aria-label="搜索在线用户"
            style={{ flex: '1 1 140px', maxWidth: isSmallScreen ? undefined : 190 }}
          />
          <Tooltip title="每 30 秒自动刷新在线名单">
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 12.5,
                color: CSS_PALETTE.muted,
              }}
            >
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

      <div
        style={{
          marginTop: 10,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
          flexWrap: 'wrap',
          fontSize: 12.5,
          color: CSS_PALETTE.muted,
          lineHeight: 1.7,
        }}
      >
        <span>
          最近 90 秒内有活跃的用户 · 教师按心跳、家长按请求计
          {autoRefresh ? ' · 每 30 秒自动刷新' : ' · 已暂停自动刷新'}
          {gardenName ? ` · 范围：${gardenName}` : ''}
        </span>
        <span>{loading && loaded ? '刷新中…' : updatedAt ? `${updatedAt} 更新` : ''}</span>
      </div>

      {error ? (
        <div style={{ marginTop: 16 }}>
          <EmptyBlock title="在线明细加载失败" description={error} compact />
        </div>
      ) : showSkeleton ? (
        <div style={{ marginTop: 16 }}>
          <SkeletonRows rows={5} />
        </div>
      ) : total === 0 && !loading ? (
        <div style={{ marginTop: 16 }}>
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
        <div style={{ marginTop: 12 }}>
          <div style={{ fontSize: 12, color: CSS_PALETTE.slate, marginBottom: 6 }}>
            当前在线共 {formatNumber(total)} 人
          </div>
          <div role="list">
            {rows.map((row) => (
              <div
                key={row.userId}
                role="listitem"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 10,
                  padding: '9px 2px',
                  borderBottom: `1px solid ${CSS_PALETTE.lineSoft}`,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 'var(--radius-xs)',
                    background: roleDotColor(row.roleType),
                    flex: '0 0 auto',
                  }}
                />
                <div style={{ flex: '1 1 auto', minWidth: 0 }}>
                  {row.userId != null ? (
                    <button
                      type="button"
                      onClick={() => setTrajectoryTarget({ userId: row.userId, userName: row.userName })}
                      style={{
                        padding: 0,
                        border: 0,
                        background: 'transparent',
                        fontSize: 13,
                        color: CSS_PALETTE.info,
                        cursor: 'pointer',
                        textAlign: 'left',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                        maxWidth: '100%',
                      }}
                    >
                      {row.userName || '—'}
                    </button>
                  ) : (
                    <div
                      style={{
                        fontSize: 13,
                        color: CSS_PALETTE.ink,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {row.userName || '—'}
                    </div>
                  )}
                  <div style={{ fontSize: 12.5, color: CSS_PALETTE.muted, marginTop: 2 }}>
                    {ROLE_COPY[row.roleType ?? 'UNKNOWN'] ?? '未分类'}
                    {row.gardenName ? ` · ${row.gardenName}` : ''}
                    {row.userPhone ? ` · ${row.userPhone}` : ''}
                  </div>
                </div>
                <span
                  className="tabular-nums"
                  style={{ fontSize: 12.5, color: CSS_PALETTE.muted, flex: '0 0 auto' }}
                >
                  {formatLastActive(row.lastActiveSeconds)}
                </span>
              </div>
            ))}
          </div>
          <div style={{ marginTop: 12, display: 'flex', justifyContent: 'flex-end' }}>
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
