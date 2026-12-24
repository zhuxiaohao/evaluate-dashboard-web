import { apiClient, type RequestConfig } from '../http'
import type { GcjlStudentObservationStatVO, GcjlTeacherPublishStatVO } from '../../types/stats/gcjl'

const GCJL_STATISTICS_BASE = '/statistics'

/**
 * 查询指定观察记录所属班级的全量幼儿月度观察统计（含学期月份轴与教师贡献明细）。
 * 注意：后端 GcjlStudentStatQueryDTO 必填 recordId（观察记录 ID），需由具体观察记录下钻进入。
 */
export function fetchGcjlStudentMonthlyStats(
  recordId: number,
  config?: RequestConfig,
): Promise<GcjlStudentObservationStatVO[]> {
  return apiClient.get<GcjlStudentObservationStatVO[]>(
    `${GCJL_STATISTICS_BASE}/studentList`,
    { recordId },
    config,
  )
}

/** 查询指定观察记录所属班级的教师月度发布统计（含月份轴与涉及幼儿人次） */
export function fetchGcjlTeacherMonthlyStats(
  recordId: number,
  config?: RequestConfig,
): Promise<GcjlTeacherPublishStatVO[]> {
  return apiClient.get<GcjlTeacherPublishStatVO[]>(
    `${GCJL_STATISTICS_BASE}/teacherList`,
    { recordId },
    config,
  )
}
