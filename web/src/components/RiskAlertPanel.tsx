import { useEffect, useMemo, useRef, useState } from 'react'
import { useIsSmallScreen } from '../hooks/useMediaQuery'
import {
  Alert,
  Button,
  Collapse,
  Input,
  InputNumber,
  Modal,
  Space,
  Switch,
  Table,
  Tag,
  Tooltip,
  message,
} from 'antd'
import {
  AlertOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CopyOutlined,
  DownloadOutlined,
  RadarChartOutlined,
  SendOutlined,
} from '@ant-design/icons'
import {
  addOrganFollowUp,
  exportRiskDigest,
  fetchRiskDigest,
  fetchRiskWebhookConfig,
  saveRiskWebhookConfig,
  testRiskWebhookPush,
} from '../api/statistics'
import type { OrganMatrixRowVO, OrganModuleStatsQuery, RiskWebhookConfigVO } from '../types/statistics'
import { copyText, formatNumber, messageOf } from '../utils/format'
import { downloadBlob, downloadCsv, exportFilename } from '../utils/download'
import { requestLogin } from '../api/http'
import { TIER_LABELS } from '../constants/copy'

const STORAGE_KEY = 'dashboard.risk-alert.v1'

interface RiskRule {
  /** 健康分低于该阈值视为待跟进 */
  scoreThreshold: number
  /** 已标记的机构 key：organId-gardenId */
  handled: string[]
  /** 自定义说明，随规则一并持久化 */
  note: string
}

const DEFAULT_RULE: RiskRule = {
  scoreThreshold: 40,
  handled: [],
  note: '',
}

function readRule(): RiskRule {
  if (typeof window === 'undefined') return DEFAULT_RULE
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_RULE
    const parsed = JSON.parse(raw) as Partial<RiskRule>
    return {
      scoreThreshold:
        typeof parsed.scoreThreshold === 'number' &&
        parsed.scoreThreshold >= 0 &&
        parsed.scoreThreshold <= 100
          ? parsed.scoreThreshold
          : DEFAULT_RULE.scoreThreshold,
      handled: Array.isArray(parsed.handled) ? parsed.handled.filter((key) => typeof key === 'string') : [],
      note: typeof parsed.note === 'string' ? parsed.note : '',
    }
  } catch {
    return DEFAULT_RULE
  }
}

function rowKey(row: OrganMatrixRowVO): string {
  return `${row.organId}-${row.gardenId ?? 0}`
}

/** 校验群机器人 Webhook 地址：开启自动推送时必填且非空地址必须为合法 https:// */
export function validateWebhookUrl(url: string, enabled: boolean): string | null {
  const trimmed = url.trim()
  if (enabled && !trimmed) {
    return '开启自动推送前请填写企微 / 钉钉群机器人 Webhook 地址'
  }
  if (!trimmed) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' || !parsed.hostname) {
      return 'Webhook 地址必须为合法的 https:// 链接'
    }
    return null
  } catch {
    return 'Webhook 地址必须为合法的 https:// 链接'
  }
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>,
): Promise<PromiseSettledResult<R>[]> {
  const results = new Array<PromiseSettledResult<R>>(items.length)
  let nextIndex = 0
  const runWorker = async () => {
    while (nextIndex < items.length) {
      const idx = nextIndex
      nextIndex += 1
      try {
        const value = await worker(items[idx])
        results[idx] = { status: 'fulfilled', value }
      } catch (reason) {
        results[idx] = { status: 'rejected', reason }
      }
    }
  }
  const workerCount = Math.min(Math.max(1, limit), items.length)
  await Promise.all(Array.from({ length: workerCount }, () => runWorker()))
  return results
}

export interface RiskAlertPanelProps {
  matrix: OrganMatrixRowVO[]
  loading: boolean
  queryParams: OrganModuleStatsQuery
  isLoggedIn?: boolean
  onSelectOrgan: (row: OrganMatrixRowVO) => void
  onPriorityView: () => void
}

