import { useId, useState } from 'react'
import { Button, Tag } from 'antd'
import { MODULES, MODULE_KEYS, SUMMARY_COUNT_KEYS } from '../constants/modules'
import type { SalespersonSummaryVO } from '../types/statistics'
import { asNumber, formatNumber } from '../utils/format'
import { renderHealthDistribution } from './cardShared'
import { EmptyBlock, SkeletonRows } from './ui/StateBlocks'

interface SalespersonCardListProps {
  rows: SalespersonSummaryVO[]
  loading?: boolean
  onSelectSalesperson?: (salesperson: string) => void
}

function SalespersonCard({
  row,
  onSelectSalesperson,
}: {
  row: SalespersonSummaryVO
  onSelectSalesperson?: (salesperson: string) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const moreId = useId()
  const total = asNumber(row.totalOrgans)
  const activeRate = total > 0 ? Math.round((asNumber(row.activeOrgans) / total) * 100) : 0
  const targetSp = row.salesperson || '未分配'

  return (
    <article
      className="data-card"
      role="listitem"
      style={onSelectSalesperson ? { cursor: 'pointer' } : undefined}
      onClick={() => onSelectSalesperson?.(targetSp)}
    >
      <div className="data-card__head">
        <div className="data-card__title">
          <b className="data-card__name">{row.salesperson || '-'}</b>
          {row.salesperson === '未分配' && (
            <Tag color="warning" bordered={false}>
              待补齐
            </Tag>
          )}
        </div>
        <div className="data-card__region tabular-nums">
          管辖 {formatNumber(total)} 家 · 活跃 {formatNumber(row.activeOrgans)} 家（{activeRate}%）
        </div>
      </div>

      <div className="data-card__actions">
        <Button
          type="link"
          size="small"
          onClick={(e) => {
            e.stopPropagation()
            setExpanded((value) => !value)
          }}
          aria-expanded={expanded}
          aria-controls={moreId}
        >
          更多指标
        </Button>
      </div>

      <div id={moreId} className="data-card__more" hidden={!expanded}>
        <div className="data-card__more-block">
          <span className="data-card__label">健康分层</span>
          {renderHealthDistribution(row)}
        </div>
        <div className="data-card__more-block">
          <span className="data-card__label">教师登录</span>
          <b className="tabular-nums">{formatNumber(row.loginCount)} 次</b>
        </div>
        <div className="module-cell-group module-cell-group--card">
          {MODULE_KEYS.map((key) => (
            <span className="module-cell" key={key}>
              <i style={{ background: MODULES[key].cssColor }} />
              <span>
                {MODULES[key].label}{' '}
                <b className="tabular-nums">{formatNumber(row[SUMMARY_COUNT_KEYS[key]])}</b>
              </span>
            </span>
          ))}
        </div>
      </div>
    </article>
  )
}

export default function SalespersonCardList({
  rows,
  loading,
  onSelectSalesperson,
}: SalespersonCardListProps) {
  if (loading && rows.length === 0) {
    return <SkeletonRows rows={3} />
  }
  if (!loading && rows.length === 0) {
    return <EmptyBlock title="暂无负责人汇总数据" description="可调整筛选条件或扩大统计日期范围" compact />
  }
  return (
    <div className="card-list" role="list" aria-busy={loading || undefined}>
      {rows.map((row, idx) => (
        <SalespersonCard
          key={`${row.salesperson || 'unassigned'}-${idx}`}
          row={row}
          onSelectSalesperson={onSelectSalesperson}
        />
      ))}
    </div>
  )
}
