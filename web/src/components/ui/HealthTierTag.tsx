import type { ReactNode } from 'react'
import { Tag } from 'antd'

const TIER_TAG_COLOR: Record<'A' | 'B' | 'C' | 'D', string> = {
  A: 'success',
  B: 'lime',
  C: 'warning',
  D: 'error',
}

interface HealthTierTagProps {
  tier: 'A' | 'B' | 'C' | 'D'
  children: ReactNode
}

/** 全站统一健康分层标签：B 级使用 lime 语义并通过令牌样式与 TIER_HEX.B 对齐 */
export default function HealthTierTag({ tier, children }: HealthTierTagProps) {
  return <Tag color={TIER_TAG_COLOR[tier] ?? 'default'}>{children}</Tag>
}
