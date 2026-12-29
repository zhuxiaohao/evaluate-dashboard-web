import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  message,
  type TableProps,
} from 'antd'
import {
  CopyOutlined,
  PlusOutlined,
  ReloadOutlined,
  SafetyOutlined,
  SearchOutlined,
  StopOutlined,
  TeamOutlined,
  UserOutlined,
} from '@ant-design/icons'
import type { AuthUserVO, DashboardUserRole } from '../../api/auth'
import {
  createUser,
  deleteUser,
  fetchMenuCatalog,
  fetchUsers,
  resetUserPassword,
  updateUser,
  updateUserPermissions,
  updateUserStatus,
  type MenuCatalogVO,
  type UserSummaryVO,
} from '../../api/users'
import { CSS_PALETTE } from '../../constants/theme'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'
import { copyText as copyToClipboard, isAbortLikeError, messageOf } from '../../utils/format'
import KpiCard from '../ui/KpiCard'
import '../../styles/cockpit.css'

type Columns<T> = NonNullable<TableProps<T>['columns']>

interface UserManageViewProps {
  active?: boolean
  currentUserId?: number
  currentUserRole?: string
  onCurrentUserChanged?: () => void
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
}

function generateStrongPassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$'
  const buf = new Uint32Array(length)
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(buf)
  } else {
    for (let i = 0; i < length; i += 1) buf[i] = Math.floor(Math.random() * 100000)
  }
  const base = Array.from(buf, (n) => chars[n % chars.length]).join('')
  return `Aa1${base.slice(3)}`
}

async function copyText(text: string): Promise<void> {
  try {
    await copyToClipboard(text)
    message.success('已复制到剪贴板')
  } catch {
    message.warning('复制失败，请手动选中复制')
  }
}

