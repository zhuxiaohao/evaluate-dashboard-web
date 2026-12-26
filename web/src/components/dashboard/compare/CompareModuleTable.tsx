import { useMemo, useState } from 'react'
import { Grid, Segmented, Space, Table, Tag, Tooltip } from 'antd'
import type { TableProps } from 'antd'
import { CSS_PALETTE } from '../../../constants/theme'
import type { CompareMetricRow } from '../../../types/compare'
import { formatNumber } from '../../../utils/format'

type TableFilterMode = 'all' | 'down' | 'bigChange'

interface CompareModuleTableProps {
  groups: { key: string; name: string; rows: CompareMetricRow[] }[]
  loading: boolean
}

function renderValue(row: CompareMetricRow, val: number): string {
  if (row.kind === 'rate') return `${val.toFixed(1)}%`
  if (row.kind === 'avg') return val.toFixed(1)
  return formatNumber(Math.round(val))
}

export default function CompareModuleTable({ groups, loading }: CompareModuleTableProps) {
  const [filterMode, setFilterMode] = useState<TableFilterMode>('all')
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md

  const dataSource = useMemo(() => {
    return groups
      .map((g) => {
        const filteredRows = g.rows.filter((r) => {
          if (filterMode === 'down') {
            return r.inverse ? r.dir === 'up' : r.dir === 'down'
          }
          if (filterMode === 'bigChange') {
            return r.pct === null ? r.delta !== 0 : Math.abs(r.pct) >= 10
          }
          return true
        })
        if (!filteredRows.length) return null
        return {
          key: `group-${g.key}`,
          groupKey: g.key,
          name: g.name,
          unit: '',
          kind: 'count' as const,
          curr: 0,
          prev: 0,
          delta: 0,
          pct: null,
          deltaText: '',
          pctText: '',
          dir: 'flat' as const,
          children: filteredRows,
        } satisfies CompareMetricRow
      })
      .filter(Boolean) as CompareMetricRow[]
  }, [groups, filterMode])

  const columns: NonNullable<TableProps<CompareMetricRow>['columns']> = [
    {
      title: '模块 / 指标名称',
      dataIndex: 'name',
      width: isMobile ? 148 : 240,
      render: (val: string, record) => {
        if (record.children) {
          return <strong style={{ color: CSS_PALETTE.ink }}>{val}</strong>
        }
        return (
          <Space size={6} wrap>
            <span>{val}</span>
            {record.trackingHint && (
              <Tooltip title={record.trackingHint}>
                <Tag color="warning" bordered={false} style={{ fontSize: 12 }}>
                  口径提示
                </Tag>
              </Tooltip>
            )}
          </Space>
        )
      },
    },
    {
      title: '本期值',
      align: 'right',
      width: 130,
      render: (_, record) =>
        record.children ? null : (
          <span className="tabular-nums" style={{ fontWeight: 600 }}>
            {renderValue(record, record.curr)}
            {record.kind !== 'rate' && record.unit ? ` ${record.unit}` : ''}
          </span>
        ),
    },
    {
      title: '对比期值',
      align: 'right',
      width: 130,
      render: (_, record) =>
        record.children ? null : (
          <span className="tabular-nums" style={{ color: CSS_PALETTE.muted }}>
            {renderValue(record, record.prev)}
            {record.kind !== 'rate' && record.unit ? ` ${record.unit}` : ''}
          </span>
        ),
    },
    {
      title: '变化量',
      align: 'right',
      width: 130,
      render: (_, record) =>
        record.children ? null : <span className="tabular-nums">{record.deltaText}</span>,
    },
    {
      title: '变化幅度',
      align: 'right',
      width: 150,
      render: (_, record) => {
        if (record.children) return null
        const isGood = record.inverse ? record.dir === 'down' : record.dir === 'up'
        const isBad = record.inverse ? record.dir === 'up' : record.dir === 'down'
        const color = isGood ? 'success' : isBad ? 'error' : 'default'
        const arrow = record.dir === 'up' ? '▲' : record.dir === 'down' ? '▼' : '—'
        return (
          <Tag color={color} bordered={false} className="tabular-nums">
            {arrow} {record.pctText}
          </Tag>
        )
      },
    },
  ]

  return (
    <div className="cockpit-panel" style={{ marginBottom: 14 }}>
      <div className="cockpit-panel__header" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div>
          <div className="cockpit-panel__title">模块指标对比表</div>
          <div className="cockpit-panel__subtitle">
            覆盖规模健康、用户活跃与留存、四大核心业务与 AI、家长参与度；比率指标以百分点（pp）计
          </div>
        </div>
        <div style={isMobile ? { width: '100%' } : undefined}>
          <Segmented
            size="small"
            block={isMobile}
            value={filterMode}
            onChange={(v) => setFilterMode(v as TableFilterMode)}
            options={[
              { label: '全部指标', value: 'all' },
              { label: '仅看异常/下滑', value: 'down' },
              { label: '波动 ≥ 10%', value: 'bigChange' },
            ]}
          />
        </div>
      </div>

      <Table<CompareMetricRow>
        size="small"
        loading={loading}
        pagination={false}
        scroll={{ x: isMobile ? 700 : 800 }}
        expandable={{ defaultExpandAllRows: true }}
        dataSource={dataSource}
        columns={columns}
        locale={{ emptyText: '当前筛选条件下暂无符合的指标项' }}
      />
    </div>
  )
}
