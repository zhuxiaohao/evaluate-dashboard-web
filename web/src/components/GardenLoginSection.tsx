import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Button,
  Card,
  Drawer,
  Input,
  Pagination,
  Table,
  Tabs,
  Tag,
  Tooltip,
  type TableProps,
} from 'antd'
import { BankOutlined, SearchOutlined, TeamOutlined, UserOutlined } from '@ant-design/icons'
import { fetchGardenLoginSummary, fetchGardenLoginUsersPage } from '../api/statistics'
import { CSS_PALETTE, roleTextColorCss } from '../constants/theme'
import type { GardenLoginSummaryVO, GardenLoginUserVO } from '../types/statistics'
import { asNumber, displayText, formatNumber, messageOf } from '../utils/format'
import KpiCard from './ui/KpiCard'
import SectionHeading from './ui/SectionHeading'
import { EmptyBlock, SkeletonRows } from './ui/StateBlocks'
import UserTrajectoryDrawer from './dashboard/UserTrajectoryDrawer'
import '../styles/cockpit.css'

type Columns<T> = NonNullable<TableProps<T>['columns']>
type LoginQuery = {
  startDate?: string
  endDate?: string
  salesperson?: string
  cityName?: string
  gardenName?: string
  organName?: string
}

const DEFAULT_PAGE_SIZE = 20
const DEFAULT_USER_PAGE_SIZE = 10
const PAGE_SIZE_OPTIONS = ['10', '20', '50']

const USER_COLUMNS: Columns<GardenLoginUserVO> = [
  {
    title: '姓名',
    dataIndex: 'userName',
    width: 110,
    render: (value: string) => <span style={{ color: CSS_PALETTE.ink }}>{displayText(value)}</span>,
  },
  {
    title: '手机',
    dataIndex: 'userPhone',
    width: 130,
    render: (value: string) => <span className="tabular-nums">{displayText(value)}</span>,
  },
  {
    title: '角色',
    dataIndex: 'roleType',
    width: 90,
    render: (value: string) => {
      const role = value || 'UNKNOWN'
      return (
        <span style={{ color: roleTextColorCss(role) }}>
          {role === 'TEACHER' ? '教师' : role === 'PARENT' ? '家长' : '未分类'}
        </span>
      )
    },
  },
  {
    title: '终端',
    key: 'clientType',
    width: 82,
    render: (_: unknown, row: GardenLoginUserVO) => {
      const pc = row.pcActive === 1
      const mp = row.mpActive === 1
      if (pc && mp) {
        return (
          <Tag color="purple" bordered={false} className="tag-compact">
            双端
          </Tag>
        )
      }
      if (pc) {
        return (
          <Tag color="blue" bordered={false} className="tag-compact">
            PC
          </Tag>
        )
      }
      if (mp) {
        return (
          <Tag color="cyan" bordered={false} className="tag-compact">
            小程序
          </Tag>
        )
      }
      return <span className="text-muted fs-label">未分端</span>
    },
  },
  {
    title: <Tooltip title="统计周期内有活跃记录的天数">活跃天数</Tooltip>,
    dataIndex: 'activeDays',
    align: 'right',
    width: 100,
    render: (value: number) => <span className="tabular-nums">{formatNumber(value)}</span>,
  },
  {
    title: '首次活跃',
    dataIndex: 'firstActiveTime',
    width: 150,
    render: (value: string) => <span className="tabular-nums">{displayText(value).slice(0, 16)}</span>,
  },
  {
    title: '最后活跃',
    dataIndex: 'lastActiveTime',
    width: 150,
    render: (value: string) => <span className="tabular-nums">{displayText(value).slice(0, 16)}</span>,
  },
]

interface GardenLoginSectionProps {
  query?: LoginQuery
  isSmallScreen?: boolean
  refreshKey?: number
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
}

