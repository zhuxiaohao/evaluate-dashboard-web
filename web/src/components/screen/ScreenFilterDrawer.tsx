import { Button, DatePicker, Drawer, Input, Segmented, Select, Space } from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { TIER_LABELS } from '../../constants/copy'
import { SCREEN } from '../../constants/theme'
import type { TimeUnit } from '../../types/statistics'
import { getPresetDateRange } from '../../utils/format'

interface ScreenFilterDrawerProps {
  open: boolean
  onClose: () => void
  timeUnit: TimeUnit
  onTimeUnitChange?: (unit: TimeUnit) => void
  salesperson?: string
  salespersonOptions?: { label: string; value: string }[]
  onSalespersonChange?: (value: string | undefined) => void
  cityInput?: string
  onCityChange?: (value: string, commit: boolean) => void
  organInput?: string
  onOrganChange?: (value: string, commit: boolean) => void
  gardenInput?: string
  onGardenChange?: (value: string, commit: boolean) => void
  healthTier?: 'A' | 'B' | 'C' | 'D'
  onHealthTierChange?: (tier: 'A' | 'B' | 'C' | 'D' | undefined) => void
  dateRange?: [string, string] | null
  onDateRangeChange?: (range: [string, string] | null) => void
  onResetFilters?: () => void
}

/** 运营大屏全局筛选抽屉（从 ScreenView 拆出，见 issues/77 B-3） */
export default function ScreenFilterDrawer({
  open,
  onClose,
  timeUnit,
  onTimeUnitChange,
  salesperson,
  salespersonOptions,
  onSalespersonChange,
  cityInput,
  onCityChange,
  organInput,
  onOrganChange,
  gardenInput,
  onGardenChange,
  healthTier,
  onHealthTierChange,
  dateRange,
  onDateRangeChange,
  onResetFilters,
}: ScreenFilterDrawerProps) {
  return (
    <Drawer
      title={<span style={{ color: SCREEN.text }}>大屏全局筛选</span>}
      open={open}
      onClose={onClose}
      width="min(340px, 100vw)"
      zIndex={1220}
      styles={{
        header: { background: SCREEN.panel, borderBottom: `1px solid ${SCREEN.line}` },
        body: { background: SCREEN.panel, color: SCREEN.text },
      }}
    >
      <Space direction="vertical" size={16} style={{ width: '100%' }}>
        <div>
          <div style={{ fontSize: 12, color: SCREEN.textMuted, marginBottom: 6 }}>
            趋势粒度（仅影响趋势图切片）
          </div>
          <Segmented
            block
            value={timeUnit}
            onChange={(val) => onTimeUnitChange?.(val as TimeUnit)}
            options={[
              { label: '按日', value: 'DAY' },
              { label: '按月', value: 'MONTH' },
              { label: '按年', value: 'YEAR' },
            ]}
          />
        </div>
        <div>
          <div style={{ fontSize: 12, color: SCREEN.textMuted, marginBottom: 6 }}>负责人</div>
          <Select
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="全部负责人"
            style={{ width: '100%' }}
            value={salesperson}
            onChange={(val) => onSalespersonChange?.(val)}
            options={salespersonOptions}
          />
        </div>
        <div>
          <div style={{ fontSize: 12, color: SCREEN.textMuted, marginBottom: 6 }}>城市名称</div>
          <Input
            allowClear
            placeholder="输入城市回车检索"
            value={cityInput}
            onChange={(e) => onCityChange?.(e.target.value, e.target.value === '')}
            onPressEnter={(e) => onCityChange?.(e.currentTarget.value, true)}
          />
        </div>
        <div>
          <div style={{ fontSize: 12, color: SCREEN.textMuted, marginBottom: 6 }}>机构名称</div>
          <Input
            allowClear
            placeholder="输入机构名称回车检索"
            value={organInput}
            onChange={(e) => onOrganChange?.(e.target.value, e.target.value === '')}
            onPressEnter={(e) => onOrganChange?.(e.currentTarget.value, true)}
          />
        </div>
        <div>
          <div style={{ fontSize: 12, color: SCREEN.textMuted, marginBottom: 6 }}>园所名称</div>
          <Input
            allowClear
            placeholder="输入园所名称回车检索"
            value={gardenInput}
            onChange={(e) => onGardenChange?.(e.target.value, e.target.value === '')}
            onPressEnter={(e) => onGardenChange?.(e.currentTarget.value, true)}
          />
        </div>
        <div>
          <div style={{ fontSize: 12, color: SCREEN.textMuted, marginBottom: 6 }}>健康等级</div>
          <Select
            allowClear
            placeholder="全部健康等级"
            style={{ width: '100%' }}
            value={healthTier}
            onChange={(val) => onHealthTierChange?.(val)}
            options={[
              { label: TIER_LABELS.A, value: 'A' },
              { label: TIER_LABELS.B, value: 'B' },
              { label: TIER_LABELS.C, value: 'C' },
              { label: TIER_LABELS.D, value: 'D' },
            ]}
          />
        </div>
        <div>
          <div style={{ fontSize: 12, color: SCREEN.textMuted, marginBottom: 6 }}>
            统计周期（可清空查全量）
          </div>
          <DatePicker.RangePicker
            style={{ width: '100%' }}
            presets={[
              {
                label: '今日',
                value: () => {
                  const [s, e] = getPresetDateRange('today')
                  return [dayjs(s), dayjs(e)]
                },
              },
              {
                label: '近 7 天',
                value: () => {
                  const [s, e] = getPresetDateRange('7d')
                  return [dayjs(s), dayjs(e)]
                },
              },
              {
                label: '近 30 天',
                value: () => {
                  const [s, e] = getPresetDateRange('30d')
                  return [dayjs(s), dayjs(e)]
                },
              },
              {
                label: '本月',
                value: () => {
                  const [s, e] = getPresetDateRange('month')
                  return [dayjs(s), dayjs(e)]
                },
              },
            ]}
            value={
              dateRange && dayjs(dateRange[0]).isValid() && dayjs(dateRange[1]).isValid()
                ? [dayjs(dateRange[0]), dayjs(dateRange[1])]
                : null
            }
            onChange={(dates) => {
              if (dates && dates[0] && dates[1]) {
                onDateRangeChange?.([dates[0].format('YYYY-MM-DD'), dates[1].format('YYYY-MM-DD')])
              } else {
                onDateRangeChange?.(null)
              }
            }}
          />
        </div>
        <Button
          block
          icon={<ReloadOutlined />}
          onClick={() => {
            onResetFilters?.()
            onClose()
          }}
        >
          重置全部筛选
        </Button>
      </Space>
    </Drawer>
  )
}
