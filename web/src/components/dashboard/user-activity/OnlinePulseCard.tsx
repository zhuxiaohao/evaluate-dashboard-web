import { useMemo } from 'react'
import { Segmented } from 'antd'
import { CSS_PALETTE } from '../../../constants/theme'
import { useChartPalette } from '../../../hooks/useChartPalette'
import type { MinuteOnlineVO } from '../../../types/statistics'
import { asNumber } from '../../../utils/format'
import { EmptyBlock } from '../../ui/StateBlocks'
import { buildMinuteOnlineOption } from '../activity/activityChartOptions'
import { useEChart, type EChartOption } from '../echarts'

interface Props {
  minuteOnline: MinuteOnlineVO[]
  onlineMinutes: number
  onOnlineMinutesChange?: (minutes: number) => void
  onOpenDrawer: () => void
}

export default function OnlinePulseCard({
  minuteOnline,
  onlineMinutes,
  onOnlineMinutesChange,
  onOpenDrawer,
}: Props) {
  // 角色拆分采集是本次新增的 Redis 集合，上线前入库的分钟桶只有合计值；此时退回单条总量柱，避免画出两条恒 0 的角色线
  const minuteRoleSplitReady = useMemo(
    () => minuteOnline.some((m) => asNumber(m.teacherOnline) + asNumber(m.parentOnline) > 0),
    [minuteOnline],
  )
  const { palette, tooltip } = useChartPalette()
  const minuteOption = useMemo<EChartOption | null>(
    () => buildMinuteOnlineOption(minuteOnline, minuteRoleSplitReady, { palette, tooltip }),
    [minuteOnline, minuteRoleSplitReady, palette, tooltip],
  )
  const minuteChartRef = useEChart(minuteOption)

  return (
    <div>
      <div
        className="uv-minute-card"
        style={{
          padding: '12px 14px',
          borderRadius: 'var(--radius-control)',
          border: `1px solid ${CSS_PALETTE.line}`,
          background: CSS_PALETTE.surface,
        }}
      >
        <div className="uv-minute-head">
          <span className="uv-minute-title" style={{ fontSize: 13, fontWeight: 600, color: CSS_PALETTE.ink }}>
            近 {onlineMinutes} 分钟实时在线人数走势
          </span>
          <div className="uv-minute-acts">
            {onOnlineMinutesChange && (
              <Segmented
                size="small"
                value={onlineMinutes}
                onChange={(v) => onOnlineMinutesChange(Number(v))}
                options={[
                  { label: '15 分钟', value: 15 },
                  { label: '30 分钟', value: 30 },
                  { label: '60 分钟', value: 60 },
                  { label: '120 分钟', value: 120 },
                ]}
              />
            )}
            <span className="uv-minute-hint" style={{ fontSize: 12.5, color: CSS_PALETTE.muted }}>
              {minuteRoleSplitReady ? '每分钟心跳去重 · 堆叠为教师/家长' : '每分钟心跳去重'}
            </span>
            <button
              type="button"
              className="uv-minute-link activity-link-btn ui-press"
              onClick={onOpenDrawer}
            >
              查看在线明细 <span className="ui-drill-arrow">›</span>
            </button>
          </div>
        </div>
        {minuteOnline.length === 0 || minuteOnline.every((m) => asNumber(m.onlineUsers) === 0) ? (
          <EmptyBlock
            title="暂无分钟级在线走势"
            description="等待前端/小程序心跳上报后自动形成曲线"
            compact
          />
        ) : (
          <div ref={minuteChartRef} className="activity-chart-box" />
        )}
      </div>
    </div>
  )
}
