import { Alert, Space, Tag, Tooltip } from 'antd'
import { CSS_PALETTE } from '../../constants/theme'
import type { ParentEngagementTrendVO, ParentEngagementVO } from '../../types/statistics'
import { formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'

export interface OrganParentTabProps {
  parentLoading: boolean
  parentEngagement: ParentEngagementVO | null
  parentTrend: ParentEngagementTrendVO[]
  error: string | null
}

export default function OrganParentTab({
  parentLoading,
  parentEngagement,
  parentTrend,
  error,
}: OrganParentTabProps) {
  return (
    <div>
      {parentLoading && !parentEngagement ? (
        <SkeletonRows rows={4} live />
      ) : !parentEngagement ? (
        <EmptyBlock
          title={error ? '家长参与数据加载失败' : '暂无家长参与数据'}
          description="选定周期内该园所暂无在园学生或内容供给记录"
          compact
        />
      ) : (
        <Space direction="vertical" size={14} style={{ width: '100%' }}>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(128px, 1fr))',
              gap: 10,
            }}
          >
            {[
              { label: '在园学生', value: formatNumber(parentEngagement.studentCount), unit: '人' },
              { label: '家长绑定率', value: (parentEngagement.bindRate ?? 0).toFixed(1), unit: '%' },
              {
                label: '可见观察记录',
                value: formatNumber(parentEngagement.parentVisibleRecordCount),
                unit: '篇',
              },
              {
                label: '已发布档案页',
                value: formatNumber(parentEngagement.publishedPageCount),
                unit: '页',
              },
              {
                label: '在家分享（家长上传）',
                value: formatNumber(parentEngagement.homeShareCount),
                unit: '篇',
              },
            ].map((item) => (
              <div className="cockpit-signal-card" key={item.label}>
                <div className="cockpit-signal-card__head">
                  <span className="cockpit-signal-card__label">{item.label}</span>
                </div>
                <div className="cockpit-signal-card__value tabular-nums">
                  {item.value}
                  <span className="cockpit-signal-card__unit">{item.unit}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="cockpit-signal-card">
            <div className="cockpit-signal-card__head" style={{ marginBottom: 8 }}>
              <span className="cockpit-signal-card__label">
                家长参与四段漏斗（绑定 → 激活 → 浏览 → 互动）
              </span>
              <Tag
                color={
                  parentEngagement.dataStatus === 'PENDING_TRACKING'
                    ? 'default'
                    : parentEngagement.behaviorSource === 'DAILY_ACTIVE'
                      ? 'warning'
                      : 'success'
                }
              >
                {parentEngagement.dataStatus === 'PENDING_TRACKING'
                  ? '周期内暂无家长访问'
                  : parentEngagement.behaviorSource === 'DAILY_ACTIVE'
                    ? '活跃取日活口径'
                    : '已接入'}
              </Tag>
            </div>
            <Space direction="vertical" size={8} style={{ width: '100%' }}>
              {[
                {
                  label: '1. 家长绑定触达',
                  rate: Math.min(100, Math.max(0, parentEngagement.bindRate ?? 0)),
                  text: `${formatNumber(parentEngagement.boundStudentCount)} / ${formatNumber(parentEngagement.studentCount)} (${(parentEngagement.bindRate ?? 0).toFixed(1)}%)`,
                  pending: false,
                },
                {
                  label: '2. 家长端激活登录',
                  rate:
                    (parentEngagement.boundParentCount ?? 0) > 0
                      ? Math.min(
                          100,
                          Math.round(
                            ((parentEngagement.parentMau ?? 0) / (parentEngagement.boundParentCount ?? 1)) *
                              100,
                          ),
                        )
                      : 0,
                  text:
                    (parentEngagement.boundParentCount ?? 0) > 0
                      ? `${formatNumber(parentEngagement.parentMau)} / ${formatNumber(parentEngagement.boundParentCount)} 位家长（${(((parentEngagement.parentMau ?? 0) * 100) / Math.max(1, parentEngagement.boundParentCount ?? 1)).toFixed(1)}%）`
                      : '家长账号数待接入',
                  pending: (parentEngagement.boundParentCount ?? 0) <= 0,
                },
                {
                  label: '3. 可见内容打开浏览',
                  rate: Math.min(100, Math.max(0, parentEngagement.viewRate ?? 0)),
                  text:
                    parentEngagement.behaviorSource === 'DAILY_ACTIVE'
                      ? '浏览埋点未覆盖本园'
                      : (parentEngagement.contentViewCount ?? 0) > 0
                        ? `${formatNumber(parentEngagement.contentViewCount)} 次 (${(parentEngagement.viewRate ?? 0).toFixed(1)}%)`
                        : '0 次（周期内暂无浏览）',
                  pending: false,
                },
                {
                  label: '4. 每百名学生在家分享篇数',
                  rate:
                    (parentEngagement.homeShareCount ?? 0) > 0 &&
                    (parentEngagement.studentCount ?? parentEngagement.boundStudentCount ?? 0) > 0
                      ? Math.min(
                          100,
                          Math.round(
                            ((parentEngagement.homeShareCount ?? 0) /
                              Math.max(
                                1,
                                parentEngagement.studentCount ?? parentEngagement.boundStudentCount ?? 1,
                              )) *
                              100,
                          ),
                        )
                      : 0,
                  text:
                    (parentEngagement.studentCount ?? parentEngagement.boundStudentCount ?? 0) > 0
                      ? `${formatNumber(parentEngagement.homeShareCount)} 篇（${(((parentEngagement.homeShareCount ?? 0) * 100) / Math.max(1, parentEngagement.studentCount ?? parentEngagement.boundStudentCount ?? 1)).toFixed(1)} 篇/百生·进度条上限展示 100）`
                      : `${formatNumber(parentEngagement.homeShareCount)} 篇`,
                  pending: false,
                },
              ].map((step) => (
                <div key={step.label}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12,
                      marginBottom: 3,
                    }}
                  >
                    <span style={{ color: CSS_PALETTE.ink, fontWeight: 500 }}>{step.label}</span>
                    <span
                      className="tabular-nums"
                      style={{ color: step.pending ? CSS_PALETTE.muted : CSS_PALETTE.teal }}
                    >
                      {step.text}
                    </span>
                  </div>
                  <div
                    style={{
                      height: 7,
                      borderRadius: 'var(--radius-pill)',
                      background: CSS_PALETTE.lineSoft,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        width: `${step.pending ? 0 : step.rate}%`,
                        height: '100%',
                        background: CSS_PALETTE.teal,
                        borderRadius: 'var(--radius-pill)',
                      }}
                    />
                  </div>
                </div>
              ))}
            </Space>
          </div>

          <div className="cockpit-signal-card">
            <div className="cockpit-signal-card__head" style={{ marginBottom: 6 }}>
              <span className="cockpit-signal-card__label">
                供给趋势（观察记录可见 {formatNumber(parentEngagement.parentVisibleRecordCount)} 篇 ·
                成长档案发布 {formatNumber(parentEngagement.publishedPageCount)} 页）
              </span>
            </div>
            {parentTrend.length === 0 ? (
              <EmptyBlock title="暂无供给趋势" description="该园所在选定周期内暂无家长可见内容发布" compact />
            ) : (
              (() => {
                const sorted = [...parentTrend].sort((a, b) =>
                  String(a.statPeriod).localeCompare(String(b.statPeriod)),
                )
                const totalSupply = sorted.reduce(
                  (s, t) => s + (t.parentVisibleRecordCount ?? 0) + (t.publishedPageCount ?? 0),
                  0,
                )
                if (totalSupply <= 0) {
                  return (
                    <EmptyBlock
                      title="暂无内容供给趋势"
                      description="当前周期内该园所暂未发布家长可见内容"
                      compact
                    />
                  )
                }
                const maxVal = Math.max(
                  1,
                  ...sorted.map((t) => (t.parentVisibleRecordCount ?? 0) + (t.publishedPageCount ?? 0)),
                )
                return (
                  <div style={{ overflowX: 'auto' }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'flex-end',
                        gap: 6,
                        height: 100,
                        marginTop: 8,
                        minWidth: Math.max(280, sorted.slice(-20).length * 14),
                      }}
                    >
                      {sorted.slice(-20).map((item) => {
                        const supply = (item.parentVisibleRecordCount ?? 0) + (item.publishedPageCount ?? 0)
                        return (
                          <Tooltip
                            key={item.statPeriod}
                            title={`${item.statPeriod}：${supply}（观察 ${item.parentVisibleRecordCount ?? 0} / 档案 ${item.publishedPageCount ?? 0} / 在家分享 ${item.homeShareCount ?? 0}）`}
                          >
                            <div
                              style={{
                                flex: 1,
                                height: supply > 0 ? `${Math.max(3, (supply / maxVal) * 100)}%` : '0%',
                                background: CSS_PALETTE.teal,
                                borderRadius: '3px 3px 0 0',
                                minWidth: 4,
                              }}
                            />
                          </Tooltip>
                        )
                      })}
                    </div>
                  </div>
                )
              })()
            )}
          </div>

          {parentEngagement.dataStatus === 'PENDING_TRACKING' && (
            <Alert
              type="info"
              showIcon
              message="口径说明：当前机构在选定周期内暂无家长端登录或浏览行为日志，故激活登录与内容浏览暂计为 0。"
            />
          )}
        </Space>
      )}
    </div>
  )
}
