import { useMemo, useState } from 'react'
import { Button, Segmented } from 'antd'
import { useChartPalette } from '../../../hooks/useChartPalette'
import { aggregateProvinceRows, filterCitiesByProvince } from '../regionAggregation'
import type { CockpitInsightsVO, OrganMatrixRowVO } from '../../../types/statistics'
import { EmptyBlock, SkeletonRows } from '../../ui/StateBlocks'
import { usePanelZoom } from '../../ui/usePanelZoom'
import { useEChart } from '../echarts'
import { badgeOf, buildCityOption, type CityRow } from './helpers'

interface Props {
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  insights?: CockpitInsightsVO | null
  rawCities: CityRow[]
  loading: boolean
  selectedProvince?: string | null
  onSelectedProvinceChange?: (province: string | null) => void
  onSelectCity?: (city: string) => void
}

const IGNORED_CITY_LABELS = new Set(['未标注区域', '未标注城市', '未标注地市', '未标注省份'])

export default function CityPulseChart({
  matrix,
  matrixTotal,
  insights,
  rawCities,
  loading,
  selectedProvince: controlledProvince,
  onSelectedProvinceChange,
  onSelectCity,
}: Props) {
  const [regionLevel, setRegionLevel] = useState<'city' | 'province'>('city')
  const [innerProvince, setInnerProvince] = useState<string | null>(null)
  const selectedProvince = controlledProvince !== undefined ? controlledProvince : innerProvince
  const setSelectedProvince = (next: string | null) => {
    setInnerProvince(next)
    onSelectedProvinceChange?.(next)
  }
  const cities = useMemo(
    () =>
      regionLevel === 'province' && !selectedProvince
        ? aggregateProvinceRows(rawCities)
        : regionLevel === 'province' && selectedProvince
          ? filterCitiesByProvince(rawCities, selectedProvince)
          : rawCities,
    [rawCities, regionLevel, selectedProvince],
  )
  const cityZoom = usePanelZoom('区域分布')
  const cityBadge = badgeOf(insights, matrix, matrixTotal, true)
  const { palette, tooltip } = useChartPalette()
  const cityOption = useMemo(() => buildCityOption(cities, { palette, tooltip }), [cities, palette, tooltip])

  const handleChartClick = (params: { name?: unknown }) => {
    const name = typeof params.name === 'string' ? params.name.trim() : ''
    if (!name || IGNORED_CITY_LABELS.has(name)) return
    if (regionLevel === 'province' && !selectedProvince) {
      setSelectedProvince(name)
      return
    }
    onSelectCity?.(name)
  }
  const cityRef = useEChart(cityOption, handleChartClick)
  const cityRefZoom = useEChart(cityZoom.zoomed ? cityOption : null, handleChartClick, {
    disableAnimation: true,
  })

  return cityZoom.wrap((expanded) => (
    <div className="cockpit-panel">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">
            {regionLevel === 'province' && !selectedProvince
              ? `省份区域分布（共 ${cities.length} 省）`
              : selectedProvince
                ? `${selectedProvince} · 城市分布（${cities.length} 城）`
                : cities.length > 0
                  ? `城市区域分布（共 ${cities.length} 城）`
                  : '城市区域分布'}
          </div>
          <div className="cockpit-panel__subtitle">
            {regionLevel === 'province' && !selectedProvince
              ? '点击省份下钻查看该省城市分布'
              : `点击城市柱条联动筛选 · 按园所总数降序${cities.length > 10 ? '（可滚动查看全部）' : ''}`}
          </div>
        </div>
        <div className="cockpit-panel__actions">
          {selectedProvince && (
            <Button size="small" type="link" onClick={() => setSelectedProvince(null)}>
              返回全国
            </Button>
          )}
          <Segmented
            size="small"
            value={regionLevel}
            onChange={(v) => {
              setRegionLevel(v as 'city' | 'province')
              setSelectedProvince(null)
            }}
            options={[
              { label: '城市', value: 'city' },
              { label: '省份', value: 'province' },
            ]}
          />
          <span className="cockpit-chip cockpit-chip--slate">{cityBadge}</span>
          {cityZoom.zoomButton}
        </div>
      </div>
      {loading && !cities.length ? (
        <SkeletonRows rows={4} />
      ) : !cities.length ? (
        <EmptyBlock title="暂无地域标注数据" description="园所尚未维护省市区域信息" compact />
      ) : (
        <div ref={expanded ? cityRefZoom : cityRef} className="cockpit-chart-grow" />
      )}
    </div>
  ))
}
