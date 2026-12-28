import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LoginPage } from '../components/login'
import AppSidebar from '../components/AppSidebar'
import CommandPaletteModal from '../components/CommandPaletteModal'
import type { ViewMode } from '../constants/nav'

describe('独立账号登录与菜单权限管理', () => {
  afterEach(() => cleanup())
  it('登录页仅保留账号密码登录，不包含短信验证码与微信扫码', () => {
    render(<LoginPage portal="admin" onSuccess={vi.fn()} />)
    expect(screen.getByPlaceholderText('请输入平台分配的账号')).toBeTruthy()
    expect(screen.getByPlaceholderText('请输入密码')).toBeTruthy()
    expect(screen.queryByText('短信登录')).toBeNull()
    expect(screen.queryByText('微信扫码')).toBeNull()
    expect(screen.queryByText('获取验证码')).toBeNull()
  })

  it('侧边栏按 allowedViews 过滤菜单并自动隐藏空分组', () => {
    const allowed = new Set<ViewMode>(['overview', 'risk'])
    const { container } = render(
      <AppSidebar
        viewMode="overview"
        allowedViews={allowed}
        onViewModeChange={vi.fn()}
        collapsed={false}
        onToggleCollapse={vi.fn()}
        mobileOpen={false}
        onMobileClose={vi.fn()}
        isSmallScreen={false}
      />,
    )
    const keys = Array.from(container.querySelectorAll('[data-view-key]')).map((el) =>
      el.getAttribute('data-view-key'),
    )
    expect(keys).toEqual(['overview', 'risk'])
    expect(container.querySelectorAll('.app-sidebar__group').length).toBe(2)
  })

  it('命令面板按 allowedViews 过滤可跳转视图', () => {
    const allowed = new Set<ViewMode>(['overview'])
    render(
      <CommandPaletteModal
        open
        allowedViews={allowed}
        onOpenChange={vi.fn()}
        onSelectView={vi.fn()}
        onOpenGlossary={vi.fn()}
        isDark={false}
        onToggleTheme={vi.fn()}
      />,
    )
    expect(screen.getByText('运营总览')).toBeTruthy()
    expect(screen.queryByText('账号与权限管理')).toBeNull()
    expect(screen.queryByText('数据同步与运维')).toBeNull()
  })
})
