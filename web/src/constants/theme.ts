/**
 * 全局设计令牌（JS 侧）。
 * CSS 侧令牌见 src/index.css 的 :root，二者保持同值。
 * ECharts 在 canvas 中绘制，无法读取 CSS 变量，因此颜色需从这里取。
 */
export const PALETTE = {
  brand: '#4F46E5',
  brandStrong: '#3730A3',
  info: '#2563EB',
  // 与 index.css 的 --teal / --success / --warning 同值：压深一档以满足白底 4.5:1
  teal: '#0E7490',
  success: '#047857',
  warning: '#B45309',
  // antd 语义 Tag 的软底由组件库二次生成，比默认浅底更暗；文字需压深到 AA 档
  warningStrong: '#92400E',
  danger: '#DC2626',
  // danger-soft 底上必须用压深档才能满足 WCAG AA（4.41:1 -> 5.91:1）
  dangerStrong: '#B91C1C',
  violet: '#7C3AED',
  // 模块色与健康分层色（与状态色分开：状态色为白底文字压深档，这里取明度统一档）
  moduleTysg: '#059669',
  moduleGcjl: '#D97706',
  tierA: '#059669',
  tierB: '#65A30D',
  tierC: '#D97706',
  // 健康分层「文字专用」压深档：白底 >= 4.5:1，与图形色 TIER_HEX 分开使用
  tierTextA: '#047857',
  tierTextB: '#4D7C0F',
  tierTextC: '#9A3412',
  tierTextD: '#B91C1C',
  ink: '#0F172A',
  ink2: '#1E293B',
  slate: '#475569',
  muted: '#5F6D7F',
  faint: '#55637A',
  line: '#E2E8F0',
  lineSoft: '#EEF2F7',
  lineStrong: '#CBD5E1',
  canvas: '#F4F7FB',
  surface: '#FFFFFF',
  /** 表格行悬停底色：与表头底色区分层次，随深浅主题切换 */
  rowHover: hexToRgba('#2563EB', 0.045),
} as const

/** 智慧教学热力图五档蓝阶色板 */
export const HEATMAP_BLUE_SCALE = ['#f1f5f9', '#bfdbfe', '#60a5fa', '#2563eb', '#1e3a8a'] as const

/** 深色模式热力图与地图五档蓝阶色板（低值融入深蓝面板，避免刺眼纯白） */
export const DARK_HEATMAP_BLUE_SCALE = ['#162033', '#1e3a5f', '#2563eb', '#60a5fa', '#93c5fd'] as const

/** 健康分层「图形专用」色：色条、圆点、分布条、散点等，不用于文字。 */
export const TIER_HEX: Record<'A' | 'B' | 'C' | 'D', string> = {
  A: PALETTE.tierA,
  B: PALETTE.tierB,
  C: PALETTE.tierC,
  D: PALETTE.danger,
}

/** 健康分层「文字专用」色：白底 >= 4.5:1（WCAG AA），仅用于数字/图例文字。 */
export const TIER_TEXT_HEX: Record<'A' | 'B' | 'C' | 'D', string> = {
  A: PALETTE.tierTextA,
  B: PALETTE.tierTextB,
  C: PALETTE.tierTextC,
  D: PALETTE.tierTextD,
}

/** 模块「文字专用」色：白底 >= 4.5:1（WCAG AA），仅用于 meta 行简称/数字文字。 */
export const MODULE_TEXT_HEX: Record<'zhjx' | 'tysg' | 'jnc' | 'gcjl', string> = {
  zhjx: PALETTE.info,
  tysg: PALETTE.tierTextA,
  jnc: PALETTE.violet,
  gcjl: PALETTE.tierTextC,
}

/**
 * 色觉障碍形状冗余：四模块堆叠柱的纹理（ECharts itemStyle.decal）。
 * 色相不变，只叠加低对比度白纹。绿色盲下 zhjx 蓝与 jnc 紫色差仅 1.8，
 * 靠四种互不重复的纹理方向提供第二条区分通道。
 */
export const MODULE_DECAL = {
  zhjx: { symbol: 'circle', symbolSize: 1, color: 'rgba(255,255,255,0.34)', dashLineX: 5, dashLineY: 5 },
  tysg: {
    symbol: 'rect',
    symbolSize: 1,
    color: 'rgba(255,255,255,0.30)',
    rotation: Math.PI / 4,
    dashLineX: 6,
    dashLineY: 6,
  },
  jnc: {
    symbol: 'rect',
    symbolSize: 1,
    color: 'rgba(255,255,255,0.30)',
    rotation: -Math.PI / 4,
    dashLineX: 6,
    dashLineY: 6,
  },
  gcjl: { symbol: 'diamond', symbolSize: 1, color: 'rgba(255,255,255,0.32)', dashLineX: 5, dashLineY: 5 },
} as const

/** 色觉障碍形状冗余：健康分层散点 symbol，避免绿色盲下 B/C 同色时完全无法区分。 */
export const TIER_SYMBOL = {
  A: 'circle',
  B: 'diamond',
  C: 'triangle',
  D: 'rect',
} as const

