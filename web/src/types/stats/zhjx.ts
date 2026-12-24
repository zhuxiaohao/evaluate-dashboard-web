export interface ZhjxActivityVO {
  activityId?: number
  activityName?: string
  courseId?: number
  courseName?: string
  themeId?: number
  themeName?: string
  bizType?: string
  statPeriod?: string
  clickCount?: number
  activeUsers?: number
  gardenCount?: number
  durationSeconds?: number
  lastUseTime?: string
}

/** 智慧教学全平台热门课程排行 VO */
export interface ZhjxCourseVO {
  courseId?: number
  courseName?: string
  clickCount?: number
  activeUsers?: number
  gardenCount?: number
  durationSeconds?: number
  lastUseTime?: string
  courseViewCount?: number
  activityClickCount?: number
}

/** 智慧教学课程/活动使用园所明细 VO */
export interface ZhjxCourseGardenVO {
  organId?: number
  organName?: string
  gardenId?: number
  gardenName?: string
  cityName?: string
  salesperson?: string
  activeTeachers?: number
  courseCount?: number
  clickCount?: number
  coursewareCount?: number
  conversionRate?: number
  depthLabel?: string
  durationSeconds?: number
  lastUseTime?: string
}

/** 智慧教学使用教师明细 VO */
export interface ZhjxCourseTeacherVO {
  userId?: number
  teacherId?: number
  teacherName?: string
  organId?: number
  organName?: string
  gardenId?: number
  gardenName?: string
  courseCount?: number
  clickCount?: number
  coursewareCount?: number
  activeDays?: number
  durationSeconds?: number
  avgDurationSeconds?: number
  firstUseTime?: string
  lastUseTime?: string
  topCourseName?: string
  topActivityName?: string
}

/** 智慧教学诊断总览与转化漏斗 VO */
export interface ZhjxOverviewVO {
  coveredGardens?: number
  totalGardens?: number
  gardenPenetrationRate?: number
  activeTeachers?: number
  avgTeachersPerGarden?: number
  totalClicks?: number
  coursewareClicks?: number
  coursewareRate?: number
  totalDurationSeconds?: number
  validDurationCount?: number
  avgDurationSeconds?: number
  prevClicks?: number
  clickDeltaPct?: number
  prevTeachers?: number
  teacherDeltaPct?: number
  prevDurationSeconds?: number
  durationDeltaPct?: number
  funnel?: {
    courseViews?: number
    themeViews?: number
    activityViews?: number
    coursewareViews?: number
    validDurationUsers?: number
  }
}

/** 智慧教学课程-主题-活动三级内容下钻节点 VO */
export interface ZhjxContentNodeVO {
  rowKey: string
  id: number
  name: string
  sourceType: 'STANDARD' | 'KC' | string
  level: 'COURSE' | 'GRADE_SEMESTER' | 'THEME' | 'ACTIVITY' | string
  gradeCode?: number
  semester?: number
  gradeSemesterLabel?: string
  gardenCount: number
  teacherCount: number
  viewCount: number
  coursewareCount: number
  conversionRate: number
  durationSeconds: number
  avgDurationSeconds: number
  children?: ZhjxContentNodeVO[]
}

/** 智慧教学工作日/周末对比与7×24热力图 VO */
export interface ZhjxHourlyHeatmapVO {
  workdayHourly: ZhjxHourlyVO[]
  weekendHourly: ZhjxHourlyVO[]
  heatmap: {
    weekday: number
    hour: number
    clickCount: number
    activeTeachers: number
    durationSeconds: number
  }[]
}

/** 智慧教学 00~23 时段使用分布 VO */
export interface ZhjxHourlyVO {
  hour: number
  clickCount: number
  activeTeachers: number
  durationSeconds: number
}

/** 智慧教学逐条访问流水 VO */
export interface ZhjxUsageRecordVO {
  id?: number
  behaviorTime?: string
  organId?: number
  organName?: string
  gardenId?: number
  gardenName?: string
  userId?: number
  teacherId?: number
  teacherName?: string
  courseId?: number
  courseName?: string
  themeId?: number
  themeName?: string
  bizId?: number
  bizType?: string
  bizName?: string
  gradeCode?: number
  semester?: number
  durationSeconds?: number
}

/** 智慧教学明细各Tab计数汇总 VO */
export interface ZhjxTabCountsVO {
  gardenTotal?: number
  teacherTotal?: number
  recordTotal?: number
}

/** 园所教师日度行为与时长统计 VO */
