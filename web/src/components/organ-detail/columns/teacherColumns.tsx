import { useMemo, type MutableRefObject } from 'react'
import { Button, Tag, Tooltip } from 'antd'
import { CSS_PALETTE } from '../../../constants/theme'
import type { TeacherDailyStatVO } from '../../../types/statistics'
import { asNumber, displayText, formatNumber } from '../../../utils/format'

/** 生成园所教师活跃与行为明细表列定义 */
export function useTeacherColumns(openTimelineRef: MutableRefObject<(teacher: TeacherDailyStatVO) => void>) {
  return useMemo(
    () => [
      {
        title: '教师姓名',
        dataIndex: 'teacherName',
        width: 112,
        fixed: 'left' as const,
        render: (v: unknown, row: TeacherDailyStatVO) => (
          <div>
            <strong style={{ color: CSS_PALETTE.ink }}>{displayText(v)}</strong>
            {row.gardenName && (
              <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>{displayText(row.gardenName)}</div>
            )}
          </div>
        ),
      },
      {
        title: '登录次数',
        dataIndex: 'loginCount',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.loginCount) - asNumber(b.loginCount),
        render: (v: unknown) => (
          <span style={{ color: CSS_PALETTE.info, fontWeight: 600 }}>{formatNumber(v)} 次</span>
        ),
      },
      {
        title: (
          <Tooltip title="基于前端与小程序真实交互心跳及页面停留实测累计，未统计到历史数据记为 0 分钟">
            <span style={{ whiteSpace: 'nowrap' }}>实测活跃时长 ⓘ</span>
          </Tooltip>
        ),
        dataIndex: 'realActiveMinutes',
        width: 132,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.realActiveMinutes) - asNumber(b.realActiveMinutes),
        render: (v: unknown, row: TeacherDailyStatVO) => {
          const m = asNumber(v)
          return (
            <Tooltip title={`经验估算参考：${formatNumber(row.estimatedActiveMinutes)} 分钟`}>
              <Tag color={m >= 30 ? 'success' : m > 0 ? 'blue' : 'default'}>{m} 分钟</Tag>
            </Tooltip>
          )
        },
      },
      {
        title: '操作合计',
        dataIndex: 'totalOps',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) => asNumber(a.totalOps) - asNumber(b.totalOps),
        render: (v: unknown) => <strong>{formatNumber(v)}</strong>,
      },
      {
        title: '观察记录',
        dataIndex: 'gcjlCount',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.gcjlCount) - asNumber(b.gcjlCount),
        render: (v: unknown) => formatNumber(v),
      },
      {
        title: '童影拾光',
        dataIndex: 'tysgRecordCount',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.tysgRecordCount) - asNumber(b.tysgRecordCount),
        render: (v: unknown, row: TeacherDailyStatVO) => (
          <Tooltip
            title={`照片 ${formatNumber(row.tysgPhotoCount)} · 视频 ${formatNumber(row.tysgVideoCount)}`}
          >
            <span>{formatNumber(v)}</span>
          </Tooltip>
        ),
      },
      {
        title: '成长档案',
        dataIndex: 'jncPageCount',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.jncPageCount) - asNumber(b.jncPageCount),
        render: (v: unknown) => formatNumber(v),
      },
      {
        title: '智慧教学',
        dataIndex: 'zhjxCount',
        width: 96,
        align: 'right' as const,
        sorter: (a: TeacherDailyStatVO, b: TeacherDailyStatVO) =>
          asNumber(a.zhjxCount) - asNumber(b.zhjxCount),
        render: (v: unknown) => formatNumber(v),
      },
      {
        title: '智能辅教',
        dataIndex: 'aiUseCount',
        width: 84,
        align: 'right' as const,
        render: (v: unknown) => formatNumber(v),
      },
      {
        title: '最近活跃',
        dataIndex: 'lastActiveTime',
        width: 102,
        render: (v: unknown) => (
          <span style={{ fontSize: 12.5, color: CSS_PALETTE.slate }}>
            {typeof v === 'string' && v ? v.slice(0, 10) : '-'}
          </span>
        ),
      },
      {
        title: '主要操作',
        dataIndex: 'primaryAction',
        width: 116,
        render: (v: unknown) => {
          const text = displayText(v)
          const isDoc = text.includes('观察')
          const isTysg = text.includes('童影拾光') || text.includes('手工')
          return isDoc ? (
            <Tag className="tag--teal">{text}</Tag>
          ) : (
            <Tag color={isTysg ? 'geekblue' : 'default'}>{text}</Tag>
          )
        },
      },
      {
        title: '操作',
        width: 86,
        fixed: 'right' as const,
        align: 'center' as const,
        render: (_: unknown, row: TeacherDailyStatVO) => (
          <Button size="small" type="link" onClick={() => openTimelineRef.current(row)}>
            行为流水
          </Button>
        ),
      },
    ],
    [openTimelineRef],
  )
}
