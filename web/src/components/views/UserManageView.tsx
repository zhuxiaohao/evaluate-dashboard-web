import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  Drawer,
  Form,
  Input,
  Modal,
  Popconfirm,
  Select,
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
  DeleteOutlined,
  EditOutlined,
  KeyOutlined,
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
import { isAbortLikeError, messageOf } from '../../utils/format'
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

const ROLE_META: Record<DashboardUserRole, { label: string; color: string }> = {
  SUPER_ADMIN: { label: '超级管理员', color: 'purple' },
  ADMIN: { label: '系统管理员', color: 'blue' },
  OPERATOR: { label: '平台运营', color: 'cyan' },
  VIEWER: { label: '只读查看', color: 'default' },
  PRINCIPAL: { label: '园长视角', color: 'gold' },
}

const ROLE_OPTIONS: { label: string; value: DashboardUserRole }[] = [
  { label: '超级管理员', value: 'SUPER_ADMIN' },
  { label: '系统管理员', value: 'ADMIN' },
  { label: '平台运营', value: 'OPERATOR' },
  { label: '只读查看', value: 'VIEWER' },
  { label: '园长视角', value: 'PRINCIPAL' },
]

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
    await navigator.clipboard.writeText(text)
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
  const availableRoleOptions = useMemo(
    () => (isSuperAdmin ? ROLE_OPTIONS : ROLE_OPTIONS.filter((opt) => opt.value !== 'SUPER_ADMIN')),
    [isSuperAdmin],
  )
  const [catalog, setCatalog] = useState<MenuCatalogVO | null>(null)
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
  const [roleFilter, setRoleFilter] = useState<string | undefined>()
  const [statusFilter, setStatusFilter] = useState<number | undefined>()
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
        const [cat, list] = await Promise.all([
          catalog ? Promise.resolve(catalog) : fetchMenuCatalog({ signal }),
          fetchUsers(
            {
              keyword: keyword.trim() || undefined,
              role: roleFilter,
              status: statusFilter,
              pageNum,
              pageSize,
            },
            { signal },
          ),
        ])
        if (signal?.aborted) return
        if (!catalog) setCatalog(cat)
        setRows(list.rows ?? [])
        setTotal(list.total ?? 0)
        if (list.summary) setSummary(list.summary)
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
    [catalog, keyword, roleFilter, statusFilter, pageNum, pageSize, onLoadingChange, onLoaded],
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
          displayName: String(values.displayName ?? ''),
          role: values.role as DashboardUserRole,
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
          role: values.role as DashboardUserRole,
          menuPermissions: selectedCreateMenus,
          organId: values.organId ? Number(values.organId) : null,
          gardenId: values.gardenId ? Number(values.gardenId) : null,
          remark: String(values.remark ?? ''),
          mustChangePassword: Boolean(values.mustChangePassword),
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

  const renderPermissionMatrix = (
    selected: string[],
    onChange: (next: string[]) => void,
    disabled = false,
  ) => {
    if (!catalog) return null
    const selectedSet = new Set(selected)
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {catalog.groups.map((group) => {
          const keys = group.items.map((item) => item.key)
          const checkedCount = keys.filter((k) => selectedSet.has(k)).length
          const allChecked = checkedCount === keys.length && keys.length > 0
          const indeterminate = checkedCount > 0 && checkedCount < keys.length
          return (
            <div
              key={group.key}
              style={{
                padding: '12px 14px',
                borderRadius: 'var(--radius-control)',
                border: `1px solid ${CSS_PALETTE.line}`,
                background: CSS_PALETTE.surface,
              }}
            >
              <div style={{ marginBottom: 10 }}>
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
                  gap: 8,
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
                          gap: 8,
                          padding: '8px 10px',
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

  const columns = useMemo<Columns<AuthUserVO>>(
    () => [
      { title: '登录账号', dataIndex: 'username', key: 'username', width: 150 },
      { title: '姓名', dataIndex: 'displayName', key: 'displayName', width: 130 },
      {
        title: '角色',
        dataIndex: 'role',
        key: 'role',
        width: 120,
        render: (role: DashboardUserRole) => {
          const meta = ROLE_META[role] ?? { label: role, color: 'default' }
          return <Tag color={meta.color}>{meta.label}</Tag>
        },
      },
      {
        title: '菜单权限',
        key: 'perms',
        width: 150,
        render: (_, record) => {
          const count = record.role === 'SUPER_ADMIN' ? totalMenuCount : (record.menuPermissions?.length ?? 0)
          return (
            <Button size="small" type="link" onClick={() => openPermDrawer(record)}>
              已授权 {count} / {totalMenuCount} 项
            </Button>
          )
        },
      },
      {
        title: '状态',
        dataIndex: 'status',
        key: 'status',
        width: 100,
        render: (status: 0 | 1, record) => {
          const isSelf = record.id === currentUserId
          const cannotManage = !isSuperAdmin && record.role === 'SUPER_ADMIN'
          const disabled = isSelf || cannotManage
          const switchNode = (
            <Switch
              size="small"
              checked={status === 1}
              disabled={disabled}
              onChange={status === 1 ? undefined : (checked) => void handleToggleStatus(record, checked)}
            />
          )
          if (isSelf) return <Tooltip title="不可禁用当前登录账号">{switchNode}</Tooltip>
          if (cannotManage) return <Tooltip title="仅超级管理员可操作">{switchNode}</Tooltip>
          if (status === 1) {
            return (
              <Popconfirm
                title={`禁用账号「${record.username}」？`}
                description="禁用后该账号将被立即强制下线，确认禁用？"
                onConfirm={() => void handleToggleStatus(record, false)}
              >
                {switchNode}
              </Popconfirm>
            )
          }
          return switchNode
        },
      },
      {
        title: '最后登录时间',
        dataIndex: 'lastLoginAt',
        key: 'lastLoginAt',
        width: 170,
        render: (val?: string | null) => val || '从未登录',
      },
      {
        title: '操作',
        key: 'actions',
        width: 260,
        render: (_, record) => {
          const isSelf = record.id === currentUserId
          const cannotManage = !isSuperAdmin && record.role === 'SUPER_ADMIN'
          return (
            <Space size={4} wrap>
              <Button
                size="small"
                type="text"
                icon={<SafetyOutlined />}
                disabled={cannotManage}
                onClick={() => openPermDrawer(record)}
              >
                权限
              </Button>
              <Button
                size="small"
                type="text"
                icon={<EditOutlined />}
                disabled={cannotManage}
                onClick={() => openEditModal(record)}
              >
                编辑
              </Button>
              <Button
                size="small"
                type="text"
                icon={<KeyOutlined />}
                disabled={cannotManage}
                onClick={() => {
                  setResetTarget(record)
                  resetForm.setFieldsValue({
                    newPassword: generateStrongPassword(),
                    mustChangePassword: false,
                  })
                }}
              >
                改密
              </Button>
              <Popconfirm
                title={`确定删除账号「${record.username}」？`}
                description="删除后该账号所有在线终端将立即失效。"
                disabled={isSelf || cannotManage}
                onConfirm={() => void handleDeleteUser(record)}
              >
                <Button
                  size="small"
                  type="text"
                  danger
                  icon={<DeleteOutlined />}
                  disabled={isSelf || cannotManage}
                >
                  删除
                </Button>
              </Popconfirm>
            </Space>
          )
        },
      },
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [currentUserId, totalMenuCount, catalog],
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

      <div
        className="kpi-grid"
        style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 14 }}
      >
        <KpiCard
          label="总账号数"
          value={String(summary.totalCount)}
          unit="个"
          caption="独立账号库全部记录"
          icon={<TeamOutlined />}
          accent={CSS_PALETTE.brand}
        />
        <KpiCard
          label="已启用账号"
          value={String(summary.enabledCount)}
          unit="个"
          caption="可正常登录访问看板"
          icon={<UserOutlined />}
          accent={CSS_PALETTE.success}
        />
        <KpiCard
          label="已禁用账号"
          value={String(summary.disabledCount)}
          unit="个"
          caption="在线会话已即时踢出"
          icon={<StopOutlined />}
          accent={CSS_PALETTE.warning}
        />
        <KpiCard
          label="管理员账号"
          value={String(summary.adminCount)}
          unit="个"
          caption="含超级管理员与管理员"
          icon={<SafetyOutlined />}
          accent={CSS_PALETTE.info}
        />
      </div>

      <div className="cockpit-panel lux-card">
        <div
          className="cockpit-panel__header"
          style={{ flexWrap: 'wrap', gap: 12, justifyContent: 'space-between' }}
        >
          <Space wrap>
            <Input
              allowClear
              prefix={<SearchOutlined />}
              placeholder="搜索账号或姓名"
              value={keyword}
              onChange={(e) => {
                setKeyword(e.target.value)
                setPageNum(1)
              }}
              style={{ width: 'min(240px, 100%)' }}
            />
            <Select
              allowClear
              placeholder="全部角色"
              value={roleFilter}
              onChange={(v) => {
                setRoleFilter(v)
                setPageNum(1)
              }}
              options={ROLE_OPTIONS}
              style={{ width: 140 }}
            />
            <Select
              allowClear
              placeholder="全部状态"
              value={statusFilter}
              onChange={(v) => {
                setStatusFilter(v)
                setPageNum(1)
              }}
              options={[
                { label: '已启用', value: 1 },
                { label: '已禁用', value: 0 },
              ]}
              style={{ width: 120 }}
            />
          </Space>
          <Space>
            <Button icon={<ReloadOutlined />} onClick={() => void loadData()} loading={loading}>
              刷新
            </Button>
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreateModal}>
              开通新账号
            </Button>
          </Space>
        </div>

        <Table<AuthUserVO>
          rowKey="id"
          loading={loading}
          columns={columns}
          dataSource={rows}
          scroll={{ x: 960 }}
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
      </div>

      <Modal
        open={createModalOpen}
        centered
        width={820}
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
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0 14px' }}>
            <Form.Item
              name="username"
              label="登录账号"
              rules={[
                { required: true, message: '请输入登录账号' },
                { pattern: /^[A-Za-z0-9._@-]{3,64}$/, message: '3~64 位字母、数字或 . _ @ -' },
              ]}
            >
              <Input disabled={Boolean(editingUser)} placeholder="3-64 位字母/数字/._@-" />
            </Form.Item>
            <Form.Item
              name="displayName"
              label="显示姓名"
              rules={[{ required: true, message: '请输入姓名' }]}
            >
              <Input placeholder="如 张三" />
            </Form.Item>
          </div>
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
                <Button
                  icon={<CopyOutlined />}
                  onClick={() => void copyText(String(userForm.getFieldValue('password') ?? ''))}
                >
                  复制
                </Button>
              </Space.Compact>
            </Form.Item>
          )}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '0 14px' }}>
            <Form.Item name="role" label="角色" rules={[{ required: true }]}>
              <Select
                options={availableRoleOptions}
                onChange={(role: DashboardUserRole) => {
                  if (!editingUser && catalog) {
                    setSelectedCreateMenus(catalog.roleDefaults[role] ?? [])
                  }
                }}
              />
            </Form.Item>
            <Form.Item name="remark" label="备注 / 部门">
              <Input placeholder="选填，如：运营部" />
            </Form.Item>
          </div>
          {!editingUser && (
            <Form.Item name="mustChangePassword" valuePropName="checked" style={{ marginBottom: 12 }}>
              <Checkbox>首次登录强制改密</Checkbox>
            </Form.Item>
          )}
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
        width={620}
        title={
          permTarget ? `配置菜单权限：${permTarget.displayName}（${permTarget.username}）` : '配置菜单权限'
        }
        onClose={() => setPermTarget(null)}
        extra={
          <Button
            type="primary"
            loading={permSaving}
            disabled={permTarget?.role === 'SUPER_ADMIN'}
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
            style={{ marginBottom: 14 }}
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
