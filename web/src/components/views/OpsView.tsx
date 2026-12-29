import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert,
  Button,
  DatePicker,
  Popconfirm,
  Segmented,
  Select,
  Space,
  Table,
  Tag,
  Tooltip,
  message,
} from 'antd'
import { ReloadOutlined } from '@ant-design/icons'
import dayjs from 'dayjs'
import { fetchSdkHealthStats, fetchSyncHistory, triggerSyncDailyStat } from '../../api/statistics'
import { requestLogin } from '../../api/http'
import { APP_LABEL_MAP } from '../../constants/modules'
import type { SdkHealthVO, SyncHistoryVO } from '../../types/statistics'
import { asNumber, formatNumber, isAbortLikeError, messageOf } from '../../utils/format'
import '../../styles/cockpit.css'

/** 调度与监控页入参 */
interface OpsViewProps {
  active?: boolean
  /** 是否处于登录态 */
  isLoggedIn?: boolean
  /** 是否具备管理写权限 */
  canManage?: boolean
  statDate?: string
  refreshKey?: number
  onLoadingChange?: (loading: boolean) => void
  onLoaded?: () => void
}

export interface SyncFreshnessState {
  status: 'ok' | 'late' | 'pending' | 'unknown'
  text: string
  detail: string
}

/** 基于最近成功同步时间计算 T-1 数据源时效状态；凌晨 00:00–06:00 的 1 天滞后视为等待今日同步 */
export function resolveFreshness(syncHistory: SyncHistoryVO[], now = dayjs()): SyncFreshnessState {
  const latest = syncHistory.find((row) => row.status === 'SUCCESS')?.syncTime
  if (!latest) return { status: 'unknown', text: '暂无成功同步记录', detail: '请手动触发补算或等待定时任务' }
  const parsed = dayjs(latest.replace(' ', 'T'))
  if (!parsed.isValid()) return { status: 'unknown', text: '同步时间格式异常', detail: latest }
  const expected = now.subtract(1, 'day').startOf('day')
  const isFresh = !parsed.isBefore(expected)
  const lagDays = Math.max(0, expected.startOf('day').diff(parsed.startOf('day'), 'day'))
  const detail = `最近成功同步：${latest}`
  if (isFresh) {
    return { status: 'ok', text: '正常（截至昨日已产出）', detail }
  }
  if (lagDays === 1 && now.hour() < 6) {
    return { status: 'pending', text: '待今日凌晨同步（昨日已产出）', detail }
  }
  return { status: 'late', text: `延迟告警（落后 ${lagDays} 天）`, detail }
}

