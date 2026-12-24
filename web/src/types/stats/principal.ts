export interface PrincipalGardenOptionVO {
  gardenId: number
  gardenName: string
  cityName?: string
}

/** 园长视角当前登录人的机构与分园范围 */
export interface PrincipalScopeVO {
  organId?: number
  organName?: string
  defaultGardenId?: number
  defaultGardenName?: string
  roleLabel?: string
  canSwitchGarden?: boolean
  gardens: PrincipalGardenOptionVO[]
}

/** 班级带班管理老师信息 */
export interface ClassTeacherItemVO {
  classId: number
  teacherId: number
  teacherName: string
  director?: number
}

/** 班级维度保教工作汇总 */
export interface ClassSummaryVO {
  classId: number
  className: string
  stageName?: string
  gardenId: number
  gardenName: string
  studentCount: number
  boundStudentCount: number
  teachers?: ClassTeacherItemVO[]
  tysgRecordCount: number
  tysgGardenShareCount?: number
  tysgHomeShareCount?: number
  tysgPhotoCount: number
  tysgVideoCount: number
  jncPageCount: number
  jncEditedPages?: number
  jncPublishBatches?: number
  jncAiUseCount?: number
  gcjlCount: number
  gcjlCoveredStudents?: number
  gcjlParentVisibleCount?: number
  gcjlAiUseCount?: number
  gcjlAiPolishCount?: number
  gcjlAiTeacherStrategyCount?: number
  gcjlAiParentStrategyCount?: number
  totalOutput: number
}

/** 园长视角三大保教模块趋势看板 */
export interface PrincipalModuleBoardVO {
  tysgTrend: Array<Record<string, unknown>>
  gcjlTrend: Array<Record<string, unknown>>
  jncTrend: Array<Record<string, unknown>>
}

/** 班级下单个幼儿的三模块保教明细 */
export interface ClassStudentStatVO {
  studentId: number
  studentName: string
  classId: number
  className: string
  parentBound: boolean
  tysgRecordCount: number
  tysgPhotoCount: number
  tysgVideoCount: number
  gcjlCount: number
  lastObserveTime?: string
  jncPageCount: number
  jncEditedPages: number
  jncPublishBatches: number
  totalOutput: number
}

/** 园所健康度环期升降预警视图 */

export interface PrincipalGardenCompareVO {
  gardenId: number
  gardenName: string
  cityName?: string
  classCount: number
  teacherCount?: number
  activeTeacherCount?: number
  studentCount?: number
  bindRate?: number
  healthScore?: number
  totalOutput?: number
  tysgRecordCount?: number
  gcjlCount?: number
  jncPageCount?: number
  /** 保教产出相对上一同期的环比百分比（F-04） */
  outputDeltaPct?: number
  /** 健康分相对上一同期的变化（F-04） */
  healthDelta?: number
  /** 环比对比的口径说明，如「近30天 vs 前30天」 */
  compareHint?: string
}

/** 成长档案单个设计风格的使用情况 */
