import type { ZhjxActivityVO, ZhjxCourseVO } from '../../types/statistics'
import { asNumber } from '../../utils/format'

/** 归一化智慧教学热门活动行 */
export function normalizeZhjxActivities(rows: Record<string, unknown>[]): ZhjxActivityVO[] {
  return rows.map((item) => ({
    activityId: item.activityId !== undefined ? asNumber(item.activityId) : undefined,
    activityName: typeof item.activityName === 'string' ? item.activityName : undefined,
    courseId: item.courseId !== undefined ? asNumber(item.courseId) : undefined,
    courseName: typeof item.courseName === 'string' ? item.courseName : undefined,
    themeId: item.themeId !== undefined ? asNumber(item.themeId) : undefined,
    themeName: typeof item.themeName === 'string' ? item.themeName : undefined,
    bizType: typeof item.bizType === 'string' ? item.bizType : undefined,
    statPeriod: typeof item.statPeriod === 'string' ? item.statPeriod : undefined,
    clickCount: asNumber(item.clickCount),
    activeUsers: asNumber(item.activeUsers),
    gardenCount: item.gardenCount !== undefined ? asNumber(item.gardenCount) : undefined,
    durationSeconds: item.durationSeconds !== undefined ? asNumber(item.durationSeconds) : undefined,
    lastUseTime: typeof item.lastUseTime === 'string' ? item.lastUseTime : undefined,
  }))
}

/** 归一化智慧教学热门课程行 */
export function normalizeZhjxCourses(rows: Record<string, unknown>[]): ZhjxCourseVO[] {
  return rows.map((item) => ({
    courseId: item.courseId !== undefined ? asNumber(item.courseId) : undefined,
    courseName: typeof item.courseName === 'string' ? item.courseName : undefined,
    clickCount: asNumber(item.clickCount),
    activeUsers: asNumber(item.activeUsers),
    gardenCount: item.gardenCount !== undefined ? asNumber(item.gardenCount) : undefined,
    durationSeconds: item.durationSeconds !== undefined ? asNumber(item.durationSeconds) : undefined,
    lastUseTime: typeof item.lastUseTime === 'string' ? item.lastUseTime : undefined,
    courseViewCount: asNumber(item.courseViewCount),
    activityClickCount: asNumber(item.activityClickCount),
  }))
}
