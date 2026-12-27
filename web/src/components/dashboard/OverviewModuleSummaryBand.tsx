import { useMemo } from 'react'
import { Progress } from 'antd'
import { BookOutlined, CameraOutlined, FolderOpenOutlined, FundOutlined } from '@ant-design/icons'
import type { ViewMode } from '../../constants/nav'
import { CSS_PALETTE } from '../../constants/theme'
import type {
  JncStyleUsageSummaryVO,
  ModuleSemesterCoverageVO,
  OrganModuleTrendVO,
} from '../../types/statistics'
import { asNumber, formatNumber } from '../../utils/format'
import { semesterKeyOf } from '../../utils/semester'

interface OverviewModuleSummaryBandProps {
  trend: OrganModuleTrendVO[]
  tysgCoverage: ModuleSemesterCoverageVO | null
  gcjlCoverage: ModuleSemesterCoverageVO | null
  styleUsage: JncStyleUsageSummaryVO | null
  sampleCount: number
  activeOrgans: number
  onNavigateView?: (mode: Extract<ViewMode, 'content' | 'zhjx' | 'crossModule'>) => void
}

function calcHalfDelta(values: number[]): number | null {
  if (values.length < 2) return null
  const mid = Math.floor(values.length / 2)
  const prev = values.slice(0, mid).reduce((s, n) => s + n, 0)
  const curr = values.slice(mid).reduce((s, n) => s + n, 0)
  if (prev <= 0) return null
  return Number((((curr - prev) / prev) * 100).toFixed(1))
}

/** 运营总览首屏：四大核心业务模块使用概况 4 卡行 */
export default function OverviewModuleSummaryBand({
  trend,
  tysgCoverage,
  gcjlCoverage,
  styleUsage,
  sampleCount,
  activeOrgans,
  onNavigateView,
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

    const zhjxRate =
      sampleCount > 0 ? Math.min(100, Number(((activeOrgans / sampleCount) * 100).toFixed(1))) : null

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
        covLabel: '全盘活跃园参考占比',
        covPct: zhjxRate,
        strokeColor: CSS_PALETTE.info,
        target: 'zhjx' as const,
      },
    ]
  }, [trend, tysgCoverage, gcjlCoverage, styleUsage, sampleCount, activeOrgans])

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
        {cards.map((card) => (
          <button
            key={card.key}
            type="button"
            className="overview-module-card"
            onClick={() => onNavigateView?.(card.target)}
          >
            <div className="overview-module-card__top">
              <span className="overview-module-card__name">
                {card.icon}
                <span>{card.name}</span>
              </span>
              {card.delta !== null && (
                <span
                  className="overview-module-card__delta tabular-nums"
                  style={{ color: card.delta >= 0 ? CSS_PALETTE.success : CSS_PALETTE.danger }}
                >
                  {card.delta >= 0 ? '+' : ''}
                  {card.delta.toFixed(1)}%
                </span>
              )}
            </div>
            <div className="overview-module-card__value tabular-nums">{formatNumber(card.value)}</div>
            <div className="overview-module-card__desc">{card.desc}</div>
            <div className="overview-module-card__cov">
              <span>{card.covLabel}</span>
              <strong className="tabular-nums">
                {card.covPct != null && Number.isFinite(card.covPct) ? `${card.covPct.toFixed(1)}%` : '—'}
              </strong>
            </div>
            <Progress
              aria-label={`${card.name}${card.covLabel}`}
              percent={card.covPct !== null ? Math.min(100, Math.round(card.covPct)) : 0}
              size="small"
              showInfo={false}
              strokeColor={card.strokeColor}
              trailColor={CSS_PALETTE.lineSoft}
            />
          </button>
        ))}
      </div>
    </div>
  )
}
