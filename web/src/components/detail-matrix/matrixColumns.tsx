import { Button, Select, Space, Tag, Tooltip, type TableProps } from 'antd'
import { StarOutlined } from '@ant-design/icons'
import { FOLLOW_UP_STATUS_META, HEALTH_SCORE_FORMULA_TEXT, TIER_LABELS } from '../../constants/copy'
import { MODULES, MODULE_KEYS, SUMMARY_COUNT_KEYS } from '../../constants/modules'
import { TIER_HEX, CSS_PALETTE, CSS_TIER_TEXT } from '../../constants/theme'
import type { OrganFollowUpStatus, OrganMatrixRowVO, SalespersonSummaryVO } from '../../types/statistics'
import { asNumber, displayText, formatNumber } from '../../utils/format'
import { MODULE_CELL_DETAIL, MODULE_CELL_VALUE, renderHealthDistribution } from '../cardShared'

export type TableColumns<T> = NonNullable<TableProps<T>['columns']>
const FOLLOW_UP_BADGE: Record<OrganFollowUpStatus, { label: string; color: string }> = FOLLOW_UP_STATUS_META

export const HEALTH_TIER_OPTIONS: { label: string; value: 'A' | 'B' | 'C' | 'D' }[] = [
  { label: TIER_LABELS.A, value: 'A' },
  { label: TIER_LABELS.B, value: 'B' },
  { label: TIER_LABELS.C, value: 'C' },
  { label: TIER_LABELS.D, value: 'D' },
]

export const SUMMARY_COLUMNS: TableColumns<SalespersonSummaryVO> = [
  {
    title: '负责人',
    dataIndex: 'salesperson',
    width: 130,
    fixed: 'left',
    render: (value: string) => (
      <Space size={6}>
        <span style={{ fontWeight: 600, color: CSS_PALETTE.ink }}>{value || '—'}</span>
        {value === '未分配' && <Tag bordered={false}>待补齐</Tag>}
      </Space>
    ),
  },
  {
    title: '管辖机构',
    dataIndex: 'totalOrgans',
    align: 'right',
    render: (v) => <span className="tabular-nums">{formatNumber(v)}</span>,
  },
  {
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
          <span style={{ color: CSS_PALETTE.muted, fontSize: 12 }}>({rate}%)</span>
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
    render: (v) => <span className="tabular-nums">{formatNumber(v)}</span>,
  },
  {
    title: 'AI 辅教',
    dataIndex: 'aiUseCount',
    align: 'right',
    render: (v) => <span className="tabular-nums">{formatNumber(v)}</span>,
  },
  ...MODULE_KEYS.map((key) => ({
    title: MODULES[key].label,
    dataIndex: SUMMARY_COUNT_KEYS[key],
    align: 'right' as const,
    render: (v: unknown) => <span className="tabular-nums">{formatNumber(v)}</span>,
  })),
]

const MATRIX_BASE_COLUMNS: TableColumns<OrganMatrixRowVO> = [
  {
    title: '园所',
    fixed: 'left',
    width: 240,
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
          <div style={{ fontSize: 12, color: CSS_PALETTE.muted, marginTop: 2 }}>
            建档：{displayText(row.createByName)}
          </div>
        )}
      </div>
    ),
  },
  {
    title: '健康度',
    align: 'center',
    width: 112,
    render: (_: unknown, row: OrganMatrixRowVO) => {
      const tier = row.healthTier ?? 'D'
      const barColor = TIER_HEX[tier] ?? CSS_PALETTE.faint
      const textColor = CSS_TIER_TEXT[tier] ?? CSS_PALETTE.faint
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
    render: (v) => <span className="tabular-nums">{formatNumber(v)}</span>,
  },
  {
    title: '四模块使用',
    width: 250,
    render: (_: unknown, row: OrganMatrixRowVO) => (
      <div className="module-cell-group">
        {MODULE_KEYS.map((key) => {
          const value = MODULE_CELL_VALUE[key](row)
          return (
            <Tooltip key={key} title={`${MODULES[key].label}：${MODULE_CELL_DETAIL[key](row)}`}>
              <span className={`module-cell${value === 0 ? ' module-cell--empty' : ''}`}>
                <i style={{ background: MODULES[key].cssColor }} aria-hidden="true" />
                <span style={{ fontSize: 12, color: CSS_PALETTE.muted }}>{MODULES[key].short}</span>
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

/** 构建带关注星标、跟进状态与操作列的完整矩阵表列定义 */
export function buildMatrixColumns(opts: {
  starredOrgans: string[]
  onToggleStar: (key: string) => void
  onSelectOrgan: (row: OrganMatrixRowVO) => void
}): TableColumns<OrganMatrixRowVO> {
  return [
    {
      title: '',
      width: 38,
      fixed: 'left',
      render: (_: unknown, row: OrganMatrixRowVO) => {
        const key = `${row.organId}-${row.gardenId ?? 0}`
        const starred = opts.starredOrgans.includes(key)
        return (
          <Button
            type="text"
            size="small"
            aria-label={starred ? '取消关注园所' : '关注园所'}
            icon={<StarOutlined style={starred ? { color: CSS_PALETTE.brand } : undefined} />}
            onClick={(e) => {
              e.stopPropagation()
              opts.onToggleStar(key)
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
        <Button type="link" size="small" onClick={() => opts.onSelectOrgan(row)}>
          查看模块明细
        </Button>
      ),
    },
  ]
}

export { Select }
