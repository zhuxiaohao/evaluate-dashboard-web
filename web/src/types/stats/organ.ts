import type { HealthTier } from './common'

export interface SalespersonSummaryVO {
  salesperson: string
  totalOrgans: number
  activeOrgans: number
  tierA?: number
  tierB?: number
  tierC?: number
  tierD?: number
  loginCount: number
  zhjxCount: number
  tysgCount: number
  jncCount: number
  gcjlCount: number
  aiUseCount?: number
  followedDCount?: number
  unfollowedDCount?: number
  /** Phase 2 可选字段：跟进后 7 日健康分回升率 */
  reboundRate7d?: number | null
}

export interface OrganMatrixRowVO {
  organId: number
  organName: string
  gardenId?: number
  gardenName?: string
  gardenNames?: string
  provinceName: string
  cityName: string
  areaName: string
  createByName: string | null
  salesperson: string
  branchGardenQuantity: number | null
  teacherCount?: number
  studentCount?: number | null
  /** 已绑定家长的学生数 */
  boundStudentCount?: number | null
  healthScore: number
  healthTier: 'A' | 'B' | 'C' | 'D'
  activeTeachers?: number | null
  aiUseCount?: number
  loginCount: number
  zhjxCount: number
  tysgRecordCount: number
  tysgPhotoCount: number
  tysgVideoCount: number
  jncPageCount: number
  jncAiCount: number | null
  gcjlCount: number
  latestFollowUpStatus?: OrganFollowUpStatus
  latestFollowUpTime?: string
  latestFollowUpOperator?: string
  /** 新开园所尚未进入当前周期 T-1 聚合宽表（单园明细补查返回空时的临时占位标记） */
  _unaggregated?: boolean
}

export interface OrganModuleTrendVO {
  statPeriod: string
  loginCount: number
  activeTeachers: number
  zhjxCount: number
  tysgRecordCount: number
  tysgPhotoCount: number
  tysgVideoCount: number
  jncPageCount: number
  gcjlCount: number
  aiUseCount: number
  loginOrganCount?: number
  activeOrganCount?: number
}

/** 用户活跃按日/月/年趋势点视图 */

export interface OrganFunnelVO {
  l1TotalOrgans: number
  l2AuthorizedOrgans: number
  l3LoginOrgans: number
  l4ActiveOrgans: number
  l5DeepOrgans: number
}

export interface TeacherDailyStatVO {
  id?: number
  statDate?: string
  organId?: number
  gardenId?: number
  gardenName?: string
  teacherId?: number
  teacherName?: string
  loginCount?: number
  /** 统计周期内首次/最后登录（yyyy-MM-dd HH:mm:ss） */
  firstLoginTime?: string
  lastActiveTime?: string
  /** 经验估算活跃时长（分钟），非实测，仅供趋势参考 */
  estimatedActiveMinutes?: number
  /** 实测活跃时长（分钟，来自心跳与停留采集，未统计到历史数据为0） */
  realActiveMinutes?: number
  zhjxCount?: number
  tysgRecordCount?: number
  tysgPhotoCount?: number
  tysgVideoCount?: number
  jncPageCount?: number
  gcjlCount?: number
  aiUseCount?: number
  /** 四模块操作量合计（混合口径，量纲不同，不含AI调用） */
  totalOps?: number
  primaryAction?: string
  classNames?: string
}

/** 教师操作时间轴流水项 VO */
export interface TeacherTimelineItemVO {
  actionTime?: string
  appCode?: number
  moduleName?: string
  actionType?: string
  title?: string
  detail?: string
}

