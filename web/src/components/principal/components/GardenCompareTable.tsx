import { useMemo } from 'react'
import { Button, Space, Table, Tag, Typography } from 'antd'
import type { PrincipalGardenCompareVO } from '../../../types/statistics'
import { formatNumber } from '../../../utils/format'
import { computeGardenCompareAvg } from '../utils/principalMetrics'

const { Text } = Typography

interface GardenCompareTableProps {
  rows: PrincipalGardenCompareVO[]
  selectedGardenId: number | undefined
  onSwitchGarden: (gardenId: number) => void
}

/** 集团园长旗下分园横向对比表 */
export default function GardenCompareTable({
  rows,
  selectedGardenId,
  onSwitchGarden,
}: GardenCompareTableProps) {
  const avg = useMemo(() => computeGardenCompareAvg(rows), [rows])
  if (rows.length <= 1) return null

  return (
    <div className="cockpit-panel">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">旗下分园横向对比</div>
          <div className="cockpit-panel__subtitle">
            共 {rows.length} 所分园 · 点击分园行可直接切换当前查看视角
            {rows[0]?.compareHint ? ` · 环比口径：${rows[0].compareHint}` : ''}
          </div>
        </div>
      </div>
      <Table<PrincipalGardenCompareVO>
        rowKey={(r) => String(r.gardenId)}
        size="small"
        pagination={false}
        dataSource={rows}
        scroll={{ x: 860 }}
        rowClassName={(r) => (r.gardenId === selectedGardenId ? 'ui-row-selected' : '')}
        onRow={(r) => ({ style: { cursor: 'pointer' }, onClick: () => onSwitchGarden(r.gardenId) })}
        columns={[
          {
            title: '分园名称',
            dataIndex: 'gardenName',
            render: (v: string, r) => (
              <Space size={6}>
                <Text strong>{v}</Text>
                {r.gardenId === selectedGardenId && <Tag color="processing">当前</Tag>}
              </Space>
            ),
          },
          { title: '城市', dataIndex: 'cityName', render: (v: string) => v || '—' },
          { title: '班级数', dataIndex: 'classCount', align: 'right' },
          {
            title: '活跃/总教师',
            align: 'right',
            render: (_, r) => `${formatNumber(r.activeTeacherCount)} / ${formatNumber(r.teacherCount)}`,
          },
          {
            title: '家长绑定率',
            dataIndex: 'bindRate',
            align: 'right',
            render: (v: number) => `${Number(v || 0).toFixed(1)}%`,
          },
          {
            title: '健康分',
            dataIndex: 'healthScore',
            align: 'right',
            render: (v: number, r) => (
              <Space size={4}>
                <Tag color={(v ?? 0) >= 60 ? 'success' : 'warning'}>{formatNumber(v)} 分</Tag>
                {r.healthDelta != null && r.healthDelta !== 0 ? (
                  <Tag color={r.healthDelta > 0 ? 'success' : 'error'} style={{ marginInlineEnd: 0 }}>
                    {r.healthDelta > 0 ? '+' : ''}
                    {r.healthDelta}
                  </Tag>
                ) : null}
              </Space>
            ),
          },
          {
            title: '保教产出',
            dataIndex: 'totalOutput',
            align: 'right',
            render: (v: number, r) => (
              <Space size={4}>
                <Text strong>{formatNumber(v)}</Text>
                {r.outputDeltaPct != null && r.outputDeltaPct !== 0 ? (
                  <Tag color={r.outputDeltaPct > 0 ? 'success' : 'error'} style={{ marginInlineEnd: 0 }}>
                    {r.outputDeltaPct > 0 ? '+' : ''}
                    {r.outputDeltaPct.toFixed(1)}%
                  </Tag>
                ) : null}
              </Space>
            ),
          },
          {
            title: '异常提示',
            align: 'left',
            render: (_: unknown, r) => {
              const flags: string[] = []
              if (Number(r.healthScore || 0) < avg.health - 8) flags.push('健康分偏低')
              if (Number(r.bindRate || 0) < avg.bind - 10) flags.push('家长绑定偏弱')
              const teacherRate =
                Number(r.teacherCount || 0) > 0
                  ? (Number(r.activeTeacherCount || 0) / Number(r.teacherCount)) * 100
                  : 0
              if (teacherRate < 50) flags.push('教师活跃不足')
              return flags.length ? (
                <Space size={2} wrap>
                  {flags.map((f) => (
                    <Tag key={f} color="warning" style={{ marginInlineEnd: 0 }}>
                      {f}
                    </Tag>
                  ))}
                </Space>
              ) : (
                <Text type="secondary">正常</Text>
              )
            },
          },
          {
            title: '操作',
            key: 'switchGarden',
            width: 96,
            align: 'center',
            render: (_: unknown, r) => (
              <Button
                size="small"
                type={r.gardenId === selectedGardenId ? 'text' : 'link'}
                disabled={r.gardenId === selectedGardenId}
                onClick={(e) => {
                  e.stopPropagation()
                  onSwitchGarden(r.gardenId)
                }}
              >
                {r.gardenId === selectedGardenId ? '当前分园' : '切换查看'}
              </Button>
            ),
          },
        ]}
      />
    </div>
  )
}
