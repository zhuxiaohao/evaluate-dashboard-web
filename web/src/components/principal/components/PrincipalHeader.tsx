import { Button, Dropdown, Select, Tag, Tooltip, type MenuProps } from 'antd'
import {
  BookOutlined,
  CameraOutlined,
  FilePdfOutlined,
  LogoutOutlined,
  MoonOutlined,
  MoreOutlined,
  ReloadOutlined,
  SunOutlined,
  SwapOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import dayjs from 'dayjs'
import { CSS_PALETTE } from '../../../constants/theme'
import { useThemeMode } from '../../../hooks/useThemeMode'
import type { PrincipalScopeVO } from '../../../types/statistics'

interface PrincipalHeaderProps {
  activeGardenName: string
  scope: PrincipalScopeVO | null
  selectedGardenId: number | undefined
  dateRange: [string, string]
  peakHourLabel: string
  isSmallScreen: boolean
  capturing: boolean
  onSwitchGarden: (id: number) => void
  onSaveScreenshot: () => void
  onOpenReport: () => void
  onRefresh: () => void
  onOpenGlossary: () => void
  onSwitchPlatform?: () => void
  onLogout: () => void
}

/** 园长工作台顶部标题栏、分园切换与导出月报入口 */
export default function PrincipalHeader({
  activeGardenName,
  scope,
  selectedGardenId,
  dateRange,
  peakHourLabel,
  isSmallScreen,
  capturing,
  onSwitchGarden,
  onSaveScreenshot,
  onOpenReport,
  onRefresh,
  onOpenGlossary,
  onSwitchPlatform,
  onLogout,
}: PrincipalHeaderProps) {
  const { isDark, toggleThemeMode } = useThemeMode()
  return (
    <header className="principal-header">
      <div className="principal-header__inner">
        <div className="principal-header__left">
          <TeamOutlined aria-hidden="true" style={{ fontSize: 22, color: CSS_PALETTE.brand }} />
          <div>
            <h1 className="principal-header__title">
              {activeGardenName} · 园长数据工作台
              {scope?.roleLabel && <Tag color="processing">{scope.roleLabel}</Tag>}
            </h1>
            <div className="principal-header__sub">
              统计周期：{dateRange[0]} 至 {dateRange[1]} ·{' '}
              {dateRange[1] === dayjs().format('YYYY-MM-DD') ? '今日活跃峰值' : `${dateRange[1]} 活跃峰值`}：
              {peakHourLabel}
            </div>
          </div>
        </div>
        <div className="principal-header__right">
          {scope?.canSwitchGarden && scope.gardens.length > 1 && (
            <Select
              aria-label="切换分园"
              value={selectedGardenId}
              style={{ minWidth: 0, maxWidth: '100%' }}
              onChange={onSwitchGarden}
              options={scope.gardens.map((g) => ({
                label: g.cityName ? `${g.gardenName}（${g.cityName}）` : g.gardenName,
                value: g.gardenId,
              }))}
            />
          )}
          {isSmallScreen ? (
            <>
              <Button icon={<ReloadOutlined />} onClick={onRefresh} aria-label="刷新" />
              <Dropdown
                trigger={['click']}
                menu={{
                  items: [
                    {
                      key: 'report',
                      icon: <FilePdfOutlined />,
                      label: '导出月度 PDF 报告',
                      onClick: onOpenReport,
                    },
                    {
                      key: 'screenshot',
                      icon: <CameraOutlined />,
                      label: capturing ? '正在生成截图…' : '保存截图',
                      disabled: capturing,
                      onClick: onSaveScreenshot,
                    },
                    {
                      key: 'glossary',
                      icon: <BookOutlined />,
                      label: '指标口径说明',
                      onClick: onOpenGlossary,
                    },
                    {
                      key: 'theme',
                      icon: isDark ? <SunOutlined /> : <MoonOutlined />,
                      label: isDark ? '切换为浅色主题' : '切换为深色主题',
                      onClick: toggleThemeMode,
                    },
                    ...(onSwitchPlatform && scope?.roleLabel === '平台预览'
                      ? [
                          {
                            key: 'platform',
                            icon: <SwapOutlined />,
                            label: '返回运营中心',
                            onClick: onSwitchPlatform,
                          },
                        ]
                      : []),
                    { type: 'divider' as const },
                    {
                      key: 'logout',
                      icon: <LogoutOutlined />,
                      label: '退出登录',
                      danger: true,
                      onClick: onLogout,
                    },
                  ] satisfies MenuProps['items'],
                }}
              >
                <Button icon={<MoreOutlined />} aria-label="更多操作" />
              </Dropdown>
            </>
          ) : (
            <>
              <Button type="primary" icon={<FilePdfOutlined />} onClick={onOpenReport}>
                导出月度 PDF 报告
              </Button>
              <Button
                icon={<CameraOutlined />}
                loading={capturing}
                data-screenshot-ignore="true"
                onClick={onSaveScreenshot}
              >
                保存截图
              </Button>
              <Tooltip title={isDark ? '切换为浅色主题' : '切换为深色主题'}>
                <Button
                  icon={isDark ? <SunOutlined /> : <MoonOutlined />}
                  onClick={toggleThemeMode}
                  aria-label={isDark ? '切换为浅色主题' : '切换为深色主题'}
                />
              </Tooltip>
              <Button icon={<ReloadOutlined />} onClick={onRefresh}>
                刷新
              </Button>
              <Button icon={<BookOutlined />} onClick={onOpenGlossary}>
                指标口径说明
              </Button>
              {onSwitchPlatform && scope?.roleLabel === '平台预览' && (
                <Button icon={<SwapOutlined />} onClick={onSwitchPlatform}>
                  返回运营中心
                </Button>
              )}
              <span className="principal-header__divider" aria-hidden="true" />
              <Button danger icon={<LogoutOutlined />} onClick={onLogout}>
                退出登录
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}
