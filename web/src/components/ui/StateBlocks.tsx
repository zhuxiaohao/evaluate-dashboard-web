import type { ReactNode } from 'react'
import { Skeleton } from 'antd'
import { InboxOutlined } from '@ant-design/icons'

/** KPI 数值位首屏骨架：避免加载首帧闪现误导性的 0 值 */
export function KpiSkeleton() {
  return <Skeleton.Input active size="small" style={{ width: 88, height: 31 }} />
}

interface EmptyBlockProps {
  title: string
  description?: string
  compact?: boolean
  /** 可选行动作：加载失败或需要用户改条件时给出明确出口 */
  action?: ReactNode
}

export function EmptyBlock({ title, description, compact = false, action }: EmptyBlockProps) {
  return (
    <div className={`empty-block${compact ? ' empty-block--compact' : ''}`}>
      <div className="empty-block__icon" aria-hidden="true">
        <InboxOutlined />
      </div>
      <div className="empty-block__title">{title}</div>
      {description && <div className="empty-block__desc">{description}</div>}
      {action && <div className="empty-block__action">{action}</div>}
    </div>
  )
}

interface SkeletonRowsProps {
  rows?: number
  /** 模态容器内才让骨架自身播报；主视图靠 <main aria-busy> + 顶栏单一 status */
  live?: boolean
}

export function SkeletonRows({ rows = 4, live = false }: SkeletonRowsProps) {
  return (
    <div className="skeleton-block">
      <span className="skeleton-block__label" role={live ? 'status' : undefined}>
        数据加载中…
      </span>
      <div className="skeleton-rows" aria-hidden="true">
        {Array.from({ length: rows }, (_, index) => (
          <div className="skeleton-row" key={index}>
            <span
              className={`skeleton-line skeleton-line--lg${index % 2 === 0 ? ' skeleton-line--tint' : ''}`}
            />
            <span className="skeleton-line" />
            <span className="skeleton-line skeleton-line--sm" />
          </div>
        ))}
      </div>
    </div>
  )
}

interface ViewSkeletonProps {
  /** 视图骨架形态：screen 为深色全屏，dashboard 为浅色工作台 */
  variant?: 'screen' | 'dashboard'
}

/** 懒加载视图结构化骨架屏：与 index.html 首帧骨架同构，消除切页白闪 */
export function ViewSkeleton({ variant = 'dashboard' }: ViewSkeletonProps) {
  return (
    <div className={`view-skeleton view-skeleton--${variant}`} aria-hidden="true">
      <div className="view-skeleton__bar" />
      <div className="view-skeleton__kpis">
        {Array.from({ length: variant === 'screen' ? 6 : 4 }, (_, idx) => (
          <span key={idx} className="view-skeleton__card" />
        ))}
      </div>
      <div className="view-skeleton__panels">
        <span className="view-skeleton__panel" />
        <span className="view-skeleton__panel" />
      </div>
    </div>
  )
}
