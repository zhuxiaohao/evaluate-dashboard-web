import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { getModulePalette, MODULES } from '../constants/modules'
import { ANTD_BORDER_RADIUS, DARK_PALETTE } from '../constants/theme'
import UserManageView from '../components/views/UserManageView'
import * as usersApi from '../api/users'

const RAW_SOURCES = import.meta.glob<string>('../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
})

const PALETTE_ALLOWLIST = new Set([
  'constants/theme.ts',
  'constants/modules.ts',
  'hooks/useChartPalette.ts',
  'components/dashboard/echarts.ts',
  'components/dashboard/trend/themeTokens.ts',
  'components/login/helpers.ts',
  'theme/antdTheme.ts',
  'components/AppHeader.tsx',
  'components/principal/index.tsx',
])

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Round 12 色彩语义、静态 PALETTE 清零与术语门禁', () => {
  it('业务代码中静态浅色 PALETTE.* 引用为 0 处', () => {
    const offenders: string[] = []
    for (const [key, content] of Object.entries(RAW_SOURCES)) {
      if (key.startsWith('./') || /\.test\.tsx?$/.test(key)) continue
      const rel = key.replace(/^\.\.\//, '')
      if (rel.startsWith('__tests__/') || PALETTE_ALLOWLIST.has(rel)) continue
      if (/\bPALETTE\./.test(content)) offenders.push(rel)
    }
    expect(offenders).toEqual([])
    // AppHeader / principal 仅允许在 isDark 条件分支中回退浅色 canvas
    expect(RAW_SOURCES['../components/AppHeader.tsx']).toContain(
      'isDark ? DARK_PALETTE.canvas : PALETTE.canvas',
    )
    expect(RAW_SOURCES['../components/principal/index.tsx']).toContain(
      'isDark ? DARK_PALETTE.canvas : PALETTE.canvas',
    )
  })

  it('深浅模式四大模块色互不相等且深色 jnc 不撞色 brand', () => {
    const dark = getModulePalette(true)
    const light = getModulePalette(false)
    expect(new Set(Object.values(dark)).size).toBe(4)
    expect(new Set(Object.values(light)).size).toBe(4)
    expect(dark.jnc).not.toBe(DARK_PALETTE.brand)
    expect(dark.jnc).toBe(DARK_PALETTE.violet)
    expect(MODULES.zhjx.cssColor).toBe('var(--module-zhjx)')
    expect(MODULES.tysg.cssColor).toBe('var(--module-tysg)')
    expect(MODULES.jnc.cssColor).toBe('var(--module-jnc)')
    expect(MODULES.gcjl.cssColor).toBe('var(--module-gcjl)')
  })

  it('ANTD_BORDER_RADIUS 共享全阶梯圆角常量', () => {
    expect(ANTD_BORDER_RADIUS).toEqual({
      borderRadius: 10,
      borderRadiusLG: 16,
      borderRadiusSM: 6,
      borderRadiusXS: 4,
    })
  })

  it('界面关键文案不含旧术语（纪念册 / 运营驾驶舱 / 健康度）', () => {
    const checkFiles = [
      '../constants/nav.tsx',
      '../components/login/LoginOrbitalShowcase.tsx',
      '../components/AppHeader.tsx',
      '../components/MatrixCardList.tsx',
      '../components/detail-matrix/matrixColumns.tsx',
    ]
    for (const rel of checkFiles) {
      const content = RAW_SOURCES[rel] ?? ''
      expect(content.length, rel).toBeGreaterThan(0)
      expect(content, rel).not.toMatch(/学期纪念册|导出运营驾驶舱|title:\s*'健康度'|label">健康度/)
    }
  })

  it('UserManageView 权限抽屉未改动时保存按钮禁用，改动后启用并显示未保存标签', async () => {
    vi.spyOn(usersApi, 'fetchMenuCatalog').mockResolvedValue({
      groups: [
        {
          key: 'overviewGroup',
          title: '全局概览',
          items: [
            { key: 'overview', label: '运营总览', description: '概览' },
            { key: 'compare', label: '周期数据对比', description: '对比' },
          ],
        },
      ],
      allMenuKeys: ['overview', 'compare'],
      roleDefaults: {
        SUPER_ADMIN: ['overview', 'compare'],
        ADMIN: ['overview', 'compare'],
        OPERATOR: ['overview'],
        VIEWER: ['overview'],
        PRINCIPAL: [],
      },
    })
    vi.spyOn(usersApi, 'fetchUsers').mockResolvedValue({
      rows: [
        {
          id: 2,
          username: 'op_test',
          displayName: '测试运营',
          role: 'OPERATOR',
          status: 1,
          menuPermissions: ['overview'],
          mustChangePassword: false,
        },
      ],
      total: 1,
      summary: { totalCount: 1, enabledCount: 1, disabledCount: 0, adminCount: 0 },
      stats: { total: 10, activeCount: 8, disabledCount: 2, adminCount: 1 },
    })

    render(<UserManageView active currentUserId={1} currentUserRole="SUPER_ADMIN" />)

    await waitFor(() => {
      expect(screen.getByText('op_test')).toBeTruthy()
    })
    // 顶部 KPI 使用后端全库 stats
    expect(screen.getByText('10')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /权\s*限/ }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /保存权限/ })).toBeTruthy()
    })
    const saveBtn = screen.getByRole('button', { name: /保存权限/ }) as HTMLButtonElement
    expect(saveBtn.disabled).toBe(true)

    fireEvent.click(screen.getByRole('checkbox', { name: /周期数据对比/ }))
    await waitFor(() => {
      expect(saveBtn.disabled).toBe(false)
      expect(screen.getByText('未保存')).toBeTruthy()
    })
  })
})
