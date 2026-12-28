import { Space, Tooltip } from 'antd'
import { CSS_PALETTE } from '../../constants/theme'
import type { HourlyActivityVO, UserActivitySummaryVO } from '../../types/statistics'
import { asNumber, formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'

export interface OrganActivityTabProps {
  organActLoading: boolean
  organActSummary: UserActivitySummaryVO | null
  organHourly: HourlyActivityVO[]
  endDate?: string
}

export default function OrganActivityTab({
  organActLoading,
  organActSummary,
  organHourly,
  endDate,
}: OrganActivityTabProps) {
  return (
    <div>
      {organActLoading && !organActSummary ? (
        <SkeletonRows rows={4} live />
      ) : !organActSummary && !organHourly.length ? (
        <EmptyBlock
          title="暂无本园实测活跃记录"
          description="该园所近期尚未采集到用户活跃或分时心跳数据"
          compact
        />
      ) : (
        <Space direction="vertical" size={14} style={{ width: '100%' }}>
          <div className="drawer-stat-grid">
            {[
              { label: '日活跃 (DAU)', value: formatNumber(organActSummary?.dau) },
              { label: '周活跃 (WAU)', value: formatNumber(organActSummary?.wau) },
              { label: '月活跃 (MAU)', value: formatNumber(organActSummary?.mau) },
              {
                label: '人均实测时长',
                value: `${(organActSummary?.avgDurationMinutes ?? 0).toFixed(1)} 分钟`,
              },
            ].map((item) => (
              <div className="drawer-stat" key={item.label}>
                <div className="drawer-stat__label">{item.label}</div>
                <div className="drawer-stat__value tabular-nums">{item.value}</div>
              </div>
            ))}
          </div>
          {organHourly.length > 0 && (
            <div
              style={{
                padding: 12,
                borderRadius: 'var(--radius-control)',
                border: `1px solid ${CSS_PALETTE.line}`,
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 600, color: CSS_PALETTE.ink, marginBottom: 8 }}>
                本园 00~23 时活跃与登录分布（{endDate || '今日'}）
              </div>
              <div style={{ overflowX: 'auto' }}>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'flex-end',
                    gap: 4,
                    height: 110,
                    minWidth: Math.max(336, organHourly.length * 14),
                  }}
                >
                  {(() => {
                    const maxH = Math.max(
                      1,
                      ...organHourly.map((h) => Math.max(asNumber(h.activeUsers), asNumber(h.loginCount))),
                    )
                    return organHourly.map((h) => {
                      const act = asNumber(h.activeUsers)
                      const logC = asNumber(h.loginCount)
                      return (
                        <Tooltip key={h.hour} title={`${h.hour}时：活跃 ${act} 人 · 登录 ${logC} 次`}>
                          <div
                            style={{
                              flex: 1,
                              display: 'flex',
                              flexDirection: 'column',
                              alignItems: 'center',
                              height: '100%',
                              justifyContent: 'flex-end',
                            }}
                          >
                            <div
                              style={{
                                width: '100%',
                                height: act > 0 ? `${Math.max(4, (act / maxH) * 100)}%` : '0%',
                                background: CSS_PALETTE.teal,
                                borderRadius: '2px 2px 0 0',
                              }}
                            />
                          </div>
                        </Tooltip>
                      )
                    })
                  })()}
                </div>
              </div>
            </div>
          )}
        </Space>
      )}
    </div>
  )
}
