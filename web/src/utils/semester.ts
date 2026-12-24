/** 学期标识：学年ID-学期；历史数据学年为空时单独归组，避免与真实学年混淆 */
export const semesterKeyOf = (item: { schoolYearId?: number | null; semesterType?: number | null }) =>
  item.schoolYearId == null
    ? `unassigned-${item.semesterType ?? 0}`
    : `${item.schoolYearId}-${item.semesterType ?? 0}`

export interface SemesterOption {
  value: string
  label: string
  /** 是否当前学期，用于下拉里加「（当前）」 */
  current?: boolean
}

interface SemesterLike {
  schoolYearId?: number | null
  semesterType?: number | null
  semesterLabel?: string
  current?: boolean
}

/**
 * 合并多个接口返回的学期明细，得到区块级共享下拉选项。
 * 三张卡各自只返回「自己表里有数据的学期」，取并集才能保证一个下拉控制三张卡。
 */
export function buildSemesterOptions(sources: Array<SemesterLike[] | undefined>): SemesterOption[] {
  const map = new Map<string, SemesterLike>()
  for (const list of sources) {
    for (const item of list ?? []) {
      const key = semesterKeyOf(item)
      if (!map.has(key)) map.set(key, item)
    }
  }
  const ordered = [...map.entries()].sort((a, b) => {
    const aUnassigned = a[1].schoolYearId == null
    const bUnassigned = b[1].schoolYearId == null
    if (aUnassigned !== bUnassigned) return aUnassigned ? 1 : -1
    if (!aUnassigned && !bUnassigned && a[1].schoolYearId !== b[1].schoolYearId) {
      return (b[1].schoolYearId as number) - (a[1].schoolYearId as number)
    }
    return (b[1].semesterType ?? 0) - (a[1].semesterType ?? 0)
  })
  return ordered.map(([value, item]) => ({
    value,
    label: `${item.semesterLabel ?? '未归属学期'}${item.current ? '（当前）' : ''}`,
    current: item.current,
  }))
}

/** 默认学期：当前学期在有数据的学期里就用它，否则取最新一个学期 */
export function resolveDefaultSemester(options: SemesterOption[], currentKey?: string | null): string {
  if (currentKey && options.some((item) => item.value === currentKey)) return currentKey
  return options[0]?.value ?? 'all'
}
