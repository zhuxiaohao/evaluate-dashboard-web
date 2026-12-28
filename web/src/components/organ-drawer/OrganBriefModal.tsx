import { Alert, Button, Col, Modal, Row, Space, message } from 'antd'
import { CopyOutlined, PrinterOutlined } from '@ant-design/icons'
import { TIER_LABELS } from '../../constants/copy'
import { MODULES } from '../../constants/modules'
import { CSS_PALETTE, CSS_TIER_TEXT } from '../../constants/theme'
import type { OrganMatrixRowVO, TimeUnit } from '../../types/statistics'
import { asNumber, copyText, displayText, formatNumber, messageOf } from '../../utils/format'

const BRIEF_TITLE: Record<TimeUnit, string> = {
  DAY: '单园日运营简报',
  MONTH: '单园月度运营简报',
  YEAR: '单园年度运营简报',
}

interface OrganBriefModalProps {
  organ: OrganMatrixRowVO | null
  timeUnit: TimeUnit
  startDate?: string
  endDate?: string
  open: boolean
  onClose: () => void
}

/** 单园运营简报预览、复制与打印（从 OrganDetailDrawer 拆出，见 issues/77 B-3） */
export default function OrganBriefModal({
  organ,
  timeUnit,
  startDate,
  endDate,
  open,
  onClose,
}: OrganBriefModalProps) {
  return (
    <Modal
      className="brief-print-modal"
      title={BRIEF_TITLE[timeUnit]}
      open={open}
      onCancel={onClose}
      zIndex={1240}
      width="min(640px, calc(100vw - 24px))"
      footer={
        <Space wrap>
          <Button
            icon={<CopyOutlined />}
            onClick={() => {
              if (!organ) return
              const bindRate =
                asNumber(organ.studentCount) > 0
                  ? `${Math.round((asNumber(organ.boundStudentCount) / asNumber(organ.studentCount)) * 100)}%`
                  : '—'
              const periodLabel = startDate && endDate ? `${startDate} ~ ${endDate}` : '全周期累计'
              const regionLabel =
                [organ.provinceName, organ.cityName, organ.areaName].filter(Boolean).join(' / ') || '—'
              const summary = [
                `【${displayText(organ.organName)}${organ.gardenName && organ.gardenName !== organ.organName ? ` · ${organ.gardenName}` : ''}】${BRIEF_TITLE[timeUnit]}`,
                `统计周期：${periodLabel} | 区域：${regionLabel}`,
                `健康评分：${formatNumber(organ.healthScore)}分（${TIER_LABELS[organ.healthTier ?? 'D']}） | 负责人：${displayText(organ.salesperson)}`,
                `基础规模：在职教师 ${formatNumber(organ.teacherCount)} 人，活跃教师 ${formatNumber(organ.activeTeachers)} 人，学生家长绑定率 ${bindRate}`,
                `周期产出：教师登录 ${formatNumber(organ.loginCount)} 次｜智慧教学 ${formatNumber(organ.zhjxCount)} 次｜童影拾光 ${formatNumber(organ.tysgRecordCount)} 篇｜成长档案 ${formatNumber(organ.jncPageCount)} 页｜观察记录 ${formatNumber(organ.gcjlCount)} 篇｜AI 辅教 ${formatNumber(organ.aiUseCount ?? organ.jncAiCount)} 次`,
              ].join('\n')
              void copyText(summary)
                .then(() => message.success('简报文本已复制到剪贴板'))
                .catch((err: unknown) => message.error(messageOf(err)))
            }}
          >
            一键复制文本摘要
          </Button>
          <Button type="primary" icon={<PrinterOutlined />} onClick={() => window.print()}>
            打印 / 导出 PDF
          </Button>
        </Space>
      }
    >
      {organ && (
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <div
            style={{
              padding: 12,
              borderRadius: 'var(--radius-md)',
              background: CSS_PALETTE.surface,
              border: `1px solid ${CSS_PALETTE.line}`,
            }}
          >
            <div style={{ fontSize: 15, fontWeight: 700, color: CSS_PALETTE.ink }}>
              {displayText(organ.organName)}
              {organ.gardenName && organ.gardenName !== organ.organName ? ` · ${organ.gardenName}` : ''}
            </div>
            <div style={{ fontSize: 12, color: CSS_PALETTE.muted, marginTop: 4 }}>
              统计周期：{startDate && endDate ? `${startDate} ~ ${endDate}` : '全周期累计'} · 区域：
              {[organ.provinceName, organ.cityName, organ.areaName].filter(Boolean).join(' / ') || '—'} ·
              负责人：
              {displayText(organ.salesperson)}
            </div>
          </div>
          <Row gutter={[10, 10]}>
            <Col xs={24} md={8}>
              <div
                style={{
                  padding: 10,
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${CSS_PALETTE.line}`,
                }}
              >
                <div style={{ fontSize: 12.5, color: CSS_PALETTE.muted }}>健康度定位</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: CSS_TIER_TEXT[organ.healthTier ?? 'D'] }}>
                  {formatNumber(organ.healthScore)} 分 · {organ.healthTier ?? 'D'}级
                </div>
              </div>
            </Col>
            <Col xs={24} md={8}>
              <div
                style={{
                  padding: 10,
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${CSS_PALETTE.line}`,
                }}
              >
                <div style={{ fontSize: 12.5, color: CSS_PALETTE.muted }}>师资活跃与登录</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: CSS_PALETTE.ink }}>
                  {formatNumber(organ.activeTeachers)} / {formatNumber(organ.teacherCount)} 人
                </div>
              </div>
            </Col>
            <Col xs={24} md={8}>
              <div
                style={{
                  padding: 10,
                  borderRadius: 'var(--radius-sm)',
                  border: `1px solid ${CSS_PALETTE.line}`,
                }}
              >
                <div style={{ fontSize: 12.5, color: CSS_PALETTE.muted }}>家长绑定覆盖</div>
                <div style={{ fontSize: 18, fontWeight: 700, color: CSS_PALETTE.teal }}>
                  {asNumber(organ.studentCount) > 0
                    ? `${Math.round((asNumber(organ.boundStudentCount) / asNumber(organ.studentCount)) * 100)}%`
                    : '—'}
                </div>
              </div>
            </Col>
          </Row>
          <div
            style={{
              padding: 12,
              borderRadius: 'var(--radius-md)',
              border: `1px solid ${CSS_PALETTE.line}`,
              fontSize: 12.5,
              lineHeight: 1.8,
            }}
          >
            <div>• 教师登录：{formatNumber(organ.loginCount)} 次</div>
            <div>• 智慧教学：{formatNumber(organ.zhjxCount)} 次教学点击</div>
            <div>
              • 童影拾光：{formatNumber(organ.tysgRecordCount)} 篇动态（{formatNumber(organ.tysgPhotoCount)}{' '}
              图 / {formatNumber(organ.tysgVideoCount)} 视频）
            </div>
            <div>
              • 成长档案：{formatNumber(organ.jncPageCount)} 有效页（AI 辅教{' '}
              {formatNumber(organ.aiUseCount ?? organ.jncAiCount)} 次）
            </div>
            <div>• 观察记录：{formatNumber(organ.gcjlCount)} 篇记录</div>
            {(() => {
              const items = [
                {
                  key: 'zhjx' as const,
                  label: MODULES.zhjx.label,
                  val: asNumber(organ.zhjxCount),
                  color: MODULES.zhjx.cssColor,
                },
                {
                  key: 'tysg' as const,
                  label: MODULES.tysg.label,
                  val: asNumber(organ.tysgRecordCount),
                  color: MODULES.tysg.cssColor,
                },
                {
                  key: 'jnc' as const,
                  label: MODULES.jnc.label,
                  val: asNumber(organ.jncPageCount),
                  color: MODULES.jnc.cssColor,
                },
                {
                  key: 'gcjl' as const,
                  label: MODULES.gcjl.label,
                  val: asNumber(organ.gcjlCount),
                  color: MODULES.gcjl.cssColor,
                },
              ]
              const rawTotal = items.reduce((s, it) => s + it.val, 0)
              if (rawTotal <= 0) {
                return (
                  <div style={{ marginTop: 10, fontSize: 12.5, color: CSS_PALETTE.muted }}>
                    四模块产出结构占比：本周期暂无模块产出
                  </div>
                )
              }
              return (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 12.5, color: CSS_PALETTE.muted, marginBottom: 4 }}>
                    四模块产出结构占比
                  </div>
                  <div
                    className="brief-share-bar"
                    style={{
                      display: 'flex',
                      height: 8,
                      borderRadius: 'var(--radius-xs)',
                      overflow: 'hidden',
                      background: CSS_PALETTE.surface,
                    }}
                  >
                    {items.map((it) => (
                      <div
                        key={it.key}
                        className="brief-share-bar__seg"
                        style={{ width: `${(it.val / rawTotal) * 100}%`, background: it.color }}
                        title={`${it.label}：${formatNumber(it.val)}（${Math.round((it.val / rawTotal) * 100)}%）`}
                      />
                    ))}
                  </div>
                  <div
                    style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 10,
                      marginTop: 6,
                      fontSize: 12,
                      color: CSS_PALETTE.slate,
                    }}
                  >
                    {items.map((it) => (
                      <span key={it.key} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <span
                          className="brief-share-bar__seg"
                          style={{
                            display: 'inline-block',
                            width: 8,
                            height: 8,
                            borderRadius: 'var(--radius-xs)',
                            background: it.color,
                          }}
                        />
                        {it.label} {Math.round((it.val / rawTotal) * 100)}%
                      </span>
                    ))}
                  </div>
                </div>
              )
            })()}
          </div>
          <Alert
            type={organ.healthTier === 'D' ? 'warning' : 'info'}
            showIcon
            message={
              organ.healthTier === 'D'
                ? '运营建议：该园所处于 D级 待跟进状态，建议优先核实账号激活情况并安排线上/入园培训。'
                : '运营建议：保持教师核心模块高频使用，重点关注观察记录与家长端绑定联动。'
            }
          />
        </Space>
      )}
    </Modal>
  )
}