/** 独立账号与分组菜单权限管理视图 */
export default function UserManageView({
  active = true,
  currentUserId,
  currentUserRole,
  onCurrentUserChanged,
  onLoadingChange,
  onLoaded,
}: UserManageViewProps) {
  const isSuperAdmin = currentUserRole === 'SUPER_ADMIN'
  const isSmallScreen = useIsSmallScreen()
  const [catalog, setCatalog] = useState<MenuCatalogVO | null>(null)
  const catalogRef = useRef<MenuCatalogVO | null>(null)
  const [rows, setRows] = useState<AuthUserVO[]>([])
  const [total, setTotal] = useState(0)
  const [summary, setSummary] = useState<UserSummaryVO>({
    totalCount: 0,
    enabledCount: 0,
    disabledCount: 0,
    adminCount: 0,
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [keyword, setKeyword] = useState('')
  const [pageNum, setPageNum] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const [createModalOpen, setCreateModalOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<AuthUserVO | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [selectedCreateMenus, setSelectedCreateMenus] = useState<string[]>([])
  const [credentialTip, setCredentialTip] = useState<{ username: string; password: string } | null>(null)

  const [permTarget, setPermTarget] = useState<AuthUserVO | null>(null)
  const [permDraft, setPermDraft] = useState<string[]>([])
  const [permSaving, setPermSaving] = useState(false)

  const [resetTarget, setResetTarget] = useState<AuthUserVO | null>(null)
  const [resetSaving, setResetSaving] = useState(false)

  const [userForm] = Form.useForm()
  const [resetForm] = Form.useForm()

  const totalMenuCount = catalog?.allMenuKeys.length ?? 17

  const loadData = useCallback(
    async (signal?: AbortSignal) => {
      setLoading(true)
      onLoadingChange?.(true)
      try {
        const cachedCatalog = catalogRef.current
        const [cat, list] = await Promise.all([
          cachedCatalog ? Promise.resolve(cachedCatalog) : fetchMenuCatalog({ signal }),
          fetchUsers(
            {
              keyword: keyword.trim() || undefined,
              pageNum,
              pageSize,
            },
            { signal },
          ),
        ])
        if (signal?.aborted) return
        if (!cachedCatalog) {
          catalogRef.current = cat
          setCatalog(cat)
        }
        setRows(list.rows ?? [])
        setTotal(list.total ?? 0)
        if (list.stats) {
          setSummary({
            totalCount: list.stats.total,
            enabledCount: list.stats.activeCount,
            disabledCount: list.stats.disabledCount,
            adminCount: list.stats.adminCount,
          })
        } else if (list.summary) {
          setSummary(list.summary)
        }
        setError(null)
        onLoaded?.()
      } catch (err) {
        if (signal?.aborted || isAbortLikeError(err)) return
        setError(messageOf(err) || '加载用户列表失败')
      } finally {
        if (!signal?.aborted) {
          setLoading(false)
          onLoadingChange?.(false)
        }
      }
    },
    [keyword, pageNum, pageSize, onLoadingChange, onLoaded],
  )

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    void loadData(controller.signal)
    return () => controller.abort()
  }, [active, loadData])

  const openCreateModal = () => {
    setEditingUser(null)
    const defaultRole: DashboardUserRole = 'OPERATOR'
    const defaultPwd = generateStrongPassword()
    userForm.resetFields()
    userForm.setFieldsValue({
      role: defaultRole,
      password: defaultPwd,
      mustChangePassword: false,
    })
    setSelectedCreateMenus(catalog?.roleDefaults[defaultRole] ?? [])
    setCreateModalOpen(true)
  }

  const openEditModal = (user: AuthUserVO) => {
    setEditingUser(user)
    userForm.resetFields()
    userForm.setFieldsValue({
      username: user.username,
      displayName: user.displayName,
      role: user.role,
      organId: user.organId ?? undefined,
      gardenId: user.gardenId ?? undefined,
      remark: user.remark ?? '',
    })
    setCreateModalOpen(true)
  }

  const handleUserSubmit = async (values: Record<string, unknown>) => {
    setSubmitting(true)
    try {
      if (editingUser) {
        await updateUser(editingUser.id, {
          username: String(values.username ?? '').trim(),
          displayName: String(values.displayName ?? ''),
          role: editingUser.role,
          organId: values.organId ? Number(values.organId) : null,
          gardenId: values.gardenId ? Number(values.gardenId) : null,
          remark: String(values.remark ?? ''),
        })
        message.success('账号信息已更新')
        if (editingUser.id === currentUserId) onCurrentUserChanged?.()
      } else {
        const rawPwd = String(values.password ?? '')
        const created = await createUser({
          username: String(values.username ?? ''),
          password: rawPwd,
          displayName: String(values.displayName ?? ''),
          role: 'OPERATOR',
          menuPermissions: selectedCreateMenus,
          organId: values.organId ? Number(values.organId) : null,
          gardenId: values.gardenId ? Number(values.gardenId) : null,
          remark: String(values.remark ?? ''),
          mustChangePassword: false,
        })
        message.success('账号开通成功')
        setCredentialTip({ username: created.username, password: rawPwd })
      }
      setCreateModalOpen(false)
      void loadData()
    } catch (err) {
      message.error(messageOf(err) || '保存失败')
    } finally {
      setSubmitting(false)
    }
  }

  const openPermDrawer = (user: AuthUserVO) => {
    setPermTarget(user)
    setPermDraft(
      user.role === 'SUPER_ADMIN'
        ? (catalog?.allMenuKeys ?? [])
        : Array.isArray(user.menuPermissions)
          ? [...user.menuPermissions]
          : [],
    )
  }

  const handleSavePermissions = async () => {
    if (!permTarget) return
    setPermSaving(true)
    try {
      await updateUserPermissions(permTarget.id, permDraft)
      message.success('菜单权限已更新并实时生效')
      if (permTarget.id === currentUserId) onCurrentUserChanged?.()
      setPermTarget(null)
      void loadData()
    } catch (err) {
      message.error(messageOf(err) || '保存权限失败')
    } finally {
      setPermSaving(false)
    }
  }

  const handleToggleStatus = async (user: AuthUserVO, checked: boolean) => {
    try {
      await updateUserStatus(user.id, checked ? 1 : 0)
      message.success(checked ? '已启用该账号' : '已禁用并踢下线')
      void loadData()
    } catch (err) {
      message.error(messageOf(err) || '状态更新失败')
    }
  }

  const handleDeleteUser = async (user: AuthUserVO) => {
    try {
      await deleteUser(user.id)
      message.success('账号已删除')
      void loadData()
    } catch (err) {
      message.error(messageOf(err) || '删除失败')
    }
  }

  const handleResetPassword = async (values: { newPassword: string; mustChangePassword: boolean }) => {
    if (!resetTarget) return
    setResetSaving(true)
    try {
      await resetUserPassword(resetTarget.id, values.newPassword, values.mustChangePassword)
      message.success('密码已重置并踢出该用户在线终端')
      setCredentialTip({ username: resetTarget.username, password: values.newPassword })
      setResetTarget(null)
    } catch (err) {
      message.error(messageOf(err) || '重置密码失败')
    } finally {
      setResetSaving(false)
    }
  }

  const isPermDirty = useMemo(() => {
    if (!permTarget || permTarget.role === 'SUPER_ADMIN') return false
    const orig = Array.from(
      new Set(Array.isArray(permTarget.menuPermissions) ? permTarget.menuPermissions : []),
    ).sort()
    const draft = Array.from(new Set(permDraft)).sort()
    return orig.length !== draft.length || orig.some((k, idx) => k !== draft[idx])
  }, [permTarget, permDraft])

  const handleClosePermDrawer = () => {
    if (isPermDirty) {
      Modal.confirm({
        title: '放弃未保存的权限修改？',
        content: '当前权限修改尚未保存，确定放弃吗？',
        okText: '放弃修改',
        cancelText: '继续编辑',
        onOk: () => setPermTarget(null),
      })
      return
    }
    setPermTarget(null)
  }

  const renderPermissionMatrix = (
    selected: string[],
    onChange: (next: string[]) => void,
    disabled = false,
  ) => {
    if (!catalog) return null
    const selectedSet = new Set(selected)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
        {catalog.groups.map((group) => {
          const keys = group.items.map((item) => item.key)
          const checkedCount = keys.filter((k) => selectedSet.has(k)).length
          const allChecked = checkedCount === keys.length && keys.length > 0
          const indeterminate = checkedCount > 0 && checkedCount < keys.length
          return (
            <div
              key={group.key}
              style={{
                padding: 'var(--space-3) var(--space-4)',
                borderRadius: 'var(--radius-control)',
                border: `1px solid ${CSS_PALETTE.line}`,
                background: CSS_PALETTE.surface,
              }}
            >
              <div style={{ marginBottom: 'var(--space-3)' }}>
                <Checkbox
                  disabled={disabled}
                  checked={allChecked}
                  indeterminate={indeterminate}
                  onChange={(e) => {
                    const next = new Set(selected)
                    if (e.target.checked) keys.forEach((k) => next.add(k))
                    else keys.forEach((k) => next.delete(k))
                    onChange(Array.from(next))
                  }}
                >
                  <strong style={{ color: CSS_PALETTE.ink, fontSize: 13 }}>{group.title}</strong>
                </Checkbox>
              </div>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))',
                  gap: 'var(--space-2) var(--space-3)',
                }}
              >
                {group.items.map((item) => {
                  const checked = selectedSet.has(item.key)
                  return (
                    <Tooltip key={item.key} title={item.description}>
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 'var(--space-2)',
                          padding: 'var(--space-2) var(--space-3)',
                          borderRadius: 'var(--radius-md)',
                          border: `1px solid ${checked ? CSS_PALETTE.brand : CSS_PALETTE.line}`,
                          background: CSS_PALETTE.surface,
                          transition: 'border-color 150ms ease',
                        }}
                      >
                        <Checkbox
                          disabled={disabled}
                          checked={checked}
                          onChange={(e) => {
                            const next = new Set(selected)
                            if (e.target.checked) next.add(item.key)
                            else next.delete(item.key)
                            onChange(Array.from(next))
                          }}
                          style={{ minWidth: 0, flex: 1 }}
                        >
                          <span style={{ color: CSS_PALETTE.ink, fontSize: 13 }}>{item.label}</span>
                        </Checkbox>
                        <span
                          style={{
                            fontFamily: 'var(--font-mono)',
                            fontSize: 11,
                            color: CSS_PALETTE.muted,
                            whiteSpace: 'nowrap',
                            flexShrink: 0,
                          }}
                        >
                          {item.key}
                        </span>
                      </div>
                    </Tooltip>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
    )
  }

  const menuLabelMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const group of catalog?.groups ?? []) {
      for (const item of group.items) {
        map.set(item.key, item.label)
      }
    }
    return map
  }, [catalog])

  const columns = useMemo<Columns<AuthUserVO>>(
    () => [
      {
        title: '账号',
        dataIndex: 'username',
        key: 'username',
        render: (username: string, record) => (
          <Space size={6} style={{ whiteSpace: 'nowrap' }}>
            <strong style={{ fontFamily: 'var(--font-mono)', color: CSS_PALETTE.ink }}>{username}</strong>
            {record.id === currentUserId && (
              <Tag bordered={false} color="processing" style={{ marginInlineEnd: 0 }}>
                当前
              </Tag>
            )}
          </Space>
        ),
      },
      {
        title: '姓名',
        dataIndex: 'displayName',
        key: 'displayName',
        render: (val?: string) => <span style={{ whiteSpace: 'nowrap' }}>{val || '—'}</span>,
      },
      {
        title: '身份与菜单权限',
        key: 'perms',
        render: (_, record) => {
          if (record.role === 'SUPER_ADMIN') {
            return (
              <Tag color="purple" bordered={false} style={{ fontWeight: 600, marginInlineEnd: 0 }}>
                全部权限 · 超管
              </Tag>
            )
          }
          const perms = record.menuPermissions ?? []
          const preview = perms.slice(0, 3)
          const rest = perms.length - preview.length
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              <span style={{ fontSize: 12, color: CSS_PALETTE.muted }}>
                已授权 {perms.length}/{totalMenuCount} 项
              </span>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                {preview.map((k) => (
                  <Tag key={k} bordered={false} style={{ marginInlineEnd: 0, fontSize: 12 }}>
                    {menuLabelMap.get(k) ?? k}
                  </Tag>
                ))}
                {rest > 0 && (
                  <Tag bordered={false} style={{ marginInlineEnd: 0, fontSize: 12 }}>
                    +{rest}
                  </Tag>
                )}
              </div>
            </div>
          )
        },
      },
      {
        title: '状态',
        dataIndex: 'status',
        key: 'status',
        render: (status: 0 | 1) => (
          <Tag
            color={status === 1 ? 'success' : 'error'}
            bordered={false}
            style={{ marginInlineEnd: 0, whiteSpace: 'nowrap' }}
          >
            {status === 1 ? '启用' : '禁用'}
          </Tag>
        ),
      },
      {
        title: '最近登录',
        dataIndex: 'lastLoginAt',
        key: 'lastLoginAt',
        render: (val?: string | null) => (
          <span className="tabular-nums" style={{ whiteSpace: 'nowrap' }}>
            {val || '从未登录'}
          </span>
        ),
      },
      {
        title: '备注',
        dataIndex: 'remark',
        key: 'remark',
        ellipsis: true,
        render: (val?: string) => (
          <span style={{ color: val ? CSS_PALETTE.slate : CSS_PALETTE.muted, whiteSpace: 'nowrap' }}>
            {val || '—'}
          </span>
        ),
      },
      {
        title: '操作',
        key: 'actions',
        render: (_, record) => {
          const isSelf = record.id === currentUserId
          const cannotManage = !isSuperAdmin && record.role === 'SUPER_ADMIN'
          if (record.role === 'SUPER_ADMIN' && isSelf) {
            return (
              <span style={{ color: CSS_PALETTE.muted, fontSize: 13, whiteSpace: 'nowrap' }}>系统内置</span>
            )
          }
          if (cannotManage) {
            return (
              <span style={{ color: CSS_PALETTE.muted, fontSize: 13, whiteSpace: 'nowrap' }}>
                仅超管可操作
              </span>
            )
          }
          return (
            <Space size={6} wrap={false}>
              <Button size="small" onClick={() => openPermDrawer(record)}>
                权限
              </Button>
              <Button size="small" onClick={() => openEditModal(record)}>
                编辑
              </Button>
              <Button
                size="small"
                onClick={() => {
                  setResetTarget(record)
                  resetForm.setFieldsValue({
                    newPassword: generateStrongPassword(),
                    mustChangePassword: false,
                  })
                }}
              >
                重置密码
              </Button>
              {record.status === 1 ? (
                <Popconfirm
                  title={`禁用账号「${record.username}」？`}
                  description="禁用后该账号将被立即强制下线，确认禁用？"
                  disabled={isSelf}
                  onConfirm={() => void handleToggleStatus(record, false)}
                >
                  <Button size="small" disabled={isSelf}>
                    禁用
                  </Button>
                </Popconfirm>
              ) : (
                <Button size="small" onClick={() => void handleToggleStatus(record, true)}>
                  启用
                </Button>
              )}
              <Popconfirm
                title={`确定删除账号「${record.username}」？`}
                description="删除后该账号所有在线终端将立即失效。"
                disabled={isSelf}
                onConfirm={() => void handleDeleteUser(record)}
              >
                <Button size="small" disabled={isSelf}>
                  删除
                </Button>
              </Popconfirm>
            </Space>
          )
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentUserId, isSuperAdmin, totalMenuCount, menuLabelMap, catalog],
  )

  return (
    <div className="cockpit-shell">
      {error && (
        <Alert
          type="error"
          showIcon
          closable
          message={error}
          onClose={() => setError(null)}
          action={
            <Button size="small" onClick={() => void loadData()}>
              重试
            </Button>
          }
        />
      )}

      {credentialTip && (
        <Alert
          type="success"
          showIcon
          closable
          onClose={() => setCredentialTip(null)}
          message={`账号凭证已生成（仅本次展示）：账号 ${credentialTip.username} / 初始密码 ${credentialTip.password}`}
          action={
            <Button
              size="small"
              icon={<CopyOutlined />}
              onClick={() =>
                void copyText(`账号：${credentialTip.username}\n初始密码：${credentialTip.password}`)
              }
            >
              复制凭证
            </Button>
          }
        />
      )}

      <div className="kpi-grid">
        <KpiCard
          label="总账号数"
          value={String(summary.totalCount)}
          numericValue={summary.totalCount}
          staggerIndex={0}
          loading={loading && rows.length === 0}
          unit="个"
          caption="独立账号库全部记录"
          icon={<TeamOutlined />}
          accent={CSS_PALETTE.brand}
        />
        <KpiCard
          label="已启用账号"
          value={String(summary.enabledCount)}
          numericValue={summary.enabledCount}
          staggerIndex={1}
          loading={loading && rows.length === 0}
          unit="个"
          caption="可正常登录访问看板"
          icon={<UserOutlined />}
          accent={CSS_PALETTE.success}
        />
        <KpiCard
          label="已禁用账号"
          value={String(summary.disabledCount)}
          numericValue={summary.disabledCount}
          staggerIndex={2}
          loading={loading && rows.length === 0}
          unit="个"
          caption="在线会话已即时踢出"
          icon={<StopOutlined />}
          accent={CSS_PALETTE.warning}
        />
        <KpiCard
          label="管理员账号"
          value={String(summary.adminCount)}
          numericValue={summary.adminCount}
          staggerIndex={3}
          loading={loading && rows.length === 0}
          unit="个"
          caption="含超级管理员与管理员"
          icon={<SafetyOutlined />}
          accent={CSS_PALETTE.info}
        />
      </div>

      <div className="cockpit-panel lux-card panel-stagger-in" style={{ '--stagger-i': 1 } as CSSProperties}>
        <div
          className="cockpit-panel__header"
          style={{ flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' }}
        >
          <Space wrap style={{ width: isSmallScreen ? '100%' : undefined }}>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="搜索账号或姓名"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value)
                setPageNum(1)
              }}
              style={{ width: isSmallScreen ? '100%' : 'min(260px, 100%)' }}
            />
          </Space>
          <Space
            style={{
              width: isSmallScreen ? '100%' : undefined,
              justifyContent: isSmallScreen ? 'flex-end' : undefined,
            }}
          >
            <Button icon={<ReloadOutlined />} onClick={() => void loadData()} loading={loading}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
              开通新账号
            </Button>
          </Space>
        </div>

        <div className={loading && rows.length > 0 ? 'ui-refetching' : undefined}>
          {isSmallScreen ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {rows.map((record) => {
                const isSelf = record.id === currentUserId
                const cannotManage = !isSuperAdmin && record.role === 'SUPER_ADMIN'
                const perms = record.menuPermissions ?? []
                return (
                  <div
                    key={record.id}
                    style={{
                      padding: 'var(--space-3)',
                      borderRadius: 'var(--radius-lg)',
                      border: `1px solid ${CSS_PALETTE.line}`,
                      background: CSS_PALETTE.surface,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 'var(--space-2)',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 'var(--space-2)',
                      }}
                    >
                      <div
                        style={{
                          minWidth: 0,
                          display: 'flex',
                          alignItems: 'center',
                          gap: 6,
                          flexWrap: 'wrap',
                        }}
                      >
                        <strong style={{ fontFamily: 'var(--font-mono)', color: CSS_PALETTE.ink }}>
                          {record.username}
                        </strong>
                        <span style={{ color: CSS_PALETTE.slate, fontSize: 13 }}>
                          {record.displayName || '—'}
                        </span>
                        {isSelf && (
                          <Tag bordered={false} color="processing" style={{ marginInlineEnd: 0 }}>
                            当前
                          </Tag>
                        )}
                      </div>
                      <Tag
                        color={record.status === 1 ? 'success' : 'error'}
                        bordered={false}
                        style={{ marginInlineEnd: 0, flexShrink: 0 }}
                      >
                        {record.status === 1 ? '启用' : '禁用'}
                      </Tag>
                    </div>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 'var(--space-2)',
                        flexWrap: 'wrap',
                        fontSize: 12,
                        color: CSS_PALETTE.muted,
                      }}
                    >
                      {record.role === 'SUPER_ADMIN' ? (
                        <Tag color="purple" bordered={false} style={{ marginInlineEnd: 0, fontWeight: 600 }}>
                          全部权限 · 超管
                        </Tag>
                      ) : (
                        <Tag
                          bordered={false}
                          style={{ marginInlineEnd: 0, cursor: cannotManage ? 'default' : 'pointer' }}
                          onClick={cannotManage ? undefined : () => openPermDrawer(record)}
                        >
                          已授权 {perms.length}/{totalMenuCount} 项
                        </Tag>
                      )}
                      <span className="tabular-nums">{record.lastLoginAt || '从未登录'}</span>
                    </div>
                    {record.remark && (
                      <div style={{ fontSize: 12, color: CSS_PALETTE.slate }}>{record.remark}</div>
                    )}
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: 6,
                        paddingTop: 'var(--space-2)',
                        borderTop: `1px solid ${CSS_PALETTE.lineSoft}`,
                      }}
                    >
                      {record.role === 'SUPER_ADMIN' && isSelf ? (
                        <span style={{ color: CSS_PALETTE.muted, fontSize: 12 }}>系统内置</span>
                      ) : cannotManage ? (
                        <span style={{ color: CSS_PALETTE.muted, fontSize: 12 }}>仅超管可操作</span>
                      ) : (
                        <>
                          <Button size="small" onClick={() => openPermDrawer(record)}>
                            配置权限
                          </Button>
                          <Button size="small" onClick={() => openEditModal(record)}>
                            编辑
                          </Button>
                          <Button
                            size="small"
                            onClick={() => {
                              setResetTarget(record)
                              resetForm.setFieldsValue({
                                newPassword: generateStrongPassword(),
                                mustChangePassword: false,
                              })
                            }}
                          >
                            重置密码
                          </Button>
                          {record.status === 1 ? (
                            <Popconfirm
                              title={`禁用账号「${record.username}」？`}
                              description="禁用后该账号将被立即强制下线，确认禁用？"
                              disabled={isSelf}
                              onConfirm={() => void handleToggleStatus(record, false)}
                            >
                              <Button size="small" disabled={isSelf}>
                                禁用
                              </Button>
                            </Popconfirm>
                          ) : (
                            <Button size="small" onClick={() => void handleToggleStatus(record, true)}>
                              启用
                            </Button>
                          )}
                          <Popconfirm
                            title={`确定删除账号「${record.username}」？`}
                            description="删除后该账号所有在线终端将立即失效。"
                            disabled={isSelf}
                            onConfirm={() => void handleDeleteUser(record)}
                          >
                            <Button size="small" disabled={isSelf}>
                              删除
                            </Button>
                          </Popconfirm>
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            <Table<AuthUserVO>
              rowKey="id"
              loading={loading && rows.length === 0}
              columns={columns}
              dataSource={rows}
              scroll={{ x: 880 }}
              pagination={{
                current: pageNum,
                pageSize,
                total,
                showSizeChanger: true,
                showTotal: (t) => `共 ${t} 个账号`,
                onChange: (p, s) => {
                  setPageNum(p)
                  setPageSize(s)
                },
              }}
            />
          )}
        </div>
      </div>

      <Modal
        open={createModalOpen}
        centered
        width={isSmallScreen ? 'calc(100vw - 24px)' : 820}
        title={
          <Space size={8}>
            <TeamOutlined />
            <span>{editingUser ? `编辑账号：${editingUser.username}` : '开通新账号'}</span>
          </Space>
        }
        styles={{ body: { maxHeight: '68vh', overflowY: 'auto', paddingRight: 8 } }}
        okText="保存"
        cancelText="取消"
        onCancel={() => setCreateModalOpen(false)}
        onOk={() => userForm.submit()}
        confirmLoading={submitting}
      >
        <Form form={userForm} layout="vertical" onFinish={(v) => void handleUserSubmit(v)}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: isSmallScreen ? '1fr' : 'repeat(2, minmax(0, 1fr))',
              gap: '0 14px',
            }}
          >
            <Form.Item
              name="username"
              label="登录账号"
              rules={[
                { required: true, message: '请输入登录账号' },
                { pattern: /^[A-Za-z0-9._@-]{3,64}$/, message: '3~64 位字母、数字或 . _ @ -' },
              ]}
            >
              <Input placeholder="3-64 位字母/数字/._@-" />
            </Form.Item>
            <Form.Item
              name="displayName"
              label="显示姓名"
              rules={[{ required: true, message: '请输入姓名' }]}
            >
              <Input placeholder="如 张三" />
            </Form.Item>
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: editingUser || isSmallScreen ? '1fr' : 'repeat(2, minmax(0, 1fr))',
              gap: '0 14px',
            }}
          >
            {!editingUser && (
              <Form.Item
                name="password"
                label="初始密码"
                rules={[
                  { required: true, message: '请输入初始密码' },
                  { min: 8, max: 64, message: '长度 8~64 位' },
                  { pattern: /^(?=.*[A-Za-z])(?=.*\d).+$/, message: '须含字母和数字' },
                ]}
              >
                <Space.Compact style={{ width: '100%' }}>
                  <Input.Password placeholder="8~64 位，含字母与数字" />
                  <Button
                    onClick={() => userForm.setFieldValue('password', generateStrongPassword())}
                    title="随机生成强密码"
                  >
                    随机生成
                  </Button>
                </Space.Compact>
              </Form.Item>
            )}
            <Form.Item name="remark" label="备注 / 部门">
              <Input placeholder="选填，如：运营部" />
            </Form.Item>
          </div>
          {!editingUser && catalog && (
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: 8,
                  marginBottom: 10,
                }}
              >
                <strong style={{ color: CSS_PALETTE.ink, fontSize: 13.5 }}>
                  菜单权限（已选 {selectedCreateMenus.length} / {totalMenuCount} 项）
                </strong>
                <Space size={6} wrap>
                  <Button size="small" onClick={() => setSelectedCreateMenus(catalog.allMenuKeys)}>
                    全选
                  </Button>
                  <Button
                    size="small"
                    onClick={() => setSelectedCreateMenus(catalog.roleDefaults.OPERATOR ?? [])}
                  >
                    运营预设
                  </Button>
                  <Button
                    size="small"
                    onClick={() => setSelectedCreateMenus(catalog.roleDefaults.VIEWER ?? [])}
                  >
                    只读看板
                  </Button>
                  <Button size="small" onClick={() => setSelectedCreateMenus([])}>
                    清空
                  </Button>
                </Space>
              </div>
              {renderPermissionMatrix(selectedCreateMenus, setSelectedCreateMenus)}
            </div>
          )}
        </Form>
      </Modal>

      <Drawer
        open={Boolean(permTarget)}
        width={isSmallScreen ? '100%' : 620}
        title={
          <Space size={8}>
            <span>
              {permTarget
                ? `配置菜单权限：${permTarget.displayName}（${permTarget.username}）`
                : '配置菜单权限'}
            </span>
            {isPermDirty && (
              <Tag color="warning" bordered={false} style={{ marginInlineEnd: 0 }}>
                未保存
              </Tag>
            )}
          </Space>
        }
        onClose={handleClosePermDrawer}
        extra={
          <Button
            type="primary"
            loading={permSaving}
            disabled={permTarget?.role === 'SUPER_ADMIN' || !isPermDirty}
            onClick={() => void handleSavePermissions()}
          >
            保存权限
          </Button>
        }
      >
        {permTarget?.role === 'SUPER_ADMIN' && (
          <Alert
            type="info"
            showIcon
            style={{ marginBottom: 'var(--space-4)' }}
            message="超级管理员默认拥有全部菜单权限，不可缩减。"
          />
        )}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 12,
            flexWrap: 'wrap',
            gap: 8,
          }}
        >
          <span style={{ color: CSS_PALETTE.slate }}>
            已选 <strong style={{ color: CSS_PALETTE.ink }}>{permDraft.length}</strong> / {totalMenuCount} 项
          </span>
          <Space>
            <Button
              size="small"
              disabled={permTarget?.role === 'SUPER_ADMIN'}
              onClick={() => setPermDraft(catalog?.allMenuKeys ?? [])}
            >
              全选
            </Button>
            <Button
              size="small"
              disabled={permTarget?.role === 'SUPER_ADMIN'}
              onClick={() => setPermDraft([])}
            >
              清空
            </Button>
            <Button
              size="small"
              disabled={permTarget?.role === 'SUPER_ADMIN'}
              onClick={() =>
                setPermDraft(permTarget && catalog ? (catalog.roleDefaults[permTarget.role] ?? []) : [])
              }
            >
              套用角色默认模板
            </Button>
          </Space>
        </div>
        {renderPermissionMatrix(permDraft, setPermDraft, permTarget?.role === 'SUPER_ADMIN')}
      </Drawer>

      <Modal
        open={Boolean(resetTarget)}
        title={resetTarget ? `重置密码：${resetTarget.username}` : '重置密码'}
        onCancel={() => setResetTarget(null)}
        onOk={() => resetForm.submit()}
        confirmLoading={resetSaving}
      >
        <Form form={resetForm} layout="vertical" onFinish={(v) => void handleResetPassword(v)}>
          <Form.Item
            name="newPassword"
            label="新密码"
            rules={[
              { required: true, message: '请输入新密码' },
              { min: 8, max: 64, message: '长度 8~64 位' },
              { pattern: /^(?=.*[A-Za-z])(?=.*\d).+$/, message: '须含字母和数字' },
            ]}
          >
            <Space.Compact style={{ width: '100%' }}>
              <Input placeholder="8~64 位，须包含字母和数字" />
              <Button onClick={() => resetForm.setFieldValue('newPassword', generateStrongPassword())}>
                随机
              </Button>
            </Space.Compact>
          </Form.Item>
          <Form.Item name="mustChangePassword" valuePropName="checked" label="下次登录强制改密">
            <Switch />
          </Form.Item>
        </Form>
      </Modal>
    </div>
  )
}
