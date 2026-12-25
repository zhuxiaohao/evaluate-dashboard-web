import { theme as antdTheme } from 'antd'
import { PALETTE, SCREEN } from '../../constants/theme'

export const WX_TARGET_PORTAL_KEY = 'dash_wx_target_portal'
export const WX_LOGIN_MSG_TYPE = 'dashboard:wx-login-callback'

export interface WxCallbackMessage {
  type: typeof WX_LOGIN_MSG_TYPE
  status?: 'AUTHORIZED' | 'NEED_BIND' | 'ERROR'
  ticket?: string
  message?: string
}

export type LoginTab = 'pwd' | 'sms' | 'wx'

export function isInsideIframe(): boolean {
  try {
    return window.self !== window.top
  } catch {
    return true
  }
}

export function clearWxTargetPortal() {
  try {
    window.sessionStorage.removeItem(WX_TARGET_PORTAL_KEY)
  } catch {
    // 忽略存储访问异常
  }
}

export function setWxTargetPortal(portal: 'admin' | 'principal') {
  try {
    window.sessionStorage.setItem(WX_TARGET_PORTAL_KEY, portal)
  } catch {
    // 忽略存储访问异常
  }
}

export const darkThemeConfig = {
  algorithm: antdTheme.darkAlgorithm,
  token: {
    colorPrimary: PALETTE.brand,
    colorInfo: SCREEN.cyan,
    colorSuccess: SCREEN.green,
    colorWarning: SCREEN.orange,
    colorError: SCREEN.red,
    colorText: SCREEN.text,
    colorTextSecondary: SCREEN.textMuted,
    colorTextTertiary: SCREEN.textFaint,
    colorTextPlaceholder: SCREEN.textFaint,
    colorBgContainer: SCREEN.canvas,
    colorBgElevated: SCREEN.panel,
    colorBorder: SCREEN.line,
    borderRadius: 10,
  },
}
