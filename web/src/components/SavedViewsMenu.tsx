import { useState } from 'react'
import { Button, Dropdown, Input, Modal, Space, Tag, Tooltip, message } from 'antd'
import { BookOutlined, DeleteOutlined, SaveOutlined } from '@ant-design/icons'
import { SORT_OPTIONS } from '../constants/copy'
import { VIEW_LABELS, type ViewMode } from '../constants/nav'
import { CSS_PALETTE } from '../constants/theme'

const STORAGE_KEY = 'dashboard.saved-views.v1'

interface SavedView {
  id: string
  name: string
  search: string
  createdAt: string
}

function readViews(): SavedView[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? (parsed as SavedView[]) : []
  } catch {
    return []
  }
}

function writeViews(views: SavedView[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(views))
  } catch {
    // 隐私模式忽略持久化异常
  }
}

const SEARCH_LABELS: Record<string, string> = {
  sp: '负责人',
  city: '城市',
  organ: '所属机构',
  garden: '园所',
  tier: '健康等级',
  start: '开始',
  end: '结束',
  unit: '统计粒度',
  sort: '排序',
  unfollowed: '未跟进',
  multi: '多园',
  starred: '关注',
  view: '视图',
}

const UNIT_LABELS: Record<string, string> = {
  DAY: '按日',
  MONTH: '按月',
  YEAR: '按年',
}

/** 将 URL 查询串压缩为可读的筛选条件摘要（枚举参数统一映射为中文标签） */
export function summarizeSearch(search: string): string {
  const params = new URLSearchParams(search)
  const parts: string[] = []
  params.forEach((value, key) => {
    if (key === 'page' || key === 'size' || !value) return
    const label = SEARCH_LABELS[key] ?? key
    if (key === 'view') {
      parts.push(`${label}:${VIEW_LABELS[value as ViewMode] ?? value}`)
    } else if (key === 'sort') {
      parts.push(`${label}:${SORT_OPTIONS.find((option) => option.value === value)?.label ?? value}`)
    } else if (key === 'unit') {
      parts.push(`${label}:${UNIT_LABELS[value] ?? value}`)
    } else if (key === 'tier') {
      parts.push(`${label}:${value} 级`)
    } else {
      parts.push(value === '1' ? label : `${label}:${value}`)
    }
  })
  return parts.length ? parts.join(' · ').slice(0, 72) : '默认筛选'
}

interface SavedViewsMenuProps {
  /** 当前 URL 查询串（不含 ?），作为快照内容 */
  currentSearch: string
  /** 应用某个快照：由 App 解析查询串并回填筛选 state */
  onApply: (search: string) => void
}

