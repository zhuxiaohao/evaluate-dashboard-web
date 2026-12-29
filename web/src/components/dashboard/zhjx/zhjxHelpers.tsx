import type { Dispatch, SetStateAction } from 'react'
import { Button, Space, Tag, Tooltip, type TableProps } from 'antd'
import { BIZ_TYPE_LABELS } from '../../../constants/modules'
import { HEATMAP_BLUE_SCALE, TOOLTIP_INK, hexToRgba, CSS_PALETTE } from '../../../constants/theme'
import {
  buildChartPalette,
  type ChartThemePalette,
  type ChartTooltipConfig,
} from '../../../hooks/useChartPalette'
import type {
  OrganMatrixRowVO,
  ZhjxContentNodeVO,
  ZhjxCourseGardenVO,
  ZhjxCourseTeacherVO,
  ZhjxHourlyHeatmapVO,
  ZhjxHourlyVO,
  ZhjxUsageRecordVO,
} from '../../../types/statistics'
import { asNumber, formatDurationSeconds, formatNumber } from '../../../utils/format'
import type { EChartOption } from '../echarts'

export { formatDurationSeconds }

const WEEKDAY_LABELS = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日']
const DEPTH_TAG_COLORS: Record<string, string> = {
  深度高频: 'success',
  浅层浏览: 'warning',
  偶发尝试: 'default',
}
const GRADE_NAMES: Record<number, string> = {
  0: '托班',
  1: '小班',
  2: '中班',
  3: '大班',
  4: '混龄班',
  [-1]: '未分年段',
}

export function formatGradeSemester(gradeCode?: number, semester?: number): string {
  const grade =
    gradeCode !== undefined && gradeCode !== null
      ? (GRADE_NAMES[gradeCode] ?? `年段${gradeCode}`)
      : '未分年段'
  if (gradeCode === -1 || gradeCode === undefined || gradeCode === null) return grade
  if (semester === 1) return `${grade}上`
  if (semester === 2) return `${grade}下`
  return grade
}

const LIGHT_CHART = buildChartPalette(false)

