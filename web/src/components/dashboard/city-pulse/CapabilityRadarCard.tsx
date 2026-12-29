import { useMemo, useState } from 'react'
import { Segmented, Select } from 'antd'
import { CSS_PALETTE } from '../../../constants/theme'
import { useChartPalette } from '../../../hooks/useChartPalette'
import type { CockpitInsightsVO, OrganMatrixRowVO } from '../../../types/statistics'
import { EmptyBlock, SkeletonRows } from '../../ui/StateBlocks'
import { usePanelZoom } from '../../ui/usePanelZoom'
import { buildRadarFromInsights, computeRadarComparison } from '../metrics'
import { useEChart } from '../echarts'
import { badgeOf, buildRadarOption, type CityRow } from './helpers'

interface Props {
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  insights?: CockpitInsightsVO | null
  rawCities: CityRow[]
  loading: boolean
}

export default function CapabilityRadarCard({ matrix, matrixTotal, insights, rawCities, loading }: Props) {
  const [radarMode, setRadarMode] = useState<'tier' | 'city'>('tier')
  const [compareCityA, setCompareCityA] = useState<string | undefined>(undefined)
  const [compareCityB, setCompareCityB] = useState<string | undefined>(undefined)
  const radar = useMemo(
    () => (insights ? buildRadarFromInsights(insights) : computeRadarComparison(matrix)),
    [insights, matrix],
  )
  const radarZoom = usePanelZoom(radarMode === 'city' ? '双城横向对标' : '六维能力均衡对比')
  const radarBadge = badgeOf(insights, matrix, matrixTotal)
  const activeCityA = useMemo(
    () => rawCities.find((c) => c.city === compareCityA) ?? rawCities[0],
    [rawCities, compareCityA],
  )
  const activeCityB = useMemo(
    () => rawCities.find((c) => c.city === compareCityB) ?? rawCities[1] ?? rawCities[0],
    [rawCities, compareCityB],
  )
  const { palette, tooltip } = useChartPalette()
  const radarOption = useMemo(
    () => buildRadarOption(radar, matrix.length, radarMode, activeCityA, activeCityB, { palette, tooltip }),
    [radar, matrix.length, radarMode, activeCityA, activeCityB, palette, tooltip],
  )
  const radarRef = useEChart(radarOption)
  // 弹窗里是第二份实例：独立 echarts 容器
  const radarRefZoom = useEChart(radarZoom.zoomed ? radarOption : null, undefined, {
    disableAnimation: true,
  })

  return radarZoom.wrap((expanded) => (
    <div className="cockpit-panel">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">
            {radarMode === 'city' ? '双城横向对标' : '六维能力均衡对比'}
          </div>
          <div className="cockpit-panel__subtitle">
            {radarMode === 'city'
              ? '对比任意两座城市的活跃率、健康结构与产出表现'
              : 'A/B 健康标杆 vs C/D 待跟进园所（0–100 行业基准归一化指数）'}
          </div>
        </div>
        <div className="cockpit-panel__actions">
          <Segmented
            size="small"
            value={radarMode}
            onChange={(v) => setRadarMode(v as 'tier' | 'city')}
            options={[
              { label: '分层对比', value: 'tier' },
              { label: '双城对比', value: 'city', disabled: rawCities.length <= 1 },
            ]}
          />
          <span className="cockpit-chip cockpit-chip--slate">{radarBadge}</span>
          {radarZoom.zoomButton}
        </div>
      </div>
      {radarMode === 'city' && rawCities.length > 1 && (
        <div className="cockpit-radar-picker" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Select
            size="small"
            value={activeCityA?.city}
            onChange={setCompareCityA}
            style={{ minWidth: 110, flex: 1 }}
            options={rawCities.map((c) => ({ label: c.city, value: c.city }))}
          />
          <span style={{ fontSize: 12, color: CSS_PALETTE.muted, alignSelf: 'center' }}>vs</span>
          <Select
            size="small"
            value={activeCityB?.city}
            onChange={setCompareCityB}
            style={{ minWidth: 110, flex: 1 }}
            options={rawCities.map((c) => ({ label: c.city, value: c.city }))}
          />
        </div>
      )}
      {loading && !radarOption ? (
        <SkeletonRows rows={4} />
      ) : !radarOption ? (
        <EmptyBlock title="暂无样本数据" description="当前条件下没有可分析的园所样本" compact />
      ) : (
        <div ref={expanded ? radarRefZoom : radarRef} className="cockpit-chart-grow" />
      )}
    </div>
  ))
}