/** 筛选视图快照（NF-02）：保存当前多维筛选为命名视图，一键还原，避免运营每日重复配置 */
export default function SavedViewsMenu({ currentSearch, onApply }: SavedViewsMenuProps) {
  const [views, setViews] = useState<SavedView[]>(() => readViews())
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [saveOpen, setSaveOpen] = useState(false)
  const [name, setName] = useState('')

  const persistView = (trimmed: string) => {
    const next: SavedView = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: trimmed,
      search: currentSearch,
      createdAt: new Date().toLocaleString('zh-CN'),
    }
    setViews((prev) => {
      const deduped = [next, ...prev.filter((v) => v.name !== trimmed)].slice(0, 20)
      writeViews(deduped)
      return deduped
    })
    setSaveOpen(false)
    setName('')
    message.success(`已保存视图「${trimmed}」`)
  }

  const save = () => {
    const trimmed = name.trim()
    if (!trimmed) {
      message.warning('请输入视图名称')
      return
    }
    if (!currentSearch) {
      message.warning('当前为默认筛选，请先设置筛选条件后再保存视图')
      return
    }
    if (views.some((v) => v.name === trimmed)) {
      Modal.confirm({
        title: `已存在同名视图「${trimmed}」`,
        content: '是否覆盖原视图的筛选条件与保存时间？',
        okText: '覆盖保存',
        cancelText: '取消',
        onOk: () => persistView(trimmed),
      })
      return
    }
    persistView(trimmed)
  }

  const remove = (target: SavedView) => {
    setViews((prev) => {
      const next = prev.filter((v) => v.id !== target.id)
      writeViews(next)
      return next
    })
    const msgKey = `saved-view-del-${target.id}`
    message.open({
      key: msgKey,
      type: 'info',
      duration: 5,
      content: (
        <Space size={8}>
          <span>已删除视图「{target.name}」</span>
          <Button
            type="link"
            size="small"
            onClick={() => {
              setViews((prev) => {
                const restored = [target, ...prev.filter((v) => v.id !== target.id)].slice(0, 20)
                writeViews(restored)
                return restored
              })
              message.destroy(msgKey)
            }}
          >
            撤销
          </Button>
        </Space>
      ),
    })
  }

  return (
    <>
      <Tooltip title="保存当前筛选视图 / 一键还原常用口径">
        <Dropdown
          trigger={['click']}
          open={dropdownOpen}
          onOpenChange={setDropdownOpen}
          menu={{
            items: [
              {
                key: 'save',
                icon: <SaveOutlined />,
                label: '保存当前筛选为视图…',
                onClick: () => {
                  setDropdownOpen(false)
                  setSaveOpen(true)
                },
              },
            ],
          }}
          popupRender={(originNode) => (
            <div
              style={{
                background: 'var(--surface-solid)',
                borderRadius: 'var(--radius-lg)',
                boxShadow: 'var(--shadow-lg)',
                border: '1px solid var(--border)',
                overflow: 'hidden',
                minWidth: 'min(260px, calc(100vw - 32px))',
                maxWidth: 'calc(100vw - 24px)',
              }}
            >
              {originNode}
              <div style={{ borderTop: `1px solid ${CSS_PALETTE.line}`, padding: 4 }}>
                {views.length === 0 ? (
                  <div style={{ padding: '6px 12px', fontSize: 12, color: CSS_PALETTE.muted }}>
                    暂无已保存视图
                  </div>
                ) : (
                  views.map((v) => (
                    <div
                      key={v.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        padding: '4px 6px',
                        borderRadius: 'var(--radius-sm)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          setDropdownOpen(false)
                          onApply(v.search)
                        }}
                        style={{
                          flex: 1,
                          minWidth: 0,
                          textAlign: 'left',
                          background: 'transparent',
                          border: 0,
                          padding: '2px 4px',
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 2,
                          color: CSS_PALETTE.ink,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span
                            title={v.name}
                            style={{
                              maxWidth: 150,
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              whiteSpace: 'nowrap',
                              fontWeight: 600,
                            }}
                          >
                            {v.name}
                          </span>
                          {v.search === currentSearch && <Tag color="success">当前已命中</Tag>}
                          <span style={{ marginLeft: 'auto', fontSize: 11, color: CSS_PALETTE.muted }}>
                            {v.createdAt}
                          </span>
                        </div>
                        <div
                          style={{ fontSize: 11, color: CSS_PALETTE.muted }}
                          title={summarizeSearch(v.search)}
                        >
                          {summarizeSearch(v.search)}
                        </div>
                      </button>
                      <Button
                        type="text"
                        size="small"
                        danger
                        icon={<DeleteOutlined />}
                        aria-label={`删除视图 ${v.name}`}
                        onClick={() => remove(v)}
                      />
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        >
          <Button size="small" icon={<BookOutlined />} aria-label="常用筛选预设">
            常用筛选{views.length > 0 ? ` (${views.length})` : ''}
          </Button>
        </Dropdown>
      </Tooltip>
      <Modal
        title="保存筛选视图"
        open={saveOpen}
        onCancel={() => {
          setSaveOpen(false)
          setName('')
        }}
        onOk={save}
        okText="保存"
        cancelText="取消"
        destroyOnHidden
      >
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Input
            aria-label="视图名称"
            autoFocus
            placeholder="如：华东区 D 级未跟进"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onPressEnter={save}
          />
          <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>
            将保存当前负责人、城市、所属机构、园所、健康等级、周期、粒度、排序及开关状态。
          </div>
          {currentSearch && <Tag color="processing">条件已就绪</Tag>}
        </Space>
      </Modal>
    </>
  )
}
