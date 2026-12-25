import { useMemo } from 'react'
import { Button, Card, Pagination, Space, Table } from 'antd'
import {
  AlertOutlined,
  DatabaseOutlined,
  DownloadOutlined,
  RiseOutlined,
  SafetyCertificateOutlined,
} from '@ant-design/icons'
import { PALETTE, TIER_HEX, TIER_TEXT_HEX } from '../../constants/theme'
import type {
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
} from '../../types/statistics'
import { formatNumber } from '../../utils/format'
import MatrixCardList from '../MatrixCardList'
import SalespersonCardList from '../SalespersonCardList'
import KpiCard from '../ui/KpiCard'
import SectionHeading from '../ui/SectionHeading'
import { SkeletonRows } from '../ui/StateBlocks'
import MatrixToolbar from './MatrixToolbar'
import { SUMMARY_COLUMNS, buildMatrixColumns } from './matrixColumns'
import { useMatrixData } from './useMatrixData'

export interface DetailMatrixViewProps {
  spList: SalespersonSummaryVO[]
  trend: OrganModuleTrendVO[]
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  summaryLoading: boolean
  matrixLoading: boolean
  isSmallScreen: boolean
  salesperson?: string
  cityName: string
  gardenName: string
  onlyUnfollowed: boolean
  onlyMultiGarden: boolean
  onlyStarred: boolean
  starredOrgans: string[]
  healthTier?: 'A' | 'B' | 'C' | 'D'
  sortBy: NonNullable<OrganModuleStatsQuery['sortBy']>
  pageNum: number
  pageSize: number
  queryParams: OrganModuleStatsQuery
  isLoggedIn?: boolean
  onToggleStar: (organKey: string) => void
  onSelectOrgan: (row: OrganMatrixRowVO) => void
  onToggleSalesperson: (sp: string) => void
  onOnlyUnfollowedChange: (checked: boolean) => void
  onOnlyMultiGardenChange: (checked: boolean) => void
  onOnlyStarredChange: (checked: boolean) => void
  onHealthTierChange: (tier: 'A' | 'B' | 'C' | 'D' | undefined) => void
  onSortByChange: (sortBy: NonNullable<OrganModuleStatsQuery['sortBy']>) => void
  onPageChange: (page: number, size: number) => void
}

