import { Alert, Button, DatePicker, Segmented, Tag, Tooltip } from 'antd'
import { DownloadOutlined, SwapOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import type { CompareBaselineMode, CompareCalcMode } from '../../../types/compare'
import type { PeriodPair } from '../../../utils/comparePeriod'
import { PALETTE } from '../../../constants/theme'
import { useIsSmallScreen } from '../../../hooks/useMediaQuery'

const { RangePicker } = DatePicker

interface CompareControlBarProps {
  baselineMode: CompareBaselineMode
  onBaselineModeChange: (mode: CompareBaselineMode) => void
  calcMode: CompareCalcMode
  onCalcModeChange: (mode: CompareCalcMode) => void
  customCompareRange: [string, string] | null
  onCustomCompareRangeChange: (range: [string, string] | null) => void
  periodPair: PeriodPair
  loading: boolean
  canExport?: boolean
  exporting?: boolean
  onExportExcel?: () => void
}

const BASELINE_OPTIONS: { label: string; value: CompareBaselineMode }[] = [
  { label: '环比上期', value: 'pop' },
  { label: '同比去年', value: 'yoy' },
  { label: '上月同期', value: 'mom' },
  { label: '自定义区间', value: 'custom' },
]

export default function CompareControlBar({
  baselineMode,
  onBaselineModeChange,
  calcMode,
  onCalcModeChange,
  customCompareRange,
  onCustomCompareRangeChange,
  periodPair,
  loading,
  canExport = false,
  exporting = false,
  onExportExcel,
}: CompareControlBarProps) {
  const isMobile = useIsSmallScreen()

  return (
    <div className="cockpit-panel" style={{ marginBottom: 14 }}>
      <div className="cockpit-panel__header" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div style={{ minWidth: 0, flex: isMobile ? '1 1 100%' : undefined }}>
          <div
            className="cockpit-panel__title"
            style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}
          >
            <SwapOutlined style={{ color: PALETTE.info }} />
            <span>全模块周期数据对比工作台</span>
            <Tag
              color="blue"
              bordered={false}
              style={{ marginInlineEnd: 0, whiteSpace: 'normal', lineHeight: 1.4 }}
            >
              本期：{periodPair.currStart} ~ {periodPair.currEnd}（{periodPair.currDays} 天）
            </Tag>
            <Tag
              color="default"
              bordered={false}
              style={{ marginInlineEnd: 0, whiteSpace: 'normal', lineHeight: 1.4 }}
            >
              对比期：{periodPair.prevStart} ~ {periodPair.prevEnd}（{periodPair.prevDays} 天）
            </Tag>
          </div>
          <div className="cockpit-panel__subtitle">
            本期范围跟随顶部全局筛选日期；支持同比、环比、上月同期与任意区间对齐对比
          </div>
        </div>

        <div
          style={
            isMobile
              ? { display: 'flex', flexDirection: 'column', width: '100%', gap: 8 }
              : { display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }
          }
        >
          <Segmented
            size="small"
            block={isMobile}
            disabled={loading}
            value={baselineMode}
            onChange={(val) => onBaselineModeChange(val as CompareBaselineMode)}
            options={BASELINE_OPTIONS}
          />
          {baselineMode === 'custom' && (
            <RangePicker
              size="small"
              allowClear={false}
              style={isMobile ? { width: '100%' } : undefined}
              value={
                customCompareRange
                  ? [dayjs(customCompareRange[0]), dayjs(customCompareRange[1])]
                  : [dayjs(periodPair.prevStart), dayjs(periodPair.prevEnd)]
              }
              onChange={(dates) => {
                if (dates && dates[0] && dates[1]) {
                  onCustomCompareRangeChange([dates[0].format('YYYY-MM-DD'), dates[1].format('YYYY-MM-DD')])
                }
              }}
            />
          )}
          <Tooltip title="不等长周期时建议切换为日均口径，消除天数差异对总量的影响">
            <Segmented
              size="small"
              block={isMobile}
              value={calcMode}
              onChange={(val) => onCalcModeChange(val as CompareCalcMode)}
              options={[
                { label: '总量对比', value: 'total' },
                { label: '日均对比', value: 'daily' },
              ]}
            />
          </Tooltip>
          {canExport && onExportExcel && (
            <Button
              size="small"
              icon={<DownloadOutlined />}
              loading={exporting}
              onClick={onExportExcel}
            >
              导出对比 Excel
            </Button>
          )}
        </div>
      </div>

      {!periodPair.isEqualLength && calcMode === 'total' && (
        <Alert
          type="info"
          showIcon
          style={{ marginTop: 10 }}
          message={`当前本期（${periodPair.currDays} 天）与对比期（${periodPair.prevDays} 天）天数不等，建议切换右上角「日均对比」以消除天数偏差`}
        />
      )}
    </div>
  )
}
