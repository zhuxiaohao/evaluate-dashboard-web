import { useMemo, type CSSProperties } from 'react'
import { Progress, Tooltip } from 'antd'
import { BookOutlined, CameraOutlined, FolderOpenOutlined, FundOutlined } from '@ant-design/icons'
import type { ViewMode } from '../../constants/nav'
import { CSS_PALETTE } from '../../constants/theme'
import type {
  JncStyleUsageSummaryVO,
  ModuleSemesterCoverageVO,
  OrganModuleTrendVO,
} from '../../types/statistics'
import { asNumber } from '../../utils/format'
import { semesterKeyOf } from '../../utils/semester'
import AnimatedNumber from '../ui/AnimatedNumber'
import { calcHalfDelta } from './metrics'

interface OverviewModuleSummaryBandProps {
  trend: OrganModuleTrendVO[]
  tysgCoverage: ModuleSemesterCoverageVO | null
  gcjlCoverage: ModuleSemesterCoverageVO | null
  styleUsage: JncStyleUsageSummaryVO | null
  sampleCount: number
  activeOrgans: number
  /** 可选：全量周期内产生智慧教学互动的园所数，传入后展示周期互动园占比 */
  zhjxActiveOrgans?: number | null
  /** 可选：学期覆盖率接口加载中状态，仅占位进度区域不阻塞首屏 */
  coverageLoading?: boolean
  onNavigateView?: (mode: Extract<ViewMode, 'content' | 'zhjx' | 'crossModule'>) => void
  /** 可选：点击单模块覆盖率微按钮唤起覆盖园所明细抽屉 */
  onInspectModule?: (module: 'TYSG' | 'GCJL' | 'JNC') => void
}

