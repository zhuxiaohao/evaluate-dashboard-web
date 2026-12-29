// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '../api/auth'
import { LoginPage } from '../components/LoginPage'

describe('Round 16 登录页「深空极光 × 智教星枢」视觉与动效', () => {
  afterEach(() => cleanup())
  beforeEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    window.sessionStorage.clear()
  })

  it('保留独立账号密码登录入口与表单语义，并渲染 Round 16 视觉装饰层', () => {
    const { container } = render(<LoginPage portal="admin" onSuccess={vi.fn()} />)
    expect(screen.getByText('身份认证')).toBeTruthy()
    expect(screen.getByPlaceholderText('请输入平台分配的账号')).toBeTruthy()
    expect(screen.getByPlaceholderText('请输入密码')).toBeTruthy()
    expect(screen.queryByText('短信登录')).toBeNull()
    expect(screen.queryByText('微信扫码')).toBeNull()

    expect(container.querySelectorAll('.login-aurora-orb')).toHaveLength(2)
    expect(container.querySelector('.login-gateway__noise')).not.toBeNull()
    expect(container.querySelector('.login-dock__border-glow')).not.toBeNull()
    expect(container.querySelector('.login-svg-energy-beam')).not.toBeNull()
    expect(container.querySelector('.login-module-pill__progress')).not.toBeNull()
  })

  it('点击轨道节点或模块胶囊同步切换 data-tone，悬停展示区时暂停进度条', () => {
    const { container } = render(<LoginPage portal="admin" onSuccess={vi.fn()} />)
    const gateway = container.querySelector('.login-gateway') as HTMLElement
    const showcase = container.querySelector('.login-showcase') as HTMLElement
    const pills = container.querySelector('.login-module-pills') as HTMLElement

    expect(gateway.getAttribute('data-tone')).toBe('cyan')
    expect(pills.getAttribute('data-paused')).toBeNull()

    const tabs = screen.getAllByRole('tab')
    fireEvent.click(tabs[1])
    expect(gateway.getAttribute('data-tone')).toBe('green')
    expect(tabs[1].getAttribute('aria-selected')).toBe('true')

    fireEvent.click(tabs[2])
    expect(gateway.getAttribute('data-tone')).toBe('purple')

    fireEvent.click(container.querySelectorAll('.login-orbit-node')[3])
    expect(gateway.getAttribute('data-tone')).toBe('orange')

    fireEvent.mouseEnter(showcase)
    expect(pills.getAttribute('data-paused')).toBe('true')

    fireEvent.mouseLeave(showcase)
    expect(pills.getAttribute('data-paused')).toBeNull()
  })

  it('提交账号密码仍调用 pwdLogin 并记忆上次登录账号', async () => {
    const loginSpy = vi.spyOn(authApi, 'pwdLogin').mockResolvedValueOnce({
      id: 1,
      username: 'admin',
      displayName: '超级管理员',
      role: 'SUPER_ADMIN',
      status: 1,
      menuPermissions: ['overview'],
    })
    const onSuccess = vi.fn()
    render(<LoginPage portal="admin" onSuccess={onSuccess} />)

    fireEvent.change(screen.getByPlaceholderText('请输入平台分配的账号'), { target: { value: 'admin' } })
    fireEvent.change(screen.getByPlaceholderText('请输入密码'), { target: { value: 'AdminPass2026' } })
    fireEvent.click(screen.getByRole('button', { name: '登 录' }))

    await waitFor(() => {
      expect(loginSpy).toHaveBeenCalledWith({ username: 'admin', password: 'AdminPass2026' })
      expect(onSuccess).toHaveBeenCalledTimes(1)
    })
    expect(window.localStorage.getItem('dashboard.auth.lastUsername')).toBe('admin')
  })
})
