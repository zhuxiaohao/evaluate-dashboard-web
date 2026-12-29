import { useState } from 'react'
import {
  Badge,
  Button,
  DatePicker,
  Drawer,
  Input,
  Popover,
  Segmented,
  Select,
  Space,
  Tag,
  Tooltip,
} from 'antd'
import { CalendarOutlined, FilterOutlined, ReloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { TIER_LABELS } from '../constants/copy'
import type { ViewFilterCapabilities } from '../constants/nav'
import { useIsSmallScreen } from '../hooks/useMediaQuery'
import type { TimeUnit } from '../types/statistics'
import { getPresetDateRange, type PresetDateRangeKind } from '../utils/format'

const QUICK_RANGE_OPTIONS: Array<{ key: PresetDateRangeKind; label: string }> = [
  { key: 'today', label: '今日' },
  { key: '7d', label: '近7天' },
  { key: '30d', label: '近30天' },
  { key: 'semester', label: '本学期' },
]

const DESKTOP_RANGE_PRESETS = [
  {
    label: '今日',
    value: () => {
      const [s, e] = getPresetDateRange('today')
      return [dayjs(s), dayjs(e)] as [dayjs.Dayjs, dayjs.Dayjs]
    },
  },
  {
    label: '近 7 天',
    value: () => {
      const [s, e] = getPresetDateRange('7d')
      return [dayjs(s), dayjs(e)] as [dayjs.Dayjs, dayjs.Dayjs]
    },
  },
  {
    label: '近 30 天',
    value: () => {
      const [s, e] = getPresetDateRange('30d')
      return [dayjs(s), dayjs(e)] as [dayjs.Dayjs, dayjs.Dayjs]
    },
  },
  {
    label: '本月',
    value: () => {
      const [s, e] = getPresetDateRange('month')
      return [dayjs(s), dayjs(e)] as [dayjs.Dayjs, dayjs.Dayjs]
    },
  },
  {
    label: '本学期',
    value: () => {
      const [s, e] = getPresetDateRange('semester')
      return [dayjs(s), dayjs(e)] as [dayjs.Dayjs, dayjs.Dayjs]
    },
  },
]

export interface ActiveFilter {
  key: string
  label: string
  onClear: () => void
}

interface FilterBarProps {
  salesperson?: string
  salespersonOptions: { label: string; value: string }[]
  onSalespersonChange: (value?: string) => void

  cityInput: string
  onCityChange: (value: string, commit: boolean) => void

  dateRange: [string, string] | null
  onDateRangeChange: (range: [string, string] | null) => void
  resetKey: number

  timeUnit: TimeUnit
  onTimeUnitChange: (value: TimeUnit) => void

  organInput: string
  onOrganChange: (value: string, commit: boolean) => void

  gardenInput: string
  onGardenChange: (value: string, commit: boolean) => void

  healthTier?: 'A' | 'B' | 'C' | 'D'
  onHealthTierChange?: (tier: 'A' | 'B' | 'C' | 'D' | undefined) => void

  activeFilters: ActiveFilter[]
  onReset: () => void
  loading: boolean
  /** 紧凑模式：只保留高频筛选，其余收进「更多筛选」抽屉 */
  compact?: boolean
  /** 受控的高级筛选抽屉开关状态 */
  advancedOpen?: boolean
  /** 高级筛选抽屉开关状态变化回调 */
  onAdvancedOpenChange?: (open: boolean) => void
  /** 当前视图支持的筛选维度，未声明时默认全部支持 */
  capabilities?: ViewFilterCapabilities
}

const DEFAULT_CAPABILITIES: ViewFilterCapabilities = { dateRange: true, timeUnit: true, healthTier: true }
const PAGE_WINDOW_HINT = '当前视图使用页内观察窗口'

export default function FilterBar({
  salesperson,
  salespersonOptions,
  onSalespersonChange,
  cityInput,
  onCityChange,
  dateRange,
  onDateRangeChange,
  resetKey,
  timeUnit,
  onTimeUnitChange,
  organInput,
  onOrganChange,
  gardenInput,
  onGardenChange,
  healthTier,
  onHealthTierChange,
  activeFilters,
  onReset,
  loading: _loading,
  compact = false,
  advancedOpen: controlledAdvancedOpen,
  onAdvancedOpenChange,
  capabilities = DEFAULT_CAPABILITIES,
}: FilterBarProps) {
  const dateRangeEnabled = capabilities.dateRange !== false
  const timeUnitEnabled = capabilities.timeUnit !== false
  const healthTierEnabled = capabilities.healthTier !== false
  const isSmallScreen = useIsSmallScreen()
  const [innerAdvancedOpen, setInnerAdvancedOpen] = useState(false)
  const [dateOpen, setDateOpen] = useState(false)
  const advancedOpen = controlledAdvancedOpen ?? innerAdvancedOpen
  const setAdvancedOpen = (next: boolean) => {
    if (controlledAdvancedOpen === undefined) setInnerAdvancedOpen(next)
    onAdvancedOpenChange?.(next)
  }
  /** 仅展示当前视图真正生效的筛选条件 */
  const visibleActiveFilters = activeFilters.filter((filter) => {
    if (filter.key === 'date') return dateRangeEnabled
    if (filter.key === 'unit') return timeUnitEnabled
    if (filter.key === 'tier') return healthTierEnabled
    return true
  })
  /** 判断当前是否存在已生效筛选或搜索词 */
  const hasAnyFilter = visibleActiveFilters.length > 0 || Boolean(gardenInput.trim())

  const resetButton = (
    <Tooltip title="清空全部筛选条件">
      <Button
        type="text"
        size="small"
        className="filter-reset-btn"
        icon={<ReloadOutlined />}
        onClick={onReset}
        aria-label="清空筛选"
      >
        <span className="filter-reset-btn__text">清空筛选</span>
      </Button>
    </Tooltip>
  )

  const activePresetKey = QUICK_RANGE_OPTIONS.find((preset) => {
    const [s, e] = getPresetDateRange(preset.key)
    return Boolean(dateRange && dateRange[0] === s && dateRange[1] === e)
  })?.key
  const isCustomDateActive = !activePresetKey && Boolean(dateRange?.[0] && dateRange?.[1])
  const rangeDisplayLabel =
    dateRange?.[0] && dateRange?.[1] ? `${dateRange[0].slice(5)} ~ ${dateRange[1].slice(5)}` : '全部日期'
  const advancedCount = [
    salesperson,
    cityInput.trim(),
    organInput.trim(),
    healthTierEnabled ? healthTier : '',
    timeUnitEnabled && timeUnit !== 'DAY' ? timeUnit : '',
  ].filter(Boolean).length

  if (compact) {
    return (
      <>
        <div className="filter-inline">
          {dateRangeEnabled ? (
            <>
              <Segmented
                className="filter-inline__presets"
                size="small"
                aria-label="快捷日期范围"
                value={activePresetKey}
                onChange={(value) => {
                  if (!value) return
                  onDateRangeChange(getPresetDateRange(value as PresetDateRangeKind))
                }}
                options={QUICK_RANGE_OPTIONS.map((p) => ({ label: p.label, value: p.key }))}
              />
              <Popover
                trigger="click"
                placement="bottomLeft"
                open={dateOpen}
                onOpenChange={setDateOpen}
                content={
                  <div className="filter-date-popover">
                    {isSmallScreen ? (
                      <Space direction="vertical" size={8} style={{ width: '100%' }}>
                        <DatePicker
                          key={`s-${resetKey}`}
                          id="filter-quick-start-date"
                          aria-label="开始日期"
                          placeholder="开始日期"
                          style={{ width: '100%' }}
                          value={dateRange?.[0] ? dayjs(dateRange[0]) : null}
                          onChange={(_, str) => {
                            const start = typeof str === 'string' ? str : ''
                            if (!start) {
                              onDateRangeChange(null)
                              return
                            }
                            const end = dateRange?.[1] && dateRange[1] >= start ? dateRange[1] : start
                            onDateRangeChange([start, end])
                          }}
                        />
                        <DatePicker
                          key={`e-${resetKey}`}
                          id="filter-quick-end-date"
                          aria-label="结束日期"
                          placeholder="结束日期"
                          style={{ width: '100%' }}
                          value={dateRange?.[1] ? dayjs(dateRange[1]) : null}
                          onChange={(_, str) => {
                            const end = typeof str === 'string' ? str : ''
                            if (!end) {
                              onDateRangeChange(null)
                              return
                            }
                            const start = dateRange?.[0] && dateRange[0] <= end ? dateRange[0] : end
                            onDateRangeChange([start, end])
                            setDateOpen(false)
                          }}
                        />
                      </Space>
                    ) : (
                      <DatePicker.RangePicker
                        key={resetKey}
                        aria-label="自定义统计周期"
                        id={{ start: 'filter-quick-start-date', end: 'filter-quick-end-date' }}
                        presets={DESKTOP_RANGE_PRESETS}
                        value={
                          dateRange?.[0] && dateRange?.[1] ? [dayjs(dateRange[0]), dayjs(dateRange[1])] : null
                        }
                        onChange={(_, dateStrings) => {
                          const hasFullRange = Boolean(dateStrings[0] && dateStrings[1])
                          onDateRangeChange(hasFullRange ? [dateStrings[0], dateStrings[1]] : null)
                          if (hasFullRange) setDateOpen(false)
                        }}
                        placeholder={['开始日期', '结束日期']}
                      />
                    )}
                  </div>
                }
              >
                <Button
                  size="small"
                  className={`filter-inline__date-btn${isCustomDateActive ? ' is-custom-active' : ''}`}
                  icon={<CalendarOutlined aria-hidden="true" />}
                  aria-label="选择自定义日期范围"
                >
                  <span className="tabular-nums">{rangeDisplayLabel}</span>
                </Button>
              </Popover>
            </>
          ) : (
            <span className="filter-inline__hint" role="note">
              {PAGE_WINDOW_HINT}
            </span>
          )}
          <Input.Search
            className="filter-inline__search"
            id="filter-garden-name"
            name="gardenName"
            aria-label="搜索园所名称"
            allowClear
            placeholder="搜索园所"
            value={gardenInput}
            onSearch={(value) => onGardenChange(value, true)}
            onChange={(event) => onGardenChange(event.target.value, !event.target.value)}
            onBlur={(event) => onGardenChange(event.target.value, true)}
          />
          <div className="filter-inline__actions">
            <Badge count={advancedCount} size="small" offset={[-2, 2]}>
              <Button icon={<FilterOutlined aria-hidden="true" />} onClick={() => setAdvancedOpen(true)}>
                筛选
              </Button>
            </Badge>
            {hasAnyFilter && resetButton}
          </div>
        </div>
        {visibleActiveFilters.length > 0 && (
          <div className="filter-active-strip" role="status" aria-label="已生效筛选条件">
            <span className="filter-active-strip__label">已筛选：</span>
            <div className="filter-active-strip__tags">
              {visibleActiveFilters.map((filter) => (
                <Tag
                  key={filter.key}
                  className="filter-active-strip__tag"
                  closable={{ 'aria-label': `移除筛选 ${filter.label}` }}
                  onClose={filter.onClear}
                >
                  {filter.label}
                </Tag>
              ))}
            </div>
          </div>
        )}

        <Drawer
          title="筛选条件"
          width="min(420px, 100%)"
          open={advancedOpen}
          onClose={() => setAdvancedOpen(false)}
          extra={
            <Button type="link" size="small" disabled={!hasAnyFilter} onClick={onReset}>
              清空筛选
            </Button>
          }
        >
          <div className="filter-drawer">
            {timeUnitEnabled && (
              <div className="filter-field">
                <span className="filter-field__label">统计粒度</span>
                <Segmented
                  block
                  aria-label="统计粒度"
                  value={timeUnit}
                  onChange={(value) => onTimeUnitChange(value as TimeUnit)}
                  options={[
                    { label: '按日', value: 'DAY' },
                    { label: '按月', value: 'MONTH' },
                    { label: '按年', value: 'YEAR' },
                  ]}
                />
              </div>
            )}

            <label className="filter-field" htmlFor="filter-salesperson">
              <span className="filter-field__label">负责人</span>
              <Select
                id="filter-salesperson"
                allowClear
                showSearch
                optionFilterProp="label"
                placeholder="全部负责人"
                value={salesperson}
                onChange={onSalespersonChange}
                options={salespersonOptions}
              />
            </label>

            <label className="filter-field" htmlFor="filter-city-name">
              <span className="filter-field__label">城市</span>
              <Input.Search
                id="filter-city-name"
                name="cityName"
                allowClear
                placeholder="如：温州市"
                value={cityInput}
                onSearch={(value) => onCityChange(value, true)}
                onBlur={(event) => onCityChange(event.target.value, true)}
                onChange={(event) => onCityChange(event.target.value, !event.target.value)}
              />
            </label>

            {dateRangeEnabled && (
              <div className="filter-field">
                <span className="filter-field__label">统计周期</span>
                {isSmallScreen ? (
                  <Space direction="vertical" size={8} style={{ width: '100%' }}>
                    <DatePicker
                      key={`ds-${resetKey}`}
                      id="filter-start-date"
                      aria-label="开始日期"
                      placeholder="开始日期"
                      style={{ width: '100%' }}
                      value={dateRange?.[0] ? dayjs(dateRange[0]) : null}
                      onChange={(_, str) => {
                        const start = typeof str === 'string' ? str : ''
                        if (!start) {
                          onDateRangeChange(null)
                          return
                        }
                        const end = dateRange?.[1] && dateRange[1] >= start ? dateRange[1] : start
                        onDateRangeChange([start, end])
                      }}
                    />
                    <DatePicker
                      key={`de-${resetKey}`}
                      id="filter-end-date"
                      aria-label="结束日期"
                      placeholder="结束日期"
                      style={{ width: '100%' }}
                      value={dateRange?.[1] ? dayjs(dateRange[1]) : null}
                      onChange={(_, str) => {
                        const end = typeof str === 'string' ? str : ''
                        if (!end) {
                          onDateRangeChange(null)
                          return
                        }
                        const start = dateRange?.[0] && dateRange[0] <= end ? dateRange[0] : end
                        onDateRangeChange([start, end])
                      }}
                    />
                  </Space>
                ) : (
                  <DatePicker.RangePicker
                    key={resetKey}
                    id={{ start: 'filter-start-date', end: 'filter-end-date' }}
                    value={
                      dateRange?.[0] && dateRange?.[1] ? [dayjs(dateRange[0]), dayjs(dateRange[1])] : null
                    }
                    onChange={(_, dateStrings) => {
                      onDateRangeChange(
                        dateStrings[0] && dateStrings[1] ? [dateStrings[0], dateStrings[1]] : null,
                      )
                    }}
                    placeholder={['开始日期', '结束日期']}
                  />
                )}
                <Space size={6} wrap style={{ marginTop: 6 }}>
                  {QUICK_RANGE_OPTIONS.map((preset) => {
                    const range = getPresetDateRange(preset.key)
                    const active = Boolean(
                      dateRange && dateRange[0] === range[0] && dateRange[1] === range[1],
                    )
                    return (
                      <Button
                        key={preset.key}
                        size="small"
                        type={active ? 'primary' : 'default'}
                        onClick={() => onDateRangeChange(range)}
                      >
                        {preset.label}
                      </Button>
                    )
                  })}
                </Space>
              </div>
            )}

            <label className="filter-field" htmlFor="filter-organ-name">
              <span className="filter-field__label">所属机构</span>
              <Input.Search
                id="filter-organ-name"
                name="organName"
                allowClear
                placeholder="搜索所属机构"
                value={organInput}
                onSearch={(value) => onOrganChange(value, true)}
                onBlur={(event) => onOrganChange(event.target.value, true)}
                onChange={(event) => onOrganChange(event.target.value, !event.target.value)}
              />
            </label>

            {healthTierEnabled && (
              <label className="filter-field" htmlFor="filter-health-tier">
                <span className="filter-field__label">健康等级</span>
                <Select
                  id="filter-health-tier"
                  allowClear
                  placeholder="全部等级"
                  value={healthTier}
                  onChange={onHealthTierChange}
                  options={[
                    { label: TIER_LABELS.A, value: 'A' },
                    { label: TIER_LABELS.B, value: 'B' },
                    { label: TIER_LABELS.C, value: 'C' },
                    { label: TIER_LABELS.D, value: 'D' },
                  ]}
                />
              </label>
            )}

            {visibleActiveFilters.length > 0 && (
              <div className="filter-drawer__active">
                <span className="filter-field__label">已生效条件</span>
                <div className="filter-drawer__tags">
                  {visibleActiveFilters.map((filter) => (
                    <Tag
                      key={filter.key}
                      closable={{ 'aria-label': `移除筛选 ${filter.label}` }}
                      onClose={filter.onClear}
                    >
                      {filter.label}
                    </Tag>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Drawer>
      </>
    )
  }

  return (
    <section className="filter-panel">
      <div className="filter-panel__head">
        <div className="filter-panel__title">
          <FilterOutlined />
          <span>分析范围</span>
          {activeFilters.length > 0 && <Tag className="filter-count">{activeFilters.length} 项生效</Tag>}
        </div>
        {resetButton}
      </div>

      <div className="filter-grid">
        <label className="filter-field" htmlFor="filter-salesperson">
          <span className="filter-field__label">负责人</span>
          <Select
            id="filter-salesperson"
            allowClear
            showSearch
            optionFilterProp="label"
            placeholder="全部负责人"
            value={salesperson}
            onChange={onSalespersonChange}
            options={salespersonOptions}
          />
        </label>

        <label className="filter-field" htmlFor="filter-city-name">
          <span className="filter-field__label">城市</span>
          <Input.Search
            id="filter-city-name"
            name="cityName"
            allowClear
            placeholder="如：温州市"
            value={cityInput}
            onSearch={(value) => onCityChange(value, true)}
            onChange={(event) => onCityChange(event.target.value, !event.target.value)}
            onBlur={(event) => onCityChange(event.target.value, true)}
          />
        </label>

        {dateRangeEnabled ? (
          <div className="filter-field filter-field--date">
            <span className="filter-field__label">统计周期</span>
            <DatePicker.RangePicker
              key={resetKey}
              aria-label="统计周期"
              id={{ start: 'filter-start-date', end: 'filter-end-date' }}
              presets={DESKTOP_RANGE_PRESETS}
              value={dateRange?.[0] && dateRange?.[1] ? [dayjs(dateRange[0]), dayjs(dateRange[1])] : null}
              onChange={(_, dateStrings) => {
                onDateRangeChange(dateStrings[0] && dateStrings[1] ? [dateStrings[0], dateStrings[1]] : null)
              }}
              placeholder={['开始日期', '结束日期']}
            />
          </div>
        ) : (
          <div className="filter-field filter-field--date">
            <span className="filter-field__label">统计周期</span>
            <span className="filter-hint-pill" role="note">
              {PAGE_WINDOW_HINT}
            </span>
          </div>
        )}

        {timeUnitEnabled && (
          <div className="filter-field filter-field--unit">
            <Tooltip title="仅控制趋势图与单园明细按日/月/年切片展示，汇总指标始终统计所选周期内的累计值">
              <button
                type="button"
                className="filter-field__label"
                style={{
                  border: 0,
                  background: 'transparent',
                  padding: 0,
                  textAlign: 'left',
                  cursor: 'help',
                }}
              >
                统计粒度 ⓘ
              </button>
            </Tooltip>
            <Segmented
              aria-label="统计粒度"
              value={timeUnit}
              onChange={(value) => onTimeUnitChange(value as TimeUnit)}
              options={[
                { label: '日', value: 'DAY' },
                { label: '月', value: 'MONTH' },
                { label: '年', value: 'YEAR' },
              ]}
            />
          </div>
        )}

        <label className="filter-field" htmlFor="filter-organ-name">
          <span className="filter-field__label">所属机构</span>
          <Input.Search
            id="filter-organ-name"
            name="organName"
            allowClear
            placeholder="搜索所属机构"
            value={organInput}
            onSearch={(value) => onOrganChange(value, true)}
            onChange={(event) => onOrganChange(event.target.value, !event.target.value)}
            onBlur={(event) => onOrganChange(event.target.value, true)}
          />
        </label>

        <label className="filter-field" htmlFor="filter-garden-name">
          <span className="filter-field__label">园所名称</span>
          <Input.Search
            id="filter-garden-name"
            name="gardenName"
            allowClear
            placeholder="搜索园所"
            value={gardenInput}
            onSearch={(value) => onGardenChange(value, true)}
            onChange={(event) => onGardenChange(event.target.value, !event.target.value)}
            onBlur={(event) => onGardenChange(event.target.value, true)}
          />
        </label>

        {healthTierEnabled && (
          <label className="filter-field" htmlFor="filter-health-tier-desktop">
            <span className="filter-field__label">健康等级</span>
            <Select
              id="filter-health-tier-desktop"
              allowClear
              placeholder="全部等级"
              value={healthTier}
              onChange={onHealthTierChange}
              options={[
                { label: TIER_LABELS.A, value: 'A' },
                { label: TIER_LABELS.B, value: 'B' },
                { label: TIER_LABELS.C, value: 'C' },
                { label: TIER_LABELS.D, value: 'D' },
              ]}
            />
          </label>
        )}
      </div>
    </section>
  )
}
