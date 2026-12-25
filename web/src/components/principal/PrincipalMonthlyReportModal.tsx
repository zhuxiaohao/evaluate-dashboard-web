import { useEffect, useMemo, useState } from 'react'
import { Button, Modal, Tag } from 'antd'
import { PrinterOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import type {
  ClassSummaryVO,
  OrganMatrixRowVO,
  ParentEngagementVO,
  TeacherDailyStatVO,
} from '../../types/statistics'
import { formatNumber } from '../../utils/format'
import '../../styles/print-report.css'

export interface PrincipalMonthlyReportModalProps {
  open: boolean
  gardenName: string
  dateRange: [string, string]
  organRow: OrganMatrixRowVO | null
  classRows: ClassSummaryVO[]
  teacherRows: TeacherDailyStatVO[]
  parentEngagement: ParentEngagementVO | null
  onClose: () => void
}

/** 采集页面已渲染的 ECharts Canvas 快照，避免打印矢量画布空白 */
function captureVisibleChartImages(): string[] {
  if (typeof document === 'undefined') return []
  const imgs: string[] = []
  const canvases = document.querySelectorAll<HTMLCanvasElement>('.principal-shell canvas')
  canvases.forEach((canvas) => {
    if (imgs.length >= 2) return
    if (canvas.width < 120 || canvas.height < 80) return
    try {
      imgs.push(canvas.toDataURL('image/png'))
    } catch {
      // 忽略跨域或空画布快照异常
    }
  })
  return imgs
}

/** 园长端 A4 月度 PDF 报告预览与打印导出弹窗 */
export default function PrincipalMonthlyReportModal({
  open,
  gardenName,
  dateRange,
  organRow,
  classRows,
  teacherRows,
  parentEngagement,
  onClose,
}: PrincipalMonthlyReportModalProps) {
  const [chartImages, setChartImages] = useState<string[]>([])

  useEffect(() => {
    if (!open) return
    setChartImages(captureVisibleChartImages())
  }, [open])

  useEffect(() => {
    return () => {
      document.documentElement.classList.remove('printing-principal-report')
    }
  }, [])

  const teacherCount = organRow?.teacherCount ?? 0
  const activeTeachers = organRow?.activeTeachers ?? 0
  const teacherActiveRate = teacherCount > 0 ? Math.round((activeTeachers / teacherCount) * 100) : 0
  const totalOutput =
    (organRow?.zhjxCount ?? 0) +
    (organRow?.tysgRecordCount ?? 0) +
    (organRow?.jncPageCount ?? 0) +
    (organRow?.gcjlCount ?? 0)
  const gcjlPerTeacher = activeTeachers > 0 ? ((organRow?.gcjlCount ?? 0) / activeTeachers).toFixed(1) : '0.0'
  const parentRate =
    organRow?.studentCount && organRow.studentCount > 0
      ? Math.round(((organRow.boundStudentCount ?? 0) / organRow.studentCount) * 100)
      : 0

  const rankedClasses = useMemo(() => {
    return [...classRows]
      .sort(
        (a, b) =>
          (b.tysgRecordCount ?? 0) +
          (b.jncPageCount ?? 0) +
          (b.gcjlCount ?? 0) -
          ((a.tysgRecordCount ?? 0) + (a.jncPageCount ?? 0) + (a.gcjlCount ?? 0)),
      )
      .slice(0, 15)
  }, [classRows])

  const weakClasses = useMemo(() => {
    return [...rankedClasses]
      .reverse()
      .filter((c) => (c.tysgRecordCount ?? 0) + (c.jncPageCount ?? 0) + (c.gcjlCount ?? 0) <= 5)
      .slice(0, 8)
  }, [rankedClasses])

  const diagnosisText = useMemo(() => {
    const score = organRow?.healthScore ?? 0
    if (score >= 80) {
      return '本周期园所数字化教研应用均衡，教师活跃率与内容产出表现优异，建议沉淀示范班级案例并在全园推广。'
    }
    if (score >= 60) {
      return '本周期园所整体运行平稳，建议围绕薄弱班级开展定向教研督导，持续提升观察记录与家长互动深度。'
    }
    return '本周期园所活跃度偏低，建议优先推动核心班级恢复登录与常态化发动态，并跟进家长绑定覆盖率。'
  }, [organRow?.healthScore])

  const handlePrint = () => {
    const cleanup = () => {
      document.documentElement.classList.remove('printing-principal-report')
    }
    document.documentElement.classList.add('printing-principal-report')
    window.addEventListener('afterprint', cleanup, { once: true })
    window.setTimeout(() => {
      window.print()
      window.setTimeout(cleanup, 1200)
    }, 60)
  }

  return (
    <Modal
      open={open}
      onCancel={onClose}
      width="min(880px, calc(100vw - 24px))"
      title={`${gardenName} · 月度运营 PDF 报告预览`}
      footer={[
        <Button key="close" className="print-hide" onClick={onClose}>
          关闭
        </Button>,
        <Button
          key="print"
          className="print-hide"
          type="primary"
          icon={<PrinterOutlined />}
          onClick={handlePrint}
        >
          打印 / 另存为 PDF
        </Button>,
      ]}
      styles={{ body: { maxHeight: '72vh', overflowY: 'auto' } }}
    >
      <div className="principal-print-sheet">
        <section className="principal-print-page print-avoid-break">
          <div className="principal-print-cover">
            <div>
              <h2 className="principal-print-title">{gardenName} 月度保教运营报告</h2>
              <div className="principal-print-sub">
                统计周期：{dateRange[0]} 至 {dateRange[1]} ｜ 生成时间：{dayjs().format('YYYY-MM-DD HH:mm')}
              </div>
            </div>
            <Tag color="processing">健康分 {formatNumber(organRow?.healthScore ?? 0)}</Tag>
          </div>
          <div className="principal-print-kpis">
            <div className="principal-print-kpi">
              <div className="principal-print-kpi__label">活跃教师率</div>
              <div className="principal-print-kpi__value tabular-nums">{teacherActiveRate}%</div>
              <div className="principal-print-kpi__hint">
                活跃 {formatNumber(activeTeachers)} / 在职 {formatNumber(teacherCount)} 人
              </div>
            </div>
            <div className="principal-print-kpi">
              <div className="principal-print-kpi__label">内容产出总量</div>
              <div className="principal-print-kpi__value tabular-nums">{formatNumber(totalOutput)}</div>
              <div className="principal-print-kpi__hint">
                智慧教学 {formatNumber(organRow?.zhjxCount)} · 拾光 {formatNumber(organRow?.tysgRecordCount)}
              </div>
            </div>
            <div className="principal-print-kpi">
              <div className="principal-print-kpi__label">观察记录人均数</div>
              <div className="principal-print-kpi__value tabular-nums">{gcjlPerTeacher}</div>
              <div className="principal-print-kpi__hint">
                观察记录总数 {formatNumber(organRow?.gcjlCount)} 篇
              </div>
            </div>
            <div className="principal-print-kpi">
              <div className="principal-print-kpi__label">家长绑定率</div>
              <div className="principal-print-kpi__value tabular-nums">{parentRate}%</div>
              <div className="principal-print-kpi__hint">
                已绑定 {formatNumber(organRow?.boundStudentCount)} / {formatNumber(organRow?.studentCount)}{' '}
                名幼儿
              </div>
            </div>
          </div>
          <div className="principal-print-section-title">月度智能诊断评语</div>
          <div className="principal-print-diagnosis">{diagnosisText}</div>
          {chartImages.length > 0 && (
            <div className="principal-print-charts">
              {chartImages.map((src, idx) => (
                <img
                  key={idx}
                  src={src}
                  alt={`运营趋势图快照 ${idx + 1}`}
                  className="principal-print-chart-img"
                />
              ))}
            </div>
          )}
          <div className="principal-print-footer">
            <span>智慧教育运营数据中心</span>
            <span>第 1 / 3 页</span>
          </div>
        </section>

        <section className="principal-print-page print-page-break print-avoid-break">
          <div className="principal-print-section-title">班级活跃度排行</div>
          <table className="principal-print-table">
            <thead>
              <tr>
                <th>班级名称</th>
                <th className="is-num">幼儿数</th>
                <th className="is-num">童影拾光</th>
                <th className="is-num">成长册</th>
                <th className="is-num">观察记录</th>
                <th className="is-num">产出合计</th>
              </tr>
            </thead>
            <tbody>
              {rankedClasses.length === 0 ? (
                <tr>
                  <td colSpan={6}>当前周期暂无班级数据</td>
                </tr>
              ) : (
                rankedClasses.map((cls) => {
                  const sum = (cls.tysgRecordCount ?? 0) + (cls.jncPageCount ?? 0) + (cls.gcjlCount ?? 0)
                  return (
                    <tr key={cls.classId ?? cls.className}>
                      <td>{cls.className || '未命名班级'}</td>
                      <td className="is-num tabular-nums">{formatNumber(cls.studentCount)}</td>
                      <td className="is-num tabular-nums">{formatNumber(cls.tysgRecordCount)}</td>
                      <td className="is-num tabular-nums">{formatNumber(cls.jncPageCount)}</td>
                      <td className="is-num tabular-nums">{formatNumber(cls.gcjlCount)}</td>
                      <td className="is-num tabular-nums">{formatNumber(sum)}</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
          <div className="principal-print-section-title">教师工作量摘要（前 10 位）</div>
          <table className="principal-print-table">
            <thead>
              <tr>
                <th>教师姓名</th>
                <th className="is-num">登录次数</th>
                <th className="is-num">操作合计</th>
                <th className="is-num">观察记录</th>
                <th className="is-num">实测时长(分)</th>
              </tr>
            </thead>
            <tbody>
              {teacherRows.length === 0 ? (
                <tr>
                  <td colSpan={5}>当前周期暂无教师明细</td>
                </tr>
              ) : (
                teacherRows.slice(0, 10).map((t) => (
                  <tr key={`${t.teacherId}-${t.gardenId ?? 0}`}>
                    <td>{t.teacherName || '未命名教师'}</td>
                    <td className="is-num tabular-nums">{formatNumber(t.loginCount)}</td>
                    <td className="is-num tabular-nums">{formatNumber(t.totalOps)}</td>
                    <td className="is-num tabular-nums">{formatNumber(t.gcjlCount)}</td>
                    <td className="is-num tabular-nums">{Number(t.realActiveMinutes ?? 0).toFixed(1)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <div className="principal-print-footer">
            <span>智慧教育运营数据中心</span>
            <span>第 2 / 3 页</span>
          </div>
        </section>

        <section className="principal-print-page print-page-break print-avoid-break">
          <div className="principal-print-section-title">家长互动摘要</div>
          <div className="principal-print-diagnosis">
            绑定幼儿数：
            {formatNumber(parentEngagement?.boundStudentCount ?? organRow?.boundStudentCount ?? 0)} 人 ｜
            家长可见记录：{formatNumber(parentEngagement?.parentVisibleRecordCount ?? 0)} 篇 ｜ 在家分享动态：
            {formatNumber(parentEngagement?.homeShareCount ?? 0)} 条
          </div>
          <div className="principal-print-section-title">需重点关注的薄弱班级</div>
          <table className="principal-print-table">
            <thead>
              <tr>
                <th>班级名称</th>
                <th className="is-num">幼儿数</th>
                <th className="is-num">总产出</th>
                <th>跟进建议</th>
              </tr>
            </thead>
            <tbody>
              {weakClasses.length === 0 ? (
                <tr>
                  <td colSpan={4}>当前无低活跃薄弱班级，保持常态化推进即可。</td>
                </tr>
              ) : (
                weakClasses.map((cls) => {
                  const sum = (cls.tysgRecordCount ?? 0) + (cls.jncPageCount ?? 0) + (cls.gcjlCount ?? 0)
                  return (
                    <tr key={cls.classId ?? cls.className}>
                      <td>{cls.className || '未命名班级'}</td>
                      <td className="is-num tabular-nums">{formatNumber(cls.studentCount)}</td>
                      <td className="is-num tabular-nums">{formatNumber(sum)}</td>
                      <td>建议安排教研组长结对带教，优先完成本周动态发布。</td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
          <div className="principal-print-footer">
            <span>本报告由智慧教育运营数据中心自动生成</span>
            <span>第 3 / 3 页</span>
          </div>
        </section>
      </div>
    </Modal>
  )
}