export function buildZhjxHourlyOption(params: {
  hourly: ZhjxHourlyVO[]
  hourlyHeatmap: ZhjxHourlyHeatmapVO | null
  hourlyViewMode: 'all' | 'workdayWeekend' | 'heatmap'
  isMobile: boolean
  palette?: ChartThemePalette
  tooltip?: ChartTooltipConfig
}): EChartOption {
  const {
    hourly,
    hourlyHeatmap,
    hourlyViewMode,
    isMobile,
    palette = LIGHT_CHART.palette,
    tooltip = LIGHT_CHART.tooltip,
  } = params
  if (hourlyViewMode === 'workdayWeekend' && hourlyHeatmap) {
    const hours = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}:00`)
    const wdClicks = (hourlyHeatmap.workdayHourly || []).map((i) => asNumber(i.clickCount))
    const weClicks = (hourlyHeatmap.weekendHourly || []).map((i) => asNumber(i.clickCount))
    return {
      tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: { top: 0, left: 'center', textStyle: { color: palette.slate, fontSize: 11 } },
      grid: { left: isMobile ? 36 : 44, right: 16, top: 40, bottom: 26 },
      xAxis: {
        type: 'category',
        data: hours,
        axisLabel: { color: palette.muted, fontSize: 11, interval: isMobile ? 3 : 2 },
      },
      yAxis: {
        type: 'value',
        name: '次数',
        axisLabel: { color: palette.muted, fontSize: 11 },
        splitLine: { lineStyle: { color: hexToRgba(palette.lineSoft, 0.7), type: 'dashed' } },
      },
      series: [
        {
          name: '工作日',
          type: 'bar',
          data: wdClicks,
          barMaxWidth: 14,
          itemStyle: { color: palette.brand, borderRadius: [3, 3, 0, 0] },
        },
        {
          name: '周末',
          type: 'bar',
          data: weClicks,
          barMaxWidth: 14,
          itemStyle: { color: palette.warning, borderRadius: [3, 3, 0, 0] },
        },
      ],
    }
  }
  if (hourlyViewMode === 'heatmap' && hourlyHeatmap) {
    const hours = Array.from({ length: 24 }, (_, h) => `${String(h).padStart(2, '0')}`)
    const days = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
    const heatRows = hourlyHeatmap.heatmap || []
    let maxClick = 1
    const points = heatRows.map((p) => {
      const val = asNumber(p.clickCount)
      if (val > maxClick) maxClick = val
      return [asNumber(p.hour), asNumber(p.weekday) - 1, val]
    })
    return {
      tooltip: {
        ...tooltip,
        position: 'top',
        formatter: (params: unknown) => {
          const val = (params as { value?: number[] })?.value || [0, 0, 0]
          const row = heatRows.find((r) => r.hour === val[0] && r.weekday === val[1] + 1)
          return `${WEEKDAY_LABELS[val[1] + 1]} ${String(val[0]).padStart(2, '0')}:00<br/>访问：<strong>${formatNumber(val[2])}</strong> 次<br/>活跃老师：${formatNumber(row?.activeTeachers)} 人<br/>时长：${formatDurationSeconds(row?.durationSeconds)}`
        },
      },
      grid: { left: isMobile ? 38 : 48, right: 16, top: 14, bottom: 28 },
      xAxis: {
        type: 'category',
        data: hours,
        splitArea: { show: true },
        axisLabel: { color: palette.muted, fontSize: 11, interval: isMobile ? 2 : 0 },
      },
      yAxis: {
        type: 'category',
        data: days,
        splitArea: { show: true },
        axisLabel: { color: palette.muted, fontSize: 11 },
      },
      visualMap: { min: 0, max: maxClick, show: false, inRange: { color: [...HEATMAP_BLUE_SCALE] } },
      series: [{ type: 'heatmap', data: points, label: { show: false } }],
    }
  }
  const hours = hourly.map((i) => `${String(i.hour).padStart(2, '0')}:00`)
  const clicks = hourly.map((i) => i.clickCount)
  const minutes = hourly.map((i) => Math.round((i.durationSeconds / 60) * 10) / 10)
  return {
    tooltip: {
      ...tooltip,
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : [params]
        const idx = (list[0] as { dataIndex?: number })?.dataIndex ?? 0
        const row = hourly[idx]
        if (!row) return ''
        return [
          `<div style="font-weight:600;color:${TOOLTIP_INK.title};margin-bottom:4px;">${String(row.hour).padStart(2, '0')}:00 ~ ${String(row.hour).padStart(2, '0')}:59</div>`,
          `<div style="color:${TOOLTIP_INK.body};">访问次数：<strong>${formatNumber(row.clickCount)}</strong> 次</div>`,
          `<div style="color:${TOOLTIP_INK.body};">活跃老师：<strong>${formatNumber(row.activeTeachers)}</strong> 人</div>`,
          `<div style="color:${TOOLTIP_INK.body};">累计时长：<strong>${formatDurationSeconds(row.durationSeconds)}</strong></div>`,
        ].join('')
      },
    },
    legend: {
      top: 0,
      left: 'center',
      itemGap: 18,
      textStyle: { color: palette.slate, fontSize: 11 },
    },
    grid: { left: isMobile ? 36 : 44, right: isMobile ? 38 : 50, top: 46, bottom: 26 },
    xAxis: {
      type: 'category',
      data: hours,
      axisLabel: { color: palette.muted, fontSize: 11, interval: isMobile ? 3 : 2 },
      axisLine: { lineStyle: { color: palette.lineStrong } },
    },
    yAxis: [
      {
        type: 'value',
        name: '次数',
        nameTextStyle: { color: palette.muted, fontSize: 11 },
        axisLabel: { color: palette.muted, fontSize: 11 },
        splitLine: { lineStyle: { color: hexToRgba(palette.lineSoft, 0.7), type: 'dashed' } },
      },
      {
        type: 'value',
        name: '分钟',
        nameTextStyle: { color: palette.muted, fontSize: 11 },
        axisLabel: { color: palette.muted, fontSize: 11 },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: '访问次数',
        type: 'bar',
        data: clicks,
        barMaxWidth: 18,
        itemStyle: { color: palette.info, borderRadius: [3, 3, 0, 0] },
      },
      {
        name: '使用时长(分)',
        type: 'line',
        yAxisIndex: 1,
        smooth: true,
        data: minutes,
        itemStyle: { color: palette.violet },
        lineStyle: { width: 2, color: palette.violet },
      },
    ],
  }
}

export function buildZhjxContentColumns(isMobile: boolean): TableProps<ZhjxContentNodeVO>['columns'] {
  const contentColumns: TableProps<ZhjxContentNodeVO>['columns'] = [
    {
      title: '课程 / 年段学期 / 主题 / 活动',
      dataIndex: 'name',
      width: isMobile ? 230 : 320,
      render: (val: string, r) => (
        <Space size={6} wrap>
          {r.level === 'GRADE_SEMESTER' ? (
            <Tag
              color="geekblue"
              bordered={false}
              style={{ fontSize: 12, fontWeight: 600, marginInlineEnd: 0 }}
            >
              {r.gradeSemesterLabel || val || '-'}
            </Tag>
          ) : (
            <span style={{ fontWeight: r.level === 'COURSE' ? 600 : 400 }}>{val || '-'}</span>
          )}
          {r.level === 'COURSE' && (
            <Tag color={r.sourceType === 'KC' ? 'purple' : 'blue'} bordered={false} style={{ fontSize: 12 }}>
              {r.sourceType === 'KC' ? 'KC教材' : '标准课程'}
            </Tag>
          )}
        </Space>
      ),
    },
    {
      title: '覆盖园所',
      dataIndex: 'gardenCount',
      width: 90,
      align: 'right',
      render: (v) => <span className="tabular-nums">{formatNumber(v)} 园</span>,
    },
    {
      title: '使用老师',
      dataIndex: 'teacherCount',
      width: 90,
      align: 'right',
      render: (v) => <span className="tabular-nums">{formatNumber(v)} 人</span>,
    },
    {
      title: '浏览次数',
      dataIndex: 'viewCount',
      width: 90,
      align: 'right',
      render: (v) => <strong className="tabular-nums">{formatNumber(v)}</strong>,
    },
    {
      title: '课件打开 / 转化率',
      width: 140,
      align: 'right',
      render: (_, r) => (
        <span className="tabular-nums">
          {formatNumber(r.coursewareCount)} /{' '}
          <span style={{ color: CSS_PALETTE.brand }}>{asNumber(r.conversionRate).toFixed(1)}%</span>
        </span>
      ),
    },
    {
      title: '累计时长 / 人均',
      width: 150,
      align: 'right',
      render: (_, r) =>
        asNumber(r.durationSeconds) > 0 ? (
          <span className="tabular-nums">
            {formatDurationSeconds(r.durationSeconds)} / {formatDurationSeconds(r.avgDurationSeconds)}
          </span>
        ) : (
          <Tooltip title="需智慧教学播放端接入停留心跳，当前仅统计打开次数">
            <span style={{ color: CSS_PALETTE.muted }}>—</span>
          </Tooltip>
        ),
    },
  ]
  return contentColumns
}

export function buildZhjxGardenColumns(params: {
  isMobile: boolean
  onSelectOrgan?: (organ: OrganMatrixRowVO) => void
  setFollowTarget: Dispatch<SetStateAction<ZhjxCourseGardenVO | null>>
  setFollowContent: Dispatch<SetStateAction<string>>
}): TableProps<ZhjxCourseGardenVO>['columns'] {
  const { isMobile, onSelectOrgan, setFollowTarget, setFollowContent } = params
  const gardenColumns: TableProps<ZhjxCourseGardenVO>['columns'] = [
    {
      title: '园所 / 所属机构',
      width: isMobile ? 190 : 240,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600, color: CSS_PALETTE.ink }}>{r.gardenName || '-'}</div>
          <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>{r.organName || '-'}</div>
        </div>
      ),
    },
    { title: '城市', dataIndex: 'cityName', width: 95, render: (v) => v || '-' },
    { title: '负责人', dataIndex: 'salesperson', width: 85, render: (v) => v || '未分配' },
    {
      title: '使用老师',
      dataIndex: 'activeTeachers',
      width: 85,
      align: 'right',
      render: (v) => <span className="tabular-nums">{formatNumber(v)} 人</span>,
    },
    {
      title: '访问 / 课件',
      width: 120,
      align: 'right',
      render: (_, r) => (
        <span className="tabular-nums">
          <strong>{formatNumber(r.clickCount)}</strong> / {formatNumber(r.coursewareCount)}
        </span>
      ),
    },
    {
      title: '使用深度',
      width: 120,
      render: (_, r) => (
        <Space size={4}>
          <Tag color={DEPTH_TAG_COLORS[r.depthLabel || '偶发尝试'] || 'default'} bordered={false}>
            {r.depthLabel || '偶发尝试'}
          </Tag>
          <span style={{ fontSize: 12, color: CSS_PALETTE.muted }}>
            {asNumber(r.conversionRate).toFixed(0)}%
          </span>
        </Space>
      ),
    },
    {
      title: '累计时长',
      dataIndex: 'durationSeconds',
      width: 95,
      align: 'right',
      render: (v) =>
        asNumber(v) > 0 ? (
          <span className="tabular-nums">{formatDurationSeconds(v)}</span>
        ) : (
          <Tooltip title="需智慧教学播放端接入停留心跳，当前仅统计打开次数">
            <span style={{ color: CSS_PALETTE.muted }}>—</span>
          </Tooltip>
        ),
    },
    { title: '最近使用', dataIndex: 'lastUseTime', width: 155, render: (v) => v || '-' },
    {
      title: '操作',
      width: onSelectOrgan ? 120 : 70,
      align: 'center' as const,
      render: (_: unknown, r: ZhjxCourseGardenVO) => (
        <Space size={4}>
          {onSelectOrgan && (
            <Button
              type="link"
              size="small"
              style={{ padding: 0 }}
              disabled={!r.organId}
              onClick={() =>
                onSelectOrgan({
                  organId: asNumber(r.organId),
                  organName: r.organName || '',
                  gardenId: r.gardenId,
                  gardenName: r.gardenName,
                  cityName: r.cityName,
                  salesperson: r.salesperson,
                } as OrganMatrixRowVO)
              }
            >
              看园所
            </Button>
          )}
          <Button
            type="link"
            size="small"
            style={{ padding: 0 }}
            disabled={!r.organId}
            onClick={() => {
              setFollowTarget(r)
              setFollowContent('')
            }}
          >
            跟进
          </Button>
        </Space>
      ),
    },
  ]
  return gardenColumns
}

export function buildZhjxTeacherColumns(params: {
  onSelectTeacher?: (teacher: { teacherId: number; teacherName: string; gardenName?: string }) => void
  setTrajectoryTarget: Dispatch<SetStateAction<{ userId: number; userName?: string } | null>>
}): TableProps<ZhjxCourseTeacherVO>['columns'] {
  const { onSelectTeacher, setTrajectoryTarget } = params
  const teacherColumns: TableProps<ZhjxCourseTeacherVO>['columns'] = [
    {
      title: '教师',
      width: 120,
      render: (_, r) =>
        onSelectTeacher && r.teacherId ? (
          <Button
            type="link"
            size="small"
            style={{ padding: 0, fontWeight: 600 }}
            onClick={() =>
              onSelectTeacher({
                teacherId: asNumber(r.teacherId),
                teacherName: r.teacherName || '-',
                gardenName: r.gardenName,
              })
            }
          >
            {r.teacherName || '-'}
          </Button>
        ) : r.userId ? (
          <Button
            type="link"
            size="small"
            style={{ padding: 0, fontWeight: 600 }}
            onClick={() => setTrajectoryTarget({ userId: asNumber(r.userId), userName: r.teacherName })}
          >
            {r.teacherName || '-'}
          </Button>
        ) : (
          <span style={{ fontWeight: 600, color: CSS_PALETTE.ink }}>{r.teacherName || '-'}</span>
        ),
    },
    {
      title: '园所 / 所属机构',
      width: 220,
      render: (_, r) => (
        <div>
          <div style={{ color: CSS_PALETTE.ink }}>{r.gardenName || '-'}</div>
          <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>{r.organName || '-'}</div>
        </div>
      ),
    },
    {
      title: '访问 / 课件',
      width: 110,
      align: 'right',
      render: (_, r) => (
        <span className="tabular-nums">
          <strong>{formatNumber(r.clickCount)}</strong> / {formatNumber(r.coursewareCount)}
        </span>
      ),
    },
    {
      title: '课程 / 天数',
      width: 100,
      align: 'right',
      render: (_, r) => (
        <span className="tabular-nums">
          {formatNumber(r.courseCount)} 门 / {formatNumber(r.activeDays)} 天
        </span>
      ),
    },
    {
      title: '累计 / 人均时长',
      width: 135,
      align: 'right',
      render: (_, r) =>
        asNumber(r.durationSeconds) > 0 ? (
          <span className="tabular-nums">
            {formatDurationSeconds(r.durationSeconds)} / {formatDurationSeconds(r.avgDurationSeconds)}
          </span>
        ) : (
          <Tooltip title="需智慧教学播放端接入停留心跳，当前仅统计打开次数">
            <span style={{ color: CSS_PALETTE.muted }}>—</span>
          </Tooltip>
        ),
    },
    {
      title: '最常使用课程',
      dataIndex: 'topCourseName',
      width: 150,
      ellipsis: true,
      render: (v) => v || '-',
    },
    {
      title: '最近使用活动',
      dataIndex: 'topActivityName',
      width: 150,
      ellipsis: true,
      render: (v) => v || '-',
    },
    { title: '最近使用时间', dataIndex: 'lastUseTime', width: 155, render: (v) => v || '-' },
  ]
  return teacherColumns
}

export function buildZhjxRecordColumns(): TableProps<ZhjxUsageRecordVO>['columns'] {
  const recordColumns: TableProps<ZhjxUsageRecordVO>['columns'] = [
    { title: '使用时间', dataIndex: 'behaviorTime', width: 155 },
    {
      title: '园所 / 教师',
      width: 180,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600, color: CSS_PALETTE.ink }}>{r.teacherName || '-'}</div>
          <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>{r.gardenName || '-'}</div>
        </div>
      ),
    },
    {
      title: '行为',
      dataIndex: 'bizType',
      width: 95,
      render: (v: string) => (
        <Tag color={v === 'ZHJX_DURATION' ? 'purple' : 'blue'}>
          {v === 'ZHJX_DURATION' ? '课件停留' : (BIZ_TYPE_LABELS[v] ?? v ?? '访问')}
        </Tag>
      ),
    },
    {
      title: '课程 / 活动内容',
      ellipsis: true,
      render: (_, r) => (
        <Tooltip title={[r.courseName, r.themeName, r.bizName].filter(Boolean).join(' / ')}>
          <span>
            {r.courseName ? `[${r.courseName}] ` : ''}
            {r.gradeCode !== undefined &&
            r.gradeCode !== null &&
            (r.gradeCode >= 0 || (r.semester ?? 0) > 0) ? (
              <Tag color="geekblue" bordered={false} style={{ fontSize: 12, marginInlineEnd: 4 }}>
                {formatGradeSemester(r.gradeCode, r.semester)}
              </Tag>
            ) : null}
            {r.bizName || r.themeName || '-'}
          </span>
        </Tooltip>
      ),
    },
    {
      title: (
        <Tooltip
          trigger={['hover', 'focus', 'click']}
          title="打开课件等点击事件默认无时长；播放端上报停留心跳后将新增紫色『课件停留』记录显示时长"
        >
          <span tabIndex={0} style={{ cursor: 'help' }}>
            时长 ⓘ
          </span>
        </Tooltip>
      ),
      dataIndex: 'durationSeconds',
      width: 92,
      align: 'right',
      render: (v) => (asNumber(v) > 0 ? formatDurationSeconds(v) : '—'),
    },
  ]
  return recordColumns
}
