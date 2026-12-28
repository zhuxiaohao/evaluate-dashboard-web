import { useState, type Dispatch, type SetStateAction } from 'react'
import { Alert, Button, Col, Input, Row, Select, Space, Tag, Timeline, message } from 'antd'
import { addOrganFollowUp } from '../../api/statistics'
import { FOLLOW_UP_STATUS_META } from '../../constants/copy'
import { getAuthToken as readAuthToken, requestLogin } from '../../api/http'
import { CSS_PALETTE } from '../../constants/theme'
import type { OrganFollowUpStatus, OrganFollowUpVO } from '../../types/statistics'
import { messageOf } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'

export const FOLLOW_UP_STATUS_OPTIONS: { label: string; value: OrganFollowUpStatus; color: string }[] = (
  ['PENDING_TRAIN', 'HOLIDAY', 'NO_ACCOUNT', 'ACTIVATED', 'OTHER'] as OrganFollowUpStatus[]
).map((value) => ({ value, ...FOLLOW_UP_STATUS_META[value] }))

export const FOLLOW_UP_REASON_OPTIONS = [
  '园长未安排培训',
  '账号未下发/教师未登录',
  '放假/停课周期',
  '使用旧系统尚未切换',
  '竞品替换/停用风险',
]

export interface OrganFollowUpTabProps {
  organId: number
  gardenId?: number
  followUpLoading: boolean
  followUpError: string | null
  followUpList: OrganFollowUpVO[]
  setFollowUpList: Dispatch<SetStateAction<OrganFollowUpVO[]>>
  onFollowUpSubmitted?: (created: OrganFollowUpVO) => void
}