/** 家长参与度汇总（行为类指标待埋点，dataStatus=PENDING_TRACKING 时恒为0） */
export interface ParentEngagementVO {
  studentCount?: number
  boundStudentCount?: number
  boundParentCount?: number
  bindRate?: number
  parentVisibleRecordCount?: number
  publishedPageCount?: number
  homeShareCount?: number
  parentMau?: number
  contentViewCount?: number
  interactionCount?: number
  viewRate?: number
  dataStatus?: 'READY' | 'PENDING_TRACKING'
  /** 行为数据来源：BEHAVIOR_LOG=家长端行为埋点；DAILY_ACTIVE=网关日活兜底（仅活跃家长数可信）；NONE=无任何行为数据 */
  behaviorSource?: 'BEHAVIOR_LOG' | 'DAILY_ACTIVE' | 'NONE'
}

/** 家长参与度趋势（行为类字段待埋点，当前恒为0） */
export interface ParentEngagementTrendVO {
  statPeriod?: string
  parentVisibleRecordCount?: number
  publishedPageCount?: number
  homeShareCount?: number
  parentActiveCount?: number
  contentViewCount?: number
}

/** 全盘驾驶舱城市聚合统计 */
export interface CockpitCityItemVO {
  province?: string
  city: string
  total: number
  healthyCount: number
  riskCount: number
  activeCount: number
  totalDeliverables: number
  avgHealth: number
}

/** 全盘驾驶舱四象限精简散点点位 */
export interface CockpitScatterPointVO {
  organId: number
  gardenId?: number
  organName?: string
  gardenName?: string
  provinceName?: string
  cityName?: string
  areaName?: string
  salesperson?: string
  healthScore?: number
  healthTier?: 'A' | 'B' | 'C' | 'D'
  teacherCount?: number
  loginCount?: number
  zhjxCount?: number
  tysgRecordCount?: number
  jncPageCount?: number
  gcjlCount?: number
  aiUseCount?: number
}

/** 全盘3000+园所全量SQL聚合驾驶舱洞察 */
export interface CockpitInsightsVO {
  sampleCount: number
  activeOrgans: number
  globalHealthAvg: number
  activeHealthAvg: number
  totalTysgPhoto: number
  totalTysgVideo: number
  healthySampleSize: number
  riskSampleSize: number
  healthyLoginAvg: number
  riskLoginAvg: number
  healthyZhjxAvg: number
  riskZhjxAvg: number
  healthyTysgAvg: number
  riskTysgAvg: number
  healthyJncAvg: number
  riskJncAvg: number
  healthyGcjlAvg: number
  riskGcjlAvg: number
  healthyAiAvg: number
  riskAiAvg: number
  cities: CockpitCityItemVO[]
  riskOrgans: OrganMatrixRowVO[]
  benchmarkOrgans: OrganMatrixRowVO[]
  scatterPoints: CockpitScatterPointVO[]
}

/** 用户活跃度汇总视图（DAU/WAU/MAU与园所活跃率） */

export type OrganFollowUpStatus = 'PENDING_TRAIN' | 'HOLIDAY' | 'NO_ACCOUNT' | 'ACTIVATED' | 'OTHER'

/** 园所运营跟进记录视图 */
export interface OrganFollowUpVO {
  id: string
  organId: number
  gardenId: number
  status: OrganFollowUpStatus
  operator: string
  remark: string
  createTime: string
  reasonTags?: string[]
  nextVisitDate?: string
}

/** 园所运营跟进记录提交参数 */
export interface OrganFollowUpDTO {
  organId: number
  gardenId?: number
  status: OrganFollowUpStatus
  operator?: string
  remark: string
  reasonTags?: string[]
  nextVisitDate?: string
}

/** 宽表同步执行历史视图 */
export interface SyncHistoryVO {
  syncTime: string
  days: number
  durationMs: number
  status: 'SUCCESS' | 'PARTIAL_FAIL' | 'FAIL'
  operator: string
  errorMessage?: string
}

/** 每小时活跃与登录人数统计视图 */

export interface CoveredGardenVO {
  gardenId: number
  gardenName: string
  organId?: number
  organName?: string
  cityName?: string
  salesperson?: string
  recordCount: number
  pageCount?: number
  classCount: number
  studentCount?: number
  lastRecordDate?: string
}

