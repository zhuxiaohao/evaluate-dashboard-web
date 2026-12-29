import type { OrganFollowUpStatus, OrganModuleStatsQuery } from '../types/statistics'

/**
 * 全站唯一业务术语与文案常量表：
 * 统一健康分层、C/D 分组名称、漏斗流失、跟进状态与关键口径说明，避免跨组件各写一套。
 */
export const TIER_LABELS: Record<'A' | 'B' | 'C' | 'D', string> = {
  A: 'A 级 · 优秀',
  B: 'B 级 · 良好',
  C: 'C 级 · 待提升',
  D: 'D 级 · 待跟进',
}

/** 园所跟进状态唯一枚举文案映射 */
export const FOLLOW_UP_STATUS_META: Record<OrganFollowUpStatus, { label: string; color: string }> = {
  PENDING_TRAIN: { label: '待培训', color: 'processing' },
  HOLIDAY: { label: '放假中', color: 'default' },
  NO_ACCOUNT: { label: '未建号', color: 'warning' },
  ACTIVATED: { label: '已激活', color: 'success' },
  OTHER: { label: '其他', color: 'default' },
}

/** 健康分规则公式唯一说明 */
export const HEALTH_SCORE_FORMULA_TEXT =
  '健康分是规则指数（登录/活跃教师占比 25 + 模块产出 35 + 模块广度 20 + AI 辅教 10 + 成长档案 10），非考核分；详见顶栏「指标口径说明」'

export const SORT_OPTIONS: { label: string; value: NonNullable<OrganModuleStatsQuery['sortBy']> }[] = [
  { label: '综合活跃降序（推荐）', value: 'activeDesc' },
  { label: '健康分由低到高（预警优先）', value: 'healthAsc' },
  { label: '健康分由高到低（标杆优先）', value: 'healthDesc' },
  { label: '默认（机构编号降序）', value: 'organIdDesc' },
  { label: '低活跃/待跟进优先', value: 'activeAsc' },
  { label: '教师登录降序', value: 'loginDesc' },
  { label: '智慧教学降序', value: 'zhjxDesc' },
  { label: '童影拾光降序', value: 'tysgDesc' },
  { label: '成长档案降序', value: 'jncDesc' },
  { label: '观察记录降序', value: 'gcjlDesc' },
]

export const GROUP_COPY = {
  healthyGroup: 'A/B 健康标杆组',
  riskGroup: 'C/D 待跟进组',
  funnelLossPrefix: '流失',
  funnelLossTitle: '主要流失环节',
  parentVisibleHint: '对家长可见的观察记录篇数（当前系统默认全部观察记录均对家长可见）',
} as const