/** ECharts 柱状图统一圆角常量（常规柱、高密度细柱、横向条形图） */
export const CHART_BAR_RADIUS = {
  top: [4, 4, 0, 0] as [number, number, number, number],
  topCompact: [3, 3, 0, 0] as [number, number, number, number],
  right: [0, 4, 4, 0] as [number, number, number, number],
}

/** ECharts 通用提示框样式，避免各处重复硬编码深色卡片。 */
export const CHART_TOOLTIP = {
  // 放大态面板是 overflow:auto，不限制会把提示框裁在边缘外
  confine: true,
  backgroundColor: 'rgba(15, 23, 42, 0.95)',
  borderWidth: 0,
  padding: [10, 12] as [number, number],
  extraCssText: 'border-radius:8px;box-shadow:0 8px 20px rgba(15,23,42,.2);',
  textStyle: { color: '#F8FAFC', fontSize: 12, lineHeight: 19 },
} as const

/**
 * 深色提示框（CHART_TOOLTIP）内自定义 HTML 的专用文字色。
 * 提示框背景是深色，禁止套用浅色看板的 PALETTE 深色文字（会看不清）。
 */
export const TOOLTIP_INK = {
  title: '#F8FAFC',
  body: '#C7D5EA',
  muted: '#A9C0E4',
  divider: 'rgba(148, 163, 184, 0.35)',
  blue: '#93C5FD',
  green: '#6EE7B7',
  amber: '#FBBF24',
  purple: '#C4B5FD',
  cyan: '#67E8F9',
} as const

