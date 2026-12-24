import type { CockpitCityItemVO } from '../../types/statistics'
import { asNumber } from '../../utils/format'

const PROVINCE_ALIASES: Record<string, string> = {
  北京: '北京市',
  天津: '天津市',
  上海: '上海市',
  重庆: '重庆市',
  河北: '河北省',
  山西: '山西省',
  辽宁: '辽宁省',
  吉林: '吉林省',
  黑龙江: '黑龙江省',
  江苏: '江苏省',
  浙江: '浙江省',
  安徽: '安徽省',
  福建: '福建省',
  江西: '江西省',
  山东: '山东省',
  河南: '河南省',
  湖北: '湖北省',
  湖南: '湖南省',
  广东: '广东省',
  海南: '海南省',
  四川: '四川省',
  贵州: '贵州省',
  云南: '云南省',
  陕西: '陕西省',
  甘肃: '甘肃省',
  青海: '青海省',
  台湾: '台湾省',
  内蒙古: '内蒙古自治区',
  广西: '广西壮族自治区',
  西藏: '西藏自治区',
  宁夏: '宁夏回族自治区',
  新疆: '新疆维吾尔自治区',
  香港: '香港特别行政区',
  澳门: '澳门特别行政区',
}

export function normalizeProvinceName(raw?: string): string {
  const s = (raw || '').trim()
  if (!s) return '未标注省份'
  return PROVINCE_ALIASES[s] ?? s
}

export interface ProvinceAgg {
  name: string
  rawName: string
  total: number
  activeCount: number
  riskCount: number
  totalDeliverables: number
  avgHealth: number
  cityCount: number
}

/** 城市维度按省份聚合（健康分按园所数加权，不放大城市数） */
export function aggregateProvinces(cities: CockpitCityItemVO[]): ProvinceAgg[] {
  const map = new Map<
    string,
    {
      name: string
      rawName: string
      total: number
      activeCount: number
      riskCount: number
      totalDeliverables: number
      healthWeightedSum: number
      citySet: Set<string>
    }
  >()
  for (const c of cities) {
    const name = normalizeProvinceName(c.province)
    const prev = map.get(name) ?? {
      name,
      rawName: (c.province || '').trim() || '未标注省份',
      total: 0,
      activeCount: 0,
      riskCount: 0,
      totalDeliverables: 0,
      healthWeightedSum: 0,
      citySet: new Set<string>(),
    }
    prev.total += asNumber(c.total)
    prev.activeCount += asNumber(c.activeCount)
    prev.riskCount += asNumber(c.riskCount)
    prev.totalDeliverables += asNumber(c.totalDeliverables)
    prev.healthWeightedSum += asNumber(c.avgHealth) * asNumber(c.total)
    if (c.city) prev.citySet.add(c.city)
    map.set(name, prev)
  }
  return Array.from(map.values()).map((p) => ({
    name: p.name,
    rawName: p.rawName,
    total: p.total,
    activeCount: p.activeCount,
    riskCount: p.riskCount,
    totalDeliverables: p.totalDeliverables,
    avgHealth: p.total > 0 ? Number((p.healthWeightedSum / p.total).toFixed(1)) : 0,
    cityCount: p.citySet.size,
  }))
}

export interface ProvinceCityRow {
  city: string
  province: string
  total: number
  activeCount: number
  healthyCount: number
  riskCount: number
  totalDeliverables: number
  avgHealth: number
}

/** 将城市行按省份折叠为省份行（供区域脉冲条省级视图使用） */
export function aggregateProvinceRows<T extends CockpitCityItemVO>(rawCities: T[]): ProvinceCityRow[] {
  const pMap = new Map<string, Omit<ProvinceCityRow, 'avgHealth'> & { healthSum: number }>()
  for (const c of rawCities) {
    const prov = normalizeProvinceName(c.province)
    const cur = pMap.get(prov) ?? {
      city: prov,
      province: prov,
      total: 0,
      activeCount: 0,
      healthyCount: 0,
      riskCount: 0,
      totalDeliverables: 0,
      healthSum: 0,
    }
    cur.total += asNumber(c.total)
    cur.activeCount += asNumber(c.activeCount)
    cur.healthyCount += asNumber(c.healthyCount)
    cur.riskCount += asNumber(c.riskCount)
    cur.totalDeliverables += asNumber(c.totalDeliverables)
    cur.healthSum += asNumber(c.avgHealth) * Math.max(1, asNumber(c.total))
    pMap.set(prov, cur)
  }
  return Array.from(pMap.values())
    .map((p) => ({ ...p, avgHealth: p.total > 0 ? p.healthSum / p.total : 0 }))
    .sort((a, b) => b.total - a.total)
}

export function filterCitiesByProvince<T extends CockpitCityItemVO>(
  cities: T[],
  selectedProvince?: string | null,
): T[] {
  if (!selectedProvince) return cities
  return cities.filter((c) => normalizeProvinceName(c.province) === selectedProvince)
}
