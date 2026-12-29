import { useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Collapse,
  Drawer,
  Pagination,
  Progress,
  Segmented,
  Space,
  Table,
  Tabs,
  Tag,
  Timeline,
  Typography,
} from 'antd'
import type { TableProps } from 'antd'
import { ClockCircleOutlined, LoginOutlined } from '@ant-design/icons'
import { fetchUserVisitTrajectory } from '../../api/statistics'
import { BIZ_TYPE_LABELS } from '../../constants/modules'
import { CSS_PALETTE } from '../../constants/theme'
import type { UserDailySummaryVO, UserPageDurationVO, UserVisitTrajectoryVO } from '../../types/statistics'
import { displayText, formatDurationSeconds, formatNumber, messageOf } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'

const { Text } = Typography

interface UserTrajectoryDrawerProps {
  open: boolean
  userId: number | null
  userName?: string
  defaultRange?: [string, string]
  onClose: () => void
}

type RangePreset = 'today' | '7d' | '30d' | 'custom'
type TrajectoryTabKey = 'pages' | 'daily' | 'sessions'
const SESSION_PAGE_SIZE = 10

function localDateOffset(days: number): string {
  const dt = new Date(Date.now() + days * 24 * 3600 * 1000)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

/** 用户访问会话轨迹与停留时长明细抽屉 */
export default function UserTrajectoryDrawer({
  open,
  userId,
  userName,
  defaultRange,
  onClose,
}: UserTrajectoryDrawerProps) {
  const [preset, setPreset] = useState<RangePreset>(defaultRange ? 'custom' : '7d')
  const [tab, setTab] = useState<TrajectoryTabKey>('pages')
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [sessionPage, setSessionPage] = useState(1)
  const [data, setData] = useState<UserVisitTrajectoryVO | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setPreset(defaultRange ? 'custom' : '7d')
    setTab('pages')
    setSelectedDay(null)
    setSessionPage(1)
  }, [userId, defaultRange])

  useEffect(() => {
    setSessionPage(1)
  }, [selectedDay, preset])

  useEffect(() => {
    if (!open || !userId) return
    const controller = new AbortController()
    const today = localDateOffset(0)
    const startDate =
      preset === 'custom' && defaultRange
        ? defaultRange[0]
        : preset === '30d'
          ? localDateOffset(-29)
          : preset === 'today'
            ? today
            : localDateOffset(-6)
    const endDate = preset === 'custom' && defaultRange ? defaultRange[1] : today

    setLoading(true)
    setError(null)
    fetchUserVisitTrajectory({ userId, startDate, endDate }, { signal: controller.signal })
      .then((res) => {
        if (!controller.signal.aborted) setData(res ?? null)
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return
        setData(null)
        setError(messageOf(err) || '加载用户访问轨迹失败')
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [open, userId, preset, defaultRange])

  const sessions = useMemo(() => data?.sessions ?? [], [data?.sessions])
  const visibleSessions = useMemo(
    () => (selectedDay ? sessions.filter((s) => (s.startTime || '').slice(0, 10) === selectedDay) : sessions),
    [sessions, selectedDay],
  )
  const totalSessionPages = Math.max(1, Math.ceil(visibleSessions.length / SESSION_PAGE_SIZE))
  const safeSessionPage = Math.min(sessionPage, totalSessionPages)
  const pagedSessions = useMemo(() => {
    const start = (safeSessionPage - 1) * SESSION_PAGE_SIZE
    return visibleSessions.slice(start, start + SESSION_PAGE_SIZE)
  }, [visibleSessions, safeSessionPage])
  const dailyStats = data?.dailyStats ?? []
  const pageDurationStats = data?.pageDurationStats ?? []
  const loginDays = data?.loginDays ?? dailyStats.filter((d) => d.loginCount > 0).length
  const displayName = displayText(data?.userName || userName)

  const dailyColumns: TableProps<UserDailySummaryVO>['columns'] = [
    {
      title: '日期',
      dataIndex: 'statDate',
      width: 100,
      render: (v: string) => <span className="tabular-nums">{v || '-'}</span>,
    },
    {
      title: '登录次数',
      dataIndex: 'loginCount',
      width: 80,
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
    },
    {
      title: '访问会话',
      dataIndex: 'sessionCount',
      width: 80,
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
    },
    {
      title: '累计停留',
      dataIndex: 'durationSeconds',
      width: 110,
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatDurationSeconds(v)}</span>,
    },
    {
      title: '操作数',
      dataIndex: 'actionCount',
      width: 70,
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
    },
    {
      title: '主要功能',
      dataIndex: 'topTags',
      render: (tags: string[]) =>
        tags && tags.length > 0 ? (
          <Space size={4} wrap>
            {tags.map((tag) => (
              <Tag key={tag} bordered={false} className="tag-compact">
                {tag}
              </Tag>
            ))}
          </Space>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
  ]

  return (
    <Drawer
      width="min(680px, 100vw)"
      zIndex={1020}
      open={open}
      title={`${displayName} · 访问会话轨迹`}
      onClose={onClose}
    >
      <div className="flex-between-wrap mb-12">
        <div className="fs-label text-muted">
          {data?.gardenName ? `${data.gardenName} · ` : ''}
          {data ? `${data.startDate} ~ ${data.endDate}` : '按 sessionId 与 30 分钟空闲窗口归并'}
        </div>
        <Segmented
          size="small"
          value={preset}
          onChange={(v) => {
            setPreset(v as RangePreset)
            setSelectedDay(null)
          }}
          options={[
            ...(defaultRange ? [{ label: '当前筛选期', value: 'custom' as const }] : []),
            { label: '今日', value: 'today' as const },
            { label: '近 7 天', value: '7d' as const },
            { label: '近 30 天', value: '30d' as const },
          ]}
        />
      </div>

      {error && (
        <Alert type="error" showIcon message="加载访问轨迹失败" description={error} className="mb-12" />
      )}

      {loading && !data ? (
        <SkeletonRows rows={6} />
      ) : (
        <>
          <div className="drawer-mini-stat-grid mb-12">
            {[
              {
                label: '登录天数 / 次数',
                value: `${formatNumber(loginDays)} 天 · ${formatNumber(data?.loginCount)} 次`,
              },
              { label: '访问会话', value: `${formatNumber(data?.sessionCount)} 次` },
              { label: '累计停留', value: formatDurationSeconds(data?.totalDurationSeconds ?? 0) },
              { label: '平均单次', value: formatDurationSeconds(data?.avgSessionDurationSeconds ?? 0) },
            ].map((item) => (
              <div key={item.label} className="drawer-mini-stat">
                <div className="drawer-mini-stat__label">{item.label}</div>
                <div className="drawer-mini-stat__value">{item.value}</div>
              </div>
            ))}
          </div>

          <Tabs
            size="small"
            activeKey={tab}
            onChange={(k) => setTab(k as TrajectoryTabKey)}
            items={[
              {
                key: 'pages',
                label: '页面与功能停留',
                children:
                  pageDurationStats.length === 0 ? (
                    <EmptyBlock
                      title="该周期暂无页面/功能停留数据"
                      description="页面停留依赖埋点上报时长，可切换至近 30 天查看更多记录"
                      compact
                    />
                  ) : (
                    <div className="stack-gap-8">
                      {pageDurationStats.map((item: UserPageDurationVO) => (
                        <div key={`${item.moduleName}-${item.pageKey}`} className="drawer-section-box">
                          <div className="flex-between-wrap mb-8">
                            <Space size={6} wrap>
                              <Tag bordered={false} className="tag-compact">
                                {item.moduleName}
                              </Tag>
                              <Text strong className="fs-body">
                                {item.pageTitle || item.pageKey}
                              </Text>
                            </Space>
                            <span className="fs-label text-ink tabular-nums">
                              {formatDurationSeconds(item.durationSeconds)}
                              <span className="text-brand ml-6">
                                {Number(item.durationPct || 0).toFixed(1)}%
                              </span>
                            </span>
                          </div>
                          <Progress
                            aria-label={`${item.moduleName || '模块'}访问时长占比`}
                            percent={Math.min(100, Math.max(0, Number(item.durationPct || 0)))}
                            size="small"
                            showInfo={false}
                            strokeColor={CSS_PALETTE.brand}
                          />
                          <div className="fs-label text-muted mt-8 tabular-nums">
                            访问 {formatNumber(item.visitCount)} 次 · 平均单次{' '}
                            {formatDurationSeconds(item.avgDurationSeconds)}
                          </div>
                        </div>
                      ))}
                    </div>
                  ),
              },
              {
                key: 'daily',
                label: `按天明细 (${dailyStats.length})`,
                children:
                  dailyStats.length === 0 ? (
                    <EmptyBlock title="该周期暂无按天汇总" compact />
                  ) : (
                    <Table<UserDailySummaryVO>
                      size="small"
                      rowKey="statDate"
                      pagination={{ pageSize: 10, showSizeChanger: false }}
                      dataSource={dailyStats}
                      columns={dailyColumns}
                      scroll={{ x: 560 }}
                      onRow={(record) => ({
                        className: 'cursor-pointer',
                        onClick: () => {
                          setSelectedDay(record.statDate)
                          setSessionPage(1)
                          setTab('sessions')
                        },
                      })}
                    />
                  ),
              },
              {
                key: 'sessions',
                label: `会话与操作流水 (${visibleSessions.length})`,
                children: (
                  <>
                    {selectedDay && (
                      <div className="flex-row-center mb-8">
                        <Tag
                          color="blue"
                          closable
                          onClose={() => setSelectedDay(null)}
                          className="tag-compact"
                        >
                          仅看 {selectedDay}
                        </Tag>
                        <span className="fs-label text-muted">点击按天明细可切换日期</span>
                      </div>
                    )}
                    {visibleSessions.length === 0 ? (
                      <EmptyBlock
                        title="该周期暂无访问会话记录"
                        description="可切换至近 30 天查看更多历史会话轨迹"
                        compact
                      />
                    ) : (
                      <Collapse
                        key={`${selectedDay ?? 'all'}-${safeSessionPage}`}
                        defaultActiveKey={pagedSessions[0] ? [pagedSessions[0].sessionId] : undefined}
                        items={pagedSessions.map((session, idx) => ({
                          key: session.sessionId,
                          label: (
                            <div className="stack-gap-8">
                              <div className="flex-wrap-gap-8">
                                <Text strong>
                                  第{' '}
                                  {visibleSessions.length - ((safeSessionPage - 1) * SESSION_PAGE_SIZE + idx)}{' '}
                                  次访问
                                </Text>
                                <Tag
                                  color={session.entryType === 'EXPLICIT_LOGIN' ? 'blue' : 'default'}
                                  bordered={false}
                                  icon={<LoginOutlined />}
                                  className="tag-compact"
                                >
                                  {session.entryType === 'EXPLICIT_LOGIN' ? '账号登录' : '有效态唤醒'}
                                </Tag>
                                <Tag
                                  color="cyan"
                                  bordered={false}
                                  icon={<ClockCircleOutlined />}
                                  className="tag-compact"
                                >
                                  {formatDurationSeconds(session.durationSeconds)}
                                  {session.durationEstimated ? '（估算）' : ''}
                                </Tag>
                                <span className="fs-label text-muted tabular-nums">
                                  {session.startTime} ~ {session.endTime.slice(11)}
                                </span>
                              </div>
                              <Space size={4} wrap>
                                {session.summaryTags.map((tag) => (
                                  <Tag key={tag} bordered={false} className="tag-compact">
                                    {tag}
                                  </Tag>
                                ))}
                              </Space>
                            </div>
                          ),
                          children: (
                            <Timeline
                              items={session.events.map((evt, eIdx) => {
                                const isLogin =
                                  evt.bizType === 'LOGIN' ||
                                  evt.bizType === 'LOGIN_ENTER' ||
                                  evt.bizType === 'PARENT_LOGIN'
                                const isDuration =
                                  evt.bizType === 'ZHJX_DURATION' ||
                                  evt.bizType === 'PAGE_DURATION' ||
                                  evt.bizType === 'PAGE_LEAVE'
                                const isPageView = evt.bizType === 'PAGE_VIEW'
                                const isBiz = !isLogin && !isDuration && !isPageView
                                const eventColor = isLogin
                                  ? 'blue'
                                  : isDuration
                                    ? 'purple'
                                    : isBiz
                                      ? 'green'
                                      : 'gray'
                                const bizLabel = BIZ_TYPE_LABELS[evt.bizType] ?? evt.bizType
                                return {
                                  color: eventColor,
                                  children: (
                                    <div className="stack-gap-8" key={eIdx}>
                                      <div className="flex-wrap-gap-8">
                                        <span className="fs-label text-muted tabular-nums">
                                          {evt.eventTime.slice(11)}
                                        </span>
                                        <Tag
                                          bordered={false}
                                          color={
                                            isLogin
                                              ? 'blue'
                                              : isDuration
                                                ? 'purple'
                                                : isBiz
                                                  ? 'green'
                                                  : undefined
                                          }
                                          className="tag-compact"
                                        >
                                          {evt.moduleName}
                                        </Tag>
                                        {isBiz && (
                                          <Tag color="green" bordered={false} className="tag-compact">
                                            {bizLabel === 'BIZ_ACTION' ? '业务操作' : bizLabel}
                                          </Tag>
                                        )}
                                        {isDuration && (
                                          <Tag color="purple" bordered={false} className="tag-compact">
                                            {bizLabel}
                                          </Tag>
                                        )}
                                        <Text strong className="fs-body">
                                          {evt.title}
                                        </Text>
                                        {evt.durationSeconds > 0 && (
                                          <span className="fs-label text-teal tabular-nums">
                                            停留 {formatDurationSeconds(evt.durationSeconds)}
                                          </span>
                                        )}
                                      </div>
                                      {evt.detail && (
                                        <div className="fs-label text-slate break-all">{evt.detail}</div>
                                      )}
                                    </div>
                                  ),
                                }
                              })}
                            />
                          ),
                        }))}
                      />
                    )}
                    {visibleSessions.length > SESSION_PAGE_SIZE && (
                      <div className="flex-end mt-12">
                        <Pagination
                          size="small"
                          current={safeSessionPage}
                          pageSize={SESSION_PAGE_SIZE}
                          total={visibleSessions.length}
                          showSizeChanger={false}
                          showTotal={(total) => `共 ${total} 次会话`}
                          onChange={(page) => setSessionPage(page)}
                        />
                      </div>
                    )}
                  </>
                ),
              },
            ]}
          />
        </>
      )}
    </Drawer>
  )
}
