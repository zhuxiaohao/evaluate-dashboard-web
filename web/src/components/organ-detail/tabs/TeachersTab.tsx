import { useState, type MutableRefObject } from 'react'
import { Button, Input, Space, Table, message } from 'antd'
import { DownloadOutlined } from '@ant-design/icons'
import { getAuthToken } from '../../../api/http'
import { exportTeacherDailyStats } from '../../../api/statistics'
import { CSS_PALETTE } from '../../../constants/theme'
import type { OrganMatrixRowVO, TeacherDailyStatVO, TimeUnit } from '../../../types/statistics'
import { downloadBlob, exportFilename } from '../../../utils/download'
import { formatNumber, messageOf } from '../../../utils/format'
import { EmptyBlock, SkeletonRows } from '../../ui/StateBlocks'
import { useTeacherColumns } from '../columns/teacherColumns'

interface TeachersTabProps {
  organ: OrganMatrixRowVO | null
  timeUnit: TimeUnit
  startDate?: string
  endDate?: string
  teacherRows: TeacherDailyStatVO[]
  teacherTotal: number
  teacherPageNum: number
  teacherLoading: boolean
  teacherSearchInput: string
  teacherSearchName: string
  error: string | null
  onSearchInputChange: (val: string) => void
  onSearchCommit: (val: string) => void
  onPageChange: (page: number) => void
  openTimelineRef: MutableRefObject<(teacher: TeacherDailyStatVO) => void>
}

/** 园所详情抽屉：教师活跃与行为明细页签 */
export default function TeachersTab({
  organ,
  timeUnit,
  startDate,
  endDate,
  teacherRows,
  teacherTotal,
  teacherPageNum,
  teacherLoading,
  teacherSearchInput,
  teacherSearchName,
  error,
  onSearchInputChange,
  onSearchCommit,
  onPageChange,
  openTimelineRef,
}: TeachersTabProps) {
  const [exporting, setExporting] = useState(false)
  const teacherColumns = useTeacherColumns(openTimelineRef)

  const handleExport = () => {
    if (!getAuthToken()) {
      message.warning('导出教师行为明细需登录平台账号')
      return
    }
    setExporting(true)
    void exportTeacherDailyStats({
      organId: organ?.organId,
      gardenId: organ?.gardenId,
      startDate,
      endDate,
      timeUnit,
      teacherName: teacherSearchName || undefined,
    })
      .then((blob) =>
        downloadBlob(
          blob,
          exportFilename(`${organ?.gardenName || organ?.organName || '园所'}-教师行为明细`, 'xlsx'),
        ),
      )
      .then(() => message.success('教师行为明细导出已开始下载'))
      .catch((err: unknown) => message.error(messageOf(err) || '导出教师明细失败'))
      .finally(() => setExporting(false))
  }

  return (
    <div>
      <div
        style={{
          fontSize: 13,
          fontWeight: 600,
          color: CSS_PALETTE.ink,
          marginBottom: 8,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 8,
        }}
      >
        <span>
          全园教师多模块操作与时长明细{' '}
          <span style={{ fontSize: 12, fontWeight: 400, color: CSS_PALETTE.muted }}>
            （共 {formatNumber(teacherTotal)} 名教师）
          </span>
        </span>
        <Space size={6} wrap>
          <Input.Search
            allowClear
            size="small"
            placeholder="搜索教师姓名"
            value={teacherSearchInput}
            onChange={(e) => {
              const val = e.target.value
              onSearchInputChange(val)
              if (!val) onSearchCommit('')
            }}
            onSearch={(val) => onSearchCommit(val.trim())}
            style={{ width: '100%', maxWidth: 180 }}
          />
          <Button size="small" icon={<DownloadOutlined />} loading={exporting} onClick={handleExport}>
            导出 Excel
          </Button>
        </Space>
      </div>
      {teacherLoading && teacherRows.length === 0 ? (
        <SkeletonRows rows={4} live />
      ) : (
        <Table
          size="small"
          rowKey={(row, idx) => `${row.teacherId ?? 't'}-${idx}`}
          loading={teacherLoading}
          pagination={{
            current: teacherPageNum,
            pageSize: 10,
            total: teacherTotal,
            showSizeChanger: false,
            onChange: onPageChange,
          }}
          scroll={{ x: 1220 }}
          dataSource={teacherRows}
          columns={teacherColumns}
          locale={{
            emptyText: (
              <EmptyBlock
                title={error ? '教师明细加载失败' : '暂无教师活跃明细'}
                description={
                  error
                    ? '无法获取该周期的教师数据，请切换页签或稍后重试'
                    : '选定周期内该园所暂无教师产生操作流水'
                }
                compact
              />
            ),
          }}
        />
      )}
    </div>
  )
}
