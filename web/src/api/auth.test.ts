import { beforeEach, describe, expect, it, vi } from 'vitest'
import { changeMyPassword, fetchCurrentUser, logoutAccount, pwdLogin, refreshAuthToken } from './auth'
import { getAuthToken, setAuthToken } from './http'

const { mockPost, mockGet } = vi.hoisted(() => ({
  mockPost: vi.fn(),
  mockGet: vi.fn(),
}))

vi.mock('axios', () => ({
  default: {
    create: () => ({
      post: mockPost,
      get: mockGet,
      interceptors: { request: { use: vi.fn() }, response: { use: vi.fn() } },
    }),
    isCancel: () => false,
    isAxiosError: () => false,
  },
}))

const SAMPLE_USER = {
  id: 1,
  username: 'admin',
  displayName: '超级管理员',
  role: 'SUPER_ADMIN' as const,
  status: 1 as const,
  menuPermissions: ['overview', 'userManage'],
}

describe('auth api（独立账号体系）', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    window.sessionStorage.clear()
    window.localStorage.clear()
  })

  it('pwdLogin 保存令牌并返回用户信息', async () => {
    mockPost.mockResolvedValueOnce({
      data: { code: 200, data: { token: 'tok-123', expiresIn: 86400, user: SAMPLE_USER } },
    })
    const user = await pwdLogin({ username: 'admin', password: 'Password123' })
    expect(user.username).toBe('admin')
    expect(getAuthToken()).toBe('tok-123')
    expect(mockPost).toHaveBeenCalledWith('/login', { username: 'admin', password: 'Password123' })
  })

  it('fetchCurrentUser 携带 Authorization 请求 /me', async () => {
    setAuthToken('tok-abc')
    mockGet.mockResolvedValueOnce({ data: { code: 200, data: SAMPLE_USER } })
    const user = await fetchCurrentUser()
    expect(user.displayName).toBe('超级管理员')
    expect(mockGet).toHaveBeenCalledWith('/me', {
      headers: { Authorization: 'tok-abc' },
      signal: undefined,
    })
  })

  it('changeMyPassword 与 refreshAuthToken 正常调用', async () => {
    setAuthToken('tok-old')
    mockPost.mockResolvedValueOnce({ data: { code: 200, data: SAMPLE_USER } })
    await changeMyPassword({ oldPassword: 'OldPassword1', newPassword: 'NewPassword2' })
    expect(mockPost).toHaveBeenCalledWith(
      '/changePassword',
      { oldPassword: 'OldPassword1', newPassword: 'NewPassword2' },
      { headers: { Authorization: 'tok-old' } },
    )

    mockPost.mockResolvedValueOnce({
      data: { code: 200, data: { token: 'tok-new', expiresIn: 86400, user: SAMPLE_USER } },
    })
    const next = await refreshAuthToken()
    expect(next).toBe('tok-new')
    expect(getAuthToken()).toBe('tok-new')
  })

  it('logoutAccount 注销并清理本地令牌', async () => {
    setAuthToken('tok-logout')
    mockPost.mockResolvedValueOnce({ data: { code: 200, data: true } })
    await logoutAccount()
    expect(getAuthToken()).toBeNull()
  })
})
