import { memo, type MouseEvent } from 'react'
import { Button, Drawer, Tooltip } from 'antd'
import { CloseOutlined, MenuFoldOutlined, MenuUnfoldOutlined } from '@ant-design/icons'
import { NAV_GROUPS, type ViewMode } from '../constants/nav'

/** 左侧分组导航组件入参 */
interface AppSidebarProps {
  viewMode: ViewMode
  pendingMode?: ViewMode | null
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
      {!compact && (
        <span className="app-sidebar__brand-text">
          <span className="app-sidebar__brand-name">智慧教育运营数据中心</span>
          <span className="app-sidebar__brand-sub">四大模块使用统计</span>
        </span>
      )}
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
  onSelect,
}: {
  visualMode: ViewMode
  compact: boolean
  onSelect: (mode: ViewMode) => void
}) {
  return (
    <nav className="app-sidebar__nav" aria-label="主导航">
      {NAV_GROUPS.map((group) => (
        <div key={group.key} className="app-sidebar__group">
          {!compact && <div className="app-sidebar__group-title">{group.title}</div>}
          <div className="app-sidebar__group-list">
            {group.items.map((item) => {
              const active = visualMode === item.key
              const btn = (
                <button
                  key={item.key}
                  type="button"
                  data-view-key={item.key}
                  aria-current={active ? 'page' : undefined}
                  className={`app-sidebar__item${active ? ' app-sidebar__item--active' : ''}${
                    compact ? ' app-sidebar__item--compact' : ''
                  }`}
                  onClick={() => onSelect(item.key)}
                >
                  <span className="app-sidebar__item-icon" aria-hidden="true">
                    {item.icon}
                  </span>
                  {!compact && <span className="app-sidebar__item-label">{item.label}</span>}
                </button>
              )
              return compact ? (
                <Tooltip key={item.key} title={item.label} placement="right">
                  {btn}
                </Tooltip>
              ) : (
                btn
              )
            })}
          </div>
        </div>
      ))}
    </nav>
  )
}

/** 桌面端固定可折叠侧边栏 + 移动端抽屉导航 */
function AppSidebarComponent({
  viewMode,
  pendingMode,
  onViewModeChange,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onMobileClose,
  isSmallScreen,
}: AppSidebarProps) {
  const visualMode = pendingMode ?? viewMode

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
          <SidebarMenu visualMode={visualMode} compact={false} onSelect={handleSelect} />
        </div>
      </Drawer>
    )
  }

  // 折叠态仅点击侧栏空白区或品牌区时展开，避免点菜单图标误触引发图表重排
  const handleAsideClick = (event: MouseEvent<HTMLElement>) => {
    if (!collapsed) return
    if ((event.target as HTMLElement).closest('.app-sidebar__collapse-btn, .app-sidebar__item')) {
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
            {collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
            {!collapsed && <span>收起侧栏</span>}
          </button>
        </Tooltip>
      </div>
      <SidebarMenu visualMode={visualMode} compact={collapsed} onSelect={handleSelect} />
    </aside>
  )
}

export default memo(AppSidebarComponent)
