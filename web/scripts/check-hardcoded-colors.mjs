// 色彩令牌与 WCAG 对比度自动化校验脚本
// 运行：npm run check:colors
//
// 覆盖（2026-12-05 #45 升级，补齐第四轮发现的两个盲区）：
//   1. hex 字面量 + rgba 白名单：非中性、非令牌派生的 rgba 一律报错（不再用「发现一组加一条」的黑名单）
//   2. 漏斗药丸「文字色」对所在底色的对比度 >= 4.5
//   3. tier 文字色对白底 >= 4.5，且对 10% 图形色软底 >= 4.5（真实渲染口径）
//   4. 语义色对 soft 底 >= 4.5，且禁止 --danger 文字配 --danger-soft 底
//   5. 扫描范围纳入 index.html 与 theme.ts（首帧 rgba 硬编码单独豁免）
//   6. var(--x) 必须有定义；theme.ts 与 index.css 双份 token 必须同值
//   7. 用途感知：JSX style 内禁止把「图形专用」令牌当文字色（#46 第六盲区）
//   8. 非标准颜色语法（hsl/color-mix/oklch/lab/hue-rotate）一律拦截（#46 第七盲区）
//   9. antd 语义 Tag 覆盖规则与 KPI accent/soft 底的实际对比度（#47）
//  10. index.html 首帧硬编码色必须与 CSS 令牌同值（#47）
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../src', import.meta.url))
const projectRoot = fileURLToPath(new URL('..', import.meta.url))
const themePath = join(root, 'constants/theme.ts')
const cssPath = join(root, 'index.css')
const themeSrc = readFileSync(themePath, 'utf8')
const cssSrc = readFileSync(cssPath, 'utf8')
// 自动递归纳入 src/styles/**/*.css（含 base/、cockpit/、login.css、print-report.css），避免拆分或新增样式表绕过色彩门禁
const styleDir = join(root, 'styles')
function collectCssFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) collectCssFiles(full, out)
    else if (name.endsWith('.css')) out.push(full)
  }
  return out
}
const extraCssPaths = collectCssFiles(styleDir).sort()
const extraCssFiles = extraCssPaths.map((p) => readFileSync(p, 'utf8'))
const allCssSrc = [cssSrc, ...extraCssFiles].join('\n')
const tokensCssSrc = readFileSync(join(styleDir, 'base/tokens.css'), 'utf8')
// 拆分后的 @import 子表已由 collectCssFiles 递归纳入 allCssSrc，规则校验不再依赖单文件路径