/** 调度与监控独立视图：宽表同步状态、手动补算、数据源时效与埋点健康监控 */
export default function OpsView({
  active = true,
  isLoggedIn = false,
  canManage = isLoggedIn,
  statDate,
  refreshKey = 0,
  onLoadingChange,
  onLoaded,
}: OpsViewProps) {
  const [syncLoading, setSyncLoading] = useState(false)
  const [syncTriggerLoading, setSyncTriggerLoading] = useState(false)
  const [syncDays, setSyncDays] = useState(7)
  const [syncHistory, setSyncHistory] = useState<SyncHistoryVO[]>([])
  const [sdkLoading, setSdkLoading] = useState(false)
  const [sdkDateOffset, setSdkDateOffset] = useState(0)
  const [sdkHealth, setSdkHealth] = useState<SdkHealthVO[]>([])
  const [sdkCustomDate, setSdkCustomDate] = useState<string | null>(null)
  const [sdkError, setSdkError] = useState<string | null>(null)
  const [sdkReloadKey, setSdkReloadKey] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const syncReqIdRef = useRef(0)
  const syncAbortRef = useRef<AbortController | null>(null)
  const pollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pollAbortRef = useRef<AbortController | null>(null)
  const pageLoading = syncLoading || sdkLoading

  useEffect(() => {
    onLoadingChange?.(pageLoading)
  }, [pageLoading, onLoadingChange])

  useEffect(() => () => onLoadingChange?.(false), [onLoadingChange])

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      clearTimeout(pollTimerRef.current)
      pollTimerRef.current = null
    }
    if (pollAbortRef.current) {
      pollAbortRef.current.abort()
      pollAbortRef.current = null
    }
  }, [])

  useEffect(() => {
    return () => {
      stopPolling()
      syncAbortRef.current?.abort()
    }
  }, [stopPolling])

  /** 基于最新成功同步记录计算 T-1 数据源时效状态灯 */
  const freshness = useMemo(() => resolveFreshness(syncHistory), [syncHistory])

  /** 手动补算后串行短轮询同步历史，避免慢响应重叠并发与无限重试 */
  const pollSyncAfterTrigger = useCallback(
    (baseline: string | undefined) => {
      stopPolling()
      let ticks = 0
      let consecutiveErrors = 0
      const runTick = () => {
        ticks += 1
        const reqId = ++syncReqIdRef.current
        const controller = new AbortController()
        pollAbortRef.current = controller
        void fetchSyncHistory({ signal: controller.signal })
          .then((rows) => {
            if (controller.signal.aborted || reqId !== syncReqIdRef.current) return
            consecutiveErrors = 0
            const list = Array.isArray(rows) ? rows : []
            setSyncHistory(list)
            const latest = list[0]?.syncTime
            if ((latest && latest !== baseline) || ticks >= 10) {
              stopPolling()
              if (latest && latest !== baseline) {
                message.success('日汇总数据补算已产出新记录')
              } else {
                message.warning('补算仍在后台执行，请稍后刷新记录')
              }
              return
            }
            pollTimerRef.current = setTimeout(runTick, 3000)
          })
          .catch((err: unknown) => {
            if (controller.signal.aborted || isAbortLikeError(err)) return
            consecutiveErrors += 1
            if (consecutiveErrors >= 3) {
              stopPolling()
              message.error('查询补算进度连续失败，请稍后手动刷新')
              return
            }
            if (ticks >= 10) {
              stopPolling()
              return
            }
            pollTimerRef.current = setTimeout(runTick, 3000)
          })
      }
      pollTimerRef.current = setTimeout(runTick, 3000)
    },
    [stopPolling],
  )

  const loadSyncHistory = useCallback(() => {
    syncAbortRef.current?.abort()
    const controller = new AbortController()
    syncAbortRef.current = controller
    const reqId = ++syncReqIdRef.current
    setSyncLoading(true)
    void fetchSyncHistory({ signal: controller.signal })
      .then((rows) => {
        if (controller.signal.aborted || reqId !== syncReqIdRef.current) return
        setSyncHistory(Array.isArray(rows) ? rows : [])
        setError(null)
        onLoaded?.()
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || isAbortLikeError(err)) return
        if (reqId === syncReqIdRef.current) {
          setError(`加载同步记录失败：${messageOf(err)}`)
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && reqId === syncReqIdRef.current) setSyncLoading(false)
      })
  }, [onLoaded])

  useEffect(() => {
    if (!active) return
    loadSyncHistory()
  }, [active, refreshKey, loadSyncHistory])

  useEffect(() => {
    if (!active) return
    const targetDate = (() => {
      if (sdkCustomDate) return sdkCustomDate
      if (sdkDateOffset === 0) return statDate || undefined
      const base = statDate ? new Date(`${statDate}T00:00:00`) : new Date()
      if (Number.isNaN(base.getTime())) return statDate || undefined
      base.setDate(base.getDate() + sdkDateOffset)
      return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, '0')}-${String(base.getDate()).padStart(2, '0')}`
    })()
    const controller = new AbortController()
    let cancelled = false
    setSdkLoading(true)
    setSdkError(null)
    fetchSdkHealthStats(targetDate, { signal: controller.signal })
      .then((rows) => {
        if (!cancelled) setSdkHealth(Array.isArray(rows) ? rows : [])
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted || isAbortLikeError(err)) return
        setSdkError(`埋点健康数据加载失败：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setSdkLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [active, statDate, sdkDateOffset, sdkCustomDate, refreshKey, sdkReloadKey])

  return (
    <div className="cockpit-shell">
      {error && <Alert className="cockpit-alert" type="warning" showIcon closable message={error} />}

      <div className="cockpit-panel">
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">日汇总数据同步与手动补算</div>
            <div className="cockpit-panel__subtitle">
              同步范围覆盖近 N 日（不含今日），下方展示最近 20 次定时任务或手动补算记录
            </div>
          </div>
          <Space size={8} wrap>
            <Select
              size="small"
              aria-label="选择同步天数"
              value={syncDays}
              onChange={setSyncDays}
              className="ops-days-select"
              options={[
                { label: '近 1 天', value: 1 },
                { label: '近 7 天', value: 7 },
                { label: '近 30 天', value: 30 },
                { label: '近 90 天', value: 90 },
              ]}
            />
            {canManage ? (
              <Popconfirm
                title={`重新同步近 ${syncDays} 天统计数据？`}
                description="同步期间相关统计结果可能短暂更新，请确认继续。"
                okText="重新同步"
                cancelText="取消"
                onConfirm={() => {
                  setSyncTriggerLoading(true)
                  const baseline = syncHistory[0]?.syncTime
                  void triggerSyncDailyStat(syncDays)
                    .then(() => {
                      message.success(`已触发近 ${syncDays} 天统计数据同步，正在跟踪产出结果`)
                      pollSyncAfterTrigger(baseline)
                    })
                    .catch((err: unknown) => {
                      message.warning(err instanceof Error ? err.message : '同步失败，请稍后重试')
                    })
                    .finally(() => setSyncTriggerLoading(false))
                }}
              >
                <Button size="small" type="primary" loading={syncTriggerLoading}>
                  重新同步
                </Button>
              </Popconfirm>
            ) : (
              <Tooltip
                title={
                  isLoggedIn
                    ? '当前账号暂无数据同步权限，请切换具备运维权限的管理员账号'
                    : '请先登录平台管理员账号后再同步统计数据'
                }
              >
                <Button size="small" type="primary" disabled>
                  重新同步
                </Button>
              </Tooltip>
            )}
            <Button size="small" icon={<ReloadOutlined />} onClick={loadSyncHistory} loading={syncLoading}>
              刷新记录
            </Button>
          </Space>
        </div>

        <Alert
          type={canManage ? 'success' : isLoggedIn ? 'warning' : 'info'}
          showIcon
          message={
            canManage
              ? '已登录平台管理员账号，可直接触发日汇总数据补算'
              : isLoggedIn
                ? '当前账号暂无数据同步权限，请切换具备运维权限的管理员账号'
                : '当前未检测到登录态，重新登录后可触发日汇总数据手动补算'
          }
          action={
            !canManage ? (
              <Button size="small" type="primary" onClick={() => requestLogin('admin')}>
                去登录
              </Button>
            ) : undefined
          }
        />

        <div className="sync-freshness">
          <div className="sync-freshness__title">当前平台各数据源时效口径</div>
          <div className="sync-freshness__grid">
            <div className="sync-freshness__item">
              <span className="sync-freshness__label">汇总 / 趋势 / 漏斗 / 健康分</span>
              <span className="sync-freshness__value">
                <Tag
                  color={
                    freshness.status === 'ok'
                      ? 'success'
                      : freshness.status === 'pending'
                        ? 'processing'
                        : freshness.status === 'late'
                          ? 'error'
                          : 'default'
                  }
                >
                  {freshness.text}
                </Tag>
              </span>
              <span className="sync-freshness__detail">{freshness.detail}</span>
            </div>
            <div className="sync-freshness__item">
              <span className="sync-freshness__label">用户活跃 / 日活 / 在线人数</span>
              <span className="sync-freshness__value">当日实时</span>
            </div>
            <div className="sync-freshness__item">
              <span className="sync-freshness__label">园所明细 / 教师行为 / 家长参与</span>
              <span className="sync-freshness__value">日汇总（部分直查）</span>
            </div>
            <div className="sync-freshness__item">
              <span className="sync-freshness__label">实测活跃时长</span>
              <span className="sync-freshness__value">按所选周期统计</span>
            </div>
          </div>
          <div className="sync-freshness__note">
            不同来源同屏对比时请注意口径差异；顶栏「刷新于」为页面拉取时间，非数据本身的更新时间。
          </div>
        </div>

        <Table<SyncHistoryVO>
          size="small"
          rowKey={(r, idx) => `${r.syncTime}-${idx}`}
          loading={syncLoading}
          pagination={{ pageSize: 10, showSizeChanger: false }}
          scroll={{ x: 680 }}
          dataSource={syncHistory}
          locale={{ emptyText: '暂无同步执行记录（首次触发同步或定时任务执行后将自动记录）' }}
          columns={[
            { title: '执行时间', dataIndex: 'syncTime', width: 170 },
            { title: '同步天数', dataIndex: 'days', width: 90, align: 'right' },
            {
              title: '执行耗时',
              dataIndex: 'durationMs',
              width: 100,
              align: 'right',
              render: (ms?: number) =>
                typeof ms === 'number' && Number.isFinite(ms) ? `${(ms / 1000).toFixed(2)}s` : '—',
            },
            {
              title: '状态',
              dataIndex: 'status',
              width: 100,
              render: (status: SyncHistoryVO['status']) => {
                const color =
                  status === 'SUCCESS' ? 'success' : status === 'PARTIAL_FAIL' ? 'warning' : 'error'
                const text = status === 'SUCCESS' ? '成功' : status === 'PARTIAL_FAIL' ? '部分失败' : '失败'
                return <Tag color={color}>{text}</Tag>
              },
            },
            { title: '触发人', dataIndex: 'operator', width: 110 },
            {
              title: '异常信息',
              dataIndex: 'errorMessage',
              ellipsis: true,
              render: (v?: string) => (
                <Tooltip title={v || undefined}>
                  <span>{v || '—'}</span>
                </Tooltip>
              ),
            },
          ]}
        />
      </div>

      <div className="cockpit-panel">
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">各端采集健康监控</div>
            <div className="cockpit-panel__subtitle">
              按应用维度核验当日心跳与事件上报量，及时发现埋点断流
            </div>
          </div>
          <Space size={8} wrap>
            <Segmented
              size="small"
              value={sdkCustomDate ? undefined : sdkDateOffset}
              onChange={(val) => {
                setSdkCustomDate(null)
                setSdkDateOffset(val as number)
              }}
              options={[
                { label: '当日', value: 0 },
                { label: '前 1 日', value: -1 },
                { label: '前 2 日', value: -2 },
              ]}
            />
            <DatePicker
              size="small"
              aria-label="选择埋点健康日期"
              placeholder="指定日期"
              value={sdkCustomDate ? dayjs(sdkCustomDate) : null}
              onChange={(d) => setSdkCustomDate(d ? d.format('YYYY-MM-DD') : null)}
            />
          </Space>
        </div>
        {sdkError && (
          <Alert
            className="cockpit-alert"
            type="warning"
            showIcon
            message={sdkError}
            action={
              <Button size="small" onClick={() => setSdkReloadKey((key) => key + 1)}>
                重试
              </Button>
            }
          />
        )}
        {sdkHealth.some((r) => !asNumber(r.activeUsers) || !asNumber(r.pageViewCount)) && (
          <Alert type="warning" showIcon message="检测到核心端上报量掉零，请排查对应端采集或鉴权状态" />
        )}
        <Table<SdkHealthVO>
          size="small"
          rowKey={(r, idx) => `${r.appCode ?? idx}`}
          loading={sdkLoading}
          pagination={false}
          scroll={{ x: 960 }}
          dataSource={sdkHealth}
          rowClassName={(row) =>
            !asNumber(row.activeUsers) || !asNumber(row.pageViewCount) ? 'ops-sdk-row--zero' : ''
          }
          locale={{ emptyText: '暂无埋点健康上报记录' }}
          columns={[
            { title: '应用编码', dataIndex: 'appCode', width: 100 },
            {
              title: '应用名称',
              dataIndex: 'appCode',
              key: 'appName',
              width: 170,
              render: (code: number, row: SdkHealthVO) => (
                <Space size={4}>
                  <span>{APP_LABEL_MAP[code] || `应用 ${code}`}</span>
                  {asNumber(row.activeUsers) === 0 || asNumber(row.pageViewCount) === 0 ? (
                    <Tag
                      color={
                        asNumber(row.activeUsers) === 0 && asNumber(row.pageViewCount) === 0
                          ? 'error'
                          : 'warning'
                      }
                    >
                      {asNumber(row.activeUsers) === 0 && asNumber(row.pageViewCount) === 0
                        ? '无上报'
                        : '部分掉零'}
                    </Tag>
                  ) : (
                    <Tag color="success">正常上报</Tag>
                  )}
                </Space>
              ),
            },
            {
              title: '活跃用户',
              dataIndex: 'activeUsers',
              width: 100,
              align: 'right',
              render: (v?: number) => formatNumber(v),
            },
            {
              title: '浏览次数',
              dataIndex: 'pageViewCount',
              width: 100,
              align: 'right',
              render: (v?: number) => formatNumber(v),
            },
            {
              title: '浏览人数',
              dataIndex: 'pageViewUsers',
              width: 100,
              align: 'right',
              render: (v?: number) => formatNumber(v),
            },
            {
              title: '累计时长(分)',
              dataIndex: 'durationMinutes',
              width: 115,
              align: 'right',
              render: (v?: number) => formatNumber(v),
            },
            {
              title: '最近活跃',
              dataIndex: 'lastActiveTime',
              width: 170,
              render: (v?: string) => v || '—',
            },
          ]}
        />
      </div>
    </div>
  )
}
