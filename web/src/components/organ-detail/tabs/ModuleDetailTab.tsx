import { Segmented, Select, Table, Tag, Tooltip } from 'antd'
import { MODULES } from '../../../constants/modules'
import { CSS_PALETTE } from '../../../constants/theme'
import type { ModuleKey, OrganMatrixRowVO, TeacherDailyStatVO } from '../../../types/statistics'
import { asNumber, displayName, formatNumber, type DetailRow } from '../../../utils/format'
import ZhjxUsageTabs from '../../dashboard/ZhjxUsageTabs'
import { EmptyBlock, SkeletonRows } from '../../ui/StateBlocks'
import { useModuleDetailColumns, useZhjxActivityColumns } from '../columns/contentColumns'

interface ModuleDetailTabProps {
  detailTab: ModuleKey
  organ: OrganMatrixRowVO | null
  startDate?: string
  endDate?: string
  detailRows: DetailRow[]
  activityRows: DetailRow[]
  loading: boolean
  error: string | null
  jncArchiveVersion: 0 | 1 | 2
  onJncArchiveVersionChange: (val: 0 | 1 | 2) => void
  zhjxSubMode: 'rank' | 'detail'
  onZhjxSubModeChange: (val: 'rank' | 'detail') => void
  onSelectTeacher: (teacher: TeacherDailyStatVO) => void
}

/** 园所详情抽屉：四大业务模块明细页签 */
export default function ModuleDetailTab({
  detailTab,
  organ,
  startDate,
  endDate,
  detailRows,
  activityRows,
  loading,
  error,
  jncArchiveVersion,
  onJncArchiveVersionChange,
  zhjxSubMode,
  onZhjxSubModeChange,
  onSelectTeacher,
}: ModuleDetailTabProps) {
  const detailColumns = useModuleDetailColumns(detailTab)
  const activityColumns = useZhjxActivityColumns()

  const ranked =
    detailTab !== 'zhjx' && detailRows.length > 1
      ? detailRows
          .map((row) => {
            const val =
              detailTab === 'tysg'
                ? asNumber(row.recordCount)
                : detailTab === 'jnc'
                  ? asNumber(row.totalPages ?? row.pageCount)
                  : asNumber(row.detailCount ?? row.recordCount)
            return { name: displayName(row), val }
          })
          .sort((a, b) => b.val - a.val)
          .slice(0, 6)
      : []
  const maxVal = Math.max(1, ...ranked.map((r) => r.val))

  return (
    <>
      {detailTab === 'jnc' && (
        <div className="drawer-jnc-filter">
          <span className="drawer-jnc-filter__label">版本</span>
          <Select<0 | 1 | 2>
            size="small"
            value={jncArchiveVersion}
            onChange={onJncArchiveVersionChange}
            style={{ width: 120 }}
            aria-label="成长档案版本筛选"
            options={[
              { label: '全部版本', value: 0 },
              { label: '自定义模式', value: 1 },
              { label: '智能模式', value: 2 },
            ]}
          />
          <Tooltip title="仅统计存在孩子正文页超过 6 页的档案，排除只有初始 6 页、未继续使用的档案">
            <Tag color="processing" style={{ marginInlineEnd: 0 }}>
              深度使用（&gt;6 页）
            </Tag>
          </Tooltip>
        </div>
      )}
      {ranked.length > 0 && (
        <div
          style={{
            padding: 10,
            borderRadius: 'var(--radius-control)',
            border: `1px solid ${CSS_PALETTE.line}`,
          }}
        >
          <div style={{ fontSize: 12, fontWeight: 600, color: CSS_PALETTE.ink, marginBottom: 6 }}>
            班级维度产出 Top 6 横评
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
            {ranked.map((item, idx) => (
              <div
                key={`${item.name}-${idx}`}
                style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}
              >
                <span className="drawer-rank-name" title={item.name}>
                  {item.name}
                </span>
                <div
                  style={{
                    flex: 1,
                    height: 7,
                    borderRadius: 'var(--radius-pill)',
                    background: CSS_PALETTE.lineSoft,
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${(item.val / maxVal) * 100}%`,
                      height: '100%',
                      background: MODULES[detailTab].cssColor,
                    }}
                  />
                </div>
                <strong
                  className="tabular-nums"
                  style={{ width: 48, textAlign: 'right', color: CSS_PALETTE.ink }}
                >
                  {formatNumber(item.val)}
                </strong>
              </div>
            ))}
          </div>
        </div>
      )}
      {loading && detailRows.length === 0 ? (
        <SkeletonRows rows={4} live />
      ) : (
        <Table
          size="small"
          rowKey="_rowKey"
          loading={loading}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          scroll={{ x: 680 }}
          dataSource={detailRows}
          columns={detailColumns}
          locale={{
            emptyText: (
              <EmptyBlock
                title={error ? '明细加载失败' : '暂无明细数据'}
                description={
                  error ? '无法获取当前模块数据，请稍后重试' : '当前模块在该周期内没有可展示的记录'
                }
                compact
              />
            ),
          }}
        />
      )}
      {detailTab === 'zhjx' && (
        <div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8,
              marginBottom: 10,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 600, color: CSS_PALETTE.ink }}>
              {zhjxSubMode === 'rank' ? '热门课程活动排行' : '智慧教学教师/时段/流水明细'}{' '}
              <span style={{ fontSize: 12, fontWeight: 400, color: CSS_PALETTE.muted }}>
                {zhjxSubMode === 'rank' ? '（按点击量排序）' : '（当前园所范围）'}
              </span>
            </div>
            <Segmented
              size="small"
              value={zhjxSubMode}
              onChange={(val) => onZhjxSubModeChange(val as 'rank' | 'detail')}
              options={[
                { label: '课程活动排行', value: 'rank' },
                { label: '教师/时段/流水', value: 'detail' },
              ]}
            />
          </div>
          {zhjxSubMode === 'rank' ? (
            <Table
              size="small"
              rowKey="_rowKey"
              loading={loading}
              pagination={{ pageSize: 10, showSizeChanger: false }}
              scroll={{ x: 680 }}
              dataSource={activityRows}
              columns={activityColumns}
              locale={{
                emptyText: (
                  <EmptyBlock
                    title={error ? '活动排行加载失败' : '暂无课程活动访问记录'}
                    description="切换筛选周期或查看其它模块"
                    compact
                  />
                ),
              }}
            />
          ) : (
            <ZhjxUsageTabs
              active={zhjxSubMode === 'detail'}
              defaultTab="teachers"
              queryParams={{ organId: organ?.organId, gardenId: organ?.gardenId, startDate, endDate }}
              onSelectTeacher={(t) =>
                onSelectTeacher({
                  teacherId: t.teacherId,
                  teacherName: t.teacherName,
                  gardenName: t.gardenName,
                })
              }
            />
          )}
        </div>
      )}
    </>
  )
}
