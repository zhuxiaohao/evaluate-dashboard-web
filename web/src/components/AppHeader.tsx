import { memo, useEffect, useState } from 'react'
import { Button, Dropdown, Tooltip, message, type MenuProps } from 'antd'
import {
  ArrowLeftOutlined,
  CameraOutlined,
  CloudSyncOutlined,
  CompressOutlined,
  DownloadOutlined,
  ExpandOutlined,
  KeyOutlined,
  LogoutOutlined,
  MenuOutlined,
  MoonOutlined,
  MoreOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  SearchOutlined,
  SunOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import { VIEW_LABELS, type ViewMode } from '../constants/nav'
import { DARK_PALETTE, PALETTE, SCREEN } from '../constants/theme'
import { useThemeMode } from '../hooks/useThemeMode'
import { getSwrStatus, subscribeSwrStatus, type SwrStatus } from '../api/swrCache'
import type { AuthUserVO } from '../api/auth'
import { captureElementAsPng } from '../utils/screenshot'
import MetricGlossaryDrawer from './ui/MetricGlossaryDrawer'

export type { ViewMode }

interface AppHeaderProps {
  /** 当前已生效视图 */
  viewMode: ViewMode
  /** 过渡期目标视图 */
  pendingMode?: ViewMode | null
  /** 当前视图一句话说明（挂载于 h1 title 属性） */
  viewHint?: string
  /** 样本总数（仅 detail 等矩阵视图传入，显示于标题右侧胶囊） */
  sampleCount?: number | null
  onViewModeChange: (mode: ViewMode) => void
  onRefresh: () => void
  loading: boolean
  updatedAt: Date | null
  isLoggedIn?: boolean
  currentUser?: AuthUserVO | null
  onChangePassword?: () => void
  isSmallScreen?: boolean
  isDrawerNav?: boolean
  onOpenMobileMenu?: () => void
  onOpenPrincipal?: () => void
  onLogout?: () => void
  onExportPack?: () => void
  exportingPack?: boolean
  glossaryOpen?: boolean
  onGlossaryOpenChange?: (open: boolean) => void
  onOpenCommandPalette?: () => void
}

/** 判断当前运行环境是否为 Apple 平台以展示对应快捷键文案 */
const IS_MAC =
  typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent)
const CMD_SHORTCUT_KBD = IS_MAC ? '⌘K' : 'Ctrl K'
const CMD_SHORTCUT_TIP = IS_MAC ? '打开全局命令面板（⌘K）' : '打开全局命令面板（Ctrl+K）'

