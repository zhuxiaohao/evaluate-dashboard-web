import { useMemo, useState } from 'react'
import { Alert, Button, Progress, Segmented, Space, Table, Tag } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import type { ClassSummaryVO, PrincipalModuleBoardVO } from '../../types/statistics'
import { CHART_BAR_RADIUS, CSS_PALETTE, hexToRgba } from '../../constants/theme'
import { useChartPalette } from '../../hooks/useChartPalette'
import { asNumber, formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import AnimatedNumber from '../ui/AnimatedNumber'
import ClassPrescriptionCard from './ClassPrescriptionCard'
import { useEChart, type EChartOption } from './echarts'

type BoardTab = 'tysg' | 'gcjl' | 'jnc'

interface PrincipalModuleBoardsProps {
  classRows: ClassSummaryVO[]
  board: PrincipalModuleBoardVO | null
  loading?: boolean
  onSelectClass?: (cls: ClassSummaryVO) => void
}

/** 园长视角三大保教业务模块专属看板（童影拾光 / 观察记录 / 成长档案） */
export function PrincipalModuleBoards({
  classRows,
  board,
  loading,
  onSelectClass,
}: PrincipalModuleBoardsProps) {
  const { palette, tooltip } = useChartPalette()
  const [tab, setTab] = useState<BoardTab>('tysg')

  const tysgAgg = useMemo(() => {
    let records = 0
    let photos = 0
    let videos = 0
    let gardenShare = 0
    let homeShare = 0
    let activeClasses = 0
    for (const c of classRows) {
      records += asNumber(c.tysgRecordCount)
      photos += asNumber(c.tysgPhotoCount)
      videos += asNumber(c.tysgVideoCount)
      gardenShare += asNumber(c.tysgGardenShareCount)
      homeShare += asNumber(c.tysgHomeShareCount)
      if (asNumber(c.tysgRecordCount) > 0) activeClasses += 1
    }
    const coverage = classRows.length > 0 ? Math.round((activeClasses / classRows.length) * 100) : 0
    return { records, photos, videos, gardenShare, homeShare, activeClasses, coverage }
  }, [classRows])

  const gcjlAgg = useMemo(() => {
    let details = 0
    let coveredStudents = 0
    let totalStudents = 0
    let parentVisible = 0
    let aiUse = 0
    let aiPolish = 0
    let aiTeacher = 0
    let aiParent = 0
    for (const c of classRows) {
      details += asNumber(c.gcjlCount)
      coveredStudents += asNumber(c.gcjlCoveredStudents)
      totalStudents += asNumber(c.studentCount)
      parentVisible += asNumber(c.gcjlParentVisibleCount)
      aiUse += asNumber(c.gcjlAiUseCount)
      aiPolish += asNumber(c.gcjlAiPolishCount)
      aiTeacher += asNumber(c.gcjlAiTeacherStrategyCount)
      aiParent += asNumber(c.gcjlAiParentStrategyCount)
    }
    const studentCoverage = totalStudents > 0 ? Math.min(100, (coveredStudents / totalStudents) * 100) : 0
    const visibleRate = details > 0 ? Math.min(100, (parentVisible / details) * 100) : 0
    return {
      details,
      coveredStudents,
      totalStudents,
      studentCoverage,
      parentVisible,
      visibleRate,
      aiUse,
      aiPolish,
      aiTeacher,
      aiParent,
    }
  }, [classRows])

  const jncAgg = useMemo(() => {
    let totalPages = 0
    let editedPages = 0
    let batches = 0
    let aiUse = 0
    for (const c of classRows) {
      totalPages += asNumber(c.jncPageCount)
      editedPages += asNumber(c.jncEditedPages)
      batches += asNumber(c.jncPublishBatches)
      aiUse += asNumber(c.jncAiUseCount)
    }
    const editRate = totalPages > 0 ? Math.min(100, (editedPages / totalPages) * 100) : 0
    return { totalPages, editedPages, editRate, batches, aiUse }
  }, [classRows])

  const chartOption = useMemo<EChartOption | null>(() => {
    if (!board) return null
    if (tab === 'tysg') {
      const rows = board.tysgTrend ?? []
      if (!rows.length) return null
      const periods = rows.map((r) => String(r.statPeriod ?? ''))
      return {
        tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: {
          top: 0,
          left: 'center',
          itemWidth: 10,
          itemHeight: 10,
          textStyle: { color: palette.slate, fontSize: 12 },
        },
        grid: { left: 46, right: 44, top: 56, bottom: 28 },
        xAxis: {
          type: 'category',
          data: periods,
          axisLine: { lineStyle: { color: palette.line } },
          axisLabel: { color: palette.muted, fontSize: 11 },
        },
        yAxis: [
          {
            type: 'value',
            name: '动态数',
            minInterval: 1,
            axisLabel: { color: palette.muted, fontSize: 11 },
            splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
          },
          {
            type: 'value',
            name: '素材数',
            minInterval: 1,
            axisLabel: { color: palette.muted, fontSize: 11 },
            splitLine: { show: false },
          },
        ],
        series: [
          {
            name: '在园分享',
            type: 'bar',
            stack: 'share',
            barMaxWidth: 20,
            itemStyle: { color: palette.teal, borderRadius: [0, 0, 0, 0] },
            data: rows.map((r) => asNumber(r.gardenShareCount)),
          },
          {
            name: '在家上传',
            type: 'bar',
            stack: 'share',
            barMaxWidth: 20,
            itemStyle: { color: palette.brand, borderRadius: CHART_BAR_RADIUS.top },
            data: rows.map((r) => asNumber(r.homeShareCount)),
          },
          {
            name: '照片/视频素材',
            type: 'line',
            yAxisIndex: 1,
            smooth: true,
            itemStyle: { color: palette.warning },
            data: rows.map((r) => asNumber(r.photoCount) + asNumber(r.videoCount)),
          },
        ],
      }
    }

    if (tab === 'gcjl') {
      const rows = board.gcjlTrend ?? []
      if (!rows.length) return null
      const periods = rows.map((r) => String(r.statPeriod ?? ''))
      return {
        tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
        legend: {
          top: 0,
          left: 'center',
          itemWidth: 10,
          itemHeight: 10,
          textStyle: { color: palette.slate, fontSize: 12 },
        },
        grid: { left: 46, right: 20, top: 52, bottom: 28 },
        xAxis: {
          type: 'category',
          data: periods,
          axisLine: { lineStyle: { color: palette.line } },
          axisLabel: { color: palette.muted, fontSize: 11 },
        },
        yAxis: {
          type: 'value',
          name: '篇数',
          minInterval: 1,
          axisLabel: { color: palette.muted, fontSize: 11 },
          splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
        },
        series: [
          {
            name: '观察记录篇数',
            type: 'bar',
            barMaxWidth: 20,
            itemStyle: { color: palette.info, borderRadius: CHART_BAR_RADIUS.top },
            data: rows.map((r) => asNumber(r.detailCount)),
          },
          {
            name: '家长可见篇数',
            type: 'line',
            smooth: true,
            itemStyle: { color: palette.success },
            data: rows.map((r) => asNumber(r.parentVisibleCount)),
          },
          {
            name: 'AI辅教次数',
            type: 'line',
            smooth: true,
            itemStyle: { color: palette.warning },
            data: rows.map((r) => asNumber(r.aiUseCount)),
          },
        ],
      }
    }

    const rows = board.jncTrend ?? []
    if (!rows.length) return null
    const periods = rows.map((r) => String(r.statPeriod ?? ''))
    return {
      tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' } },
      legend: {
        top: 0,
        left: 'center',
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: palette.slate, fontSize: 12 },
      },
      grid: { left: 46, right: 20, top: 52, bottom: 28 },
      xAxis: {
        type: 'category',
        data: periods,
        axisLine: { lineStyle: { color: palette.line } },
        axisLabel: { color: palette.muted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        name: '页数',
        minInterval: 1,
        axisLabel: { color: palette.muted, fontSize: 11 },
        splitLine: { lineStyle: { color: palette.lineSoft, type: 'dashed' } },
      },
      series: [
        {
          name: '新建页数',
          type: 'bar',
          barMaxWidth: 20,
          itemStyle: { color: hexToRgba(palette.brand, 0.35), borderRadius: CHART_BAR_RADIUS.top },
          data: rows.map((r) => asNumber(r.totalPages)),
        },
        {
          name: '已编辑页数',
          type: 'bar',
          barMaxWidth: 20,
          itemStyle: { color: palette.brand, borderRadius: CHART_BAR_RADIUS.top },
          data: rows.map((r) => asNumber(r.editedPages)),
        },
        {
          name: 'AI 评语与分析使用',
          type: 'line',
          smooth: true,
          itemStyle: { color: palette.teal },
          data: rows.map((r) => asNumber(r.aiUseCount)),
        },
        {
          name: '已发布批次',
          type: 'line',
          smooth: true,
          itemStyle: { color: palette.success },
          data: rows.map((r) => asNumber(r.publishBatches)),
        },
      ],
    }
  }, [board, tab, palette, tooltip])

  const chartRef = useEChart(chartOption)

  const silentClasses = useMemo(
    () =>
      classRows
        .filter((c) => asNumber(c.tysgRecordCount) <= 0)
        .map((c) => {
          const director = (c.teachers ?? []).find((t) => t.director === 1)?.teacherName
          const firstTeacher = (c.teachers ?? [])[0]?.teacherName
          const owner = director || firstTeacher || '未配老师'
          return `${c.className || `班级#${c.classId}`}(${owner})`
        }),
    [classRows],
  )

  const jncAvgEditRate = useMemo(() => {
    const total = classRows.reduce((s, c) => s + asNumber(c.jncPageCount), 0)
    const edited = classRows.reduce((s, c) => s + asNumber(c.jncEditedPages), 0)
    return total > 0 ? Math.round((edited / total) * 100) : 70
  }, [classRows])

  const classNameCol = {
    title: '班级',
    dataIndex: 'className',
    key: 'className',
    width: 130,
    render: (val: string, record: ClassSummaryVO) =>
      onSelectClass ? (
        <Button type="link" size="small" className="ui-btn-link-tight" onClick={() => onSelectClass(record)}>
          {val}
        </Button>
      ) : (
        val
      ),
  }

  const tysgColumns: ColumnsType<ClassSummaryVO> = [
    classNameCol,
    {
      title: '动态状态',
      key: 'status',
      width: 96,
      render: (_, r) =>
        r.tysgRecordCount > 0 ? <Tag color="success">已更新</Tag> : <Tag color="warning">沉默班级</Tag>,
    },
    {
      title: '动态数',
      dataIndex: 'tysgRecordCount',
      key: 'tysgRecordCount',
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
    },
    {
      title: '在园 / 在家',
      key: 'share',
      align: 'right',
      render: (_, r) => (
        <span className="tabular-nums">
          {formatNumber(r.tysgGardenShareCount ?? 0)} / {formatNumber(r.tysgHomeShareCount ?? 0)}
        </span>
      ),
    },
    {
      title: '照片 / 视频',
      key: 'media',
      align: 'right',
      render: (_, r) => (
        <span className="tabular-nums">
          {formatNumber(r.tysgPhotoCount)} / {formatNumber(r.tysgVideoCount)}
        </span>
      ),
    },
  ]

  const gcjlColumns: ColumnsType<ClassSummaryVO> = [
    classNameCol,
    {
      title: '幼儿观察覆盖率',
      key: 'coverage',
      width: 190,
      render: (_, r) => {
        const covered = asNumber(r.gcjlCoveredStudents)
        const total = asNumber(r.studentCount)
        const pct = total > 0 ? Math.min(100, Math.round((covered / total) * 100)) : 0
        return (
          <Space size={8} className="ui-w-full">
            <Progress
              aria-label={`${r.className || `班级#${r.classId}`}幼儿覆盖率`}
              percent={pct}
              size="small"
              className="ui-progress-inline"
              showInfo={false}
              strokeColor={pct >= 60 ? CSS_PALETTE.success : CSS_PALETTE.warning}
            />
            <span className="tabular-nums ui-fs-label">
              {covered}/{total} ({pct}%)
            </span>
          </Space>
        )
      },
    },
    {
      title: '观察篇数',
      dataIndex: 'gcjlCount',
      key: 'gcjlCount',
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
    },
    {
      title: '未覆盖幼儿',
      key: 'uncovered',
      align: 'right',
      render: (_, r) => {
        const uncovered = Math.max(0, asNumber(r.studentCount) - asNumber(r.gcjlCoveredStudents))
        return (
          <span className={`tabular-nums ${uncovered > 0 ? 'ui-text-warning' : 'ui-text-success'}`}>
            {formatNumber(uncovered)} 人
          </span>
        )
      },
    },
    {
      title: '带班老师',
      key: 'gcjlTeachers',
      width: 140,
      ellipsis: true,
      render: (_, r) => {
        const names = (r.teachers ?? []).map((t) => t.teacherName).filter(Boolean)
        return names.length > 0 ? names.join('、') : '未配老师'
      },
    },
    {
      title: '家长可见',
      dataIndex: 'gcjlParentVisibleCount',
      key: 'gcjlParentVisibleCount',
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatNumber(v ?? 0)}</span>,
    },
    {
      title: 'AI辅教',
      dataIndex: 'gcjlAiUseCount',
      key: 'gcjlAiUseCount',
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatNumber(v ?? 0)}</span>,
    },
  ]

  const jncColumns: ColumnsType<ClassSummaryVO> = [
    classNameCol,
    {
      title: '档案编辑完成率',
      key: 'editRate',
      width: 190,
      render: (_, r) => {
        const edited = asNumber(r.jncEditedPages)
        const total = asNumber(r.jncPageCount)
        const pct = total > 0 ? Math.min(100, Math.round((edited / total) * 100)) : 0
        return (
          <Space size={8} className="ui-w-full">
            <Progress
              aria-label={`${r.className || `班级#${r.classId}`}成长档案编辑率`}
              percent={pct}
              size="small"
              className="ui-progress-inline"
              showInfo={false}
              strokeColor={pct >= jncAvgEditRate ? CSS_PALETTE.brand : CSS_PALETTE.warning}
            />
            <span className="tabular-nums ui-fs-label">
              {edited}/{total} ({pct}%)
            </span>
          </Space>
        )
      },
    },
    {
      title: '待编辑页数',
      key: 'jncPendingPages',
      align: 'right',
      render: (_, r) => {
        const pendingPages = Math.max(0, asNumber(r.jncPageCount) - asNumber(r.jncEditedPages))
        return (
          <span className={`tabular-nums ${pendingPages > 0 ? 'ui-text-warning' : 'ui-text-success'}`}>
            {formatNumber(pendingPages)} 页
          </span>
        )
      },
    },
    {
      title: '档案总页数',
      dataIndex: 'jncPageCount',
      key: 'jncPageCount',
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
    },
    {
      title: '已发布批次',
      dataIndex: 'jncPublishBatches',
      key: 'jncPublishBatches',
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatNumber(v ?? 0)}</span>,
    },
    {
      title: 'AI 辅助',
      dataIndex: 'jncAiUseCount',
      key: 'jncAiUseCount',
      align: 'right',
      render: (v: number) => <span className="tabular-nums">{formatNumber(v ?? 0)}</span>,
    },
  ]

  return (
    <>
      <div className="cockpit-panel">
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">保教核心模块专项看板</div>
            <div className="cockpit-panel__subtitle">
              切换查看童影拾光、观察记录与成长档案的班级执行深度与周期趋势
            </div>
          </div>
          <Segmented
            value={tab}
            onChange={(v) => setTab(v as BoardTab)}
            options={[
              { label: '童影拾光看板', value: 'tysg' },
              { label: '观察记录看板', value: 'gcjl' },
              { label: '成长档案看板', value: 'jnc' },
            ]}
          />
        </div>

        {tab === 'tysg' && silentClasses.length > 0 && (
          <Alert
            type="warning"
            showIcon
            message={`当前有 ${silentClasses.length} 个沉默班级尚未发布动态`}
            description={`待提醒班级及负责人：${silentClasses.slice(0, 8).join('、')}${silentClasses.length > 8 ? ` 等 ${silentClasses.length} 个班级` : ''}`}
          />
        )}
        <div className="cockpit-telemetry-strip">
          {tab === 'tysg' ? (
            <>
              <div className="cockpit-telemetry-pill">
                <span>动态发布总数</span>
                <strong className="tabular-nums">
                  <AnimatedNumber value={tysgAgg.records} suffix=" 条" />
                </strong>
              </div>
              <div className="cockpit-telemetry-pill">
                <span>照片 / 视频素材</span>
                <strong className="tabular-nums">
                  <AnimatedNumber value={tysgAgg.photos} /> / <AnimatedNumber value={tysgAgg.videos} />
                </strong>
              </div>
              <div className="cockpit-telemetry-pill">
                <span>在园分享 vs 在家上传</span>
                <strong className="tabular-nums ui-text-teal">
                  <AnimatedNumber value={tysgAgg.gardenShare} /> /{' '}
                  <AnimatedNumber value={tysgAgg.homeShare} />
                </strong>
              </div>
              <div className="cockpit-telemetry-pill">
                <span>班级活跃覆盖率</span>
                <strong className="tabular-nums ui-text-brand">
                  <AnimatedNumber value={tysgAgg.coverage} suffix="%" />（{tysgAgg.activeClasses}/
                  {classRows.length} 班）
                </strong>
              </div>
            </>
          ) : tab === 'gcjl' ? (
            <>
              <div className="cockpit-telemetry-pill">
                <span>观察记录总篇数</span>
                <strong className="tabular-nums">
                  <AnimatedNumber value={gcjlAgg.details} suffix=" 篇" />
                </strong>
              </div>
              <div className="cockpit-telemetry-pill">
                <span>幼儿观察覆盖率</span>
                <strong className="tabular-nums ui-text-success">
                  <AnimatedNumber value={gcjlAgg.studentCoverage} decimals={1} suffix="%" />（
                  {formatNumber(gcjlAgg.coveredStudents)}/{formatNumber(gcjlAgg.totalStudents)} 人）
                </strong>
              </div>
              <div className="cockpit-telemetry-pill">
                <span>家长可见率</span>
                <strong className="tabular-nums ui-text-info">
                  <AnimatedNumber value={gcjlAgg.visibleRate} decimals={1} suffix="%" />
                </strong>
              </div>
              <div className="cockpit-telemetry-pill">
                <span>AI专业辅教使用</span>
                <strong className="tabular-nums ui-text-warning">
                  <AnimatedNumber value={gcjlAgg.aiUse} suffix=" 次" />
                </strong>
                <span className="ui-text-muted">
                  润色 {formatNumber(gcjlAgg.aiPolish)} · 师策 {formatNumber(gcjlAgg.aiTeacher)} · 家策{' '}
                  {formatNumber(gcjlAgg.aiParent)}
                </span>
              </div>
            </>
          ) : (
            <>
              <div className="cockpit-telemetry-pill">
                <span>成长档案总页数</span>
                <strong className="tabular-nums">
                  <AnimatedNumber value={jncAgg.totalPages} suffix=" 页" />
                </strong>
              </div>
              <div className="cockpit-telemetry-pill">
                <span>已编辑完成率</span>
                <strong className="tabular-nums ui-text-brand">
                  <AnimatedNumber value={jncAgg.editRate} decimals={1} suffix="%" />（
                  {formatNumber(jncAgg.editedPages)} 页）
                </strong>
              </div>
              <div className="cockpit-telemetry-pill">
                <span>已发布批次</span>
                <strong className="tabular-nums ui-text-success">
                  <AnimatedNumber value={jncAgg.batches} suffix=" 批" />
                </strong>
              </div>
              <div className="cockpit-telemetry-pill">
                <span>AI 评语与分析使用</span>
                <strong className="tabular-nums ui-text-teal">
                  <AnimatedNumber value={jncAgg.aiUse} suffix=" 次" />
                </strong>
              </div>
            </>
          )}
        </div>

        {loading && !board ? (
          <SkeletonRows rows={5} />
        ) : (
          <div className="principal-board-grid">
            <div>
              {chartOption ? (
                <div ref={chartRef} className="principal-board-chart" />
              ) : (
                <EmptyBlock title="选定周期暂无模块趋势数据" compact />
              )}
            </div>
            <div>
              {classRows.length === 0 ? (
                <EmptyBlock title="暂无班级模块明细" compact />
              ) : (
                <Table<ClassSummaryVO>
                  rowKey={(r) => `${tab}-${r.gardenId}-${r.classId}`}
                  size="small"
                  columns={tab === 'tysg' ? tysgColumns : tab === 'gcjl' ? gcjlColumns : jncColumns}
                  dataSource={classRows}
                  scroll={{ x: 'max-content' }}
                  pagination={{ pageSize: 5, showSizeChanger: false }}
                />
              )}
            </div>
          </div>
        )}
      </div>

      <ClassPrescriptionCard rows={classRows} />
    </>
  )
}