/** 内容生产与使用单园所覆盖班级明细 */
export interface CoveredGardenClassVO {
  classId: number
  className: string
  recordCount: number
  pageCount?: number
  studentCount?: number
  lastRecordDate?: string
}

/** 高危园所Webhook自动推送配置与状态 */
export interface RiskWebhookConfigVO {
  enabled: boolean
  webhookUrl: string
  configured?: boolean
  lastPushTime?: string
  lastPushStatus?: 'SUCCESS' | 'FAIL'
  lastPushMsg?: string
}

/** 埋点SDK各端采集健康度视图 */
export interface SdkHealthVO {
  appCode: number
  activeUsers: number
  durationMinutes: number
  pageViewCount: number
  pageViewUsers: number
  lastActiveTime?: string
}

/** 实时登录趋势统计 */
export interface OrganLoginTrendVO {
  statPeriod: string
  loginPv: number
  activeTeacherUv: number
}

/** 园长视角可切换分园选项 */

export interface OrganHealthDeltaVO {
  organId: number
  gardenId?: number
  organName?: string
  gardenName?: string
  cityName?: string
  salesperson?: string
  currentScore: number
  prevScore: number
  deltaScore: number
  currentTier?: HealthTier
  prevTier?: HealthTier
  trendType: 'SLIDE' | 'ACTIVATE'
}

/** 单园同城与同规模对标基线视图 */
export interface OrganBenchmarkVO {
  organId?: number
  gardenId?: number
  cityName?: string
  cityAvgHealth?: number
  cityAvgDeliverables?: number
  citySampleSize?: number
  scaleLabel?: string
  scaleAvgHealth?: number
  scaleAvgDeliverables?: number
  scaleSampleSize?: number
}

/** 集团多园横向对比视图 */

export interface JncStyleUsageVO {
  /** 风格ID，为空表示档案未设置风格 */
  styleId?: number | null
  styleName?: string
  /** 风格别名（同一风格名下的模板系列代号，如 A） */
  styleAnotherName?: string
  /** 风格别名序号（同系列内的顺序，从 1 开始） */
  styleAnotherOrd?: number
  /** 使用该风格的档案份数 */
  recordCount?: number
  /** 使用该风格的园所数 */
  gardenCount?: number
  /** 使用该风格的班级数 */
  classCount?: number
  /** 使用该风格的学生数 */
  studentCount?: number
  /** 档案份数占比（百分比，一位小数） */
  ratio?: number
}

/** 成长档案风格使用率-单个学期 */
export interface JncStyleUsageSemesterVO {
  schoolYearId?: number
  /** 1 上学期 / 2 下学期 */
  semesterType?: number
  /** 学期名称，如「2026-2027 上学期」 */
  semesterLabel?: string
  totalRecords?: number
  styledRecords?: number
  styledRate?: number
  gardenCount?: number
  classCount?: number
  /** 已明确设置风格的班级数（按班级口径的份额分母用） */
  styledClassCount?: number
  studentCount?: number
  styleCount?: number
  /** 该学期档案页总数（page_type=0 的正文页） */
  totalPages?: number
  /** 该学期已编辑档案页数（compile_status=1 或 edit_data 非空） */
  editedPages?: number
  /** 该学期 AI 参与生成的档案页数 */
  aiUsedPages?: number
  /** 班均档案页数（档案页总数 / 覆盖班级数） */
  pagesPerClass?: number | null
  /** 档案页完成度（已编辑页 / 档案页总数，百分比） */
  pageCompletionRate?: number | null
  /** 档案页 AI 参与率（AI 参与页 / 档案页总数，百分比） */
  aiPageRate?: number | null
  /** 该学期最近一页档案的生成日期（yyyy-MM-dd） */
  lastPageDate?: string
  /** 园所渗透率（覆盖园所 / 全平台园所，百分比） */
  penetrationRate?: number | null
  /** 班级覆盖率（覆盖班级 / 本学年在册班级，百分比） */
  classCoverageRate?: number | null
  /** 本学年在册班级数 */
  inSchoolClassCount?: number | null
  /** 零档案班级数（本学年在册但该学期无档案） */
  zeroClassCount?: number | null
  /** 沉默园所数（上学期有档案、该学期 0 份） */
  silentGardenCount?: number | null
  /** 学期内最近 8 周每周档案页数 */
  weeklyPageCounts?: number[] | null
  /** 上学期同周窗口每周档案页数 */
  prevWeeklyPageCounts?: number[] | null
  /** 上学期同窗口内的档案页数 */
  prevPeriodPageCount?: number | null
  /** 档案页数较上学期同期的变化百分比 */
  pageDelta?: number | null
  /** 是否当前学期 */
  current?: boolean
  styles?: JncStyleUsageVO[]
}

