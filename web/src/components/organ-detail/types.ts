import type {
  ModuleKey,
  OrganFollowUpVO,
  OrganMatrixRowVO,
  TimeUnit,
} from '../../types/statistics'

export type DrawerTabKey = ModuleKey | 'teachers' | 'activity' | 'parent' | 'followUp'

export interface OrganDetailDrawerProps {
  organ: OrganMatrixRowVO | null
  timeUnit: TimeUnit
  startDate?: string
  endDate?: string
  refreshKey?: number
  onClose: () => void
  onSwitchGarden?: (row: OrganMatrixRowVO) => void
  onFollowUpSubmitted?: (created: OrganFollowUpVO) => void
}
