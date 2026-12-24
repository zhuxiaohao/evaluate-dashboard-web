/* @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { LoginPage } from './LoginPage'
import * as authApi from '../api/auth'

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  })
})

describe('LoginPage', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('渲染账号密码、短信登录、微信扫码切换并支持密码登录回调', async () => {
    const pwdSpy = vi.spyOn(authApi, 'pwdLogin').mockResolvedValue('mock-token')
    const onSuccess = vi.fn()
    render(<LoginPage portal="principal" onSuccess={onSuccess} />)

    expect(screen.getByText('智慧教育 · 园长数据工作台')).toBeTruthy()
    expect(screen.getByText('账号密码')).toBeTruthy()
    expect(screen.getByText('短信登录')).toBeTruthy()
    expect(screen.getByText('微信扫码')).toBeTruthy()

    fireEvent.change(screen.getByPlaceholderText('请输入账号或手机号'), {
      target: { value: '13800138000' },
    })
    fireEvent.change(screen.getByPlaceholderText('请输入密码'), {
      target: { value: 'pass123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /登\s*录/ }))

    await waitFor(() => {
      expect(pwdSpy).toHaveBeenCalledWith({
        username: '13800138000',
        password: 'pass123',
        appTypeId: 10001,
      })
      expect(onSuccess).toHaveBeenCalled()
    })
  })

  it('微信扫码回跳携带 code 与 dash_ state 时自动换取 ticket 并完成登录', async () => {
    window.history.replaceState(null, '', '/?code=wx-code-123&state=dash_teststate')
    const exchangeSpy = vi.spyOn(authApi, 'exchangeWxQrCode').mockResolvedValue({
      status: 'AUTHORIZED',
      ticket: 'ticket-xyz',
      message: '扫码授权成功',
    })
    const ticketLoginSpy = vi.spyOn(authApi, 'wxTicketLogin').mockResolvedValue('mock-token')
    const onSuccess = vi.fn()

    render(<LoginPage portal="admin" onSuccess={onSuccess} />)

    await waitFor(() => {
      expect(exchangeSpy).toHaveBeenCalledWith('wx-code-123', 'dash_teststate')
      expect(ticketLoginSpy).toHaveBeenCalledWith({
        ticket: 'ticket-xyz',
        appTypeId: 10000,
      })
      expect(onSuccess).toHaveBeenCalled()
    })
    window.history.replaceState(null, '', '/')
  })
})