/** 成长档案风格使用率汇总（累计口径，另含各学期明细） */
export interface JncStyleUsageSummaryVO {
  /** 统计范围内有档案页面的档案份数 */
  totalRecords?: number
  /** 已明确设置风格的档案份数 */
  styledRecords?: number
  /** 风格设置覆盖率（百分比，一位小数） */
  styledRate?: number
  gardenCount?: number
  classCount?: number
  /** 已明确设置风格的班级数（按班级口径的份额分母用） */
  styledClassCount?: number
  studentCount?: number
  /** 在用风格数量（不含未设置风格） */
  styleCount?: number
  /** 档案页总数（全部学期去重） */
  totalPages?: number
  /** 已编辑档案页数（全部学期去重） */
  editedPages?: number
  /** AI 参与生成的档案页数（全部学期去重） */
  aiUsedPages?: number
  /** 班均档案页数 */
  pagesPerClass?: number | null
  /** 档案页完成度（百分比） */
  pageCompletionRate?: number | null
  /** 档案页 AI 参与率（百分比） */
  aiPageRate?: number | null
  /** 最近一页档案的生成日期 */
  lastPageDate?: string
  /** 全平台园所数（渗透率分母） */
  totalGardenCount?: number | null
  /** 统计口径说明 */
  scopeNote?: string
  /** 当前学期标识（学年ID-学期），用于默认选中 */
  currentSemesterKey?: string
  /** 各学期明细，按学年、学期倒序 */
  semesters?: JncStyleUsageSemesterVO[]
  styles?: JncStyleUsageVO[]
}

