import { useCallback, useMemo, useState } from 'react'
import {
  Button,
  Card,
  Pagination,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  message,
  type TableProps,
} from 'antd'
import {
  AlertOutlined,
  DatabaseOutlined,
  DownloadOutlined,
  RiseOutlined,
  SafetyCertificateOutlined,
  StarOutlined,
} from '@ant-design/icons'
import { exportOrganMatrix, exportSalespersonSummary } from '../api/statistics'
import { FOLLOW_UP_STATUS_META, HEALTH_SCORE_FORMULA_TEXT, SORT_OPTIONS, TIER_LABELS } from '../constants/copy'
import { MODULES, MODULE_KEYS, SUMMARY_COUNT_KEYS } from '../constants/modules'
import { PALETTE, TIER_HEX, TIER_TEXT_HEX } from '../constants/theme'
import type {
  OrganFollowUpStatus,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  SalespersonSummaryVO,
} from '../types/statistics'
import { asNumber, displayText, formatNumber, messageOf } from '../utils/format'
import { downloadCsv, downloadBlob, exportFilename } from '../utils/download'
import { MODULE_CELL_DETAIL, MODULE_CELL_VALUE, renderHealthDistribution } from './cardShared'
import MatrixCardList from './MatrixCardList'
import SalespersonCardList from './SalespersonCardList'
import KpiCard from './ui/KpiCard'
import SectionHeading from './ui/SectionHeading'
import { SkeletonRows } from './ui/StateBlocks'

type Columns<T> = NonNullable<TableProps<T>['columns']>

const FOLLOW_UP_BADGE: Record<OrganFollowUpStatus, { label: string; color: string }> = FOLLOW_UP_STATUS_META

const HEALTH_TIER_OPTIONS: { label: string; value: 'A' | 'B' | 'C' | 'D' }[] = [
  { label: TIER_LABELS.A, value: 'A' },
  { label: TIER_LABELS.B, value: 'B' },
  { label: TIER_LABELS.C, value: 'C' },
  { label: TIER_LABELS.D, value: 'D' },
]

const SUMMARY_COLUMNS: Columns<SalespersonSummaryVO> = [
  {
    title: '负责人',
    dataIndex: 'salesperson',
    width: 130,
    fixed: 'left',
    render: (value: string) => (
      <Space size={6}>
        <span style={{ fontWeight: 600, color: PALETTE.ink }}>{value || '—'}</span>
        {value === '未分配' && <Tag bordered={false}>待补齐</Tag>}
      </Space>
    ),
  },
  {
    title: '管辖机构',
    dataIndex: 'totalOrgans',
    align: 'right',
    render: (value) => <span className="tabular-nums">{formatNumber(value)}</span>,
  },
  {
    // 口径放进 tooltip，表头只留「活跃机构」：10 列并排时长标题会被挤成两行
    title: (
      <Tooltip title="统计周期内有核心业务活跃产出的机构数；括号内为活跃机构 ÷ 管辖机构">活跃机构</Tooltip>
    ),
    align: 'right',
    width: 110,
    render: (_: unknown, row: SalespersonSummaryVO) => {
      const total = asNumber(row.totalOrgans)
      const rate = total > 0 ? Math.round((asNumber(row.activeOrgans) / total) * 100) : 0
      return (
        <span className="tabular-nums">
          <strong>{formatNumber(row.activeOrgans)}</strong>{' '}
          <span style={{ color: PALETTE.muted, fontSize: 12 }}>({rate}%)</span>
        </span>
      )
    },
  },
  {
    title: '健康分层',
    width: 210,
    render: (_: unknown, row: SalespersonSummaryVO) => renderHealthDistribution(row),
  },
  {
    title: '教师登录',
    dataIndex: 'loginCount',
    align: 'right',
    render: (value) => <span className="tabular-nums">{formatNumber(value)}</span>,
  },
  {
    title: 'AI 辅教',
    dataIndex: 'aiUseCount',
    align: 'right',
    render: (value) => <span className="tabular-nums">{formatNumber(value)}</span>,
  },
  ...MODULE_KEYS.map((key) => ({
    title: MODULES[key].label,
    dataIndex: SUMMARY_COUNT_KEYS[key],
    align: 'right' as const,
    render: (value: unknown) => <span className="tabular-nums">{formatNumber(value)}</span>,
  })),
]

