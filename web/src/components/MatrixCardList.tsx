import { useId, useState } from 'react'
import { Button, Tag, Tooltip } from 'antd'
import { StarOutlined } from '@ant-design/icons'
import { MODULES, MODULE_KEYS } from '../constants/modules'
import { CSS_PALETTE } from '../constants/theme'
import type { OrganFollowUpStatus, OrganMatrixRowVO } from '../types/statistics'
import { asNumber, displayText, formatNumber } from '../utils/format'
import { HealthBar, MODULE_CELL_DETAIL, MODULE_CELL_VALUE } from './cardShared'
import { EmptyBlock, SkeletonRows } from './ui/StateBlocks'

const FOLLOW_UP_BADGE: Record<OrganFollowUpStatus, { label: string; color: string }> = {
  PENDING_TRAIN: { label: '待培训', color: 'processing' },
  HOLIDAY: { label: '假期暂停', color: 'default' },
  NO_ACCOUNT: { label: '待开号', color: 'warning' },
  ACTIVATED: { label: '已激活', color: 'success' },
  OTHER: { label: '已跟进', color: 'default' },
}

interface MatrixCardListProps {
  rows: OrganMatrixRowVO[]
  loading?: boolean
  starredOrgans?: string[]
  onToggleStar?: (organKey: string) => void
  onSelectOrgan: (row: OrganMatrixRowVO) => void
}

function MatrixCard({
  row,
  starred,
  onToggleStar,
  onSelectOrgan,
}: {
  row: OrganMatrixRowVO
  starred?: boolean
  onToggleStar?: (organKey: string) => void
  onSelectOrgan: (row: OrganMatrixRowVO) => void
}) {
  const [expanded, setExpanded] = useState(false)
  const moreId = useId()
  const organ = displayText(row.organName)
  const garden = displayText(row.gardenName || row.gardenNames)
  const region = [row.provinceName, row.cityName, row.areaName].filter(Boolean).join(' / ') || '-'
  const detailName = garden === '-' ? organ : garden

  return (
    <article className="data-card" role="listitem">
      <div className="data-card__head">
        <div className="data-card__title">
          {onToggleStar && (
            <Button
              type="text"
              size="small"
              aria-label={starred ? '取消关注园所' : '关注园所'}
              icon={<StarOutlined style={starred ? { color: CSS_PALETTE.brand } : undefined} />}
              onClick={(e) => {
                e.stopPropagation()
                onToggleStar(`${row.organId}-${row.gardenId ?? 0}`)
              }}
            />
          )}
          <Tooltip title={organ}>
            <span className="data-card__name">{organ}</span>
          </Tooltip>
          {(row.branchGardenQuantity ?? 1) > 1 && (
            <Tag className="org-cell__tag" bordered={false}>
              {row.branchGardenQuantity} 园
            </Tag>
          )}
        </div>
        <div className="data-card__region" title={`${garden} · ${region}`}>
          {garden !== '-' && garden !== organ ? `${garden} · ${region}` : region}
        </div>
      </div>

      <div className="data-card__row">
        <span className="data-card__label">健康度</span>
        <HealthBar score={row.healthScore} tier={row.healthTier} />
      </div>

      <div className="data-card__row">
        <span className="data-card__label">跟进状态</span>
        {row.latestFollowUpStatus ? (
          <Tag color={(FOLLOW_UP_BADGE[row.latestFollowUpStatus] ?? { color: 'default' }).color}>
            {(FOLLOW_UP_BADGE[row.latestFollowUpStatus] ?? { label: '已跟进' }).label}
          </Tag>
        ) : (
          <Tag bordered={false}>未跟进</Tag>
        )}
      </div>

      <div className="data-card__row">
        <span className="data-card__label">四模块使用</span>
        <div className="module-cell-group module-cell-group--card">
          {MODULE_KEYS.map((key) => {
            const value = MODULE_CELL_VALUE[key](row)
            return (
              <Tooltip key={key} title={`${MODULES[key].label}：${MODULE_CELL_DETAIL[key](row)}`}>
                <span className={`module-cell${value === 0 ? ' module-cell--empty' : ''}`}>
                  <i style={{ background: MODULES[key].cssColor }} />
                  <span className="tabular-nums">{formatNumber(value)}</span>
                </span>
              </Tooltip>
            )
          })}
        </div>
      </div>

      {row.salesperson === '未分配' && (
        <Tag color="warning" bordered={false}>
          负责人未分配
        </Tag>
      )}

      <div className="data-card__actions">
        <Button
          type="primary"
          size="small"
          onClick={() => onSelectOrgan(row)}
          aria-label={`查看${detailName}的模块明细`}
        >
          查看模块明细
        </Button>
        <Button
          type="link"
          size="small"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
          aria-controls={moreId}
        >
          更多指标
        </Button>
      </div>

      <div id={moreId} className="data-card__more" hidden={!expanded}>
        <div>
          <span>负责人</span>
          <b>{displayText(row.salesperson)}</b>
        </div>
        {row.createByName && (
          <div>
            <span>创建人</span>
            <b>{displayText(row.createByName)}</b>
          </div>
        )}
        {row.latestFollowUpTime && (
          <div>
            <span>最近跟进</span>
            <b>
              {row.latestFollowUpOperator || '运营'} · {row.latestFollowUpTime}
            </b>
          </div>
        )}
        <div>
          <span>登录</span>
          <b className="tabular-nums">{formatNumber(row.loginCount)} 次</b>
        </div>
        <div>
          <span>教师活跃</span>
          <b className="tabular-nums">
            {formatNumber(row.activeTeachers)} / {formatNumber(row.teacherCount)}
          </b>
        </div>
        <div>
          <span>智能辅教</span>
          <b className="tabular-nums">{formatNumber(row.aiUseCount)} 次</b>
        </div>
        <div>
          <span>家长绑定</span>
          <b className="tabular-nums">
            {formatNumber(row.boundStudentCount)} / {formatNumber(row.studentCount)}
            {asNumber(row.studentCount) > 0
              ? ` (${Math.round((asNumber(row.boundStudentCount) / asNumber(row.studentCount)) * 100)}%)`
              : ''}
          </b>
        </div>
      </div>
    </article>
  )
}

export default function MatrixCardList({
  rows,
  loading,
  starredOrgans = [],
  onToggleStar,
  onSelectOrgan,
}: MatrixCardListProps) {
  if (loading && rows.length === 0) {
    return <SkeletonRows rows={4} />
  }
  if (!loading && rows.length === 0) {
    return <EmptyBlock title="暂无匹配的园所数据" description="可调整筛选条件或扩大统计日期范围" compact />
  }
  return (
    <div className="card-list" role="list" aria-busy={loading || undefined}>
      {rows.map((row) => {
        const key = `${row.organId}-${row.gardenId ?? 0}`
        return (
          <MatrixCard
            key={key}
            row={row}
            starred={starredOrgans.includes(key)}
            onToggleStar={onToggleStar}
            onSelectOrgan={onSelectOrgan}
          />
        )
      })}
    </div>
  )
}
