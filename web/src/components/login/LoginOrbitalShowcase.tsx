import { useEffect, useState } from 'react'
import {
  BookOutlined,
  CameraOutlined,
  CompassOutlined,
  FileProtectOutlined,
  HeartOutlined,
  RadarChartOutlined,
  SolutionOutlined,
  TeamOutlined,
} from '@ant-design/icons'
import { SCREEN } from '../../constants/theme'

/** 智教星环单个轨道节点的展示元数据 */
export interface OrbitalModuleItem {
  key: string
  label: string
  short: string
  tone: 'cyan' | 'green' | 'purple' | 'orange'
  accentHex: string
  angleDeg: number
  slotClass: string
  capability: string
  detail: string
  tag: string
}

/** 平台运营视角四大核心业务模块（对应 constants/modules.ts 与 nav.tsx） */
export const ADMIN_ORBITAL_MODULES: readonly OrbitalModuleItem[] = [
  {
    key: 'zhjx',
    label: '智慧教学',
    short: '教',
    tone: 'cyan',
    accentHex: SCREEN.cyan,
    angleDeg: -45,
    slotClass: 'login-orbit-node--tr',
    capability: '课程备授课 · 课件流转 · 教学热力图',
    detail: '打通园所与教师日常备授课频次、课件打开与下载流水，精准刻画教学深度。',
    tag: '课程与课件',
  },
  {
    key: 'tysg',
    label: '童影拾光',
    short: '拾',
    tone: 'green',
    accentHex: SCREEN.green,
    angleDeg: 45,
    slotClass: 'login-orbit-node--br',
    capability: '园所时光轴 · 影像发布 · 家园共赏',
    detail: '汇聚班级每日成长影像发布趋势与家长浏览反馈，实时监测家园内容活力。',
    tag: '成长影像流',
  },
  {
    key: 'jnc',
    label: '成长档案',
    short: '档',
    tone: 'purple',
    accentHex: SCREEN.purple,
    angleDeg: 135,
    slotClass: 'login-orbit-node--bl',
    capability: '成长档案 · 风格覆盖 · 档案沉淀',
    detail: '追踪各学期成长档案制作进度、模板风格分布与家长查阅下载完成率。',
    tag: '学期成果册',
  },
  {
    key: 'gcjl',
    label: '观察记录',
    short: '观',
    tone: 'orange',
    accentHex: SCREEN.orange,
    angleDeg: -135,
    slotClass: 'login-orbit-node--tl',
    capability: '保教观察 · 评价分析 · 家长可见联动',
    detail: '沉淀教师日常保教观察记录质量与家园共享率，反哺园所健康诊断评分。',
    tag: '保教与评价',
  },
] as const

/** 园长工作台视角四大本园聚焦模块（对应 PrincipalDashboardView.tsx） */
export const PRINCIPAL_ORBITAL_MODULES: readonly OrbitalModuleItem[] = [
  {
    key: 'health',
    label: '本园健康指数',
    short: '健',
    tone: 'cyan',
    accentHex: SCREEN.cyan,
    angleDeg: -45,
    slotClass: 'login-orbit-node--tr',
    capability: '登录 · 产出 · 活跃 · 家长 · AI 五维诊断',
    detail: '一屏掌握本园综合健康分与周期趋势变化，快速定位保教薄弱环节。',
    tag: '健康体检',
  },
  {
    key: 'produce',
    label: '四大模块产出',
    short: '产',
    tone: 'green',
    accentHex: SCREEN.green,
    angleDeg: 45,
    slotClass: 'login-orbit-node--br',
    capability: '智慧教学 · 童影拾光 · 成长档案 · 观察记录',
    detail: '按日/月/年聚合本园四大保教模块产出进度，支持多园长管辖分园切换对比。',
    tag: '保教全景',
  },
  {
    key: 'class',
    label: '班级教师轨迹',
    short: '班',
    tone: 'purple',
    accentHex: SCREEN.purple,
    angleDeg: 135,
    slotClass: 'login-orbit-node--bl',
    capability: '班级横向对比 · 教师动态时间轴 · 幼儿下钻',
    detail: '细粒度追踪各班保教记录覆盖情况与教师每日实操轨迹，助力精准教研。',
    tag: '精细教研',
  },
  {
    key: 'parent',
    label: '家园共育参与',
    short: '家',
    tone: 'orange',
    accentHex: SCREEN.orange,
    angleDeg: -135,
    slotClass: 'login-orbit-node--tl',
    capability: '家长绑定率 · 可见记录 · 家园分享互动',
    detail: '实时洞察家长端活跃频次与成长档案互动情况，构建透明互信的家园共育闭环。',
    tag: '家园互联',
  },
] as const

