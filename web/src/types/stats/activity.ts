export interface UserActivityTrendVO {
  statPeriod: string
  activeUsers: number
  activeTeachers: number
  activeParents: number
  totalDurationMinutes?: number
  avgDurationMinutes?: number
  dailyBehaviorUsers?: number
  dailyLoginUsers?: number
  /** 当日分端活跃拆分（基于带登录态行为埋点 clientType 口径） */
  pcActiveUsers?: number
  mpActiveUsers?: number
  dualActiveUsers?: number
}

export interface UserActivitySummaryVO {
  statDate: string
  dau: number
  wau: number
  mau: number
  activeTeachers: number
  totalTeachers: number
  teacherActiveRate: number
  activeParents: number
  totalParents: number
  parentActiveRate: number
  /** 周活拆分（近7天去重），后端未升级时为 undefined */
  wauTeachers?: number
  wauParents?: number
  /** 月活拆分（近30天去重），后端未升级时为 undefined */
  mauTeachers?: number
  mauParents?: number
  /** 分端活跃拆分（基于带登录态行为埋点 clientType 口径），后端未升级时为 undefined */
  pcDau?: number
  mpDau?: number
  dualDau?: number
  pcOnlyDau?: number
  mpOnlyDau?: number
  unknownDau?: number
  pcWau?: number
  mpWau?: number
  pcMau?: number
  mpMau?: number
  onlineUserCount?: number
  /** 实时在线拆分，仅统计当日时有效 */
  onlineTeacherCount?: number
  onlineParentCount?: number
  totalDurationMinutes?: number
  /** 当日有效时长拆分（分钟） */
  teacherDurationMinutes?: number
  parentDurationMinutes?: number
  avgDurationMinutes?: number
  dailyBehaviorUsers?: number
  dailyLoginUsers?: number
  /** 当日全天去重登录家长数（家长端登录埋点口径） */
  dailyParentLoginUsers?: number
}

/** 用户活跃留存率视图 */
export interface UserActivityRetentionVO {
  baseDate: string
  baseUsers: number
  nextDayRetained: number
  nextDayRate: number
  day7Retained: number
  day7Rate: number
  day30Retained: number
  day30Rate: number
}

/** 功能模块使用热度视图 */
export interface ModuleBehaviorHotVO {
  appCode: number
  bizType: string
  bizName?: string
  pv: number
  uv: number
  /** Phase 2 可选字段：人均停留秒数 */
  avgStaySeconds?: number | null
  /** Phase 2 可选字段：PV 环比涨跌幅 */
  wowDeltaPct?: number | null
}

export interface HourlyActivityVO {
  hour: string
  /** 合计：教师 + 家长 */
  activeUsers: number
  pv: number
  /** 合计：教师 + 家长 */
  loginUsers: number
  /** 合计：教师 + 家长 */
  loginCount: number
  activeTeachers?: number
  activeParents?: number
  teacherLoginUsers?: number
  teacherLoginCount?: number
  parentLoginUsers?: number
  parentLoginCount?: number
}

/** 每分钟实时在线人数视图 */
export interface MinuteOnlineVO {
  minute: string
  onlineUsers: number
  teacherOnline?: number
  parentOnline?: number
}

/** 实时在线用户明细（免登录接口返回的姓名与手机号已脱敏） */
export interface OnlineUserVO {
  userId: number
  userName: string
  userPhone?: string
  roleType?: string
  gardenId?: number
  gardenName?: string
  lastActiveSeconds?: number
}

/** 园所登录用户汇总（周期内谁登录过） */
export interface GardenLoginSummaryVO {
  gardenId: number
  gardenName: string
  salesperson?: string
  teacherLoginCount: number
  parentLoginCount: number
  unknownLoginCount?: number
  teacherLoginDays: number
  parentLoginDays: number
  firstLoginDate?: string
  lastLoginDate?: string
  /** 周期内按终端去重活跃人数（基于行为埋点 clientType 口径） */
  pcUsers?: number
  mpUsers?: number
  dualUsers?: number
}

/** 园所登录用户明细（姓名与手机号按权限脱敏） */
export interface GardenLoginUserVO {
  userId: number
  userName: string
  userPhone?: string
  roleType?: 'TEACHER' | 'PARENT' | 'UNKNOWN' | string
  activeDays: number
  firstActiveTime?: string
  lastActiveTime?: string
  /** 是否在 PC 端 / 小程序端有有效行为（1 是 0 否） */
  pcActive?: number
  mpActive?: number
}

/** 活跃明细统计窗口：日活 / 周活（近7天）/ 月活（近30天） */
export type ActiveUserRange = 'DAY' | 'WEEK' | 'MONTH'

/** 日活/周活/月活用户明细（含登录次数） */
export interface UserActiveDetailVO {
  userId: number
  userName: string
  userPhone?: string
  roleType?: 'TEACHER' | 'PARENT' | 'UNKNOWN' | string
  gardenId?: number
  gardenName?: string
  activeDays: number
  activeCount: number
  durationMinutes: number
  /** 教师取登录日志、家长取家长端登录埋点 */
  loginCount: number
  loginDays: number
  firstActiveTime?: string
  lastActiveTime?: string
}

/** 每小时活跃用户明细 */
export interface HourlyActiveUserVO {
  userId: number
  userName: string
  userPhone?: string
  roleType?: 'TEACHER' | 'PARENT' | string
  gardenId?: number
  gardenName?: string
  pv: number
  firstActiveTime?: string
  lastActiveTime?: string
}

/** 内容生产与使用覆盖园所明细 */

export interface UserVisitEventVO {
  eventTime: string
  bizType: string
  moduleName: string
  title: string
  detail?: string
  durationSeconds: number
}

/** 用户单次访问会话汇总VO */
export interface UserVisitSessionVO {
  sessionId: string
  entryType: 'EXPLICIT_LOGIN' | 'TOKEN_RESUME' | string
  startTime: string
  endTime: string
  durationSeconds: number
  durationEstimated?: boolean
  appCode: number
  pageCount: number
  eventCount: number
  summaryTags: string[]
  events: UserVisitEventVO[]
}

/** 用户按天访问行为汇总VO */
export interface UserDailySummaryVO {
  statDate: string
  loginCount: number
  sessionCount: number
  durationSeconds: number
  actionCount: number
  topTags: string[]
}

/** 用户页面与功能停留时长汇总VO */
export interface UserPageDurationVO {
  moduleName: string
  pageKey: string
  pageTitle: string
  durationSeconds: number
  durationPct: number
  visitCount: number
  avgDurationSeconds: number
}

/** 用户访问会话轨迹总览VO */
export interface UserVisitTrajectoryVO {
  userId: number
  userName: string
  roleType: string
  gardenName?: string
  startDate: string
  endDate: string
  loginCount: number
  sessionCount: number
  totalDurationSeconds: number
  avgSessionDurationSeconds: number
  loginDays?: number
  activeDays?: number
  dailyStats?: UserDailySummaryVO[]
  pageDurationStats?: UserPageDurationVO[]
  sessions: UserVisitSessionVO[]
}
