import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '../api/auth'
import { LoginPage } from './LoginPage'

describe('LoginPage 独立账号密码登录', () => {
  afterEach(() => cleanup())
  beforeEach(() => {
    vi.restoreAllMocks()
    window.localStorage.clear()
    window.sessionStorage.clear()
    window.history.replaceState(null, '', '/')
  })

  it('仅展示账号密码登录表单，移除短信与微信入口', () => {
    render(<LoginPage portal="admin" onSuccess={vi.fn()} />)
    expect(screen.getByText('身份认证')).toBeTruthy()
    expect(screen.getByPlaceholderText('请输入平台分配的账号')).toBeTruthy()
    expect(screen.getByPlaceholderText('请输入密码')).toBeTruthy()
    expect(screen.queryByText('短信登录')).toBeNull()
    expect(screen.queryByText('微信扫码')).toBeNull()
    expect(screen.queryByText('获取验证码')).toBeNull()
  })

  it('提交正确账号密码后调用 pwdLogin 并触发 onSuccess', async () => {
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