export function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.trim().replace(/^#/, '')
  if (!/^([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(clean)) {
    const safeAlpha = Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1
    return `rgba(0, 0, 0, ${safeAlpha})`
  }
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean
  const r = parseInt(full.slice(0, 2), 16)
  const g = parseInt(full.slice(2, 4), 16)
  const b = parseInt(full.slice(4, 6), 16)
  const safeAlpha = Number.isFinite(alpha) ? Math.min(1, Math.max(0, alpha)) : 1
  return `rgba(${r}, ${g}, ${b}, ${safeAlpha})`
}

/**
 * 深色数据大屏专用令牌。只在 .screen-* 作用域内生效，不改动浅色看板的 PALETTE。
 * CSS 侧同值见 index.css 的「深色数据大屏」段；ECharts 在 canvas 里绘制，需从这里取色。
 */
/**
 * 深色语义色映射表：键与浅色语义一致，只换明度、不换色相。
 * SCREEN 与 SCREEN_MODULE_COLORS 都从这里取值，避免两套独立维护。
 */
const SCREEN_TONES = {
  info: '#5EA8FF',
  success: '#3FD79F',
  warning: '#FFB35C',
  danger: '#FF7A85',
  violet: '#B59CFF',
  brand: '#8CA6FF',
} as const

type ScreenTone = keyof typeof SCREEN_TONES
function screenTone(key: ScreenTone): string {
  return SCREEN_TONES[key]
}

/** 浅色漏斗实体明度阶梯（L1-L5 独立 hex，最浅档对白底对比度 >= 3.2:1） */
export const FUNNEL_STEP_COLORS_LIGHT = ['#27206B', '#38309B', '#4F46E5', '#6A61E8', '#8379E8'] as const
/** 漏斗药丸文字：L1-L4 白字对底色 >= 4.68:1；L5 改深色 #0F172A 对 #8379E8 为 4.99:1（白字仅 3.58:1，不达 AA）。 */
export const FUNNEL_STEP_TEXT_LIGHT = ['#FFFFFF', '#FFFFFF', '#FFFFFF', '#FFFFFF', '#0F172A'] as const

/** 深色大屏漏斗实体明度阶梯（L1-L5 独立 hex，末阶相对 #112244 对比度 >= 3.2:1） */
export const FUNNEL_STEP_COLORS_DARK = ['#9BB2FF', '#8CA6FF', '#7A96FA', '#6884EF', '#5772E0'] as const

/**
 * 深色主题 rgba 派生用的 RGB 分量：与 SCREEN.* 的 hex 同值。
 * 所有半透明底/描边必须从这里派生，禁止再写 rgba(128,152,245,...) 这类近似值字面量。
 */
export const SCREEN_RGB = {
  brand: '140, 166, 255',
  line: '148, 178, 255',
  cyan: '94, 168, 255',
  green: '63, 215, 159',
  orange: '255, 179, 92',
  purple: '181, 156, 255',
  red: '255, 122, 133',
} as const

export const SCREEN = {
  canvas: '#050B18',
  panel: '#112244',
  panelSoft: '#16294F',
  line: `rgba(${SCREEN_RGB.line}, 0.18)`,
  text: '#F1F5F9',
  textMuted: '#B8C7DE',
  textFaint: '#94A7C4',
  brand: screenTone('brand'),
  cyan: screenTone('info'),
  green: screenTone('success'),
  purple: screenTone('violet'),
  orange: screenTone('warning'),
  red: screenTone('danger'),
  tooltip: {
    confine: true,
    backgroundColor: 'rgba(8, 20, 40, 0.96)',
    borderColor: `rgba(${SCREEN_RGB.line}, 0.35)`,
    borderWidth: 1,
    padding: [10, 14] as [number, number],
    extraCssText: 'border-radius:8px;box-shadow:0 12px 28px rgba(0,0,0,.45);',
    textStyle: { color: '#F1F5F9', fontSize: 12, lineHeight: 19 },
  },
  axisLabel: { color: '#94A7C4', fontSize: 12.5 },
  splitLine: { lineStyle: { color: `rgba(${SCREEN_RGB.line}, 0.12)`, type: 'dashed' as const } },
  axisLine: { lineStyle: { color: `rgba(${SCREEN_RGB.line}, 0.30)` } },
} as const

/** 大屏深色底上的模块色：比浅色看板更亮，保证 WCAG 对比度。 */
export const SCREEN_MODULE_COLORS: Record<'zhjx' | 'tysg' | 'jnc' | 'gcjl', string> = {
  zhjx: SCREEN.brand,
  tysg: screenTone('success'),
  jnc: screenTone('violet'),
  gcjl: screenTone('warning'),
}

/** 深色主题通用令牌（与 tokens.css 的 [data-theme='dark'] 同值，供 AntD ConfigProvider 与 ECharts 联动） */
export const DARK_PALETTE = {
  canvas: '#070B14',
  surface: '#0F172A',
  surfaceSubtle: '#162033',
  line: '#1E293B',
  lineStrong: '#334155',
  ink: '#F8FAFC',
  slate: '#CBD5E1',
  muted: '#94A3B8',
  brand: '#818CF8',
  brand2: '#6366F1',
  info: '#60A5FA',
  success: '#34D399',
  warning: '#FBBF24',
  danger: '#F87171',
  violet: '#A78BFA',
  /** 表格行悬停底色：与表头底色区分层次 */
  rowHover: hexToRgba('#60A5FA', 0.08),
} as const

/** Ant Design 5 统一圆角阶梯（main 与 screen 共用） */
export const ANTD_BORDER_RADIUS = {
  borderRadius: 10,
  borderRadiusLG: 16,
  borderRadiusSM: 6,
  borderRadiusXS: 4,
} as const

/**
 * React DOM 内联样式专用语义色令牌（直接映射 tokens.css CSS 变量，自动响应浅色/深色主题）。
 * 严禁在 React JSX 的 style={{ color / background }} 中使用静态浅色 PALETTE 十六进制常量。
 */
export const CSS_PALETTE = {
  brand: 'var(--brand)',
  brandStrong: 'var(--brand-strong)',
  info: 'var(--info)',
  teal: 'var(--teal)',
  success: 'var(--success)',
  warning: 'var(--warning)',
  warningStrong: 'var(--warning-strong)',
  danger: 'var(--danger)',
  dangerStrong: 'var(--danger-strong)',
  violet: 'var(--violet)',
  moduleZhjx: 'var(--module-zhjx)',
  moduleTysg: 'var(--module-tysg)',
  moduleJnc: 'var(--module-jnc)',
  moduleGcjl: 'var(--module-gcjl)',
  ink: 'var(--ink)',
  ink2: 'var(--ink-2)',
  slate: 'var(--slate)',
  muted: 'var(--muted)',
  faint: 'var(--faint)',
  line: 'var(--line)',
  lineSoft: 'var(--line-soft)',
  lineStrong: 'var(--line-strong)',
  canvas: 'var(--canvas)',
  surface: 'var(--surface)',
} as const

/** 教师 / 家长角色文字统一语义色：教师=info、家长=teal，随深浅主题自动提亮 */
export function roleTextColorCss(roleType?: string): string {
  if (roleType === 'TEACHER') return CSS_PALETTE.info
  if (roleType === 'PARENT') return CSS_PALETTE.teal
  return CSS_PALETTE.muted
}

/** React DOM 健康分层文字专用 CSS 变量映射 */
export const CSS_TIER_TEXT: Record<'A' | 'B' | 'C' | 'D', string> = {
  A: 'var(--tier-a-text)',
  B: 'var(--tier-b-text)',
  C: 'var(--tier-c-text)',
  D: 'var(--tier-d-text)',
}

/** 浏览器 theme-color 元标签浅/深主题色（与 index.html 首帧脚本及 tokens.css --bg-canvas 同值） */
export const THEME_META_COLOR = {
  light: '#F6F8FC',
  dark: '#070B14',
} as const

/** React DOM 模块文字专用 CSS 变量映射 */
export const CSS_MODULE_TEXT: Record<'zhjx' | 'tysg' | 'jnc' | 'gcjl', string> = {
  zhjx: 'var(--info)',
  tysg: 'var(--tier-a-text)',
  jnc: 'var(--violet)',
  gcjl: 'var(--tier-c-text)',
}
