import { useCallback, useMemo, useState } from 'react'
import { message } from 'antd'
import { exportOrganMatrix, exportSalespersonSummary } from '../../api/statistics'
import type {
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
} from '../../types/statistics'
import { downloadBlob, downloadCsv, exportFilename } from '../../utils/download'
import { asNumber, messageOf } from '../../utils/format'

/** 聚合明细矩阵页核心 KPI、半周期环比与导出逻辑 */
export function useMatrixData(params: {
  spList: SalespersonSummaryVO[]
  trend: OrganModuleTrendVO[]
  matrix: OrganMatrixRowVO[]
  queryParams: OrganModuleStatsQuery
  isLoggedIn: boolean
}) {
  const { spList, trend, matrix, queryParams, isLoggedIn } = params
  const [exporting, setExporting] = useState<string | null>(null)

  const kpi = useMemo(() => {
    const total = spList.reduce((sum, row) => sum + asNumber(row.totalOrgans), 0)
    const active = spList.reduce((sum, row) => sum + asNumber(row.activeOrgans), 0)
    const logins = spList.reduce((sum, row) => sum + asNumber(row.loginCount), 0)
    const tiers = {
      A: spList.reduce((sum, row) => sum + asNumber(row.tierA), 0),
      B: spList.reduce((sum, row) => sum + asNumber(row.tierB), 0),
      C: spList.reduce((sum, row) => sum + asNumber(row.tierC), 0),
      D: spList.reduce((sum, row) => sum + asNumber(row.tierD), 0),
    }
    return {
      total,
      active,
      logins,
      riskD: tiers.D,
      tiers,
      activeRate: total > 0 ? (active / total) * 100 : 0,
      riskRate: total > 0 ? (tiers.D / total) * 100 : 0,
    }
  }, [spList])

  const trendSeries = useMemo(() => {
    const sorted = [...trend].sort((a, b) => (a.statPeriod ?? '').localeCompare(b.statPeriod ?? ''))
    return { logins: sorted.map((row) => asNumber(row.loginCount)) }
  }, [trend])

  const halfPeriodDelta = useCallback(
    (values: number[]): { text: string; dir: 'up' | 'down' | 'flat'; pct: number | null } => {
      if (values.length < 2) return { text: '单期暂无环比', dir: 'flat', pct: null }
      const mid = Math.floor(values.length / 2)
      const prev = values.slice(0, mid)
      const curr = values.slice(mid)
      const avgPrev = prev.reduce((sum, value) => sum + value, 0) / Math.max(prev.length, 1)
      const avgCurr = curr.reduce((sum, value) => sum + value, 0) / Math.max(curr.length, 1)
      if (avgPrev === 0 && avgCurr === 0) return { text: '持平（0.0%）', dir: 'flat', pct: 0 }
      if (avgPrev === 0) return { text: '上期为0 · 新增', dir: 'up', pct: null }
      const pct = ((avgCurr - avgPrev) / avgPrev) * 100
      if (Math.abs(pct) < 0.05) return { text: '持平（0.0%）', dir: 'flat', pct: 0 }
      return { text: `较上期 ${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`, dir: pct > 0 ? 'up' : 'down', pct }
    },
    [],
  )

  const handleExport = useCallback(
    (kind: 'summary' | 'matrix' | 'csv') => {
      if (!isLoggedIn) {
        message.warning('游客体验模式暂不支持导出，请登录正式账号')
        return
      }
      setExporting(kind)
      const task =
        kind === 'summary'
          ? exportSalespersonSummary(queryParams).then((blob) =>
              downloadBlob(blob, exportFilename('负责人管辖汇总', 'xlsx')),
            )
          : kind === 'matrix'
            ? exportOrganMatrix(queryParams).then((blob) =>
                downloadBlob(blob, exportFilename('园所全模块使用矩阵', 'xlsx')),
              )
            : Promise.resolve().then(() =>
                downloadCsv(
                  matrix,
                  [
                    {
                      title: '所属机构',
                      render: (r: OrganMatrixRowVO) => r.organName || `园所#${r.organId}`,
                    },
                    { title: '园所', render: (r: OrganMatrixRowVO) => r.gardenName || '' },
                    { title: '负责人', render: (r: OrganMatrixRowVO) => r.salesperson || '未分配' },
                    { title: '城市', render: (r: OrganMatrixRowVO) => r.cityName || '' },
                    { title: '健康分', render: (r: OrganMatrixRowVO) => r.healthScore },
                    { title: '健康等级', render: (r: OrganMatrixRowVO) => r.healthTier },
                    { title: '登录次数', render: (r: OrganMatrixRowVO) => r.loginCount },
                    { title: '在职教师', render: (r: OrganMatrixRowVO) => r.teacherCount },
                    { title: '童影拾光动态', render: (r: OrganMatrixRowVO) => r.tysgRecordCount },
                    { title: '童影拾光照片', render: (r: OrganMatrixRowVO) => r.tysgPhotoCount },
                    { title: '童影拾光视频', render: (r: OrganMatrixRowVO) => r.tysgVideoCount },
                    { title: '观察记录', render: (r: OrganMatrixRowVO) => r.gcjlCount },
                    { title: '成长档案页数', render: (r: OrganMatrixRowVO) => r.jncPageCount },
                    { title: '智慧教学互动', render: (r: OrganMatrixRowVO) => r.zhjxCount },
                    { title: '智能辅教 AI', render: (r: OrganMatrixRowVO) => r.jncAiCount },
                  ],
                  exportFilename('园所模块使用明细当前页', 'csv'),
                ),
              )
      void task
        .then(() => message.success('导出已开始下载'))
        .catch((err: unknown) => message.error(messageOf(err) || '导出失败'))
        .finally(() => setExporting(null))
    },
    [isLoggedIn, matrix, queryParams],
  )

  return { kpi, trendSeries, halfPeriodDelta, exporting, handleExport }
}
