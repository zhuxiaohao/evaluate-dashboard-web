import { theme as antdTheme, type ThemeConfig } from 'antd'
import { DARK_PALETTE, PALETTE } from '../constants/theme'

interface BuildAntdThemeParams {
  isDark: boolean
  prefersReducedMotion: boolean
}

/** 根据浅色/深色主题与减弱动态偏好构造 Ant Design 5 主题配置 */
export function buildAntdTheme({ isDark, prefersReducedMotion }: BuildAntdThemeParams): ThemeConfig {
  const active = isDark ? DARK_PALETTE : PALETTE
  const elevatedBg = isDark ? DARK_PALETTE.surface : PALETTE.surface
  return {
    algorithm: isDark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
    token: {
      colorPrimary: active.brand,
      colorInfo: active.info,
      colorSuccess: active.success,
      colorWarning: active.warning,
      colorError: active.danger,
      colorText: active.ink,
      colorTextSecondary: active.slate,
      colorTextTertiary: active.muted,
      colorTextPlaceholder: active.muted,
      colorBgLayout: active.canvas,
      colorBgContainer: active.surface,
      colorBgElevated: elevatedBg,
      colorBorderSecondary: active.line,
      borderRadius: 10,
      borderRadiusLG: 16,
      borderRadiusSM: 6,
      borderRadiusXS: 4,
      motion: !prefersReducedMotion,
      fontSize: 13,
      fontFamily:
        "-apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
      controlHeight: 32,
    },
    components: {
      Card: {
        headerFontSize: 13,
        paddingLG: 18,
      },
      Table: {
        cellPaddingBlockSM: 9,
        headerBg: isDark ? DARK_PALETTE.surfaceSubtle : PALETTE.lineSoft,
        rowHoverBg: isDark ? DARK_PALETTE.rowHover : PALETTE.rowHover,
      },
      Modal: {
        contentBg: elevatedBg,
        headerBg: elevatedBg,
      },
      Drawer: {
        colorBgElevated: elevatedBg,
      },
      Segmented: {
        itemSelectedBg: active.surface,
        itemSelectedColor: active.ink,
      },
      Tabs: {
        itemColor: active.slate,
        itemSelectedColor: active.brand,
        inkBarColor: active.brand,
      },
    },
  }
}