/** 运营总览首屏：四大核心业务模块使用概况 4 卡行 */
export default function OverviewModuleSummaryBand({
  trend,
  tysgCoverage,
  gcjlCoverage,
  styleUsage,
  sampleCount,
  activeOrgans,
  zhjxActiveOrgans,
  coverageLoading = false,
  onNavigateView,
  onInspectModule,
}: OverviewModuleSummaryBandProps) {
  const cards = useMemo(() => {
    const sorted = [...trend].sort((a, b) => a.statPeriod.localeCompare(b.statPeriod))
    const sumTysg = sorted.reduce((s, r) => s + asNumber(r.tysgRecordCount), 0)
    const sumGcjl = sorted.reduce((s, r) => s + asNumber(r.gcjlCount), 0)
    const sumJnc = sorted.reduce((s, r) => s + asNumber(r.jncPageCount), 0)
    const sumZhjx = sorted.reduce((s, r) => s + asNumber(r.zhjxCount), 0)

    const tysgSem = tysgCoverage?.semesters?.find((s) => semesterKeyOf(s) === tysgCoverage.currentSemesterKey)
    const gcjlSem = gcjlCoverage?.semesters?.find((s) => semesterKeyOf(s) === gcjlCoverage.currentSemesterKey)
    const jncSem = styleUsage?.semesters?.find((s) => semesterKeyOf(s) === styleUsage.currentSemesterKey)

    const hasZhjxCount = zhjxActiveOrgans != null && Number.isFinite(zhjxActiveOrgans)
    const zhjxNumerator = hasZhjxCount ? zhjxActiveOrgans : activeOrgans
    const zhjxRate =
      sampleCount > 0 ? Math.min(100, Number(((zhjxNumerator / sampleCount) * 100).toFixed(1))) : null
    const zhjxCovLabel = hasZhjxCount ? '周期互动园占比' : '全盘活跃园参考'
    const zhjxCovTip = hasZhjxCount
      ? '周期内产生智慧教学课堂互动的园所占当前统计样本比例'
      : '智慧教学暂无按学期覆盖接口，此处暂以全盘活跃园所占比作参考，不可直接等同学期渗透率'

    return [
      {
        key: 'tysg',
        name: '童影拾光',
        icon: <CameraOutlined style={{ color: CSS_PALETTE.teal }} />,
        value: sumTysg,
        delta: calcHalfDelta(sorted.map((r) => asNumber(r.tysgRecordCount))),
        desc: '照片 / 视频上传与家园共享',
        covLabel: '学期园所覆盖率',
        covPct: tysgSem?.penetrationRate ?? null,
        coveredModule: 'TYSG' as const,
        strokeColor: CSS_PALETTE.teal,
        target: 'content' as const,
      },
      {
        key: 'gcjl',
        name: '观察记录',
        icon: <BookOutlined style={{ color: CSS_PALETTE.warning }} />,
        value: sumGcjl,
        delta: calcHalfDelta(sorted.map((r) => asNumber(r.gcjlCount))),
        desc: '教师一日生活观察与评价',
        covLabel: '学期园所覆盖率',
        covPct: gcjlSem?.penetrationRate ?? null,
        coveredModule: 'GCJL' as const,
        strokeColor: CSS_PALETTE.warning,
        target: 'content' as const,
      },
      {
        key: 'jnc',
        name: '成长档案',
        icon: <FolderOpenOutlined style={{ color: CSS_PALETTE.violet }} />,
        value: sumJnc,
        delta: calcHalfDelta(sorted.map((r) => asNumber(r.jncPageCount))),
        desc: '幼儿学期档案生成与归档',
        covLabel: '学期园所覆盖率',
        covPct: jncSem?.penetrationRate ?? null,
        coveredModule: 'JNC' as const,
        strokeColor: CSS_PALETTE.violet,
        target: 'content' as const,
      },
      {
        key: 'zhjx',
        name: '智慧教学',
        icon: <FundOutlined style={{ color: CSS_PALETTE.info }} />,
        value: sumZhjx,
        delta: calcHalfDelta(sorted.map((r) => asNumber(r.zhjxCount))),
        desc: '互动课件、主题与教研活动',
        covLabel: zhjxCovLabel,
        covTooltip: zhjxCovTip,
        covPct: zhjxRate,
        strokeColor: CSS_PALETTE.info,
        target: 'zhjx' as const,
      },
    ]
  }, [trend, tysgCoverage, gcjlCoverage, styleUsage, sampleCount, activeOrgans, zhjxActiveOrgans])

  return (
    <div className="cockpit-panel lux-card">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">四大核心业务模块使用概况</div>
          <div className="cockpit-panel__subtitle">
            直观对比「童影拾光 · 观察记录 · 成长档案 · 智慧教学」周期使用量、趋势波动与园所覆盖
          </div>
        </div>
        {onNavigateView && (
          <div className="cockpit-panel__actions">
            <button type="button" className="panel-inline-link" onClick={() => onNavigateView('content')}>
              四模块全景 →
            </button>
            <button type="button" className="panel-inline-link" onClick={() => onNavigateView('zhjx')}>
              智慧教学深度 →
            </button>
          </div>
        )}
      </div>
      <div className="overview-module-grid">
        {cards.map((card, idx) => {
          const covText =
            card.covPct != null && Number.isFinite(card.covPct)
              ? `${card.covPct.toFixed(1)}%`
              : coverageLoading && card.coveredModule
                ? '加载中…'
                : '—'
          return (
            <div
              key={card.key}
              className="overview-module-card stagger-in"
              style={{ '--stagger-i': idx } as CSSProperties}
            >
              <div className="overview-module-card__top">
                <button
                  type="button"
                  className="overview-module-card__name overview-module-card__main-btn"
                  onClick={() => onNavigateView?.(card.target)}
                >
                  {card.icon}
                  <span>{card.name}</span>
                </button>
                {card.delta !== null && (
                  <span
                    className="overview-module-card__delta tabular-nums"
                    title="后半周期日均 vs 前半周期日均变化"
                    style={{ color: card.delta >= 0 ? CSS_PALETTE.success : CSS_PALETTE.danger }}
                  >
                    {card.delta >= 0 ? '+' : ''}
                    {card.delta.toFixed(1)}%
                  </span>
                )}
              </div>
              <div className="overview-module-card__value tabular-nums">
                <AnimatedNumber value={card.value} />
              </div>
              <div className="overview-module-card__desc">{card.desc}</div>
              <div className="overview-module-card__cov">
                {card.coveredModule && onInspectModule ? (
                  <Tooltip title={`查看${card.name}已覆盖与沉默园所明细`}>
                    <button
                      type="button"
                      className="overview-module-card__cov-btn"
                      onClick={(e) => {
                        e.stopPropagation()
                        onInspectModule(card.coveredModule)
                      }}
                    >
                      <span>{card.covLabel}</span>
                      <span aria-hidden="true">›</span>
                    </button>
                  </Tooltip>
                ) : card.covTooltip ? (
                  <Tooltip title={card.covTooltip}>
                    <span className="overview-module-card__cov-tip">{card.covLabel} ⓘ</span>
                  </Tooltip>
                ) : (
                  <span>{card.covLabel}</span>
                )}
                <strong className="tabular-nums">{covText}</strong>
              </div>
              <Progress
                aria-label={`${card.name}${card.covLabel}`}
                percent={card.covPct !== null ? Math.min(100, Math.round(card.covPct)) : 0}
                size="small"
                showInfo={false}
                strokeColor={card.strokeColor}
                trailColor={CSS_PALETTE.lineSoft}
              />
            </div>
          )
        })}
      </div>
    </div>
  )
}
