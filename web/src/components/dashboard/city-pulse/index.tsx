import { useMemo } from 'react'
import type {
  CockpitInsightsVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  ZhjxActivityVO,
  ZhjxCourseVO,
} from '../../../types/statistics'
import { computeCityAggregates } from '../metrics'
import CapabilityRadarCard from './CapabilityRadarCard'
import CityPulseChart from './CityPulseChart'
import ZhjxHotRankCard from './ZhjxHotRankCard'

export interface CapabilityCityPulseRowProps {
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  insights?: CockpitInsightsVO | null
  activities: ZhjxActivityVO[]
  courses: ZhjxCourseVO[]
  loading: boolean
  /** 热门课程单独加载态：课程排行接口比本卡片其它数据慢，不能复用 loading 拖住整卡 */
  coursesLoading?: boolean
  /** 热门活动单独加载态：活动排行同为秒级慢查询，同样不能复用 loading */
  activitiesLoading?: boolean
  selectedProvince?: string | null
  onSelectedProvinceChange?: (province: string | null) => void
  onSelectCity?: (city: string) => void
  queryParams?: OrganModuleStatsQuery
  onSelectOrgan?: (organ: OrganMatrixRowVO) => void
  /** 控制三张子卡的可见性，便于在「模块与内容」「智慧教学」「区域分析」间清晰解耦 */
  showRadar?: boolean
  showRegion?: boolean
  showZhjxHot?: boolean
}

export default function CapabilityCityPulseRow({
  matrix,
  matrixTotal,
  insights,
  activities,
  courses,
  loading,
  coursesLoading = false,
  activitiesLoading = false,
  selectedProvince,
  onSelectedProvinceChange,
  onSelectCity,
  queryParams,
  onSelectOrgan,
  showRadar = true,
  showRegion = true,
  showZhjxHot = true,
}: CapabilityCityPulseRowProps) {
  const rawCities = useMemo(
    () => (insights?.cities?.length ? insights.cities : computeCityAggregates(matrix)),
    [insights, matrix],
  )
  const visibleCount = Number(showRadar) + Number(showRegion) + Number(showZhjxHot)
  const gridClass =
    visibleCount === 1
      ? 'capability-pulse-grid capability-pulse-grid--single'
      : visibleCount === 2
        ? 'capability-pulse-grid capability-pulse-grid--double'
        : 'capability-pulse-grid'

  return (
    <div className={gridClass}>
      {showRadar && (
        <CapabilityRadarCard
          matrix={matrix}
          matrixTotal={matrixTotal}
          insights={insights}
          rawCities={rawCities}
          loading={loading}
        />
      )}
      {showRegion && (
        <CityPulseChart
          matrix={matrix}
          matrixTotal={matrixTotal}
          insights={insights}
          rawCities={rawCities}
          loading={loading}
          selectedProvince={selectedProvince}
          onSelectedProvinceChange={onSelectedProvinceChange}
          onSelectCity={onSelectCity}
        />
      )}
      {showZhjxHot && (
        <ZhjxHotRankCard
          activities={activities}
          courses={courses}
          loading={loading}
          coursesLoading={coursesLoading}
          activitiesLoading={activitiesLoading}
          queryParams={queryParams}
          onSelectOrgan={onSelectOrgan}
        />
      )}
    </div>
  )
}
