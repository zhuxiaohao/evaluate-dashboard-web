import { useMemo, useState } from 'react'
import { Button, Input, Select, Space, Table, Tag, Typography } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import type { ClassSummaryVO, ClassTeacherItemVO } from '../../types/statistics'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import { formatNumber } from '../../utils/format'
import { CSS_PALETTE } from '../../constants/theme'

const { Text } = Typography

interface ClassComparisonCardProps {
  rows: ClassSummaryVO[]
  loading?: boolean
  onSelectTeacher?: (teacherId: number, teacherName: string) => void
  onSelectClass?: (cls: ClassSummaryVO) => void
}

/** 班级维度保教与师资对比看板 */
export function ClassComparisonCard({
  rows,
  loading,
  onSelectTeacher,
  onSelectClass,
}: ClassComparisonCardProps) {
  const [keyword, setKeyword] = useState('')
  const [stageFilter, setStageFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ATTENTION' | 'LOW_BIND' | 'NO_TEACHER'>('ALL')

  const stageOptions = useMemo(() => {
    const set = new Set<string>()
    for (const r of rows) {
      if (r.stageName && r.stageName.trim()) set.add(r.stageName.trim())
    }
    return [{ label: '全部年龄段', value: 'ALL' }, ...Array.from(set).map((s) => ({ label: s, value: s }))]
  }, [rows])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return rows.filter((r) => {
      if (stageFilter !== 'ALL' && (r.stageName || '').trim() !== stageFilter) return false
      if (statusFilter === 'ATTENTION' && r.totalOutput > 0) return false
      if (statusFilter === 'LOW_BIND') {
        const rate = r.studentCount > 0 ? (r.boundStudentCount / r.studentCount) * 100 : 100
        if (!(r.studentCount > 0 && rate < 60)) return false
      }
      if (statusFilter === 'NO_TEACHER' && ((r.teachers?.length ?? 0) > 0 || r.studentCount <= 0)) {
        return false
      }
      if (!kw) return true
      const teacherMatched = (r.teachers ?? []).some((t) => (t.teacherName || '').toLowerCase().includes(kw))
      return (
        (r.className || '').toLowerCase().includes(kw) ||
        (r.gardenName || '').toLowerCase().includes(kw) ||
        teacherMatched
      )
    })
  }, [rows, keyword, stageFilter, statusFilter])

  const benchmarkThreshold = useMemo(() => {
    const active = rows.filter((r) => r.totalOutput > 0).map((r) => r.totalOutput)
    if (active.length === 0) return Number.POSITIVE_INFINITY
    const sorted = [...active].sort((a, b) => b - a)
    const idx = Math.max(0, Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.25) - 1))
    return sorted[idx] ?? Number.POSITIVE_INFINITY
  }, [rows])

  const totalStudents = useMemo(() => rows.reduce((s, r) => s + (r.studentCount || 0), 0), [rows])

  const columns: ColumnsType<ClassSummaryVO> = [
    {
      title: '班级名称',
      dataIndex: 'className',
      key: 'className',
      width: 155,
      fixed: 'left',
      render: (val: string, record) => (
        <div>
          <Text strong>{val || `班级#${record.classId}`}</Text>
          <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>
            {[record.stageName, record.gardenName].filter(Boolean).join(' · ')}
          </div>
        </div>
      ),
    },
    {
      title: '带班管理老师',
      key: 'teachers',
      width: 220,
      render: (_, record) => {
        const list = record.teachers ?? []
        if (list.length === 0) {
          return record.studentCount > 0 ? <Tag color="error">未配老师</Tag> : <Text type="secondary">-</Text>
        }
        return (
          <Space size={[4, 4]} wrap>
            {list.map((t: ClassTeacherItemVO) => (
              <Tag
                key={`${record.classId}-${t.teacherId}`}
                color={t.director === 1 ? 'processing' : 'default'}
                style={{ cursor: onSelectTeacher ? 'pointer' : 'default', marginInlineEnd: 0 }}
                onClick={() => onSelectTeacher?.(t.teacherId, t.teacherName)}
              >
                {t.director === 1 ? `班主任 ${t.teacherName}` : t.teacherName}
              </Tag>
            ))}
          </Space>
        )
      },
    },
    {
      title: '保教状态',
      key: 'badge',
      width: 120,
      render: (_, record) => {
        const bindRate =
          record.studentCount > 0 ? (record.boundStudentCount / record.studentCount) * 100 : 100
        return (
          <Space size={4} wrap>
            {record.totalOutput <= 0 ? (
              <Tag color="warning" style={{ marginInlineEnd: 0 }}>
                待关注
              </Tag>
            ) : record.totalOutput >= benchmarkThreshold ? (
              <Tag color="success" style={{ marginInlineEnd: 0 }}>
                示范班级
              </Tag>
            ) : (
              <Tag color="processing" style={{ marginInlineEnd: 0 }}>
                稳步开展
              </Tag>
            )}
            {record.studentCount > 0 && bindRate < 60 && (
              <Tag color="error" style={{ marginInlineEnd: 0 }}>
                绑定偏低
              </Tag>
            )}
          </Space>
        )
      },
    },
    {
      title: '在班幼儿 / 绑定率',
      key: 'students',
      width: 155,
      sorter: (a, b) => a.studentCount - b.studentCount,
      render: (_, r) => {
        const rate = r.studentCount > 0 ? Math.round((r.boundStudentCount / r.studentCount) * 100) : 0
        return (
          <Space size={4}>
            <span className="tabular-nums">
              {formatNumber(r.studentCount)} 人 · <Text type="secondary">{rate}%</Text>
            </span>
            {onSelectClass && (
              <Button type="link" size="small" style={{ padding: 0 }} onClick={() => onSelectClass(r)}>
                明细
              </Button>
            )}
          </Space>
        )
      },
    },
    {
      title: '童影拾光',
      dataIndex: 'tysgRecordCount',
      key: 'tysgRecordCount',
      width: 96,
      align: 'right',
      sorter: (a, b) => a.tysgRecordCount - b.tysgRecordCount,
      render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
    },
    {
      title: '照片 / 视频',
      key: 'media',
      width: 110,
      align: 'right',
      render: (_, r) => (
        <span className="tabular-nums">
          {formatNumber(r.tysgPhotoCount)} / {formatNumber(r.tysgVideoCount)}
        </span>
      ),
    },
    {
      title: '成长档案(页)',
      dataIndex: 'jncPageCount',
      key: 'jncPageCount',
      width: 110,
      align: 'right',
      sorter: (a, b) => a.jncPageCount - b.jncPageCount,
      render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
    },
    {
      title: '观察记录(篇)',
      dataIndex: 'gcjlCount',
      key: 'gcjlCount',
      width: 110,
      align: 'right',
      sorter: (a, b) => a.gcjlCount - b.gcjlCount,
      render: (v: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
    },
    {
      title: '保教产出合计',
      dataIndex: 'totalOutput',
      key: 'totalOutput',
      width: 118,
      align: 'right',
      defaultSortOrder: 'descend',
      sorter: (a, b) => a.totalOutput - b.totalOutput,
      render: (v: number) => (
        <Text
          strong
          className="tabular-nums"
          style={{ color: v > 0 ? CSS_PALETTE.brand : CSS_PALETTE.muted }}
        >
          {formatNumber(v)}
        </Text>
      ),
    },
  ]

  return (
    <div className="cockpit-panel">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">班级师资与保教对比看板</div>
          <div className="cockpit-panel__subtitle">
            共 {rows.length} 个班级 · 在班幼儿 {formatNumber(totalStudents)} 人 · 点击带班老师可下钻行为流水
          </div>
        </div>
        <div className="class-compare-filters">
          <Select
            aria-label="按班级状态筛选"
            value={statusFilter}
            onChange={(v) => setStatusFilter(v)}
            style={{ minWidth: 132 }}
            options={[
              { label: '全部状态', value: 'ALL' },
              { label: '仅看待关注', value: 'ATTENTION' },
              { label: '仅看绑定偏低', value: 'LOW_BIND' },
              { label: '仅看未配老师', value: 'NO_TEACHER' },
            ]}
          />
          {stageOptions.length > 1 && (
            <Select
              aria-label="按年段筛选"
              value={stageFilter}
              onChange={setStageFilter}
              options={stageOptions}
              style={{ minWidth: 120 }}
            />
          )}
          <Input.Search
            className="class-compare-filters__full"
            allowClear
            placeholder="搜索班级或老师姓名"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            style={{ width: '100%', maxWidth: 220 }}
          />
        </div>
      </div>

      {loading ? (
        <SkeletonRows rows={5} />
      ) : filtered.length === 0 ? (
        <EmptyBlock title="暂无班级保教记录" description="尝试切换分园或放宽统计时间范围" compact />
      ) : (
        <Table<ClassSummaryVO>
          rowKey={(r) => `${r.gardenId}-${r.classId}`}
          size="small"
          columns={columns}
          dataSource={filtered}
          scroll={{ x: 1200 }}
          pagination={{ pageSize: 8, showSizeChanger: false, showTotal: (t) => `共 ${t} 个班级` }}
        />
      )}
    </div>
  )
}