const MATRIX_BASE_COLUMNS: Columns<OrganMatrixRowVO> = [
  {
    title: '园所',
    fixed: 'left',
    width: 300,
    render: (_: unknown, row: OrganMatrixRowVO) => {
      const organ = displayText(row.organName)
      const garden = displayText(row.gardenName || row.gardenNames)
      const region = [row.provinceName, row.cityName, row.areaName].filter(Boolean).join(' / ') || '—'
      return (
        <div className="org-cell">
          <div className="org-cell__top">
            <Tooltip title={organ}>
              <span className="org-cell__name">{organ}</span>
            </Tooltip>
            {(row.branchGardenQuantity ?? 1) > 1 && (
              <Tag className="org-cell__tag" bordered={false}>
                {row.branchGardenQuantity} 园
              </Tag>
            )}
          </div>
          <div className="org-cell__sub">
            <Tooltip title={`${garden} · ${region}`}>
              <span>
                {garden}
                <span className="org-cell__dot">·</span>
                {region}
              </span>
            </Tooltip>
          </div>
        </div>
      )
    },
  },
  {
    title: '负责人',
    dataIndex: 'salesperson',
    width: 112,
    render: (value: string, row: OrganMatrixRowVO) => (
      <div>
        <Tag bordered={false}>{displayText(value)}</Tag>
        {row.createByName && (
          <div style={{ fontSize: 12, color: PALETTE.muted, marginTop: 2 }}>
            建档：{displayText(row.createByName)}
          </div>
        )}
      </div>
    ),
  },
  {
    title: '健康度',
    align: 'center',
    width: 125,
    render: (_: unknown, row: OrganMatrixRowVO) => {
      const tier = row.healthTier ?? 'D'
      const barColor = TIER_HEX[tier] ?? PALETTE.faint
      const textColor = TIER_TEXT_HEX[tier] ?? PALETTE.faint
      return (
        <Tooltip title={HEALTH_SCORE_FORMULA_TEXT}>
          <div className="health-score">
            <span className="health-score__track">
              <span
                className="health-score__fill"
                style={{ width: `${Math.min(100, asNumber(row.healthScore))}%`, background: barColor }}
              />
            </span>
            <span className="tabular-nums" style={{ fontSize: 12, fontWeight: 700, color: textColor }}>
              {formatNumber(row.healthScore)} · {tier}
            </span>
          </div>
        </Tooltip>
      )
    },
  },
  {
    title: '登录',
    dataIndex: 'loginCount',
    align: 'right',
    width: 90,
    render: (value) => <span className="tabular-nums">{formatNumber(value)}</span>,
  },
  {
    title: '四模块使用',
    width: 300,
    render: (_: unknown, row: OrganMatrixRowVO) => (
      <div className="module-cell-group">
        {MODULE_KEYS.map((key) => {
          const value = MODULE_CELL_VALUE[key](row)
          return (
            <Tooltip key={key} title={`${MODULES[key].label}：${MODULE_CELL_DETAIL[key](row)}`}>
              <span className={`module-cell${value === 0 ? ' module-cell--empty' : ''}`}>
                <i style={{ background: MODULES[key].color }} aria-hidden="true" />
                <span style={{ fontSize: 12, color: PALETTE.muted }}>{MODULES[key].short}</span>
                <span className="tabular-nums">{formatNumber(value)}</span>
              </span>
            </Tooltip>
          )
        })}
      </div>
    ),
  },
  {
    title: '教师活跃',
    width: 130,
    align: 'right',
    render: (_: unknown, row: OrganMatrixRowVO) => (
      <div className="teacher-cell">
        <span className="tabular-nums">
          {formatNumber(row.activeTeachers)} / {formatNumber(row.teacherCount)}
        </span>
        <span className="teacher-cell__sub tabular-nums">AI 辅教 {formatNumber(row.aiUseCount)}</span>
      </div>
    ),
  },
  {
    title: '家长绑定',
    width: 110,
    align: 'right',
    render: (_: unknown, row: OrganMatrixRowVO) => {
      const students = asNumber(row.studentCount)
      const bound = asNumber(row.boundStudentCount)
      const rate = students > 0 ? `${Math.round((bound / students) * 100)}%` : '—'
      return (
        <div className="teacher-cell">
          <span className="tabular-nums">
            {formatNumber(bound)} / {formatNumber(students)}
          </span>
          <span className="teacher-cell__sub tabular-nums">绑定率 {rate}</span>
        </div>
      )
    },
  },
]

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