export default function GardenLoginSection({
  query,
  isSmallScreen,
  refreshKey = 0,
  onLoadingChange,
  onLoaded,
}: GardenLoginSectionProps) {
  const [rows, setRows] = useState<GardenLoginSummaryVO[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const [drawerGarden, setDrawerGarden] = useState<GardenLoginSummaryVO | null>(null)
  const [roleTab, setRoleTab] = useState<'ALL' | 'TEACHER' | 'PARENT'>('ALL')
  const [users, setUsers] = useState<GardenLoginUserVO[]>([])
  const [usersTotal, setUsersTotal] = useState(0)
  const [usersPage, setUsersPage] = useState(1)
  const [usersPageSize, setUsersPageSize] = useState(DEFAULT_USER_PAGE_SIZE)
  const [usersLoading, setUsersLoading] = useState(false)
  const [usersError, setUsersError] = useState<string | null>(null)
  const usersAbortRef = useRef<AbortController | null>(null)
  const [trajectoryTarget, setTrajectoryTarget] = useState<{ userId: number; userName?: string } | null>(null)
  const [keyword, setKeyword] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE)

  const queryKey = useMemo(() => JSON.stringify(query ?? {}), [query])
  const stableQuery = useMemo<LoginQuery>(() => JSON.parse(queryKey) as LoginQuery, [queryKey])

  // 表格内搜索只做当前结果定位，不影响 KPI（KPI 仍按顶部全局筛选后的全量 rows 计算）
  const filteredRows = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    if (!kw) return rows
    return rows.filter((row) => (row.gardenName ?? '').toLowerCase().includes(kw))
  }, [rows, keyword])
  const pagedRows = useMemo(
    () => filteredRows.slice((page - 1) * pageSize, page * pageSize),
    [filteredRows, page, pageSize],
  )

  useEffect(() => {
    setPage(1)
  }, [keyword, stableQuery])

  useEffect(() => {
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setError(null)
    onLoadingChange?.(true)
    fetchGardenLoginSummary(stableQuery, { signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        setRows(Array.isArray(res) ? res : [])
        onLoaded?.()
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setError(err instanceof Error ? err.message : '加载失败')
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
          onLoadingChange?.(false)
        }
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [stableQuery, refreshKey, reloadKey, onLoadingChange, onLoaded])

  useEffect(() => () => onLoadingChange?.(false), [onLoadingChange])

  const loadUsers = useCallback(
    (gardenId: number, role: 'ALL' | 'TEACHER' | 'PARENT', pageNum = 1, size = DEFAULT_USER_PAGE_SIZE) => {
      usersAbortRef.current?.abort()
      const controller = new AbortController()
      usersAbortRef.current = controller
      setUsersLoading(true)
      setUsersError(null)
      fetchGardenLoginUsersPage(
        {
          gardenId,
          startDate: stableQuery.startDate,
          endDate: stableQuery.endDate,
          roleType: role,
          pageNum,
          pageSize: size,
        },
        { signal: controller.signal },
      )
        .then((res) => {
          if (controller.signal.aborted) return
          setUsers(Array.isArray(res?.rows) ? res.rows : [])
          setUsersTotal(asNumber(res?.total))
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return
          const isAbort = err instanceof Error && (err.name === 'AbortError' || err.name === 'CanceledError')
          if (isAbort) return
          setUsers([])
          setUsersTotal(0)
          setUsersError(`登录用户明细加载失败：${messageOf(err)}`)
        })
        .finally(() => {
          if (!controller.signal.aborted) setUsersLoading(false)
        })
    },
    [stableQuery],
  )

  useEffect(() => () => usersAbortRef.current?.abort(), [])

  const dateKey = `${stableQuery.startDate ?? ''}|${stableQuery.endDate ?? ''}`
  const prevDrawerDateKeyRef = useRef(dateKey)
  useEffect(() => {
    if (prevDrawerDateKeyRef.current === dateKey) return
    prevDrawerDateKeyRef.current = dateKey
    if (!drawerGarden) return
    setUsersPage(1)
    loadUsers(drawerGarden.gardenId, roleTab, 1, usersPageSize)
  }, [dateKey, drawerGarden, roleTab, usersPageSize, loadUsers])

  const retryUsers = useCallback(() => {
    if (drawerGarden) loadUsers(drawerGarden.gardenId, roleTab, usersPage, usersPageSize)
  }, [drawerGarden, loadUsers, roleTab, usersPage, usersPageSize])

  const openDrawer = useCallback(
    (row: GardenLoginSummaryVO) => {
      setDrawerGarden(row)
      setRoleTab('ALL')
      setUsersPage(1)
      setUsersTotal(0)
      setUsers([])
      loadUsers(row.gardenId, 'ALL', 1, usersPageSize)
    },
    [loadUsers, usersPageSize],
  )

  const closeDrawer = () => {
    usersAbortRef.current?.abort()
    setDrawerGarden(null)
    setUsers([])
    setUsersTotal(0)
    setUsersError(null)
  }

  const onTabChange = (key: string) => {
    const role = key as 'ALL' | 'TEACHER' | 'PARENT'
    setRoleTab(role)
    setUsersPage(1)
    if (drawerGarden) loadUsers(drawerGarden.gardenId, role, 1, usersPageSize)
  }

  const totals = useMemo(() => {
    const teacherGardens = rows.filter((r) => asNumber(r.teacherLoginCount) > 0).length
    const parentGardens = rows.filter((r) => asNumber(r.parentLoginCount) > 0).length
    const teacherUsers = rows.reduce((sum, r) => sum + asNumber(r.teacherLoginCount), 0)
    const parentUsers = rows.reduce((sum, r) => sum + asNumber(r.parentLoginCount), 0)
    const totalGardens = rows.length
    const pct = (part: number) => (totalGardens > 0 ? (part / totalGardens) * 100 : 0)
    return { teacherGardens, parentGardens, teacherUsers, parentUsers, totalGardens, pct }
  }, [rows])

  const kpiCards = useMemo(
    () => [
      {
        label: '教师活跃园所',
        value: formatNumber(totals.teacherGardens),
        unit: '所',
        caption: `占有活跃记录园所 ${totals.pct(totals.teacherGardens).toFixed(1)}%`,
        icon: <TeamOutlined />,
        accent: CSS_PALETTE.info,
      },
      {
        label: '家长活跃园所',
        value: formatNumber(totals.parentGardens),
        unit: '所',
        caption: `占有活跃记录园所 ${totals.pct(totals.parentGardens).toFixed(1)}%`,
        icon: <BankOutlined />,
        accent: CSS_PALETTE.teal,
      },
      {
        label: '教师活跃人数',
        value: formatNumber(totals.teacherUsers),
        unit: '人',
        caption: '各园活跃人数累加（跨园可能重复）',
        icon: <UserOutlined />,
        accent: CSS_PALETTE.info,
      },
      {
        label: '家长活跃人数',
        value: formatNumber(totals.parentUsers),
        unit: '人',
        caption: '名单仅脱敏可见',
        icon: <UserOutlined />,
        accent: CSS_PALETTE.teal,
      },
    ],
    [totals],
  )

  const columns = useMemo<Columns<GardenLoginSummaryVO>>(
    () => [
      {
        title: '园所',
        dataIndex: 'gardenName',
        width: 190,
        fixed: 'left',
        render: (value: string, row) => (
          <div className="org-cell">
            <span className="org-cell__name">{displayText(value)}</span>
            <span className="org-cell__meta">{displayText(row.salesperson) || '未分配'}</span>
          </div>
        ),
      },
      {
        title: <Tooltip title="周期内有活跃记录的教师人数与人天（按人按天去重）">教师活跃</Tooltip>,
        align: 'right',
        width: 130,
        render: (_: unknown, row) => (
          <span className="tabular-nums" style={{ color: CSS_PALETTE.info }}>
            <strong>{formatNumber(row.teacherLoginCount)}</strong> 人 · {formatNumber(row.teacherLoginDays)}{' '}
            人天
          </span>
        ),
      },
      {
        title: <Tooltip title="周期内有活跃记录的家长人数与人天（按人按天去重）">家长活跃</Tooltip>,
        align: 'right',
        width: 130,
        render: (_: unknown, row) => (
          <span className="tabular-nums" style={{ color: CSS_PALETTE.teal }}>
            <strong>{formatNumber(row.parentLoginCount)}</strong> 人 · {formatNumber(row.parentLoginDays)}{' '}
            人天
          </span>
        ),
      },
      {
        title: <Tooltip title="周期内各终端去重活跃人数；双端都用过的用户同时计入两端">终端分布</Tooltip>,
        key: 'clientSplit',
        align: 'right',
        width: 165,
        render: (_: unknown, row) => {
          if (row.pcUsers == null && row.mpUsers == null) {
            return <span className="text-muted">—</span>
          }
          const dual = asNumber(row.dualUsers)
          const text = (
            <span className="tabular-nums fs-label text-slate">
              PC {formatNumber(row.pcUsers)} · 小程序 {formatNumber(row.mpUsers)}
            </span>
          )
          return dual > 0 ? <Tooltip title={`含双端 ${formatNumber(dual)} 人`}>{text}</Tooltip> : text
        },
      },
      {
        title: '最近活跃日',
        dataIndex: 'lastLoginDate',
        width: 110,
        align: 'right',
        render: (value: string) => <span className="tabular-nums">{displayText(value)}</span>,
      },
      {
        title: '操作',
        width: 110,
        align: 'right',
        render: (_: unknown, row) => (
          <Button type="link" size="small" onClick={() => openDrawer(row)}>
            查看活跃名单
          </Button>
        ),
      },
    ],
    [openDrawer],
  )

  const emptyProps = {
    title: error ? '活跃数据加载失败' : '当前范围内暂无活跃记录',
    description: error ? '请稍后重试或放宽筛选条件' : '可放宽日期范围后重试；口径为带登录态的请求或心跳',
    compact: true,
  }
  const isInitialLoading = loading && rows.length === 0

  return (
    <section className="detail-section">
      <SectionHeading
        title="园所活跃用户"
        description="统计周期内各园所带登录态请求或心跳活跃情况，点击园所查看活跃名单（非严格登录事件）"
      />
      {error && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          message={`园所活跃汇总加载失败：${error}`}
          action={
            <Button size="small" onClick={() => setReloadKey((k) => k + 1)}>
              重试
            </Button>
          }
        />
      )}
      {isInitialLoading ? (
        <>
          <div className="kpi-grid">
            {kpiCards.map((card, idx) => (
              <KpiCard key={card.label} {...card} staggerIndex={idx} loading />
            ))}
          </div>
          <SkeletonRows rows={2} />
        </>
      ) : rows.length === 0 ? (
        <EmptyBlock {...emptyProps} />
      ) : (
        <>
          <div className="kpi-grid">
            {kpiCards.map((card, idx) => (
              <KpiCard key={card.label} {...card} staggerIndex={idx} />
            ))}
          </div>
          <Card className="panel-card" styles={{ body: { padding: '6px 10px 8px' } }}>
            <div className="garden-login-toolbar">
              <Input
                allowClear
                prefix={<SearchOutlined />}
                placeholder="在当前结果中搜索园所名称"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                aria-label="搜索园所名称"
                className="garden-login-toolbar__search"
              />
              <span className="garden-login-toolbar__count">
                {keyword.trim() ? `匹配 ${filteredRows.length} / ${rows.length} 所` : `共 ${rows.length} 所`}
              </span>
            </div>
            {filteredRows.length === 0 ? (
              <EmptyBlock
                title="未找到匹配的园所"
                description="试试其他关键字，或清空搜索查看全部园所"
                compact
              />
            ) : isSmallScreen ? (
              <div className="card-list" role="list">
                {pagedRows.map((row) => (
                  <article className="data-card" role="listitem" key={row.gardenId}>
                    <div className="data-card__head">
                      <div className="data-card__title">
                        <span className="data-card__name">{displayText(row.gardenName)}</span>
                        {row.salesperson && <Tag bordered={false}>{displayText(row.salesperson)}</Tag>}
                      </div>
                    </div>
                    <div className="data-card__row">
                      <span className="data-card__label">教师登录</span>
                      <span className="tabular-nums" style={{ color: CSS_PALETTE.info }}>
                        {formatNumber(row.teacherLoginCount)} 人 · {formatNumber(row.teacherLoginDays)} 人天
                      </span>
                    </div>
                    <div className="data-card__row">
                      <span className="data-card__label">家长登录</span>
                      <span className="tabular-nums" style={{ color: CSS_PALETTE.teal }}>
                        {formatNumber(row.parentLoginCount)} 人 · {formatNumber(row.parentLoginDays)} 人天
                      </span>
                    </div>
                    {(row.pcUsers != null || row.mpUsers != null) && (
                      <div className="data-card__row">
                        <span className="data-card__label">终端分布</span>
                        <span className="tabular-nums text-slate">
                          PC {formatNumber(row.pcUsers)} · 小程序 {formatNumber(row.mpUsers)}
                          {asNumber(row.dualUsers) > 0 ? `（含双端 ${formatNumber(row.dualUsers)}）` : ''}
                        </span>
                      </div>
                    )}
                    <div className="data-card__row">
                      <span className="data-card__label">最近登录</span>
                      <span className="tabular-nums">{displayText(row.lastLoginDate)}</span>
                    </div>
                    <div className="data-card__actions">
                      <Button type="link" size="small" onClick={() => openDrawer(row)}>
                        查看活跃名单
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <Table<GardenLoginSummaryVO>
                rowKey={(row) => row.gardenId}
                size="small"
                pagination={false}
                scroll={{ x: 925 }}
                dataSource={pagedRows}
                columns={columns}
                locale={{ emptyText: '未找到匹配的园所' }}
              />
            )}
            <div className="garden-login-pagination">
              <Pagination
                current={page}
                pageSize={pageSize}
                total={filteredRows.length}
                size={isSmallScreen ? 'small' : 'default'}
                showSizeChanger
                pageSizeOptions={PAGE_SIZE_OPTIONS}
                showTotal={(total) => `共 ${total} 所`}
                onChange={(nextPage, nextPageSize) => {
                  setPage(nextPage)
                  setPageSize(nextPageSize)
                }}
              />
            </div>
          </Card>
        </>
      )}

      <Drawer
        title={drawerGarden ? `${displayText(drawerGarden.gardenName)} · 登录名单` : '登录名单'}
        open={Boolean(drawerGarden)}
        onClose={closeDrawer}
        width="min(860px, 100vw)"
      >
        {usersError && (
          <Alert
            className="cockpit-alert"
            type="warning"
            showIcon
            message={usersError}
            action={
              <Button size="small" onClick={retryUsers}>
                重试
              </Button>
            }
          />
        )}
        <Tabs
          activeKey={roleTab}
          onChange={onTabChange}
          items={[
            { key: 'ALL', label: '全部' },
            { key: 'TEACHER', label: '教师' },
            { key: 'PARENT', label: '家长' },
          ]}
        />
        {!usersError && (
          <>
            <Table<GardenLoginUserVO>
              rowKey={(row) => `${roleTab}-${row.userId}`}
              size="small"
              loading={usersLoading}
              pagination={{
                current: usersPage,
                pageSize: usersPageSize,
                total: usersTotal,
                size: isSmallScreen ? 'small' : 'default',
                simple: Boolean(isSmallScreen),
                showSizeChanger: !isSmallScreen,
                pageSizeOptions: PAGE_SIZE_OPTIONS,
                showTotal: (total) => `共 ${total} 人`,
                onChange: (nextPage, nextPageSize) => {
                  setUsersPage(nextPage)
                  setUsersPageSize(nextPageSize)
                  if (drawerGarden) loadUsers(drawerGarden.gardenId, roleTab, nextPage, nextPageSize)
                },
              }}
              scroll={{ x: isSmallScreen ? 'max-content' : 742 }}
              dataSource={users}
              columns={USER_COLUMNS.map((col, idx) =>
                idx === 0
                  ? {
                      ...col,
                      render: (value: string, row: GardenLoginUserVO) => {
                        const canDrill = row.userId != null
                        return canDrill ? (
                          <button
                            type="button"
                            onClick={() =>
                              setTrajectoryTarget({ userId: row.userId, userName: row.userName })
                            }
                            style={{
                              padding: 0,
                              border: 0,
                              background: 'transparent',
                              color: CSS_PALETTE.info,
                              cursor: 'pointer',
                            }}
                          >
                            {displayText(value)}
                          </button>
                        ) : (
                          <span style={{ color: CSS_PALETTE.ink }}>{displayText(value)}</span>
                        )
                      },
                    }
                  : col,
              )}
              locale={{ emptyText: '该范围内暂无登录用户' }}
            />
            <div className="garden-login-list-footnote">
              共 {formatNumber(usersTotal)} 位登录用户；姓名与手机号按权限脱敏，家长信息一律脱敏。
            </div>
          </>
        )}
      </Drawer>
      <UserTrajectoryDrawer
        open={Boolean(trajectoryTarget)}
        userId={trajectoryTarget?.userId ?? null}
        userName={trajectoryTarget?.userName}
        defaultRange={
          stableQuery.startDate && stableQuery.endDate
            ? [stableQuery.startDate, stableQuery.endDate]
            : undefined
        }
        onClose={() => setTrajectoryTarget(null)}
      />
    </section>
  )
}
