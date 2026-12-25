import { useMemo } from 'react'
import { Tag } from 'antd'
import { BIZ_TYPE_LABELS } from '../../../constants/modules'
import { displayName, displayText, formatNumber, type DetailRow } from '../../../utils/format'
import type { DrawerTabKey } from '../types'

/** 右对齐数字列构造器 */
export function numColumn(title: string, key: string) {
  return {
    title,
    align: 'right' as const,
    render: (_: unknown, row: DetailRow) => formatNumber(row[key]),
  }
}

/** 按当前模块页签生成明细表列定义 */
export function useModuleDetailColumns(detailTab: DrawerTabKey) {
  return useMemo(() => {
    const period = { title: '周期', dataIndex: 'statPeriod', render: (v: unknown) => displayText(v) }
    const name = {
      title: detailTab === 'zhjx' ? '课程/活动' : '班级',
      render: (_: unknown, row: DetailRow) => displayName(row),
    }
    switch (detailTab) {
      case 'zhjx':
        return [
          period,
          {
            title: '类型',
            render: (_: unknown, row: DetailRow) =>
              displayText(row.bizTypeLabel ?? BIZ_TYPE_LABELS[String(row.bizType ?? '')] ?? row.bizType),
          },
          name,
          numColumn('点击', 'clickCount'),
          numColumn('活跃教师', 'activeTeachers'),
        ]
      case 'tysg':
        return [
          period,
          name,
          numColumn('记录数', 'recordCount'),
          numColumn('在园分享', 'gardenShareCount'),
          numColumn('在家分享', 'homeShareCount'),
          numColumn('照片', 'photoCount'),
          numColumn('视频', 'videoCount'),
          numColumn('素材数', 'totalMediaCount'),
        ]
      case 'jnc':
        return [
          period,
          name,
          {
            title: '版本',
            dataIndex: 'archiveVersion',
            width: 100,
            render: (v: unknown) => {
              const isAuto = Number(v ?? 1) === 2
              return (
                <Tag color={isAuto ? 'blue' : 'processing'} style={{ marginInlineEnd: 0 }}>
                  {isAuto ? '智能模式' : '自定义模式'}
                </Tag>
              )
            },
          },
          numColumn('页数', 'totalPages'),
          numColumn('已编辑', 'editedPages'),
          numColumn('照片', 'photoCount'),
          numColumn('视频', 'videoCount'),
          numColumn('发布批次', 'publishBatches'),
          numColumn('智能次数', 'aiUseCount'),
        ]
      case 'gcjl':
        return [
          period,
          name,
          numColumn('明细数', 'detailCount'),
          numColumn('覆盖学生', 'coveredStudents'),
          numColumn('照片', 'photoCount'),
          numColumn('视频', 'videoCount'),
          numColumn('家长可见', 'parentVisibleCount'),
          numColumn('智能次数', 'aiUseCount'),
        ]
      default:
        return []
    }
  }, [detailTab])
}

/** 生成智慧教学课程活动排行表列定义 */
export function useZhjxActivityColumns() {
  return useMemo(
    () => [
      { title: '周期', dataIndex: 'statPeriod', render: (v: unknown) => displayText(v) },
      { title: '所属课程', render: (_: unknown, r: DetailRow) => displayText(r.courseName) },
      { title: '所属主题', render: (_: unknown, r: DetailRow) => displayText(r.themeName) },
      { title: '活动名称', render: (_: unknown, r: DetailRow) => displayText(r.activityName) },
      {
        title: '类型',
        render: (_: unknown, r: DetailRow) =>
          displayText(BIZ_TYPE_LABELS[String(r.bizType ?? '')] ?? r.bizType),
      },
      numColumn('点击', 'clickCount'),
      numColumn('活跃人数', 'activeUsers'),
    ],
    [],
  )
}