interface LoginOrbitalShowcaseProps {
  portal: 'admin' | 'principal'
  modules: readonly OrbitalModuleItem[]
  activeIndex: number
  paused?: boolean
  onSelectIndex: (index: number) => void
  onHoverChange: (hovered: boolean) => void
}

/** 根据节点 key 渲染对应线性图标 */
function renderNodeIcon(key: string) {
  switch (key) {
    case 'zhjx':
      return <BookOutlined />
    case 'tysg':
      return <CameraOutlined />
    case 'jnc':
      return <FileProtectOutlined />
    case 'gcjl':
      return <CompassOutlined />
    case 'health':
      return <RadarChartOutlined />
    case 'produce':
      return <SolutionOutlined />
    case 'class':
      return <TeamOutlined />
    default:
      return <HeartOutlined />
  }
}

/** 格式化数字时钟，呼应大屏监控视角的时间戳语言 */
function formatClockParts(now: Date): { dateStr: string; timeStr: string } {
  const pad = (n: number) => String(n).padStart(2, '0')
  return {
    dateStr: `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`,
    timeStr: `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`,
  }
}

/** 登录页左侧全景展示区：品牌标识、实时时钟、可交互四维智教星环与能力遥测条 */
export function LoginOrbitalShowcase({
  portal,
  modules,
  activeIndex,
  paused = false,
  onSelectIndex,
  onHoverChange,
}: LoginOrbitalShowcaseProps) {
  const [clock, setClock] = useState(() => formatClockParts(new Date()))
  const active = modules[activeIndex] ?? modules[0]
  const isPrincipal = portal === 'principal'
  const [beamAngle, setBeamAngle] = useState(active.angleDeg)

  // 计算最短圆弧角增量，保证雷达扇束在任意模块切换时始终沿顺畅短路径扫掠
  useEffect(() => {
    setBeamAngle((prev) => {
      let delta = ((((active.angleDeg - prev) % 360) + 540) % 360) - 180
      if (delta === -180) delta = 180
      return prev + delta
    })
  }, [active.angleDeg])

  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(formatClockParts(new Date()))
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  return (
    <section
      className="login-showcase"
      data-tone={active.tone}
      aria-label={isPrincipal ? '园长工作台核心能力预览' : '智慧教育数据中心全景预览'}
      onMouseEnter={() => onHoverChange(true)}
      onMouseLeave={() => onHoverChange(false)}
    >
      <div className="login-showcase__top">
        <div className="login-brand-mark">
          <span className="login-brand-mark__emblem" aria-hidden="true">
            <svg viewBox="0 0 28 28" width="20" height="20" fill="none">
              <path
                d="M4.5 22.5h19M8 19V12M14 19V6.5M20 19v-5.5"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
              />
              <circle cx="14" cy="4.2" r="1.8" fill="currentColor" />
            </svg>
          </span>
          <span className="login-brand-mark__badge">
            <span className="login-live-pulse" aria-hidden="true" />
            <span>{isPrincipal ? '园长工作台 · 本园数据隔离' : '全盘数据中枢 · 实时监测'}</span>
          </span>
        </div>

        <div className="login-telemetry-clock" aria-hidden="true">
          <span className="login-telemetry-clock__date">{clock.dateStr}</span>
          <span className="login-telemetry-clock__time tabular-nums">{clock.timeStr}</span>
        </div>
      </div>

      <div className="login-hero-copy">
        <h1 className="login-hero-copy__title">
          {isPrincipal ? '智慧教育 · 园长数据工作台' : '智慧教育运营数据中心'}
        </h1>
        <p className="login-hero-copy__desc">
          {isPrincipal
            ? '仅限园所管理员与园长本人访问，严格隔离本园数据'
            : '汇聚四大核心教学模块使用趋势、园所健康诊断与实时活跃态势，辅助全链路精细化运营'}
        </p>
      </div>

      <div className="login-orbital-stage">
        <div className="login-orbital-ring" style={{ ['--beam-angle' as string]: `${beamAngle}deg` }}>
          <svg
            className="login-orbital-svg"
            viewBox="0 0 420 420"
            fill="none"
            aria-hidden="true"
            focusable="false"
          >
            <defs>
              <radialGradient id="loginCoreGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={active.accentHex} stopOpacity="0.28" />
                <stop offset="55%" stopColor={active.accentHex} stopOpacity="0.06" />
                <stop offset="100%" stopColor={active.accentHex} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="loginBeamGrad" x1="50%" y1="50%" x2="100%" y2="50%">
                <stop offset="0%" stopColor={active.accentHex} stopOpacity="0.34" />
                <stop offset="100%" stopColor={active.accentHex} stopOpacity="0" />
              </linearGradient>
            </defs>

            {/* 中心柔光底晕 */}
            <circle cx="210" cy="210" r="176" fill="url(#loginCoreGlow)" />

            {/* 精密极坐标同心圆与十字基准线 */}
            <circle cx="210" cy="210" r="184" className="login-svg-ring login-svg-ring--outer" />
            <circle cx="210" cy="210" r="142" className="login-svg-ring login-svg-ring--mid" />
            <circle cx="210" cy="210" r="96" className="login-svg-ring login-svg-ring--inner" />
            <line x1="210" y1="20" x2="210" y2="400" className="login-svg-axis" />
            <line x1="20" y1="210" x2="400" y2="210" className="login-svg-axis" />
            <line x1="76" y1="76" x2="344" y2="344" className="login-svg-axis login-svg-axis--diag" />
            <line x1="344" y1="76" x2="76" y2="344" className="login-svg-axis login-svg-axis--diag" />

            {/* 旋转外圈刻度弧 */}
            <g className="login-svg-spin-cw">
              <circle cx="210" cy="210" r="168" className="login-svg-dash-arc" strokeDasharray="24 14 6 14" />
              <circle cx="210" cy="42" r="3" fill={SCREEN.cyan} opacity="0.85" />
              <circle cx="378" cy="210" r="2.5" fill={SCREEN.green} opacity="0.85" />
              <circle cx="210" cy="378" r="3" fill={SCREEN.purple} opacity="0.85" />
              <circle cx="42" cy="210" r="2.5" fill={SCREEN.orange} opacity="0.85" />
            </g>

            {/* 反向旋转内圈轨道弧 */}
            <g className="login-svg-spin-ccw">
              <circle
                cx="210"
                cy="210"
                r="118"
                className="login-svg-inner-arc"
                strokeDasharray="46 32 12 32"
              />
            </g>

            {/* 跟随激活模块转向的雷达扇形光束 */}
            <g className="login-svg-beam">
              <path d="M210 210 L358 148 A160 160 0 0 1 358 272 Z" fill="url(#loginBeamGrad)" />
              <line
                x1="210"
                y1="210"
                x2="364"
                y2="210"
                stroke={active.accentHex}
                strokeWidth="1.6"
                strokeOpacity="0.85"
              />
              <circle cx="352" cy="210" r="4" fill={active.accentHex} />
            </g>

            {/* 四象限贝塞尔能量光束与轨道锚点信标，与外翼交互卡片形成光学呼应 */}
            {modules.map((item, idx) => {
              const rad = (item.angleDeg * Math.PI) / 180
              const cx = 210 + Math.cos(rad) * 142
              const cy = 210 + Math.sin(rad) * 142
              const qx = (cx + 210) / 2 + (cy - 210) * 0.22
              const qy = (cy + 210) / 2 - (cx - 210) * 0.22
              const beamPath = `M ${cx} ${cy} Q ${qx} ${qy} 210 210`
              const isSelected = idx === activeIndex
              return (
                <g key={item.key}>
                  <path
                    d={beamPath}
                    className="login-svg-energy-track"
                    stroke={item.accentHex}
                    strokeOpacity={isSelected ? 0.42 : 0.22}
                  />
                  {isSelected && (
                    <path
                      d={beamPath}
                      className="login-svg-energy-beam"
                      stroke={item.accentHex}
                      strokeWidth="2.2"
                      strokeDasharray="28 140"
                    />
                  )}
                  {isSelected && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r="11"
                      fill="none"
                      stroke={item.accentHex}
                      strokeWidth="1.4"
                      strokeOpacity="0.55"
                    />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isSelected ? 5.2 : 3.6}
                    fill={item.accentHex}
                    opacity={isSelected ? 1 : 0.62}
                  />
                </g>
              )
            })}

            {/* 核心脉动护环 */}
            <circle cx="210" cy="210" r="64" className="login-svg-pulse-ring" stroke={active.accentHex} />
            <circle cx="210" cy="210" r="52" className="login-svg-core-bezel" stroke={active.accentHex} />
          </svg>

          {/* 中心核显：呈现当前聚焦模块的简称与实时波纹 */}
          <div className="login-orbital-core" aria-live="polite">
            <span className="login-orbital-core__glyph">{active.short}</span>
            <span className="login-orbital-core__caption">{isPrincipal ? '本园数据核' : '智教健康核'}</span>
          </div>

          {/* 四个象限可交互模块卫星节点 */}
          {modules.map((item, idx) => {
            const isActive = idx === activeIndex
            return (
              <button
                key={item.key}
                type="button"
                data-tone={item.tone}
                className={`login-orbit-node ${item.slotClass}${isActive ? ' login-orbit-node--active' : ''}`}
                aria-pressed={isActive}
                onClick={() => onSelectIndex(idx)}
                onMouseEnter={() => onSelectIndex(idx)}
              >
                <span className="login-orbit-node__icon" aria-hidden="true">
                  {renderNodeIcon(item.key)}
                </span>
                <span className="login-orbit-node__meta">
                  <span className="login-orbit-node__label">{item.label}</span>
                  <span className="login-orbit-node__tag">{item.tag}</span>
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* 底部模块遥测条：与星环联动，展示真实业务模块能力 */}
      <div className="login-telemetry-deck">
        <div
          className="login-module-pills"
          role="tablist"
          aria-label="核心业务模块预览"
          data-paused={paused ? 'true' : undefined}
        >
          {modules.map((item, idx) => {
            const isActive = idx === activeIndex
            return (
              <button
                key={item.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-tone={item.tone}
                className={`login-module-pill${isActive ? ' login-module-pill--active' : ''}`}
                onClick={() => onSelectIndex(idx)}
              >
                <span className="login-module-pill__dot" aria-hidden="true" />
                <span>{item.label}</span>
                {isActive && (
                  <span
                    key={`progress-${activeIndex}`}
                    className="login-module-pill__progress"
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </div>

        <div key={active.key} className="login-telemetry-readout">
          <div className="login-telemetry-readout__head">
            <span className="login-telemetry-readout__name">{active.label}</span>
            <span className="login-telemetry-readout__cap">{active.capability}</span>
          </div>
          <p className="login-telemetry-readout__desc">{active.detail}</p>
        </div>

        <div className="login-arch-strip" aria-label="平台核心能力摘要">
          {(isPrincipal
            ? ['本园权限严格隔离', '班级保教横向对比', '教师轨迹与家园共育']
            : ['11 项实时分析视图', 'A–D 四级健康诊断', 'T-1 宽表 + 实时 DAU']
          ).map((text) => (
            <span key={text} className="login-arch-strip__item">
              <span className="login-arch-strip__dot" aria-hidden="true" />
              {text}
            </span>
          ))}
        </div>
      </div>
    </section>
  )
}
