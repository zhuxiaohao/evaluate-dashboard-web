import dayjs from 'dayjs'
import { CSS_PALETTE } from '../../../constants/theme'
import type { HourlyActivityVO, OrganMatrixRowVO, PrincipalGardenCompareVO } from '../../../types/statistics'
import { formatNumber } from '../../../utils/format'

export type PrincipalPreset = 'today' | '7d' | '30d' | 'month' | 'custom'

/** 返回园长端快捷周期日期区间 */
export function getPresetRange(preset: Exclude<PrincipalPreset, 'custom'>): [string, string] {
  const today = dayjs()
  if (preset === 'today') {
    const d = today.format('YYYY-MM-DD')
    return [d, d]
  }
  if (preset === '7d') {
    return [today.subtract(6, 'day').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')]
  }
  if (preset === 'month') {
    return [today.startOf('month').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')]
  }
  return [today.subtract(29, 'day').format('YYYY-MM-DD'), today.format('YYYY-MM-DD')]
}

/** 计算园所健康分等级徽章与提示语 */
export function computeHealthMeta(healthScore: number) {
  const level =
    healthScore >= 80
      ? { label: '示范标杆', color: 'success' as const, stroke: CSS_PALETTE.success }
      : healthScore >= 60
        ? { label: '运营良好', color: 'processing' as const, stroke: CSS_PALETTE.info }
        : { label: '待提升', color: 'warning' as const, stroke: CSS_PALETTE.warning }
  const hint =
    healthScore >= 80
      ? '常态化教研应用优秀，可树为示范标杆'
      : healthScore >= 60
        ? `距示范线(80分)差 ${80 - healthScore} 分，可鼓励教师丰富图文观察与家校互动`
        : `距良好线(60分)差 ${60 - healthScore} 分，建议抓教师备课、发动态与家长绑定`
  return { level, hint }
}

/** 计算旗下分园平均健康分与绑定率 */
export function computeGardenCompareAvg(rows: PrincipalGardenCompareVO[]) {
  const count = Math.max(rows.length, 1)
  return {
    health: rows.reduce((s, g) => s + Number(g.healthScore || 0), 0) / count,
    bind: rows.reduce((s, g) => s + Number(g.bindRate || 0), 0) / count,
  }
}

/** 汇总园长端头部核心衍生指标 */
export function computePrincipalSummaryMetrics(
  organRow: OrganMatrixRowVO | null,
  hourly: HourlyActivityVO[],
) {
  const totalOutput = organRow
    ? (organRow.zhjxCount || 0) +
      (organRow.tysgRecordCount || 0) +
      (organRow.jncPageCount || 0) +
      (organRow.gcjlCount || 0)
    : 0
  const teacherActiveRate =
    organRow && organRow.teacherCount
      ? Math.min(100, Math.round(((organRow.activeTeachers || 0) / organRow.teacherCount) * 100))
      : 0
  const parentBindRate =
    organRow && organRow.studentCount
      ? Math.min(100, Math.round(((organRow.boundStudentCount || 0) / organRow.studentCount) * 100))
      : 0
  const topHour = hourly.length
    ? [...hourly].sort((a, b) => (b.activeUsers || 0) - (a.activeUsers || 0))[0]
    : null
  const peakHourLabel = topHour
    ? `${topHour.hour}（${formatNumber(topHour.activeUsers)} 人活跃）`
    : '暂无分时高峰'
  return { totalOutput, teacherActiveRate, parentBindRate, peakHourLabel }
}