/** 童影拾光/观察记录学期覆盖-单个学期 */
export interface ModuleSemesterCoverageItemVO {
  schoolYearId?: number
  /** 1 上学期 / 2 下学期 */
  semesterType?: number
  /** 学期名称，如「2026-2027 上学期」 */
  semesterLabel?: string
  /** 该学期记录次数 */
  recordCount?: number
  gardenCount?: number
  classCount?: number
  /** 该学期班均记录次数 */
  perClassAvg?: number
  /** 该学期最近一次记录日期（yyyy-MM-dd） */
  lastRecordDate?: string
  /** 是否当前学期 */
  current?: boolean
  /** 较上学期同期（按开学第 N 周对齐）的变化百分比，无法比较时为空 */
  recordDelta?: number | null
  /** 上学期同窗口内的记录次数 */
  prevPeriodRecordCount?: number | null
  /** 上学期班均记录次数 */
  prevPerClassAvg?: number | null
  /** 园所渗透率（覆盖园所 / 全平台园所，百分比） */
  penetrationRate?: number | null
  /** 班级覆盖率（覆盖班级 / 本学年在册班级，百分比） */
  classCoverageRate?: number | null
  /** 本学年在册班级数 */
  inSchoolClassCount?: number | null
  /** 零记录班级数 */
  zeroClassCount?: number | null
  /** 沉默园所数（上学期有记录、该学期 0 条） */
  silentGardenCount?: number | null
  /** 学期内最近 8 周每周记录数 */
  weeklyRecordCounts?: number[] | null
  /** 上学期同周窗口每周记录数 */
  prevWeeklyRecordCounts?: number[] | null
  /** 童影拾光：在园分享记录数 */
  inGardenCount?: number | null
  /** 童影拾光：在家分享记录数 */
  homeCount?: number | null
  /** 童影拾光：参与教师数 */
  teacherCount?: number | null
  /** 童影拾光：媒体素材总数 */
  mediaCount?: number | null
  /** 童影拾光：照片数 */
  photoCount?: number | null
  /** 童影拾光：视频数 */
  videoCount?: number | null
  /** 童影拾光：每条记录平均媒体数 */
  mediaPerRecord?: number | null
  /** 童影拾光：在园分享占比 */
  inGardenRate?: number | null
  /** 观察记录：家长可见记录数 */
  parentVisibleCount?: number | null
  /** 观察记录：家长可见率 */
  parentVisibleRate?: number | null
  /** 观察记录：AI 已生成记录数 */
  aiAdoptionCount?: number | null
  /** 观察记录：AI 采用率 */
  aiAdoptionRate?: number | null
  /** 覆盖幼儿数（童影拾光按素材圈定幼儿，观察记录按明细关联幼儿，均去重） */
  studentCount?: number | null
  /** 生均记录条数（记录条数 / 覆盖幼儿数） */
  perStudent?: number | null
  /** 观察记录：教师与家长策略均已填写的记录数 */
  strategyFullCount?: number | null
  /** 观察记录：策略完整度 */
  strategyRate?: number | null
}

/** 童影拾光/观察记录学期覆盖统计（累计口径，另含各学期明细） */
export interface ModuleSemesterCoverageVO {
  /** TYSG 童影拾光 / GCJL 观察记录 */
  module?: string
  moduleName?: string
  /** 累计记录次数 */
  recordCount?: number
  gardenCount?: number
  classCount?: number
  /** 累计班均记录次数 */
  perClassAvg?: number
  /** 累计覆盖幼儿数（全部学期去重） */
  studentCount?: number | null
  /** 累计生均记录条数 */
  perStudent?: number | null
  /** 最近一次记录日期（yyyy-MM-dd） */
  lastRecordDate?: string
  /** 当前学期标识（学年ID-学期），用于默认选中 */
  currentSemesterKey?: string
  /** 全平台园所数（渗透率分母） */
  totalGardenCount?: number
  /** 统计口径说明 */
  scopeNote?: string
  /** 各学期明细，按学年、学期倒序 */
  semesters?: ModuleSemesterCoverageItemVO[]
}

/** 新园 30 天冷启动激活里程碑 */
export interface OnboardingMilestoneVO {
  stepKey: 'class_setup' | 'teacher_login' | 'parent_bind_60' | 'first_content' | 'first_zhjx'
  stepLabel: string
  reachedCount: number
  totalCount: number
  rate: number
}

/** 新园冷启动明细行 */
export interface OnboardingGardenRowVO {
  organId: number
  organName: string
  province: string
  city: string
  salesperson: string
  openedAt: string
  openedDays: number
  classSetupDone: boolean
  teacherLoginDone?: boolean
  parentBindDone: boolean
  firstContentDone: boolean
  firstZhjxDone: boolean
  stageStatus: 'ACTIVATED' | 'IN_PROGRESS' | 'LAGGING' | 'STALLED'
}

/** 新园 30 天冷启动激活看板响应 VO */
export interface OrganOnboardingVO {
  totalNewOrgans: number
  day7ActivatedRate: number
  day30FullModuleRate: number
  stalledOrganCount: number
  milestones: OnboardingMilestoneVO[]
  retentionCompare: Array<{
    dayOffset: number
    newOrganRetention: number
    matureOrganRetention: number
  }>
  gardens: OnboardingGardenRowVO[]
}

/** 用户单次会话内的行为事件明细VO */