/** 园所明细矩阵与负责人汇总主视图 */
export default function DetailMatrixView(props: DetailMatrixViewProps) {
  const {
    spList,
    trend,
    matrix,
    matrixTotal,
    summaryLoading,
    matrixLoading,
    isSmallScreen,
    salesperson,
    cityName,
    gardenName,
    onlyUnfollowed,
    onlyMultiGarden,
    onlyStarred,
    starredOrgans,
    healthTier,
    sortBy,
    pageNum,
    pageSize,
    queryParams,
    isLoggedIn = false,
    onToggleStar,
    onSelectOrgan,
    onToggleSalesperson,
    onOnlyUnfollowedChange,
    onOnlyMultiGardenChange,
    onOnlyStarredChange,
    onHealthTierChange,
    onSortByChange,
    onPageChange,
  } = props

  const { kpi, trendSeries, halfPeriodDelta, exporting, handleExport } = useMatrixData({
    spList,
    trend,
    matrix,
    queryParams,
    isLoggedIn,
  })
  const matrixColumns = useMemo(
    () => buildMatrixColumns({ starredOrgans, onToggleStar, onSelectOrgan }),
    [onSelectOrgan, onToggleStar, starredOrgans],
  )
  const tierTotal = Math.max(1, kpi.tiers.A + kpi.tiers.B + kpi.tiers.C + kpi.tiers.D)

  const kpiCards = [
    {
      label: '管辖机构总数',
      value: formatNumber(kpi.total),
      unit: '家',
      caption: salesperson ? `当前负责人：${salesperson}` : '全平台机构总数（已去重）',
      icon: <DatabaseOutlined />,
      accent: PALETTE.brand,
      footer: (
        <div style={{ marginTop: 10 }}>
          <div className="mini-stack">
            {(['A', 'B', 'C', 'D'] as const).map((tier) => (
              <span
                key={tier}
                className="mini-stack__seg"
                style={{ width: `${(kpi.tiers[tier] / tierTotal) * 100}%`, background: TIER_HEX[tier] }}
              />
            ))}
          </div>
          <div className="mini-stack-legend" style={{ marginTop: 5 }}>
            {(['A', 'B', 'C', 'D'] as const).map((tier) => (
              <span key={tier} style={{ color: TIER_TEXT_HEX[tier] }}>
                {tier} <b>{formatNumber(kpi.tiers[tier])}</b>
              </span>
            ))}
          </div>
        </div>
      ),
    },
    {
      label: '有核心产出机构',
      value: formatNumber(kpi.active),
      unit: '家',
      caption: '与漏斗中「核心业务活跃产出」口径一致',
      icon: <RiseOutlined />,
      accent: PALETTE.brand,
      footer: (
        <div style={{ marginTop: 12 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12.5,
              color: PALETTE.muted,
              marginBottom: 4,
            }}
          >
            <span>产出覆盖率</span>
            <span className="tabular-nums" style={{ fontWeight: 700, color: PALETTE.ink }}>
              {kpi.activeRate.toFixed(1)}%
            </span>
          </div>
          <div className="health-score__track" style={{ width: '100%', height: 4 }}>
            <span
              className="health-score__fill"
              style={{ width: `${Math.min(100, kpi.activeRate)}%`, background: PALETTE.brand }}
            />
          </div>
        </div>
      ),
    },
    {
      label: '教师累计登录',
      value: formatNumber(kpi.logins),
      unit: '次',
      caption: '统计周期内在职教师的登录次数',
      icon: <SafetyCertificateOutlined />,
      accent: PALETTE.brand,
      series: trendSeries.logins,
      delta: halfPeriodDelta(trendSeries.logins),
    },
    {
      label: 'D 级重点回访',
      value: formatNumber(kpi.riskD),
      unit: '所',
      caption: '当前管辖机构中的 D 级待跟进园所，需重点回访',
      icon: <AlertOutlined />,
      accent: PALETTE.dangerStrong,
      footer: (
        <div style={{ marginTop: 12 }}>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 12,
              color: PALETTE.muted,
              marginBottom: 4,
            }}
          >
            <span>D 级占比</span>
            <span className="tabular-nums" style={{ fontWeight: 700, color: PALETTE.dangerStrong }}>
              {kpi.riskRate.toFixed(1)}%
            </span>
          </div>
          <div className="health-score__track" style={{ width: '100%', height: 4 }}>
            <span
              className="health-score__fill"
              style={{ width: `${Math.min(100, kpi.riskRate)}%`, background: PALETTE.danger }}
            />
          </div>
        </div>
      ),
    },
  ]

  return (
    <>
      <section className="detail-section">
        <SectionHeading
          title="核心运营指标"
          description="整体规模、活跃与待跟进情况总览，迷你趋势线反映统计周期内变化"
        />
        {summaryLoading && spList.length === 0 ? (
          <SkeletonRows rows={2} />
        ) : (
          <div className={`kpi-grid${summaryLoading ? ' ui-refetching' : ''}`} aria-busy={summaryLoading}>
            {kpiCards.map((card) => (
              <KpiCard key={card.label} {...card} />
            ))}
          </div>
        )}
      </section>

      <section className="detail-section">
        <SectionHeading
          title="负责人管辖与四大模块汇总"
          description={
            cityName || gardenName
              ? '按机构口径聚合；城市/园所筛选仅过滤命中的机构范围'
              : '按负责人聚合机构覆盖、活跃结构及各模块操作'
          }
          extra={
            <Button
              size="small"
              icon={<DownloadOutlined />}
              loading={exporting === 'summary'}
              onClick={() => handleExport('summary')}
            >
              导出汇总 Excel
            </Button>
          }
        />
        <Card className="panel-card" styles={{ body: { padding: '6px 10px 8px' } }}>
          {summaryLoading && spList.length === 0 ? (
            <SkeletonRows rows={3} />
          ) : isSmallScreen ? (
            <SalespersonCardList
              rows={spList}
              loading={summaryLoading}
              onSelectSalesperson={onToggleSalesperson}
            />
          ) : (
            <Table<SalespersonSummaryVO>
              rowKey={(row) => row.salesperson || '未分配'}
              size="small"
              loading={summaryLoading}
              pagination={false}
              scroll={{ x: 1020 }}
              dataSource={spList}
              columns={[
                ...SUMMARY_COLUMNS,
                {
                  title: '筛选',
                  key: 'filterAction',
                  width: 84,
                  align: 'center' as const,
                  render: (_: unknown, row: SalespersonSummaryVO) => (
                    <Button
                      size="small"
                      type="link"
                      onClick={(e) => {
                        e.stopPropagation()
                        onToggleSalesperson(row.salesperson || '未分配')
                      }}
                    >
                      筛选 ›
                    </Button>
                  ),
                },
              ]}
              onRow={(row) => ({
                style: { cursor: 'pointer' },
                title: `点击筛选负责人：${row.salesperson || '未分配'}`,
                onClick: () => onToggleSalesperson(row.salesperson || '未分配'),
              })}
              locale={{ emptyText: '当前筛选条件下没有负责人汇总数据' }}
            />
          )}
        </Card>
      </section>

      <section className="detail-section">
        <SectionHeading
          title="园所模块使用明细"
          description="机构与园所粒度的健康度、登录与四模块使用明细，按全部筛选结果排序分页"
          extra={
            <MatrixToolbar
              onlyUnfollowed={onlyUnfollowed}
              onlyMultiGarden={onlyMultiGarden}
              onlyStarred={onlyStarred}
              starredCount={starredOrgans.length}
              healthTier={healthTier}
              sortBy={sortBy}
              exporting={exporting}
              disableCsv={matrix.length === 0}
              onOnlyUnfollowedChange={onOnlyUnfollowedChange}
              onOnlyMultiGardenChange={onOnlyMultiGardenChange}
              onOnlyStarredChange={onOnlyStarredChange}
              onHealthTierChange={onHealthTierChange}
              onSortByChange={onSortByChange}
              onExportMatrix={() => handleExport('matrix')}
              onExportCsv={() => handleExport('csv')}
            />
          }
        />
        <Card
          className="panel-card"
          styles={{ body: { padding: '6px 10px 8px' } }}
          title={
            <span style={{ fontSize: 12, color: PALETTE.muted }}>
              {onlyUnfollowed
                ? `当前未跟进筛选共 ${formatNumber(matrixTotal)} 条（本页展示 ${formatNumber(matrix.length)} 条）`
                : `按条件筛选后共 ${formatNumber(matrixTotal)} 条园所记录`}
            </span>
          }
        >
          {isSmallScreen ? (
            <>
              <MatrixCardList
                rows={matrix}
                loading={matrixLoading}
                starredOrgans={starredOrgans}
                onToggleStar={onToggleStar}
                onSelectOrgan={onSelectOrgan}
              />
              <div className="card-list__pagination">
                <Pagination
                  size="small"
                  current={pageNum}
                  pageSize={pageSize}
                  total={matrixTotal}
                  showSizeChanger
                  pageSizeOptions={['10', '20', '50', '100']}
                  showTotal={(total) => `共 ${formatNumber(total)} 条`}
                  onChange={onPageChange}
                />
              </div>
            </>
          ) : (
            <Table<OrganMatrixRowVO>
              rowKey={(row) => `${row.organId}-${row.gardenId ?? 0}`}
              size="small"
              loading={matrixLoading}
              scroll={{ x: 1080 }}
              dataSource={matrix}
              columns={matrixColumns}
              pagination={{
                current: pageNum,
                pageSize,
                total: matrixTotal,
                showSizeChanger: true,
                pageSizeOptions: ['10', '20', '50', '100'],
                showTotal: (total) => `共 ${formatNumber(total)} 条`,
                onChange: onPageChange,
              }}
              locale={{
                emptyText: (
                  <div style={{ padding: '12px 0' }}>
                    <div style={{ marginBottom: 8 }}>
                      {onlyUnfollowed ? '当前筛选条件下没有未跟进园所' : '当前筛选条件下没有匹配的园所记录'}
                    </div>
                    {(onlyUnfollowed || onlyMultiGarden || onlyStarred || healthTier) && (
                      <Space size={8} wrap>
                        {onlyUnfollowed && (
                          <Button size="small" onClick={() => onOnlyUnfollowedChange(false)}>
                            取消「仅看未跟进」
                          </Button>
                        )}
                        {onlyMultiGarden && (
                          <Button size="small" onClick={() => onOnlyMultiGardenChange(false)}>
                            取消「仅看多园」
                          </Button>
                        )}
                        {onlyStarred && (
                          <Button size="small" onClick={() => onOnlyStarredChange(false)}>
                            取消「仅看关注」
                          </Button>
                        )}
                        {healthTier && (
                          <Button size="small" onClick={() => onHealthTierChange(undefined)}>
                            清除健康等级
                          </Button>
                        )}
                      </Space>
                    )}
                  </div>
                ),
              }}
            />
          )}
        </Card>
      </section>
    </>
  )
}