const HEX = /#[0-9a-fA-F]{3,8}\b/
const ALPHA_STEP_MAP = /\[[\s\d.,]+\]\.map\([^)]*hexToRgba/
// 图形专用令牌被写成 JSX 文字色（ECharts 的 itemStyle.color 等图形用途不在 style={{}} 内，不受此规则约束）
const GRAPHIC_COLOR_AS_TEXT =
  /(?:^|[;{,]\s*)color\s*:\s*(?:TIER_HEX\s*(?:\[|\.[ABCD]\b)|MODULES\.\w+\.color\b|PALETTE\.(?:tier[ABCD]|moduleTysg|moduleGcjl)\b)/
// 令牌之外的颜色语法，会成为 rgba 白名单的绕过路径
const NONSTANDARD_COLOR_SYNTAX =
  /\b(?:hsla?|color-mix|oklch|oklab|hwb|lab|lch|color)\s*\(|\bfilter\s*:\s*[^;]*(?:hue-rotate|saturate|brightness)\s*\(/i
// 通过内联 style 动态注入或组件局部定义的变量，CSS 侧引用属合法
const DYNAMIC_VARS = new Set([
  '--kpi-accent',
  '--kpi-color',
  '--beam-angle',
  '--spot-x',
  '--spot-y',
  '--stagger-i',
  '--city-chart-h',
  '--accent',
  '--accent-rgb',
])

const violations = []
const alphaViolations = []
const contrastViolations = []
const rgbaViolations = []
const varViolations = []
const parityViolations = []
const usageViolations = []
const syntaxViolations = []
const bootViolations = []

function relLuminance(hex) {
  const clean = hex.replace('#', '')
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6)
  const [r, g, b] = [0, 2, 4].map((i) => {
    const v = parseInt(full.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrastRatio(hex1, hex2) {
  const l1 = relLuminance(hex1)
  const l2 = relLuminance(hex2)
  const [bright, dark] = l1 >= l2 ? [l1, l2] : [l2, l1]
  return (bright + 0.05) / (dark + 0.05)
}

function hexToTuple(hex) {
  const clean = hex.replace('#', '')
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.slice(0, 6)
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16))
}

function tupleKey(rgb) {
  return rgb.map(Number).join(',')
}

/**
 * rgba 白名单：从令牌源动态构建，而不是穷举旧值。
 * 允许集合 = SCREEN_RGB 三元组 + PALETTE / SCREEN_TONES / TOOLTIP_INK / SCREEN 中 hex 的 RGB。
 * 中性色（白/黑/阴影/灰阶）用低饱和度算法判定，不入库。
 * 这样任何新出现的彩色 rgba 字面量默认被拦，不需要预先知道它。
 */
const ALLOWED_RGB = new Set()
const screenRgbBlock = themeSrc.match(/export const SCREEN_RGB\s*=\s*\{([^}]+)\}/)?.[1] ?? ''
for (const m of screenRgbBlock.matchAll(/'(\d+),\s*(\d+),\s*(\d+)'/g)) {
  ALLOWED_RGB.add(tupleKey([m[1], m[2], m[3]]))
}
for (const name of ['PALETTE', 'SCREEN_TONES', 'TOOLTIP_INK', 'SCREEN']) {
  const pattern =
    name === 'SCREEN_TONES'
      ? new RegExp(`const ${name}\\s*=\\s*\\{([^}]+)\\}`)
      : new RegExp(`export const ${name}\\s*=\\s*\\{([\\s\\S]*?)\\n\\}`)
  const block = themeSrc.match(pattern)?.[1] ?? ''
  for (const m of block.matchAll(/'(#[0-9a-fA-F]{6})'/g)) {
    ALLOWED_RGB.add(tupleKey(hexToTuple(m[1])))
  }
}

function isAllowedRgba(rgb) {
  const diff = Math.max(...rgb) - Math.min(...rgb)
  // 中性灰（极差 <= 18）或冷灰/深海蓝中性底色（严格单调 R <= G <= B 且极差 <= 48）
  if (diff <= 18) return true
  if (rgb[0] <= rgb[1] && rgb[1] <= rgb[2] && diff <= 48) return true
  return ALLOWED_RGB.has(tupleKey(rgb))
}

function stripCommentsWithState(line, inBlockComment) {
  let result = ''
  let i = 0
  let inBlock = inBlockComment
  while (i < line.length) {
    if (inBlock) {
      const end = line.indexOf('*/', i)
      if (end === -1) return { text: result, inBlock: true }
      i = end + 2
      inBlock = false
      continue
    }
    if (line[i] === '/' && line[i + 1] === '*') {
      inBlock = true
      i += 2
      continue
    }
    if (line[i] === '/' && line[i + 1] === '/') {
      const prev = i === 0 ? '' : line[i - 1]
      if (i === 0 || /\s/.test(prev)) break
    }
    result += line[i]
    i += 1
  }
  return { text: result, inBlock }
}

/** 从当前行向上回溯，确认 color: 落在 JSX 内联 style={{}} 块内（而不是 ECharts itemStyle 等图形配置）。 */
function isInsideInlineStyle(lines, index) {
  for (let i = index; i >= Math.max(0, index - 10); i--) {
    const line = lines[i]
    if (/style=\{\{/.test(line)) return true
    if (line.includes('}}')) return false
  }
  return false
}

function scanFile(path, { allowHex = false, allowRgbaLiterals = false } = {}) {
  const rel = relative(projectRoot, path).replaceAll('\\', '/')
  const lines = readFileSync(path, 'utf8').split('\n')
  let inBlockComment = false
  let inRootBlock = false
  lines.forEach((rawLine, index) => {
    const stripped = stripCommentsWithState(rawLine, inBlockComment)
    inBlockComment = stripped.inBlock
    const line = stripped.text
    const s = line.trim()
    if (!s) return
    if (path === cssPath || path.replaceAll('\\', '/').endsWith('/styles/base/tokens.css')) {
      if (
        (s.startsWith(':root') ||
          s.startsWith("[data-theme='dark']") ||
          s.startsWith('[data-theme="dark"]')) &&
        s.includes('{')
      ) {
        inRootBlock = true
      }
      if (inRootBlock && s.startsWith('--')) {
        if (s.includes('}')) inRootBlock = false
        return
      }
      if (inRootBlock && s.includes('}')) inRootBlock = false
    }
    // theme.ts 是指令来源文件，允许定义 hex；index.html 首帧无法读 CSS 变量，允许硬编码
    if (!allowHex && HEX.test(line)) violations.push(`${rel}:${index + 1}  ${s}`)
    if (ALPHA_STEP_MAP.test(line)) {
      alphaViolations.push(`${rel}:${index + 1}  禁止使用 hexToRgba 数组阶梯色，请改用实体色阶`)
    }
    // #46 P2-2：非标准颜色语法会成为 rgba 白名单的绕过路径
    if (NONSTANDARD_COLOR_SYNTAX.test(line)) {
      syntaxViolations.push(`${rel}:${index + 1}  非标准颜色语法，请改用令牌派生  ${s}`)
    }
    // #46 P2-1：图形专用令牌只能用于图形，写进 JSX 文字色即报错
    if (path.endsWith('.tsx') && GRAPHIC_COLOR_AS_TEXT.test(line) && isInsideInlineStyle(lines, index)) {
      usageViolations.push(
        `${rel}:${index + 1}  图形专用色被用作文字色，请改用 TIER_TEXT_HEX / MODULE_TEXT_HEX  ${s}`,
      )
    }
    // rgba 白名单检测：index.html 首帧硬编码豁免，由 hex 同步约束守护
    if (allowRgbaLiterals) return
    for (const m of line.matchAll(/rgba?\(\s*(\d+)\s*(?:,|\s)\s*(\d+)\s*(?:,|\s)\s*(\d+)/g)) {
      const rgb = [Number(m[1]), Number(m[2]), Number(m[3])]
      if (!isAllowedRgba(rgb)) {
        rgbaViolations.push(
          `${rel}:${index + 1}  rgba(${rgb.join(',')}) 不在令牌白名单内，请改用令牌派生  ${s}`,
        )
      }
    }
  })
}

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) {
      walk(path)
      continue
    }
    if (!/\.(ts|tsx)$/.test(name) || name === 'theme.ts') continue
    scanFile(path)
  }
}

function paletteHex(name) {
  return themeSrc.match(new RegExp(`\\b${name}:\\s*'(#[0-9a-fA-F]{6})'`))?.[1]
}

function cssHex(name) {
  return tokensCssSrc.match(new RegExp(`--${name}\\s*:\\s*(#[0-9a-fA-F]{6})`))?.[1]
}

function blendOnWhite(hex, alpha) {
  const [r, g, b] = hexToTuple(hex)
  return (
    '#' +
    [r, g, b]
      .map((v) =>
        Math.round(v * alpha + 255 * (1 - alpha))
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  )
}

function checkThemeContrast() {
  const extractArray = (name) => {
    const m = themeSrc.match(new RegExp(`${name}\\s*=\\s*\\[([^\\]]+)\\]`))
    return m ? [...m[1].matchAll(/#[0-9a-fA-F]{6}/g)].map((x) => x[0]) : []
  }
  const lightSteps = extractArray('FUNNEL_STEP_COLORS_LIGHT')
  const lightText = extractArray('FUNNEL_STEP_TEXT_LIGHT')
  const darkSteps = extractArray('FUNNEL_STEP_COLORS_DARK')

  // 漏斗实体对底色 >= 3.0（图形元素门槛）
  for (const hex of lightSteps) {
    const cr = contrastRatio(hex, '#FFFFFF')
    if (cr < 3.0) contrastViolations.push(`浅色漏斗 ${hex} 对 #FFFFFF 对比度 ${cr.toFixed(2)} < 3.0`)
  }
  for (const hex of darkSteps) {
    const cr = contrastRatio(hex, '#112244')
    if (cr < 3.0) contrastViolations.push(`深色漏斗 ${hex} 对 #112244 对比度 ${cr.toFixed(2)} < 3.0`)
  }
  // 漏斗药丸「文字」对所在底色 >= 4.5
  lightSteps.forEach((bg, i) => {
    const fg = lightText[i]
    if (!fg) return
    const cr = contrastRatio(fg, bg)
    if (cr < 4.5) {
      contrastViolations.push(
        `浅色漏斗 L${i + 1} 文字 ${fg} 对底色 ${bg} 对比度 ${cr.toFixed(2)} < 4.5（AA）`,
      )
    }
  })
  // tier 文字色对白底 >= 4.5
  for (const m of themeSrc.matchAll(/tierText[ABCD]:\s*'(#[0-9a-fA-F]{6})'/g)) {
    const cr = contrastRatio(m[1], '#FFFFFF')
    if (cr < 4.5)
      contrastViolations.push(`tier 文字色 ${m[1]} 对 #FFFFFF 对比度 ${cr.toFixed(2)} < 4.5（AA）`)
  }
  const tonesBlock = themeSrc.match(/const SCREEN_TONES\s*=\s*\{([^}]+)\}/)?.[1] ?? ''
  for (const m of tonesBlock.matchAll(/(\w+):\s*'(#[^']+)'/g)) {
    const cr = contrastRatio(m[2], '#112244')
    if (cr < 5.5)
      contrastViolations.push(`深色语义色 ${m[1]}=${m[2]} 对 #112244 对比度 ${cr.toFixed(2)} < 5.5`)
  }
}

function checkSoftContrast() {
  // #45 P2-1：tier 文字真实渲染在 10% 图形色软底上，不能只校验白底
  for (const tier of ['A', 'B', 'C', 'D']) {
    const shape = paletteHex(`tier${tier}`) ?? (tier === 'D' ? paletteHex('danger') : null)
    const text = paletteHex(`tierText${tier}`)
    if (!shape || !text) continue
    const soft = blendOnWhite(shape, 0.1)
    const cr = contrastRatio(text, soft)
    if (cr < 4.5) {
      contrastViolations.push(
        `tier ${tier} 文字 ${text} 对 10% 软底 ${soft}（${shape} 叠白）对比度 ${cr.toFixed(2)} < 4.5（AA）`,
      )
    }
  }
  // #45 P2-2：语义色 vs soft 底固定组合
  for (const [fg, bg] of [
    ['danger-strong', 'danger-soft'],
    ['warning', 'warning-soft'],
    ['success', 'success-soft'],
  ]) {
    const front = cssHex(fg)
    const back = cssHex(bg)
    if (!front || !back) continue
    const cr = contrastRatio(front, back)
    if (cr < 4.5) {
      contrastViolations.push(`--${fg} ${front} 对 --${bg} ${back} 对比度 ${cr.toFixed(2)} < 4.5（AA）`)
    }
  }
  // danger-soft 底上必须用 danger-strong，避免出现 4.41:1 的 danger 文字
  for (const block of allCssSrc.split('}')) {
    const usesDangerText = /(?:^|[;\s])color:\s*var\(--danger\)/.test(block)
    const usesDangerSoft = block.includes('var(--danger-soft)')
    if (usesDangerText && usesDangerSoft) {
      contrastViolations.push(
        `同一规则块内 color: var(--danger) 配 var(--danger-soft) 底，对比度 4.41 < 4.5（AA），请改用 --danger-strong`,
      )
    }
  }
}

function checkVarDefinitions() {
  const defined = new Set([...allCssSrc.matchAll(/(--[a-z0-9-]+)\s*:/g)].map((m) => m[1]))
  for (const m of allCssSrc.matchAll(/var\((--[a-z0-9-]+)/g)) {
    if (!defined.has(m[1]) && !DYNAMIC_VARS.has(m[1])) {
      varViolations.push(`CSS 引用未定义变量 var(${m[1]})`)
    }
  }
}

function checkTokenParity() {
  const paletteBlock = themeSrc.match(/export const PALETTE\s*=\s*\{([^}]+)\}/)?.[1] ?? ''
  const screenBlock = themeSrc.match(/export const SCREEN\s*=\s*\{([\s\S]*?)\n\}/)?.[1] ?? ''

  const pairs = []
  for (const m of paletteBlock.matchAll(/(\w+):\s*'(#[0-9a-fA-F]{6})'/g)) {
    pairs.push([m[1], m[2].toLowerCase()])
  }
  for (const m of screenBlock.matchAll(/(\w+):\s*'(#[0-9a-fA-F]{6})'/g)) {
    pairs.push([`screen-${m[1].replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`, m[2].toLowerCase()])
  }
  // JS 键 -> CSS 令牌名映射（存在命名差异的几个）
  const nameMap = {
    ink2: 'ink-2',
    lineSoft: 'line-soft',
    lineStrong: 'line-strong',
    brandStrong: 'brand-strong',
    tierTextA: 'tier-a-text',
    tierTextB: 'tier-b-text',
    tierTextC: 'tier-c-text',
    tierTextD: 'tier-d-text',
    screenCanvas: 'screen-canvas',
    screenPanel: 'screen-panel',
    screenPanelSoft: 'screen-panel-soft',
    screenText: 'screen-text',
    screenTextMuted: 'screen-text-muted',
    screenTextFaint: 'screen-text-faint',
    screenBrand: 'screen-brand',
    screenCyan: 'screen-cyan',
    screenGreen: 'screen-green',
    screenOrange: 'screen-orange',
    screenRed: 'screen-red',
    screenPurple: 'screen-purple',
  }
  for (const [jsName, hex] of pairs) {
    const cssName = nameMap[jsName] ?? jsName.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())
    const m = tokensCssSrc.match(new RegExp(`(--${cssName})\\s*:\\s*(#[0-9a-fA-F]{6})`))
    if (!m) continue // CSS 中无同名令牌则跳过（非所有 JS 令牌都在 CSS 中定义）
    if (m[2].toLowerCase() !== hex) {
      parityViolations.push(`${jsName}: theme.ts=${hex} 与 index.css ${m[1]}=${m[2]} 不同值`)
    }
  }
}

/** #47：antd 自定义 token 后会二次生成软底，必须验证覆盖规则里文字/底色的真实对比度。 */
function checkAntdTagContrast() {
  const rules = [
    [':root .ant-tag.ant-tag-success', 'antd success 标签'],
    [':root .ant-tag.ant-tag-warning', 'antd warning 标签'],
    [':root .ant-tag.ant-tag-error', 'antd error 标签'],
    ['.tag--teal', 'teal 自定义标签'],
  ]
  for (const [selector, label] of rules) {
    const block = allCssSrc.split('}').find((b) => b.includes(selector))
    if (!block) {
      contrastViolations.push(`${label} 缺少 ${selector} 覆盖规则`)
      continue
    }
    const fg = block.match(/(?:^|[;\s])color:\s*var\((--[a-z0-9-]+)\)/)?.[1]
    const bg = block.match(/(?:^|[;\s])background:\s*var\((--[a-z0-9-]+)\)/)?.[1]
    if (!fg || !bg) {
      contrastViolations.push(`${label} 必须同时覆盖 color 与 background 令牌`)
      continue
    }
    const front = cssHex(fg.slice(2))
    const back = cssHex(bg.slice(2))
    if (!front || !back) {
      contrastViolations.push(`${label} 引用了未定义的 CSS 令牌 ${fg} / ${bg}`)
      continue
    }
    const cr = contrastRatio(front, back)
    if (cr < 4.5) {
      contrastViolations.push(`${label} ${front} 对 ${back} 对比度 ${cr.toFixed(2)} < 4.5（AA）`)
    }
  }
}

/** #47：KPI 强调色只能上文字/图形，软底走中性令牌；任意 accent 都必须在软底上达 AA。 */
function checkKpiAccentContrast() {
  const cardSrc = readFileSync(join(root, 'components/ui/KpiCard.tsx'), 'utf8')
  if (/--kpi-tint[^\n]*\$\{accent\}/.test(cardSrc)) {
    contrastViolations.push('KpiCard 禁止用 accent 拼 8 位 hex 软底，请改用 CSS 的 --kpi-tint')
  }
  const tint = cssHex('kpi-tint')
  if (!tint) {
    contrastViolations.push('index.css 缺少 --kpi-tint 中性软底令牌')
    return
  }
  const collectTsx = (dir, out = []) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name)
      if (statSync(path).isDirectory()) collectTsx(path, out)
      else if (name.endsWith('.tsx')) out.push(path)
    }
    return out
  }
  const tsxFiles = collectTsx(root)
  for (const file of tsxFiles) {
    const src = readFileSync(file, 'utf8')
    for (const m of src.matchAll(/(?:accent:\s*|accent=\{)PALETTE\.(\w+)/g)) {
      const hex = paletteHex(m[1])
      if (!hex) continue
      const cr = contrastRatio(hex, tint)
      if (cr < 4.5) {
        contrastViolations.push(
          `KPI accent PALETTE.${m[1]} ${hex} 对 --kpi-tint ${tint} 对比度 ${cr.toFixed(2)} < 4.5（AA）`,
        )
      }
    }
  }
}

/** #47：index.html 首帧色无法读 CSS 变量，逐值登记并与令牌同值断言。 */
function checkBootColors() {
  const html = readFileSync(join(projectRoot, 'index.html'), 'utf8')
  const darkBgCanvas = tokensCssSrc.match(
    /\[data-theme='dark'\]\s*\{[\s\S]*?--bg-canvas:\s*(#[0-9a-fA-F]{6})/,
  )?.[1]
  const tokenMap = {
    '#050b18': cssHex('screen-canvas'),
    '#112244': cssHex('screen-panel'),
    '#16294f': cssHex('screen-panel-soft'),
    '#f4f7fb': cssHex('canvas'),
    '#f6f8fc': cssHex('bg-canvas'),
    '#070b14': darkBgCanvas,
    '#e2e8f0': cssHex('line'),
    '#eef2f7': cssHex('line-soft'),
    '#ffffff': cssHex('surface'),
    '#4f46e5': cssHex('brand'),
    '#2563eb': cssHex('info'),
  }
  const found = [...html.matchAll(/%23([0-9a-f]{6})|#([0-9a-f]{6})/gi)].map(
    (m) => `#${(m[1] ?? m[2]).toLowerCase()}`,
  )
  for (const hex of new Set(found)) {
    const expected = tokenMap[hex]
    if (!expected) {
      bootViolations.push(`index.html 首帧出现未登记的硬编码色 ${hex}`)
    } else if (expected.toLowerCase() !== hex) {
      bootViolations.push(`index.html 首帧 ${hex} 与令牌 ${expected} 不同值`)
    }
  }
}

walk(root)
scanFile(cssPath)
for (const styleFile of extraCssPaths) scanFile(styleFile)
scanFile(themePath, { allowHex: true })
scanFile(join(projectRoot, 'index.html'), { allowHex: true, allowRgbaLiterals: true })
checkThemeContrast()
checkSoftContrast()
checkVarDefinitions()
checkTokenParity()
checkAntdTagContrast()
checkKpiAccentContrast()
checkBootColors()

const groups = [
  [violations, '硬编码色值'],
  [alphaViolations, '图表透明叠色阶梯违规'],
  [rgbaViolations, 'rgba 字面量不在令牌白名单内'],
  [contrastViolations, 'WCAG 对比度不达标'],
  [varViolations, '未定义的 CSS 变量引用'],
  [parityViolations, 'theme.ts 与 index.css 双份令牌不同值'],
  [usageViolations, '图形专用色被误用为文字色'],
  [syntaxViolations, '非标准颜色语法'],
  [bootViolations, 'index.html 首帧硬编码色漂移'],
]
const hasError = groups.some(([list]) => list.length)
if (hasError) {
  for (const [list, label] of groups) {
    if (!list.length) continue
    console.error(`发现 ${list.length} 处${label}：`)
    for (const v of list) console.error(`  ${v}`)
  }
  process.exit(1)
}
console.log(
  '色彩令牌与 WCAG 校验通过（漏斗图形 >= 3.0:1 / 文字 >= 4.5:1，tier 白底与 10% 软底 >= 4.5:1，语义色 soft 底 >= 4.5:1，深色语义色 >= 5.5:1，antd 标签与 KPI accent >= 4.5:1，rgba 全部为令牌派生或中性色，变量与双份令牌一致，图形色未误用为文字，无非标准颜色语法，首帧色与令牌同值）。',
)
