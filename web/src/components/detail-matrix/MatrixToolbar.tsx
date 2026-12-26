import { Button, Dropdown, Select, Switch, Tooltip } from 'antd'
import { DownloadOutlined } from '@ant-design/icons'
import { SORT_OPTIONS } from '../../constants/copy'
import type { OrganModuleStatsQuery } from '../../types/statistics'

interface MatrixToolbarProps {
  onlyUnfollowed: boolean
  onlyMultiGarden: boolean
  onlyStarred: boolean
  starredCount: number
  healthTier?: 'A' | 'B' | 'C' | 'D'
  sortBy: NonNullable<OrganModuleStatsQuery['sortBy']>
  exporting: string | null
  disableCsv: boolean
  onOnlyUnfollowedChange: (checked: boolean) => void
  onOnlyMultiGardenChange: (checked: boolean) => void
  onOnlyStarredChange: (checked: boolean) => void
  onHealthTierChange: (tier: 'A' | 'B' | 'C' | 'D' | undefined) => void
  onSortByChange: (sortBy: NonNullable<OrganModuleStatsQuery['sortBy']>) => void
  onExportMatrix: () => void
  onExportCsv: () => void
}

/** 园所矩阵顶部筛选开关、排序与导出工具栏 */
export default function MatrixToolbar({
  onlyUnfollowed,
  onlyMultiGarden,
  onlyStarred,
  starredCount,
  healthTier,
  sortBy,
  exporting,
  disableCsv,
  onOnlyUnfollowedChange,
  onOnlyMultiGardenChange,
  onOnlyStarredChange,
  onHealthTierChange,
  onSortByChange,
  onExportMatrix,
  onExportCsv,
}: MatrixToolbarProps) {
  return (
    <div className="matrix-toolbar">
      <div className="matrix-tier-pills" role="group" aria-label="健康等级快捷筛选">
        {(['A', 'B', 'C', 'D'] as const).map((tier) => {
          const active = healthTier === tier
          return (
            <button
              key={tier}
              type="button"
              className={`matrix-tier-pill matrix-tier-pill--${tier.toLowerCase()}${active ? ' matrix-tier-pill--active' : ''}`}
              aria-pressed={active}
              onClick={() => onHealthTierChange(active ? undefined : tier)}
            >
              {tier} 级
            </button>
          )
        })}
      </div>
      <Tooltip title="仅查看尚未登记跟进记录的园所">
        <label className="matrix-toolbar__switch">
          <Switch size="small" checked={onlyUnfollowed} onChange={onOnlyUnfollowedChange} />
          <span>仅看未跟进</span>
        </label>
      </Tooltip>
      <label className="matrix-toolbar__switch">
        <Switch size="small" checked={onlyMultiGarden} onChange={onOnlyMultiGardenChange} />
        <span>仅看多园</span>
      </label>
      <label className="matrix-toolbar__switch">
        <Switch size="small" checked={onlyStarred} onChange={onOnlyStarredChange} />
        <span>仅看关注({starredCount})</span>
      </label>
      <Select
        aria-label="排序方式"
        id="matrix-sort-select"
        className="matrix-toolbar__select matrix-toolbar__select--sort"
        value={sortBy}
        onChange={onSortByChange}
        options={SORT_OPTIONS}
      />
      <Dropdown
        trigger={['click']}
        menu={{
          items: [
            {
              key: 'matrix',
              icon: <DownloadOutlined />,
              label: exporting === 'matrix' ? '正在导出矩阵 Excel…' : '导出矩阵 Excel',
              disabled: exporting === 'matrix',
              onClick: onExportMatrix,
            },
            {
              key: 'csv',
              icon: <DownloadOutlined />,
              label: '导出当前页 CSV',
              disabled: disableCsv,
              onClick: onExportCsv,
            },
          ],
        }}
      >
        <Button
          size="small"
          icon={<DownloadOutlined />}
          loading={exporting === 'matrix'}
          className="matrix-toolbar__export-btn"
        >
          导出
        </Button>
      </Dropdown>
    </div>
  )
}
