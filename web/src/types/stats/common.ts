export type TimeUnit = 'DAY' | 'MONTH' | 'YEAR'

export type ModuleKey = 'zhjx' | 'tysg' | 'jnc' | 'gcjl'

export type HealthTier = 'A' | 'B' | 'C' | 'D'

export interface OrganModuleStatsQuery {
  salesperson?: string
  organId?: number
  gardenId?: number
  classId?: number
  organName?: string
  gardenName?: string
  cityName?: string
  provinceName?: string
  timeUnit?: TimeUnit
  startDate?: string
  endDate?: string
  pageNum?: number
  pageSize?: number
  sortBy?:
    | 'activeDesc'
    | 'organIdDesc'
    | 'activeAsc'
    | 'healthAsc'
    | 'healthDesc'
    | 'loginDesc'
    | 'zhjxDesc'
    | 'tysgDesc'
    | 'jncDesc'
    | 'gcjlDesc'
  healthTier?: 'A' | 'B' | 'C' | 'D'
  unfollowedOnly?: boolean
  /** 覆盖园所口径：covered 已产出（默认）/ silent 沉默园所（F-03） */
  coverageStatus?: 'covered' | 'silent'
  /** 是否返回驾驶舱全量散点（P-03），默认 true */
  includeScatter?: boolean
  onlyMultiGarden?: boolean
  organGardenKeys?: string[]
  /** 成长档案版本：1自定义/2智能，空=全部 */
  archiveVersion?: number
  /** 成长档案孩子正文页数下限（不含）：仅统计有孩子页数大于该值的档案 */
  studentPageCountGt?: number
  /** 智慧教学课程ID筛选 */
  courseId?: number
  /** 智慧教学活动/课件ID筛选 */
  activityId?: number
  /** 智慧教学行为类型筛选 */
  bizType?: string
  /** 智慧教学园所使用深度筛选 */
  depthLabel?: string
  /** 智慧教学流水是否仅看有效停留 */
  onlyValidDuration?: boolean
  /** 智慧教学时段筛选：WORKDAY/WEEKEND */
  weekdayType?: string
  /** 智慧教学年段筛选：0托班/1小班/2中班/3大班/4混龄班/-1未分年段 */
  gradeCode?: number
  /** 智慧教学学期筛选：1上学期/2下学期/0通用 */
  semester?: number
}