export default function DetailMatrixView({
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
}: DetailMatrixViewProps) {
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

  const matrixColumns = useMemo<Columns<OrganMatrixRowVO>>(
    () => [
      {
        title: '',
        width: 38,
        fixed: 'left',
        render: (_: unknown, row: OrganMatrixRowVO) => {
          const key = `${row.organId}-${row.gardenId ?? 0}`
          const starred = starredOrgans.includes(key)
          return (
            <Button
              type="text"
              size="small"
              aria-label={starred ? '取消关注园所' : '关注园所'}
              icon={starred ? <StarOutlined style={{ color: PALETTE.brand }} /> : <StarOutlined />}
              onClick={(e) => {
                e.stopPropagation()
                onToggleStar(key)
              }}
            />
          )
        },
      },
      ...MATRIX_BASE_COLUMNS,
      {
        title: '跟进状态',
        width: 105,
        align: 'center',
        render: (_: unknown, row: OrganMatrixRowVO) => {
          const st = row.latestFollowUpStatus
          if (!st) return <Tag bordered={false}>未跟进</Tag>
          const meta = FOLLOW_UP_BADGE[st] ?? { label: '已跟进', color: 'default' }
          return (
            <Tooltip title={`${row.latestFollowUpOperator || '运营'} · ${row.latestFollowUpTime || ''}`}>
              <Tag color={meta.color}>{meta.label}</Tag>
            </Tooltip>
          )
        },
      },
      {
        title: '操作',
        align: 'center',
        fixed: 'right',
        width: 100,
        render: (_: unknown, row: OrganMatrixRowVO) => (
          <Button type="link" size="small" onClick={() => onSelectOrgan(row)}>
            查看模块明细
          </Button>
        ),
      },
    ],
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

  const [exporting, setExporting] = useState<string | null>(null)

  const handleExport = useCallback(
    (kind: 'summary' | 'matrix' | 'csv') => {
      if (!isLoggedIn) {
        message.warning('导出完整数据需登录平台账号')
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
                    { title: '机构', render: (r: OrganMatrixRowVO) => r.organName || `机构#${r.organId}` },
                    { title: '园所', render: (r: OrganMatrixRowVO) => r.gardenName || '' },
                    { title: '负责人', render: (r: OrganMatrixRowVO) => r.salesperson || '未分配' },
                    { title: '城市', render: (r: OrganMatrixRowVO) => r.cityName || '' },
                    { title: '健康分', render: (r: OrganMatrixRowVO) => r.healthScore },
                    { title: '健康等级', render: (r: OrganMatrixRowVO) => r.healthTier },
                    { title: '登录次数', render: (r: OrganMatrixRowVO) => r.loginCount },
                    { title: '在职教师', render: (r: OrganMatrixRowVO) => r.teacherCount },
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
            <div className="matrix-toolbar">
              <Tooltip title="仅查看尚未登记跟进记录的园所">
                <label className="matrix-toolbar__switch">
                  <Switch size="small" checked={onlyUnfollowed} onChange={onOnlyUnfollowedChange} />
                  <span>仅看未跟进</span>
                </label>
              </Tooltip>
              <label className="matrix-toolbar__switch">
                <Switch size="small" checked={onlyMultiGarden} onChange={onOnlyMultiGardenChange} />
                <span>仅看多园</span>
              </label>
              <label className="matrix-toolbar__switch">
                <Switch size="small" checked={onlyStarred} onChange={onOnlyStarredChange} />
                <span>仅看关注({starredOrgans.length})</span>
              </label>
              <Select
                aria-label="按健康等级筛选"
                allowClear
                className="matrix-toolbar__select"
                placeholder="健康等级"
                value={healthTier}
                onChange={onHealthTierChange}
                options={HEALTH_TIER_OPTIONS}
              />
              <Select
                aria-label="排序方式"
                id="matrix-sort-select"
                className="matrix-toolbar__select matrix-toolbar__select--sort"
                value={sortBy}
                onChange={onSortByChange}
                options={SORT_OPTIONS}
              />
              <Button
                size="small"
                icon={<DownloadOutlined />}
                loading={exporting === 'matrix'}
                onClick={() => handleExport('matrix')}
              >
                矩阵 Excel
              </Button>
              <Button
                size="small"
                icon={<DownloadOutlined />}
                onClick={() => handleExport('csv')}
                disabled={matrix.length === 0}
              >
                当前页 CSV
              </Button>
            </div>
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
              scroll={{ x: 1220 }}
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
              dataSource={matrix}
              pagination={{
                current: pageNum,
                pageSize,
                total: matrixTotal,
                showSizeChanger: true,
                pageSizeOptions: ['10', '20', '50', '100'],
                showTotal: (total) => `共 ${formatNumber(total)} 条`,
                onChange: onPageChange,
              }}
              columns={matrixColumns}
            />
          )}
        </Card>
      </section>
    </>
  )
}