export default function RiskAlertPanel({
  matrix,
  loading,
  queryParams,
  isLoggedIn = false,
  onSelectOrgan,
  onPriorityView,
}: RiskAlertPanelProps) {
  const [rule, setRule] = useState<RiskRule>(readRule)
  const isSmallScreen = useIsSmallScreen()
  const [expanded, setExpanded] = useState(false)
  const [digestOpen, setDigestOpen] = useState(false)
  const [digestLoading, setDigestLoading] = useState(false)
  const [digestRows, setDigestRows] = useState<OrganMatrixRowVO[]>([])
  const [webhookConfig, setWebhookConfig] = useState<RiskWebhookConfigVO>({
    enabled: false,
    webhookUrl: '',
    configured: false,
  })
  const [webhookInput, setWebhookInput] = useState('')
  const [webhookEnabled, setWebhookEnabled] = useState(false)
  const [webhookSaving, setWebhookSaving] = useState(false)
  const [webhookTesting, setWebhookTesting] = useState(false)
  const digestReqIdRef = useRef(0)
  const digestAbortRef = useRef<AbortController | null>(null)
  const [digestError, setDigestError] = useState<string | null>(null)
  const [exportingExcel, setExportingExcel] = useState(false)
  const [markingOwner, setMarkingOwner] = useState<string | null>(null)

  const handleExportExcel = () => {
    if (!isLoggedIn) {
      message.warning('导出 Excel 需登录正式账号')
      return
    }
    setExportingExcel(true)
    void exportRiskDigest(queryParams)
      .then((blob) => downloadBlob(blob, exportFilename('风险预警园所明细', 'xlsx')))
      .then(() => message.success('风险预警 Excel 已开始下载'))
      .catch((err: unknown) => message.error(messageOf(err) || '导出风险预警 Excel 失败'))
      .finally(() => setExportingExcel(false))
  }

  const openRiskDigest = () => {
    const reqId = ++digestReqIdRef.current
    digestAbortRef.current?.abort()
    const controller = new AbortController()
    digestAbortRef.current = controller
    setDigestOpen(true)
    setDigestLoading(true)
    setDigestError(null)
    void Promise.allSettled([
      fetchRiskDigest(queryParams, { signal: controller.signal }),
      fetchRiskWebhookConfig({ signal: controller.signal }),
    ])
      .then(([digestRes, webhookRes]) => {
        if (reqId !== digestReqIdRef.current || controller.signal.aborted) return
        if (digestRes.status === 'fulfilled') {
          setDigestRows(Array.isArray(digestRes.value) ? digestRes.value : [])
        } else {
          const msg = `加载高危清单失败：${messageOf(digestRes.reason)}`
          setDigestRows([])
          setDigestError(msg)
          message.error(msg)
        }
        if (webhookRes.status === 'fulfilled' && webhookRes.value) {
          setWebhookConfig(webhookRes.value)
          setWebhookEnabled(Boolean(webhookRes.value.enabled))
          setWebhookInput(webhookRes.value.webhookUrl || '')
        } else if (webhookRes.status === 'rejected') {
          message.warning(`加载推送配置失败：${messageOf(webhookRes.reason)}`)
        }
      })
      .finally(() => {
        if (reqId === digestReqIdRef.current) {
          setDigestLoading(false)
        }
      })
  }

  const closeRiskDigest = () => {
    digestAbortRef.current?.abort()
    setDigestOpen(false)
  }

  useEffect(() => () => digestAbortRef.current?.abort(), [])

  const exportHitsCsv = (rows: OrganMatrixRowVO[], suffix: string) => {
    if (!isLoggedIn) {
      message.warning('请先登录平台账号后再导出预警清单')
      requestLogin('admin')
      return
    }
    if (rows.length === 0) return
    downloadCsv(
      rows,
      [
        { title: '所属机构', render: (r) => r.organName || `机构#${r.organId}` },
        { title: '园所', render: (r) => r.gardenName || '' },
        { title: '负责人', render: (r) => r.salesperson || '未分配' },
        { title: '城市', render: (r) => r.cityName || '' },
        { title: '健康分', render: (r) => r.healthScore },
        { title: '健康等级', render: (r) => r.healthTier },
        { title: '登录次数', render: (r) => r.loginCount },
        { title: '在职教师', render: (r) => r.teacherCount },
        { title: '童影拾光动态', render: (r) => r.tysgRecordCount },
        { title: '观察记录', render: (r) => r.gcjlCount },
        { title: '成长档案页', render: (r) => r.jncPageCount },
        { title: '智慧教学访问', render: (r) => r.zhjxCount },
        { title: '智能辅教调用', render: (r) => r.jncAiCount },
      ],
      exportFilename(suffix, 'csv'),
    )
    message.success('预警清单 CSV 已开始下载')
  }

  const copyGroupBroadcast = () => {
    if (digestRows.length === 0) return
    const grouped = new Map<string, string[]>()
    digestRows.forEach((row) => {
      const owner = row.salesperson || '未分配'
      const name = row.gardenName || row.organName || `园所#${row.organId}`
      const list = grouped.get(owner) ?? []
      list.push(`${name}(${formatNumber(row.healthScore)}分)`)
      grouped.set(owner, list)
    })
    const lines = [
      `【园所高危预警巡检播报（Top ${digestRows.length}）】`,
      ...Array.from(grouped.entries()).map(
        ([owner, items]) => `- @${owner}（${items.length}家）：${items.join('、')}`,
      ),
      '请相关负责人优先核实账号激活情况并登记跟进结论。',
    ]
    void copyText(lines.join('\n'))
      .then(() => message.success('巡检播报文本已复制，可直接粘贴至工作群'))
      .catch((err: unknown) => message.error(messageOf(err)))
  }

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(rule))
    } catch {
      // 隐私模式下 localStorage 不可用，规则仅在当前会话生效
    }
  }, [rule])

  const hits = useMemo(() => {
    return matrix
      .filter((row) => row.healthTier === 'D' || (row.healthScore ?? 100) < rule.scoreThreshold)
      .sort((a, b) => (a.healthScore ?? 0) - (b.healthScore ?? 0))
  }, [matrix, rule.scoreThreshold])

  const handledSet = useMemo(() => new Set(rule.handled), [rule.handled])

  const pending = useMemo(() => hits.filter((row) => !handledSet.has(rowKey(row))), [hits, handledSet])
  const handledCount = hits.length - pending.length

  const bySalesperson = useMemo(() => {
    const map = new Map<string, OrganMatrixRowVO[]>()
    pending.forEach((row) => {
      const owner = row.salesperson || '未分配'
      const list = map.get(owner) ?? []
      list.push(row)
      map.set(owner, list)
    })
    return Array.from(map.entries()).sort((a, b) => b[1].length - a[1].length)
  }, [pending])

  // 与后端跟进记录打通：标记已处理时同步写入一条简短跟进记录，消除单机 localStorage 孤岛（issues/125 F-03）
  const syncFollowUpToBackend = (rows: OrganMatrixRowVO[]) => {
    if (!isLoggedIn || rows.length === 0) return
    rows.forEach((row) => {
      void addOrganFollowUp({
        organId: row.organId,
        gardenId: row.gardenId,
        status: 'OTHER',
        remark: `预警清单标记已处理（健康分 ${row.healthScore ?? '—'}，${TIER_LABELS[row.healthTier] || row.healthTier}）`,
      }).catch((err) =>
        message.warning(`园所 ${row.gardenName || row.organName} 跟进同步失败：${messageOf(err)}`),
      )
    })
  }

  const toggleHandled = (key: string) => {
    const alreadyHandled = rule.handled.includes(key)
    setRule((prev) => ({
      ...prev,
      handled: alreadyHandled
        ? prev.handled.filter((item) => item !== key)
        : [...prev.handled, key].slice(-500),
    }))
    if (!alreadyHandled) {
      const row = hits.find((item) => rowKey(item) === key)
      if (row) syncFollowUpToBackend([row])
    }
  }

  const markAllHandled = async (owner: string) => {
    if (markingOwner !== null) return
    const rows = bySalesperson.find(([name]) => name === owner)?.[1] ?? []
    if (rows.length === 0) return
    if (!isLoggedIn) {
      const keys = rows.map(rowKey)
      setRule((prev) => ({ ...prev, handled: Array.from(new Set([...prev.handled, ...keys])).slice(-500) }))
      message.info('当前未登录，已仅保存在本机浏览器')
      return
    }
    setMarkingOwner(owner)
    try {
      const settled = await runWithConcurrency(rows, 3, (row) =>
        addOrganFollowUp({
          organId: row.organId,
          gardenId: row.gardenId,
          status: 'OTHER',
          remark: `预警清单标记已处理（健康分 ${row.healthScore ?? '—'}，${TIER_LABELS[row.healthTier] || row.healthTier}）`,
        }),
      )
      const okKeys: string[] = []
      let failCount = 0
      settled.forEach((res, idx) => {
        if (res.status === 'fulfilled') okKeys.push(rowKey(rows[idx]))
        else failCount += 1
      })
      if (okKeys.length > 0) {
        setRule((prev) => ({
          ...prev,
          handled: Array.from(new Set([...prev.handled, ...okKeys])).slice(-500),
        }))
      }
      if (failCount === 0) {
        message.success(`已同步标记 ${okKeys.length} 家预警园所为已处理`)
      } else {
        message.warning(`已同步 ${okKeys.length} 家，另有 ${failCount} 家写入失败，可重试`)
      }
    } finally {
      setMarkingOwner(null)
    }
  }

  const resetHandled = () => {
    setRule((prev) => ({ ...prev, handled: [] }))
  }

  const riskModal = digestOpen ? (
    <Modal
      title="当前范围 D 级预警清单（前 20）"
      open={digestOpen}
      onCancel={closeRiskDigest}
      width="min(820px, calc(100vw - 24px))"
      footer={
        <Space>
          <Button icon={<CopyOutlined />} disabled={digestRows.length === 0} onClick={copyGroupBroadcast}>
            一键复制群巡检播报
          </Button>
          <Button
            icon={<DownloadOutlined />}
            disabled={digestRows.length === 0}
            onClick={() => exportHitsCsv(digestRows, '全盘高危预警清单')}
          >
            导出清单 CSV
          </Button>
          <Button type="primary" onClick={closeRiskDigest}>
            关闭
          </Button>
        </Space>
      }
    >
      <Space direction="vertical" size={12} style={{ width: '100%' }}>
        <Collapse
          size="small"
          items={[
            {
              key: 'webhook',
              label: (
                <Space size={8}>
                  <span>企微 / 钉钉群每日定时推送配置（早 09:30 自动巡检）</span>
                  <Tag color={webhookConfig.enabled ? 'success' : 'default'}>
                    {webhookConfig.enabled ? '已开启' : '未开启'}
                  </Tag>
                </Space>
              ),
              children: (
                <Space direction="vertical" size={10} style={{ width: '100%' }}>
                  <Alert
                    type={isLoggedIn ? 'success' : 'info'}
                    showIcon
                    message={
                      isLoggedIn
                        ? '已登录平台账号，可直接修改自动巡检推送配置或触发测试推送'
                        : '当前未检测到登录态，重新登录后可修改推送配置或手动触发推送'
                    }
                    description="每日 09:30 自动巡检推送支持企微 / 钉钉群机器人 Webhook；保存前请确认机器人签名/关键词策略。"
                    action={
                      !isLoggedIn ? (
                        <Button size="small" type="primary" onClick={() => requestLogin('admin')}>
                          去登录
                        </Button>
                      ) : undefined
                    }
                  />
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                    <span>开启每日自动推送：</span>
                    <Switch
                      size="small"
                      checked={isLoggedIn ? webhookEnabled : webhookConfig.enabled}
                      disabled={!isLoggedIn}
                      onChange={setWebhookEnabled}
                    />
                    {webhookConfig.lastPushTime && (
                      <span style={{ fontSize: 12 }}>
                        上次推送：{webhookConfig.lastPushTime}（
                        {webhookConfig.lastPushStatus === 'SUCCESS'
                          ? '成功'
                          : webhookConfig.lastPushStatus === 'FAIL'
                            ? '失败'
                            : webhookConfig.lastPushStatus || '未知'}
                        {webhookConfig.lastPushMsg ? ` · ${webhookConfig.lastPushMsg}` : ''}）
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <Tooltip
                      title={
                        !isLoggedIn && webhookConfig.configured ? '地址已脱敏，登录后可修改配置' : undefined
                      }
                    >
                      <Input
                        style={{ flex: 1, minWidth: 'min(260px, 100%)' }}
                        placeholder="请输入企微 / 钉钉群机器人 Webhook 地址"
                        value={
                          isLoggedIn
                            ? webhookInput
                            : webhookConfig.configured
                              ? `${webhookConfig.webhookUrl}（已脱敏）`
                              : ''
                        }
                        readOnly={!isLoggedIn}
                        onChange={(e) => setWebhookInput(e.target.value)}
                      />
                    </Tooltip>
                    <Button
                      disabled={!isLoggedIn}
                      loading={webhookSaving}
                      onClick={() => {
                        const errMsg = validateWebhookUrl(webhookInput, webhookEnabled)
                        if (errMsg) {
                          message.warning(errMsg)
                          return
                        }
                        setWebhookSaving(true)
                        void saveRiskWebhookConfig({
                          enabled: webhookEnabled,
                          webhookUrl: webhookInput.trim(),
                        })
                          .then((saved) => {
                            if (saved) {
                              setWebhookConfig(saved)
                              setWebhookEnabled(Boolean(saved.enabled))
                            }
                            message.success('高危巡检推送配置已保存')
                          })
                          .catch((err) => message.error(messageOf(err) || '保存配置失败'))
                          .finally(() => setWebhookSaving(false))
                      }}
                    >
                      保存配置
                    </Button>
                    <Tooltip
                      title={
                        !webhookConfig.configured && !webhookInput.trim()
                          ? '请先填写并保存群机器人 Webhook 地址'
                          : undefined
                      }
                    >
                      <Button
                        type="primary"
                        icon={<SendOutlined />}
                        disabled={!isLoggedIn || (!webhookConfig.configured && !webhookInput.trim())}
                        loading={webhookTesting}
                        onClick={() => {
                          setWebhookTesting(true)
                          void testRiskWebhookPush(queryParams)
                            .then((res) => {
                              if (res) setWebhookConfig(res)
                              if (res?.lastPushStatus === 'FAIL') {
                                message.error(
                                  `测试推送失败：${res.lastPushMsg || '请检查 Webhook 地址与机器人配置'}`,
                                )
                              } else {
                                message.success(
                                  res?.lastPushStatus === 'SUCCESS'
                                    ? '测试巡检推送成功'
                                    : '测试巡检推送已触发',
                                )
                              }
                            })
                            .catch((err) => message.error(messageOf(err) || '推送失败'))
                            .finally(() => setWebhookTesting(false))
                        }}
                      >
                        立即推送一次
                      </Button>
                    </Tooltip>
                  </div>
                </Space>
              ),
            },
          ]}
        />
        {digestError && (
          <Alert
            type="error"
            showIcon
            message={digestError}
            style={{ marginBottom: 10 }}
            action={
              <Button size="small" onClick={openRiskDigest}>
                重试
              </Button>
            }
          />
        )}
        <Table<OrganMatrixRowVO>
          size="small"
          rowKey={(r) => `${r.organId}-${r.gardenId ?? 0}`}
          loading={digestLoading}
          pagination={false}
          scroll={{ y: isSmallScreen ? 260 : 380, x: 640 }}
          dataSource={digestRows}
          locale={{ emptyText: '当前筛选范围下暂无 D 级高危园所' }}
          columns={[
            {
              title: '园所 / 所属机构',
              width: 220,
              ellipsis: true,
              render: (_: unknown, r: OrganMatrixRowVO) => r.gardenName || r.organName || `园所#${r.organId}`,
            },
            { title: '负责人', dataIndex: 'salesperson', width: 95, render: (v?: string) => v || '未分配' },
            { title: '城市', dataIndex: 'cityName', width: 90, render: (v?: string) => v || '—' },
            {
              title: '健康分',
              dataIndex: 'healthScore',
              width: 80,
              align: 'right',
              render: (v: number) => <Tag color="error">{formatNumber(v)} 分</Tag>,
            },
            {
              title: '在职教师',
              dataIndex: 'teacherCount',
              width: 80,
              align: 'right',
              render: (v?: number) => formatNumber(v),
            },
            {
              title: '登录次数',
              dataIndex: 'loginCount',
              width: 80,
              align: 'right',
              render: (v?: number) => formatNumber(v),
            },
            {
              title: '操作',
              width: 90,
              align: 'center',
              render: (_: unknown, r: OrganMatrixRowVO) => (
                <Button
                  type="link"
                  size="small"
                  onClick={() => {
                    closeRiskDigest()
                    onSelectOrgan(r)
                  }}
                >
                  立即跟进
                </Button>
              ),
            },
          ]}
        />
      </Space>
    </Modal>
  ) : null

  const thresholdEditor = (
    <div className="risk-alert__rule">
      <span>健康分低于</span>
      <InputNumber
        min={0}
        max={100}
        value={rule.scoreThreshold}
        onChange={(value) => setRule((prev) => ({ ...prev, scoreThreshold: value ?? 40 }))}
        aria-label="预警健康分阈值"
      />
      <span>分即触发 · 规则保存在本机浏览器</span>
      {rule.handled.length > 0 && (
        <Button size="small" type="link" onClick={resetHandled}>
          清空已处理标记（{rule.handled.length}）
        </Button>
      )}
      <Input.TextArea
        placeholder="备注：例如本周重点回访安排（可选）"
        value={rule.note}
        onChange={(event) => setRule((prev) => ({ ...prev, note: event.target.value }))}
        rows={1}
        style={{ marginTop: 8 }}
      />
    </div>
  )

  if (loading && matrix.length === 0) {
    return (
      <>
        <Alert type="info" showIcon message="正在分析 D 级园所…" className="risk-alert" />
        {riskModal}
      </>
    )
  }

  if (hits.length === 0) {
    return (
      <>
        <Alert
          className="risk-alert"
          type="success"
          showIcon
          message="当前页没有触发预警的园所"
          description={`规则：D 级（${TIER_LABELS.D}）或健康分低于 ${rule.scoreThreshold}；仅检查当前页已加载的数据`}
          action={
            <Space size={6} wrap>
              <Button
                size="small"
                type={expanded ? 'default' : 'primary'}
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? '收起配置' : '配置与分派'}
              </Button>
              <Button size="small" icon={<RadarChartOutlined />} onClick={openRiskDigest}>
                当前范围 D 级预警
              </Button>
            </Space>
          }
        />
        {expanded && <div className="risk-alert__body">{thresholdEditor}</div>}
        {riskModal}
      </>
    )
  }

  return (
    <div className="risk-alert">
      <Alert
        className="risk-alert__summary"
        type={pending.length > 0 ? 'warning' : 'success'}
        showIcon
        icon={pending.length > 0 ? <AlertOutlined /> : <CheckCircleOutlined />}
        message={
          <span>
            {pending.length > 0 ? (
              <>
                当前页有 <strong className="tabular-nums">{formatNumber(pending.length)}</strong>{' '}
                所园所触发跟进规则
                {handledCount > 0 && (
                  <span className="risk-alert__handled">（已处理 {formatNumber(handledCount)} 家）</span>
                )}
              </>
            ) : (
              <>全部 {formatNumber(hits.length)} 所预警园所已标记处理</>
            )}
          </span>
        }
        description={`规则：D 级（${TIER_LABELS.D}）或健康分低于 ${rule.scoreThreshold} · 仅统计当前页 · 共 ${bySalesperson.length} 位负责人待分派`}
        action={
          <Space size={6} wrap>
            <Button
              size="small"
              type={expanded ? 'default' : 'primary'}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? '收起配置' : '配置与分派'}
            </Button>
            <Button size="small" icon={<RadarChartOutlined />} onClick={openRiskDigest}>
              当前范围 D 级预警
            </Button>
            {isLoggedIn && (
              <Button
                size="small"
                type="primary"
                icon={<DownloadOutlined />}
                loading={exportingExcel}
                onClick={handleExportExcel}
              >
                导出 Excel
              </Button>
            )}
            <Button
              size="small"
              icon={<DownloadOutlined />}
              onClick={() => exportHitsCsv(hits, '当前页预警清单')}
            >
              导出清单
            </Button>
            {pending.length > 0 && (
              <Button size="small" type="link" onClick={onPriorityView}>
                查看 D 级明细 ›
              </Button>
            )}
          </Space>
        }
      />

      {expanded && (
        <div className="risk-alert__body">
          {thresholdEditor}

          <Collapse
            ghost
            items={bySalesperson.map(([owner, rows]) => ({
              key: owner,
              label: (
                <Space size={8}>
                  <span>{owner}</span>
                  <Tag bordered={false} color="error">
                    {rows.length} 家待跟进
                  </Tag>
                </Space>
              ),
              children: (
                <div className="risk-alert__owners">
                  <Tooltip title={!isLoggedIn ? '当前未登录，仅保存在本机浏览器' : undefined}>
                    <Button
                      size="small"
                      loading={markingOwner === owner}
                      disabled={markingOwner !== null}
                      onClick={() => void markAllHandled(owner)}
                    >
                      全部标记已处理
                    </Button>
                  </Tooltip>
                  {rows.map((row) => {
                    const key = rowKey(row)
                    return (
                      <div className="risk-alert__row" key={key}>
                        <button type="button" className="risk-alert__org" onClick={() => onSelectOrgan(row)}>
                          {row.gardenName || row.organName || `园所#${row.organId}`}
                          <span className="risk-alert__score tabular-nums">
                            {formatNumber(row.healthScore)} 分 · {row.healthTier}
                          </span>
                        </button>
                        <Tooltip title="标记后不再计入待跟进，规则保存在本机">
                          <Button
                            size="small"
                            type="text"
                            icon={<ClockCircleOutlined />}
                            onClick={() => toggleHandled(key)}
                          >
                            标记已处理
                          </Button>
                        </Tooltip>
                      </div>
                    )
                  })}
                </div>
              ),
            }))}
          />
        </div>
      )}
      {riskModal}
    </div>
  )
}
