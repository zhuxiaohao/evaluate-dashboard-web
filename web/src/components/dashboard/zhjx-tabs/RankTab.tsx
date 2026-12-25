import { Alert, Table } from 'antd'
import type { TableProps } from 'antd'
import type { ZhjxContentNodeVO, ZhjxCourseGardenVO, ZhjxCourseTeacherVO } from '../../../types/statistics'

interface RankTabProps {
  mode: 'content' | 'gardens' | 'teachers'
  contentTree: ZhjxContentNodeVO[]
  contentLoading: boolean
  contentError: string | null
  contentColumns: TableProps<ZhjxContentNodeVO>['columns']
  gardens: ZhjxCourseGardenVO[]
  gardensTotal: number
  gardenPage: number
  gardensLoading: boolean
  gardensError: string | null
  gardenColumns: TableProps<ZhjxCourseGardenVO>['columns']
  onGardenPageChange: (page: number) => void
  teachers: ZhjxCourseTeacherVO[]
  teachersTotal: number
  teacherPage: number
  teachersLoading: boolean
  teachersError: string | null
  teacherColumns: TableProps<ZhjxCourseTeacherVO>['columns']
  onTeacherPageChange: (page: number) => void
}

/** 智慧教学排行类页签（内容结构 / 使用园所 / 使用老师） */
export default function RankTab(props: RankTabProps) {
  if (props.mode === 'content') {
    return props.contentError ? (
      <Alert type="error" showIcon message={props.contentError} />
    ) : (
      <Table<ZhjxContentNodeVO>
        size="small"
        rowKey="rowKey"
        loading={props.contentLoading}
        dataSource={props.contentTree}
        columns={props.contentColumns}
        scroll={{ x: 760 }}
        pagination={{ pageSize: 10, showSizeChanger: false }}
      />
    )
  }
  if (props.mode === 'gardens') {
    return props.gardensError ? (
      <Alert type="error" showIcon message={props.gardensError} />
    ) : (
      <Table
        size="small"
        rowKey={(r) => `${r.organId ?? 0}-${r.gardenId ?? 0}`}
        loading={props.gardensLoading}
        dataSource={props.gardens}
        columns={props.gardenColumns}
        scroll={{ x: 960 }}
        pagination={{
          current: props.gardenPage,
          pageSize: 10,
          total: props.gardensTotal,
          showSizeChanger: false,
          onChange: props.onGardenPageChange,
        }}
      />
    )
  }
  return props.teachersError ? (
    <Alert type="error" showIcon message={props.teachersError} />
  ) : (
    <Table
      size="small"
      rowKey={(r) => `${r.userId ?? 0}`}
      loading={props.teachersLoading}
      dataSource={props.teachers}
      columns={props.teacherColumns}
      scroll={{ x: 980 }}
      pagination={{
        current: props.teacherPage,
        pageSize: 10,
        total: props.teachersTotal,
        showSizeChanger: false,
        onChange: props.onTeacherPageChange,
      }}
    />
  )
}
