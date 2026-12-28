import { Button, Select, Tag } from 'antd'
import { FileTextOutlined } from '@ant-design/icons'
import { TIER_LABELS } from '../../../constants/copy'
import { TIER_HEX, hexToRgba, CSS_PALETTE, CSS_TIER_TEXT } from '../../../constants/theme'
import type { OrganBenchmarkVO, OrganMatrixRowVO } from '../../../types/statistics'
import { asNumber, displayText, formatNumber } from '../../../utils/format'

interface OrganHeroHeaderProps {
  organ: OrganMatrixRowVO
  benchmark: OrganBenchmarkVO | null
  siblingGardens: OrganMatrixRowVO[]
  organOnlineCount: number | null
  onOpenBrief: () => void
  onSwitchGarden?: (row: OrganMatrixRowVO) => void
}

/** 园所详情抽屉顶部档案摘要与对标卡片 */
export default function OrganHeroHeader({
  organ,
  benchmark,
  siblingGardens,
  organOnlineCount,
  onOpenBrief,
  onSwitchGarden,
}: OrganHeroHeaderProps) {
  const unaggregated = Boolean(organ._unaggregated)
  const drawerStats = [
    {
      label: '健康评分',
      value: unaggregated ? '—' : `${formatNumber(organ.healthScore)} 分`,
      color: unaggregated ? CSS_PALETTE.muted : CSS_TIER_TEXT[organ.healthTier ?? 'D'],
    },
    {
      label: '在职教师',
      value: unaggregated ? '—' : `${formatNumber(organ.teacherCount)} 人`,
      color: unaggregated ? CSS_PALETTE.muted : CSS_PALETTE.info,
    },
    {
      label: '教师登录',
      value: unaggregated ? '—' : `${formatNumber(organ.loginCount)} 次`,
      color: unaggregated ? CSS_PALETTE.muted : CSS_PALETTE.brand,
    },
    {
      label: '智能辅教',
      value: unaggregated ? '—' : `${formatNumber(asNumber(organ.aiUseCount ?? organ.jncAiCount))} 次`,
      color: unaggregated ? CSS_PALETTE.muted : CSS_PALETTE.teal,
    },
  ]

  return (
    <div className="drawer-hero">
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: 12,
        }}
      >
        <div style={{ minWidth: 0, flex: '1 1 200px' }}>
          <div className="drawer-hero__eyebrow">
            园所档案 · 编号 {organ.organId}
            {organ.gardenId ? ` / 园所 ${organ.gardenId}` : ''}
          </div>
          <div className="drawer-hero__title">
            {displayText(organ.organName)}
            {organ.gardenName && organ.gardenName !== organ.organName ? ` · ${organ.gardenName}` : ''}
          </div>
        </div>
        <Button size="small" icon={<FileTextOutlined />} onClick={onOpenBrief}>
          运营简报
        </Button>
      </div>
      <div className="drawer-hero__meta">
        <Tag
          bordered={false}
          className="drawer-hero__tag"
          style={{
            color: CSS_TIER_TEXT[organ.healthTier ?? 'D'],
            background: hexToRgba(TIER_HEX[organ.healthTier ?? 'D'], 0.1),
          }}
        >
          {TIER_LABELS[organ.healthTier ?? 'D']}
        </Tag>
        {unaggregated && (
          <Tag color="processing" bordered={false} className="drawer-hero__tag">
            新开园所 · T-1 汇总尚未产出
          </Tag>
        )}
        <span className="drawer-hero__meta-text">
          {[organ.provinceName, organ.cityName, organ.areaName].filter(Boolean).join(' / ') || '—'} · 负责人{' '}
          {displayText(organ.salesperson)}
        </span>
        {onSwitchGarden && siblingGardens.length > 1 && (
          <Select
            size="small"
            aria-label="切换分园"
            value={organ.gardenId ?? 0}
            className="drawer-hero__garden-select"
            onChange={(gid) => {
              const target = siblingGardens.find((g) => (g.gardenId ?? 0) === gid)
              if (target) onSwitchGarden(target)
            }}
            options={siblingGardens.map((g) => ({
              label: g.gardenName || `分园#${g.gardenId ?? 0}`,
              value: g.gardenId ?? 0,
            }))}
          />
        )}
      </div>
      <div className="drawer-hero__benchmarks">
        {unaggregated ? (
          <span className="drawer-hero__bench-item">新开园所尚未纳入 T-1 汇总，暂无可比基线</span>
        ) : (
          <>
            <span className="drawer-hero__bench-item tabular-nums">
              健康对标 {organ.healthScore} / 60 分标杆线（
              {organ.healthScore >= 60 ? `+${organ.healthScore - 60}` : `${organ.healthScore - 60}`}）
            </span>
            {typeof benchmark?.cityAvgHealth === 'number' && Number.isFinite(benchmark.cityAvgHealth) && (
              <span className="drawer-hero__bench-item tabular-nums">
                同城均分 {benchmark.cityAvgHealth.toFixed(1)}（同城 {benchmark.citySampleSize ?? 0} 所）
              </span>
            )}
            {typeof benchmark?.scaleAvgHealth === 'number' && Number.isFinite(benchmark.scaleAvgHealth) && (
              <span className="drawer-hero__bench-item tabular-nums">
                {benchmark.scaleLabel || '同规模'}均分 {benchmark.scaleAvgHealth.toFixed(1)}（同规模{' '}
                {benchmark.scaleSampleSize ?? 0} 所）
              </span>
            )}
          </>
        )}
        {organOnlineCount !== null && (
          <Tag
            color={organOnlineCount > 0 ? 'processing' : 'default'}
            className="drawer-hero__tag drawer-hero__online"
          >
            实时在线 {formatNumber(organOnlineCount)} 人
          </Tag>
        )}
      </div>
      <div className="drawer-stat-grid">
        {drawerStats.map((stat) => (
          <div className="drawer-stat" key={stat.label}>
            <div className="drawer-stat__label">{stat.label}</div>
            <div className="drawer-stat__value tabular-nums" style={{ color: stat.color }}>
              {stat.value}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
