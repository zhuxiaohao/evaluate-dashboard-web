/** 观察记录月度统计契约（对应 evaluate-gcjl GcjlStatisticsController，issues/125 F-02） */

export interface GcjlTeacherContributionVO {
  teacherName?: string
  count?: number
}

export interface GcjlStudentMonthlyItemVO {
  monthNum?: number
  monthName?: string
  recordCount?: number
  photoCount?: number
  videoCount?: number
  audioCount?: number
  teacherContributions?: GcjlTeacherContributionVO[]
}

export interface GcjlStudentObservationStatVO {
  studentId?: number
  studentName?: string
  className?: string
  totalRecordCount?: number
  photoCount?: number
  videoCount?: number
  audioCount?: number
  monthlyItems?: GcjlStudentMonthlyItemVO[]
}

export interface GcjlTeacherMonthlyItemVO {
  monthNum?: number
  monthName?: string
  publishCount?: number
  studentPersonCount?: number
  photoCount?: number
  videoCount?: number
  audioCount?: number
}

export interface GcjlTeacherPublishStatVO {
  teacherId?: string
  teacherName?: string
  teacherAvatar?: string
  totalPublishCount?: number
  photoCount?: number
  videoCount?: number
  audioCount?: number
  monthlyItems?: GcjlTeacherMonthlyItemVO[]
}
