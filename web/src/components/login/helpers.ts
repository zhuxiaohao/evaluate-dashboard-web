import { theme as antdTheme } from 'antd'
import { ANTD_BORDER_RADIUS, PALETTE, SCREEN } from '../../constants/theme'

export const WX_TARGET_PORTAL_KEY = 'dash_wx_target_portal'
export const WX_LOGIN_MSG_TYPE = 'dashboard:wx-login-callback'

export type LoginTab = 'pwd' | 'sms' | 'wx'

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
    ...ANTD_BORDER_RADIUS,
  },
}
