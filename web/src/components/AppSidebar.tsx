import { memo, useCallback, useEffect, useState, type MouseEvent } from 'react'
import { Button, Drawer, Tooltip } from 'antd'
import { CloseOutlined, DownOutlined, MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons'
import { NAV_GROUPS, type ViewMode } from '../constants/nav'

const COLLAPSED_GROUPS_KEY = 'eval-dash-sidebar-collapsed-groups'

/** 读取本地持久化的一级菜单折叠分组键列表 */
function readCollapsedGroups(): string[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(COLLAPSED_GROUPS_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

/** 左侧分组导航组件入参 */
interface AppSidebarProps {
  viewMode: ViewMode
  pendingMode?: ViewMode | null
  allowedViews?: Set<ViewMode>
  onViewModeChange: (mode: ViewMode) => void
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onMobileClose: () => void
  isSmallScreen: boolean
}

function SidebarBrand({ compact, onClose }: { compact: boolean; onClose?: () => void }) {
  return (
    <div className={`app-sidebar__brand${compact ? ' app-sidebar__brand--compact' : ''}`}>
      <span className="app-sidebar__logo" aria-hidden="true">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
          <path
            d="M4 19h16M7 16V10M12 16V5M17 16v-4"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        </svg>
      </span>
      <span className="app-sidebar__brand-text" aria-hidden={compact || undefined}>
        <span className="app-sidebar__brand-name">智慧教育运营数据中心</span>
        <span className="app-sidebar__brand-sub">数据看板</span>
      </span>
      {onClose && (
        <Button
          type="text"
          size="small"
          icon={<CloseOutlined />}
          onClick={onClose}
          aria-label="关闭导航菜单"
          className="app-sidebar__close-btn"
        />
      )}
    </div>
  )
}

function SidebarMenu({
  visualMode,
  compact,
  allowedViews,
  collapsedGroups,
  onToggleGroup,
  onSelect,
}: {
  visualMode: ViewMode
  compact: boolean
  allowedViews?: Set<ViewMode>
  collapsedGroups: string[]
  onToggleGroup: (groupKey: string) => void
  onSelect: (mode: ViewMode) => void
}) {
  const visibleGroups = allowedViews
    ? NAV_GROUPS.map((group) => ({
        ...group,
        items: group.items.filter((item) => allowedViews.has(item.key)),
      })).filter((group) => group.items.length > 0)
    : NAV_GROUPS
  return (
    <nav className="app-sidebar__nav" aria-label="主导航">
      {visibleGroups.map((group) => {
        const isGroupCollapsed = !compact && collapsedGroups.includes(group.key)
        const hasActiveChild = group.items.some((item) => item.key === visualMode)
        const listId = `sidebar-group-${group.key}`
        return (
          <div key={group.key} className="app-sidebar__group">
            <button
              type="button"
              className="app-sidebar__group-title"
              aria-expanded={compact ? undefined : !isGroupCollapsed}
              aria-controls={compact ? undefined : listId}
              aria-hidden={compact || undefined}
              tabIndex={compact ? -1 : undefined}
              onClick={() => {
                if (!compact) onToggleGroup(group.key)
              }}
            >
              <span className="app-sidebar__group-title-text">{group.title}</span>
              <span className="app-sidebar__group-title-meta">
                {!compact && isGroupCollapsed && hasActiveChild && (
                  <span className="app-sidebar__group-dot" aria-label="包含当前页面" />
                )}
                <DownOutlined
                  aria-hidden="true"
                  className={`app-sidebar__group-chevron${isGroupCollapsed ? ' app-sidebar__group-chevron--collapsed' : ''}`}
                />
              </span>
            </button>
            <div
              id={listId}
              className={`app-sidebar__group-collapse${isGroupCollapsed ? ' app-sidebar__group-collapse--closed' : ''}`}
              aria-hidden={isGroupCollapsed || undefined}
            >
              <div className="app-sidebar__group-list">
                {group.items.map((item) => {
                  const active = visualMode === item.key
                  return (
                    <Tooltip key={item.key} title={compact ? item.label : undefined} placement="right">
                      <button
                        type="button"
                        data-view-key={item.key}
                        aria-current={active ? 'page' : undefined}
                        aria-label={compact ? item.label : undefined}
                        tabIndex={isGroupCollapsed ? -1 : undefined}
                        className={`app-sidebar__item${active ? ' app-sidebar__item--active' : ''}${
                          compact ? ' app-sidebar__item--compact' : ''
                        }`}
                        onClick={() => onSelect(item.key)}
                      >
                        <span className="app-sidebar__item-icon" aria-hidden="true">
                          {item.icon}
                        </span>
                        <span className="app-sidebar__item-label" aria-hidden={compact || undefined}>
                          {item.label}
                        </span>
                      </button>
                    </Tooltip>
                  )
                })}
              </div>
            </div>
          </div>
        )
      })}
    </nav>
  )
}

/** 桌面端固定可折叠侧边栏 + 移动端抽屉导航 */
function AppSidebarComponent({
  viewMode,
  pendingMode,
  allowedViews,
  onViewModeChange,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onMobileClose,
  isSmallScreen,
}: AppSidebarProps) {
  const visualMode = pendingMode ?? viewMode
  const [collapsedGroups, setCollapsedGroups] = useState<string[]>(readCollapsedGroups)

  useEffect(() => {
    try {
      window.localStorage.setItem(COLLAPSED_GROUPS_KEY, JSON.stringify(collapsedGroups))
    } catch {
      // 隐私模式下忽略持久化
    }
  }, [collapsedGroups])

  useEffect(() => {
    const activeGroup = NAV_GROUPS.find((group) => group.items.some((item) => item.key === viewMode))
    if (!activeGroup) return
    setCollapsedGroups((prev) =>
      prev.includes(activeGroup.key) ? prev.filter((k) => k !== activeGroup.key) : prev,
    )
  }, [viewMode])

  const handleToggleGroup = useCallback((groupKey: string) => {
    setCollapsedGroups((prev) =>
      prev.includes(groupKey) ? prev.filter((k) => k !== groupKey) : [...prev, groupKey],
    )
  }, [])

  const handleSelect = (mode: ViewMode) => {
    onViewModeChange(mode)
    if (isSmallScreen) onMobileClose()
  }

  if (isSmallScreen) {
    return (
      <Drawer
        open={mobileOpen}
        onClose={onMobileClose}
        placement="left"
        width="min(268px, 82vw)"
        closable={false}
        styles={{ body: { padding: 0 } }}
        className="app-sidebar-drawer"
      >
        <div className="app-sidebar app-sidebar--mobile">
          <SidebarBrand compact={false} onClose={onMobileClose} />
          <SidebarMenu
            visualMode={visualMode}
            compact={false}
            allowedViews={allowedViews}
            collapsedGroups={collapsedGroups}
            onToggleGroup={handleToggleGroup}
            onSelect={handleSelect}
          />
        </div>
      </Drawer>
    )
  }

  // 折叠态仅点击侧栏空白区或品牌区时展开，避免点菜单图标误触引发图表重排
  const handleAsideClick = (event: MouseEvent<HTMLElement>) => {
    if (!collapsed) return
    if (
      (event.target as HTMLElement).closest(
        '.app-sidebar__collapse-btn, .app-sidebar__item, .app-sidebar__group-title',
      )
    ) {
      return
    }
    onToggleCollapse()
  }

  return (
    <aside className={`app-sidebar${collapsed ? ' app-sidebar--collapsed' : ''}`} onClick={handleAsideClick}>
      <SidebarBrand compact={collapsed} />
      <div className="app-sidebar__top">
        <Tooltip title={collapsed ? '展开菜单' : '收起菜单'} placement="right">
          <button
            type="button"
            className="app-sidebar__collapse-btn"
            onClick={onToggleCollapse}
            aria-label={collapsed ? '展开菜单' : '收起菜单'}
          >
            <span className="app-sidebar__collapse-icon" aria-hidden="true">
              {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            </span>
            <span className="app-sidebar__collapse-label" aria-hidden={collapsed || undefined}>
              收起侧栏
            </span>
          </button>
        </Tooltip>
      </div>
      <SidebarMenu
        visualMode={visualMode}
        compact={collapsed}
        allowedViews={allowedViews}
        collapsedGroups={collapsedGroups}
        onToggleGroup={handleToggleGroup}
        onSelect={handleSelect}
      />
    </aside>
  )
}

export default memo(AppSidebarComponent)