export default function OrganFollowUpTab({
  organId,
  gardenId,
  followUpLoading,
  followUpError,
  followUpList,
  setFollowUpList,
  onFollowUpSubmitted,
}: OrganFollowUpTabProps) {
  const [followStatus, setFollowStatus] = useState<OrganFollowUpStatus>('PENDING_TRAIN')
  const [followReasonTags, setFollowReasonTags] = useState<string[]>([])
  const [followNextVisitDate, setFollowNextVisitDate] = useState('')
  const [followNote, setFollowNote] = useState('')
  const [followSubmitting, setFollowSubmitting] = useState(false)
  const organ = { organId, gardenId }
  return (
    <Space direction="vertical" size={14} style={{ width: '100%' }}>
      <div
        style={{
          padding: 12,
          borderRadius: 'var(--radius-md)',
          background: CSS_PALETTE.surface,
          border: `1px solid ${CSS_PALETTE.line}`,
        }}
      >
        <div style={{ fontSize: 13, fontWeight: 600, color: CSS_PALETTE.ink, marginBottom: 10 }}>
          登记本次回访与跟进结论
        </div>
        {readAuthToken() ? (
          <Space direction="vertical" size={10} style={{ width: '100%' }}>
            <Row gutter={[10, 10]}>
              <Col xs={24} sm={12}>
                <Select
                  style={{ width: '100%' }}
                  value={followStatus}
                  onChange={(v) => setFollowStatus(v)}
                  options={FOLLOW_UP_STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
                />
              </Col>
              <Col xs={24} sm={12}>
                <Input placeholder="跟进人由当前登录账号自动记录" disabled />
              </Col>
            </Row>
            <Row gutter={[10, 10]}>
              <Col xs={24} sm={14}>
                <Select
                  mode="multiple"
                  allowClear
                  style={{ width: '100%' }}
                  placeholder="选择问题归因标签（可选）"
                  value={followReasonTags}
                  onChange={setFollowReasonTags}
                  options={FOLLOW_UP_REASON_OPTIONS.map((t) => ({ label: t, value: t }))}
                />
              </Col>
              <Col xs={24} sm={10}>
                <Input
                  type="date"
                  value={followNextVisitDate}
                  onChange={(e) => setFollowNextVisitDate(e.target.value)}
                  title="下次约定回访日期（可选）"
                />
              </Col>
            </Row>
            <Input.TextArea
              rows={2}
              value={followNote}
              onChange={(e) => setFollowNote(e.target.value)}
              placeholder="填写本次回访沟通要点与后续动作"
            />
            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <Button
                type="primary"
                size="small"
                loading={followSubmitting}
                onClick={() => {
                  if (!organ) return
                  setFollowSubmitting(true)
                  void addOrganFollowUp({
                    organId: organ.organId,
                    gardenId: organ.gardenId,
                    status: followStatus,
                    remark: followNote.trim(),
                    reasonTags: followReasonTags.length > 0 ? followReasonTags : undefined,
                    nextVisitDate: followNextVisitDate || undefined,
                  })
                    .then((created) => {
                      setFollowUpList((prev) => [created, ...prev])
                      setFollowReasonTags([])
                      setFollowNextVisitDate('')
                      setFollowNote('')
                      onFollowUpSubmitted?.(created)
                      message.success('跟进记录已提交')
                    })
                    .catch((err) => message.error(messageOf(err) || '提交跟进记录失败'))
                    .finally(() => setFollowSubmitting(false))
                }}
              >
                提交跟进记录
              </Button>
            </div>
          </Space>
        ) : (
          <>
            <Alert
              type="info"
              showIcon
              style={{ marginBottom: 10 }}
              message="当前未检测到登录态，重新登录后可登记跟进记录"
              description="请重新登录账号后再提交回访结论；此处可查看历史记录。"
              action={
                <Button size="small" type="primary" onClick={() => requestLogin('admin')}>
                  去登录
                </Button>
              }
            />
            <Space direction="vertical" size={10} style={{ width: '100%' }}>
              <Row gutter={[10, 10]}>
                <Col xs={24} sm={12}>
                  <Select
                    style={{ width: '100%' }}
                    disabled
                    placeholder="需登录后登记"
                    options={FOLLOW_UP_STATUS_OPTIONS.map((o) => ({ label: o.label, value: o.value }))}
                  />
                </Col>
                <Col xs={24} sm={12}>
                  <Input placeholder="跟进人由登录账号自动记录" disabled />
                </Col>
              </Row>
              <Input.TextArea rows={2} placeholder="沟通备忘仅登录后可登记与查看" disabled />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <Button type="primary" size="small" disabled>
                  提交跟进记录
                </Button>
              </div>
            </Space>
          </>
        )}
      </div>
      {followUpLoading ? (
        <SkeletonRows rows={3} live />
      ) : followUpError ? (
        <EmptyBlock title="回访跟进加载失败" description={followUpError} compact />
      ) : followUpList.length === 0 ? (
        <EmptyBlock
          title="暂无回访跟进记录"
          description={
            readAuthToken()
              ? '可在上方表单登记本次电话回访或培训跟进记录'
              : '登记入口需平台账号登录后在运营后台使用'
          }
          compact
        />
      ) : (
        <Timeline
          items={followUpList.map((item) => {
            const opt = FOLLOW_UP_STATUS_OPTIONS.find((o) => o.value === item.status)
            return {
              color:
                opt?.color === 'success'
                  ? CSS_PALETTE.teal
                  : opt?.color === 'warning'
                    ? CSS_PALETTE.warning
                    : CSS_PALETTE.brand,
              children: (
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    <Tag color={opt?.color || 'default'}>{opt?.label || item.status}</Tag>
                    <strong style={{ fontSize: 12.5, color: CSS_PALETTE.ink }}>{item.operator}</strong>
                    <span style={{ fontSize: 12.5, color: CSS_PALETTE.muted }}>{item.createTime}</span>
                    {item.nextVisitDate && (
                      <Tag color="cyan" style={{ marginInlineEnd: 0 }}>
                        约访 {item.nextVisitDate}
                      </Tag>
                    )}
                  </div>
                  {item.reasonTags && item.reasonTags.length > 0 && (
                    <div style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {item.reasonTags.map((tag) => (
                        <Tag key={tag} color="orange" style={{ marginInlineEnd: 0 }}>
                          {tag}
                        </Tag>
                      ))}
                    </div>
                  )}
                  {item.remark ? (
                    <div style={{ marginTop: 4, fontSize: 12.5, color: CSS_PALETTE.ink }}>{item.remark}</div>
                  ) : (
                    <div style={{ marginTop: 4, fontSize: 12, color: CSS_PALETTE.muted }}>
                      沟通备忘仅登录后可查看
                    </div>
                  )}
                </div>
              ),
            }
          })}
        />
      )}
    </Space>
  )
}
