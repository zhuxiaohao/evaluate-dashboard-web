import { theme as antdTheme, type ThemeConfig } from 'antd'
import { ANTD_BORDER_RADIUS, DARK_PALETTE, PALETTE } from '../constants/theme'

interface BuildAntdThemeParams {
  isDark: boolean
}

/** 根据浅色/深色主题构造 Ant Design 5 主题配置 */
export function buildAntdTheme({ isDark }: BuildAntdThemeParams): ThemeConfig {
  const active = isDark ? DARK_PALETTE : PALETTE
  const elevatedBg = isDark ? DARK_PALETTE.surfaceSubtle : PALETTE.surface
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
      colorBorder: active.lineStrong,
      colorBorderSecondary: active.line,
      ...ANTD_BORDER_RADIUS,
      motion: true,
      fontSize: 13,
      fontFamily:
        "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif",
      controlHeight: 32,
    },
    components: {
      Card: {
        headerFontSize: 13,
        paddingLG: 16,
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
        trackBg: isDark ? DARK_PALETTE.canvas : PALETTE.lineSoft,
        itemSelectedBg: isDark ? DARK_PALETTE.surfaceSubtle : PALETTE.surface,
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