function formatTime(date: Date | null): string {
  if (!date) return '等待数据'
  return date.toLocaleTimeString('zh-CN', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function AppHeaderComponent({
  viewMode,
  viewHint,
  sampleCount,
  onViewModeChange,
  onRefresh,
  loading,
  updatedAt,
  isLoggedIn,
  currentUser,
  onChangePassword,
  isSmallScreen = false,
  isDrawerNav = isSmallScreen,
  onOpenMobileMenu,
  onOpenPrincipal,
  onLogout,
  onExportPack,
  exportingPack = false,
  glossaryOpen: controlledGlossaryOpen,
  onGlossaryOpenChange,
  onOpenCommandPalette,
}: AppHeaderProps) {
  const { isDark, toggleThemeMode } = useThemeMode()
  const [fullscreen, setFullscreen] = useState(() => Boolean(document.fullscreenElement))
  const [swrStatus, setSwrStatus] = useState<SwrStatus>(getSwrStatus)
  const [capturing, setCapturing] = useState(false)
  const [innerGlossaryOpen, setInnerGlossaryOpen] = useState(false)
  const glossaryOpen = controlledGlossaryOpen ?? innerGlossaryOpen
  const setGlossaryOpen = (next: boolean) => {
    if (controlledGlossaryOpen === undefined) setInnerGlossaryOpen(next)
    onGlossaryOpenChange?.(next)
  }
  const isScreen = viewMode === 'screen'

  const handleSaveScreenshot = async () => {
    if (capturing) return
    setCapturing(true)
    const hide = message.loading('正在生成页面截图…', 0)
    try {
      const target = isScreen
        ? (document.getElementById('main-content') ?? document.body)
        : (document.querySelector<HTMLElement>('.app-shell') ?? document.getElementById('main-content'))
      const bg = isScreen ? SCREEN.canvas : isDark ? DARK_PALETTE.canvas : PALETTE.canvas
      const ok = await captureElementAsPng(target, VIEW_LABELS[viewMode] || '页面', bg)
      hide()
      if (ok) message.success('已保存当前页面截图')
      else message.warning('未找到可截图的页面区域')
    } catch (err) {
      console.error('[screenshot] capture failed:', err)
      hide()
      message.error('截图生成失败，请重试')
    } finally {
      setCapturing(false)
    }
  }

  useEffect(() => {
    const sync = () => setFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])

  useEffect(() => subscribeSwrStatus(setSwrStatus), [])

  const toggleFullscreen = () => {
    if (document.fullscreenElement) {
      void document
        .exitFullscreen()
        .then(() => setFullscreen(false))
        .catch(() => undefined)
    } else {
      void document.documentElement
        .requestFullscreen()
        .then(() => setFullscreen(true))
        .catch(() => undefined)
    }
  }

  /** 构建顶栏「更多操作」统一下拉菜单 */
  const moreMenuItems: MenuProps['items'] = [
    {
      key: 'glossary',
      icon: <QuestionCircleOutlined />,
      label: '指标口径说明',
      onClick: () => setGlossaryOpen(true),
    },
    {
      key: 'screenshot',
      icon: <CameraOutlined />,
      label: capturing ? '正在生成截图…' : '保存当前页面为图片',
      disabled: capturing,
      onClick: () => void handleSaveScreenshot(),
    },
    ...(!isSmallScreen
      ? [
          {
            key: 'fullscreen',
            icon: fullscreen ? <CompressOutlined /> : <ExpandOutlined />,
            label: fullscreen ? '退出全屏' : '全屏查看',
            onClick: toggleFullscreen,
          },
        ]
      : []),
    ...(isSmallScreen && !isScreen
      ? [
          {
            key: 'theme',
            icon: isDark ? <SunOutlined /> : <MoonOutlined />,
            label: isDark ? '切换为浅色主题' : '切换为深色主题',
            onClick: toggleThemeMode,
          },
        ]
      : []),
    ...(isSmallScreen && isLoggedIn && !isScreen && onExportPack
      ? [
          {
            key: 'exportPack',
            icon: <DownloadOutlined />,
            label: exportingPack ? '正在导出汇报包…' : '导出汇报包 (.xlsx)',
            disabled: exportingPack,
            onClick: onExportPack,
          },
        ]
      : []),
    ...(!isScreen
      ? [
          {
            key: 'ops',
            icon: <CloudSyncOutlined />,
            label: VIEW_LABELS.ops,
            onClick: () => onViewModeChange('ops'),
          },
        ]
      : []),
    ...(onOpenPrincipal
      ? [
          {
            key: 'principal',
            icon: <TeamOutlined />,
            label: '切换至园长工作台',
            onClick: onOpenPrincipal,
          },
        ]
      : []),
    ...(isLoggedIn && currentUser
      ? [
          {
            key: 'currentUserInfo',
            disabled: true,
            label: `${currentUser.displayName}（${currentUser.username}）`,
          },
        ]
      : []),
    ...(isLoggedIn && onChangePassword
      ? [
          {
            key: 'changePassword',
            icon: <KeyOutlined />,
            label: '修改密码',
            onClick: onChangePassword,
          },
        ]
      : []),
    ...(isLoggedIn && onLogout
      ? [
          { type: 'divider' as const },
          {
            key: 'logout',
            icon: <LogoutOutlined />,
            label: '退出登录',
            danger: true,
            onClick: onLogout,
          },
        ]
      : []),
  ]

  return (
    <header className={`app-topbar${isScreen ? '' : ' app-topbar--light'}`}>
      <div className="app-topbar__inner">
        <div className="app-topbar__left">
          {isScreen ? (
            <Button
              size="small"
              className="topbar-back-btn"
              icon={<ArrowLeftOutlined />}
              onClick={() => onViewModeChange('overview')}
            >
              返回看板
            </Button>
          ) : (
            isDrawerNav && (
              <Button
                className="topbar-icon-btn"
                icon={<MenuOutlined />}
                onClick={onOpenMobileMenu}
                aria-label="打开导航菜单"
              />
            )
          )}
          {isScreen ? (
            <span className="app-brand__text">
              {!isSmallScreen && <span className="app-brand__name">智慧教育运营数据中心</span>}
              <span className="app-brand__sub">运营大屏</span>
            </span>
          ) : (
            <div className="app-topbar__heading">
              <h1 className="app-topbar__title" title={viewHint}>
                {VIEW_LABELS[viewMode]}
              </h1>
              {typeof sampleCount === 'number' && (
                <span className="app-topbar__count tabular-nums">
                  {sampleCount.toLocaleString('zh-CN')} 家
                </span>
              )}
            </div>
          )}
        </div>

        <div className="app-topbar__right">
          {swrStatus.lastRevalidateError && !loading && !swrStatus.revalidating ? (
            <Tooltip
              title={`后台同步失败：${swrStatus.lastRevalidateError}${updatedAt ? `（当前展示 ${formatTime(updatedAt)} 快照）` : ''}，点击强制刷新`}
            >
              <button
                type="button"
                className="topbar-status"
                onClick={onRefresh}
                style={{ cursor: 'pointer', color: 'var(--warning-strong)' }}
                aria-label="缓存态同步失败，点击强制刷新"
              >
                <span className="live-dot live-dot--busy" aria-hidden="true" />
                <span className="topbar-status__text" role="status">
                  缓存态 · 同步失败
                </span>
              </button>
            </Tooltip>
          ) : (
            <div className="topbar-status">
              <span
                className={`live-dot${loading ? ' live-dot--busy' : ' live-dot--pulse'}`}
                aria-hidden="true"
              />
              <span className="topbar-status__text" role="status">
                {loading
                  ? '加载中…'
                  : swrStatus.revalidating
                    ? '数据更新中…'
                    : updatedAt
                      ? `数据更新于 ${formatTime(updatedAt)}`
                      : '等待数据'}
              </span>
            </div>
          )}

          {isScreen ? (
            <>
              <Tooltip title={capturing ? '正在生成截图…' : '保存当前页面为图片'}>
                <Button
                  className="topbar-icon-btn"
                  icon={<CameraOutlined />}
                  onClick={() => void handleSaveScreenshot()}
                  loading={capturing}
                  data-screenshot-ignore="true"
                  aria-label="保存当前页面为图片"
                />
              </Tooltip>
              <Tooltip title={loading ? '正在刷新…' : '刷新当前筛选数据'}>
                <Button
                  className="topbar-icon-btn"
                  icon={<ReloadOutlined spin={loading} />}
                  onClick={onRefresh}
                  disabled={loading}
                  aria-label="刷新"
                />
              </Tooltip>
              <Tooltip title={fullscreen ? '退出全屏' : '全屏查看'}>
                <Button
                  className="topbar-icon-btn"
                  icon={fullscreen ? <CompressOutlined /> : <ExpandOutlined />}
                  onClick={toggleFullscreen}
                  aria-label={fullscreen ? '退出全屏' : '全屏查看'}
                />
              </Tooltip>
            </>
          ) : (
            <>
              {onOpenCommandPalette && (
                <Tooltip title={CMD_SHORTCUT_TIP}>
                  <Button
                    className="topbar-cmd-btn"
                    onClick={onOpenCommandPalette}
                    aria-label="打开全局命令面板"
                  >
                    <SearchOutlined aria-hidden="true" />
                    <span className="topbar-cmd-btn__text">搜索视图或筛选…</span>
                    <kbd className="topbar-cmd-btn__kbd">{CMD_SHORTCUT_KBD}</kbd>
                  </Button>
                </Tooltip>
              )}
              {!isSmallScreen && (
                <Tooltip title={isDark ? '切换为浅色主题' : '切换为深色主题'}>
                  <Button
                    className="topbar-icon-btn"
                    icon={isDark ? <SunOutlined /> : <MoonOutlined />}
                    onClick={toggleThemeMode}
                    aria-label={isDark ? '切换为浅色主题' : '切换为深色主题'}
                  />
                </Tooltip>
              )}
              {!isSmallScreen && isLoggedIn && onExportPack && (
                <Tooltip title="导出智慧教育综合汇报包（4 Sheet Excel）">
                  <Button
                    className="topbar-action-btn"
                    icon={<DownloadOutlined />}
                    loading={exportingPack}
                    onClick={onExportPack}
                    aria-label="导出汇报包 (.xlsx)"
                  >
                    <span className="topbar-action-btn__text">导出</span>
                  </Button>
                </Tooltip>
              )}
              <Tooltip title={loading ? '正在刷新…' : '刷新当前筛选数据'}>
                <Button
                  className="topbar-icon-btn"
                  icon={<ReloadOutlined spin={loading} />}
                  onClick={onRefresh}
                  disabled={loading}
                  aria-label="刷新"
                />
              </Tooltip>
              <Dropdown trigger={['click']} menu={{ items: moreMenuItems }}>
                <Button className="topbar-icon-btn" icon={<MoreOutlined />} aria-label="更多操作" />
              </Dropdown>
              <MetricGlossaryDrawer open={glossaryOpen} onOpenChange={setGlossaryOpen} hideTrigger />
            </>
          )}
        </div>
      </div>
    </header>
  )
}

export default memo(AppHeaderComponent)
