import { cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as authApi from '../api/auth'
import { useAuthUser } from '../app/hooks/useAuthUser'
import ChangePasswordModal from '../components/ChangePasswordModal'
import featureHotSrc from '../components/views/FeatureHotView.tsx?raw'
import detailMatrixSrc from '../components/detail-matrix/index.tsx?raw'
import organHeroSrc from '../components/organ-detail/components/OrganHeroHeader.tsx?raw'
import organBriefSrc from '../components/organ-drawer/OrganBriefModal.tsx?raw'
import moduleDetailSrc from '../components/organ-detail/tabs/ModuleDetailTab.tsx?raw'
import retentionSrc from '../components/dashboard/user-activity/RetentionCard.tsx?raw'

describe('Round 11 安全加固、交互与静态清零门禁', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('R11-1: useAuthUser 在 /auth/me 失败时保持 Fail-Closed 并暴露 userError', async () => {
    vi.spyOn(authApi, 'fetchCurrentUser').mockRejectedValueOnce(new Error('权限接口 500'))
    const { result } = renderHook(() => useAuthUser(true))
    expect(result.current.allowedViews.size).toBe(0)
    await waitFor(() => {
      expect(result.current.userError).toContain('权限接口 500')
    })
    expect(result.current.allowedViews.size).toBe(0)
  })

  it('R11-7: ChangePasswordModal 新旧密码相同拦截且强制态提供退出登录按钮', async () => {
    const onLogout = vi.fn()
    render(<ChangePasswordModal open forced onClose={vi.fn()} onSuccess={vi.fn()} onLogout={onLogout} />)
    fireEvent.change(screen.getByPlaceholderText('请输入当前密码'), { target: { value: 'SamePass123' } })
    fireEvent.change(screen.getByPlaceholderText('8~64 位，须包含字母和数字'), {
      target: { value: 'SamePass123' },
    })
    fireEvent.change(screen.getByPlaceholderText('请再次输入新密码'), { target: { value: 'SamePass123' } })
    fireEvent.click(screen.getByRole('button', { name: '确认修改' }))
    await waitFor(() => {
      expect(screen.getByText('新密码不能与当前密码相同')).toBeTruthy()
    })
    fireEvent.click(screen.getByRole('button', { name: '退出登录' }))
    expect(onLogout).toHaveBeenCalledTimes(1)
  })

  it('R11-5 / R11-6: 静态扫描确认已清零目标文件 PALETTE.* 与内联数字 borderRadius', () => {
    expect(featureHotSrc).not.toMatch(/\bPALETTE\./)
    expect(detailMatrixSrc).not.toMatch(/\bPALETTE\./)
    expect(organHeroSrc).not.toMatch(/\bPALETTE\./)
    expect(organBriefSrc).not.toMatch(/borderRadius:\s*\d/)
    expect(moduleDetailSrc).not.toMatch(/borderRadius:\s*\d/)
    expect(retentionSrc).not.toMatch(/borderRadius:\s*\d/)
  })
})
