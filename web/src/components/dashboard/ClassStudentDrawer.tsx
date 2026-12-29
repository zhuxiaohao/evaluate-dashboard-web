import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Drawer, Input, Progress, Space, Switch, Table, Tag, Typography, message } from 'antd'
import { CopyOutlined } from '@ant-design/icons'
import type { ColumnsType } from 'antd/es/table'
import { fetchClassStudentStats } from '../../api/statistics'
import type { ClassStudentStatVO, ClassSummaryVO } from '../../types/statistics'
import { CSS_PALETTE } from '../../constants/theme'
import { copyText, formatNumber, messageOf } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import AnimatedNumber from '../ui/AnimatedNumber'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'

const { Text } = Typography

interface ClassStudentDrawerProps {
  cls: ClassSummaryVO | null
  organId?: number
  gardenId?: number
  startDate?: string
  endDate?: string
  authOnly?: boolean
  onClose: () => void
}

/** 班级下每位幼儿的保教明细抽屉（童影拾光 / 观察记录 / 成长档案） */
export function ClassStudentDrawer({
  cls,
  organId,
  gardenId,
  startDate,
  endDate,
  authOnly = true,
  onClose,
}: ClassStudentDrawerProps) {
  const isSmallScreen = useIsSmallScreen()
  const [rows, setRows] = useState<ClassStudentStatVO[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [keyword, setKeyword] = useState('')
  const [onlyUnattended, setOnlyUnattended] = useState(false)
  const [onlyUnbound, setOnlyUnbound] = useState(false)

  useEffect(() => {
    if (!cls) {
      setRows([])
      setError(null)
      return
    }
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setError(null)
    void fetchClassStudentStats(
      {
        organId,
        gardenId: cls.gardenId ?? gardenId,
        classId: cls.classId,
        startDate,
        endDate,
      },
      { signal: controller.signal },
      authOnly,
    )
      .then((res) => {
        if (!cancelled) setRows(Array.isArray(res) ? res : [])
      })
      .catch((err) => {
        if (!cancelled && !controller.signal.aborted) {
          setError(messageOf(err) || '加载班级幼儿明细失败')
          setRows([])
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [cls, organId, gardenId, startDate, endDate, authOnly])

  const stats = useMemo(() => {
    const total = rows.length
    const bound = rows.filter((r) => r.parentBound).length
    const observed = rows.filter((r) => (r.gcjlCount || 0) > 0).length
    const unattended = rows.filter((r) => (r.totalOutput || 0) <= 0).length
    return {
      total,
      bound,
      observedRate: total > 0 ? Math.round((observed / total) * 100) : 0,
      unattended,
    }
  }, [rows])

  const filtered = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    return rows.filter((r) => {
      if (onlyUnattended && (r.totalOutput || 0) > 0 && (r.gcjlCount || 0) > 0) return false
      if (onlyUnbound && r.parentBound) return false
      if (!kw) return true
      return (r.studentName || '').toLowerCase().includes(kw)
    })
  }, [rows, keyword, onlyUnattended, onlyUnbound])

  const copyFollowList = () => {
    const unboundNames = rows.filter((r) => !r.parentBound).map((r) => r.studentName)
    const zeroNames = rows.filter((r) => (r.totalOutput || 0) <= 0).map((r) => r.studentName)
    const lines = [
      `【${cls?.className || '班级'} 待关注幼儿名单】`,
      unboundNames.length > 0
        ? `- 未绑定家长（${unboundNames.length}人）：${unboundNames.join('、')}`
        : '- 家长绑定已全部完成',
      zeroNames.length > 0
        ? `- 周期零记录幼儿（${zeroNames.length}人）：${zeroNames.join('、')}`
        : '- 本期幼儿记录已全覆盖',
    ]
    void copyText(lines.join('\n'))
      .then(() => message.success('待关注幼儿名单已复制，可直接发至教师群'))
      .catch((err) => message.error(messageOf(err) || '复制失败'))
  }

  /** NF-05：导出需督办幼儿明细为 CSV，便于离线分发与留痕 */
  const exportFollowCsv = () => {
    const targets = rows.filter((r) => !r.parentBound || (r.totalOutput || 0) <= 0)
    if (targets.length === 0) {
      message.info('当前班级暂无待关注幼儿')
      return
    }
    const header = '幼儿姓名,家长绑定,观察记录数,保教产出,需关注原因'
    const lines = targets.map((r) => {
      const reasons = [!r.parentBound ? '家长未绑定' : '', (r.totalOutput || 0) <= 0 ? '周期零记录' : '']
        .filter(Boolean)
        .join('；')
      return [
        r.studentName,
        r.parentBound ? '已绑定' : '未绑定',
        r.gcjlCount || 0,
        r.totalOutput || 0,
        reasons,
      ]
        .map((v) => {
          const text = String(v)
          const safe = text && /^[=+\-@\t\r]/.test(text) ? `'${text}` : text
          return `"${safe.replace(/"/g, '""')}"`
        })
        .join(',')
    })
    const blob = new Blob([`\uFEFF${[header, ...lines].join('\n')}`], {
      type: 'text/csv;charset=utf-8',
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    const now = new Date()
    const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
    link.download = `${cls?.className || '班级'}_待关注幼儿名单_${localDate}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    message.success(`已导出 ${targets.length} 条待关注幼儿名单`)
  }

  const columns: ColumnsType<ClassStudentStatVO> = [
    {
      title: '幼儿姓名',
      dataIndex: 'studentName',
      key: 'studentName',
      width: 120,
      fixed: 'left',
      render: (val: string, r) => (
        <Space size={6}>
          <Text strong>{val}</Text>
          {(r.totalOutput || 0) <= 0 && <Tag color="warning">零记录</Tag>}
        </Space>
      ),
    },
    {
      title: '家长绑定',
      dataIndex: 'parentBound',
      key: 'parentBound',
      width: 96,
      render: (bound: boolean) =>
        bound ? <Tag color="success">已绑定</Tag> : <Tag color="error">未绑定</Tag>,
    },
    {
      title: '童影拾光(动态/图/视)',
      key: 'tysg',
      width: 155,
      sorter: (a, b) => a.tysgRecordCount - b.tysgRecordCount,
      render: (_, r) => (
        <span className="tabular-nums">
          {formatNumber(r.tysgRecordCount)} 条 · {formatNumber(r.tysgPhotoCount)}图/
          {formatNumber(r.tysgVideoCount)}视
        </span>
      ),
    },
    {
      title: '观察记录',
      key: 'gcjl',
      width: 165,
      sorter: (a, b) => a.gcjlCount - b.gcjlCount,
      render: (_, r) => (
        <div>
          <span
            className="tabular-nums"
            style={{ color: r.gcjlCount > 0 ? CSS_PALETTE.ink : CSS_PALETTE.warning }}
          >
            {formatNumber(r.gcjlCount)} 篇
          </span>
          {r.lastObserveTime && (
            <div style={{ fontSize: 12, color: CSS_PALETTE.muted }}>最近：{r.lastObserveTime}</div>
          )}
        </div>
      ),
    },
    {
      title: '成长档案(已编/总页)',
      key: 'jnc',
      width: 185,
      sorter: (a, b) => a.jncPageCount - b.jncPageCount,
      render: (_, r) => {
        const pct =
          r.jncPageCount > 0 ? Math.min(100, Math.round((r.jncEditedPages / r.jncPageCount) * 100)) : 0
        return (
          <Space size={8}>
            <Progress
              aria-label={`${r.className || `班级#${r.classId}`}成长档案编辑率`}
              percent={pct}
              size="small"
              showInfo={false}
              style={{ width: 64, margin: 0 }}
              strokeColor={pct >= 70 ? CSS_PALETTE.brand : CSS_PALETTE.warning}
            />
            <span className="tabular-nums" style={{ fontSize: 12 }}>
              {formatNumber(r.jncEditedPages)}/{formatNumber(r.jncPageCount)}页
              {r.jncPublishBatches > 0 ? ` · ${r.jncPublishBatches}批` : ''}
            </span>
          </Space>
        )
      },
    },
    {
      title: '保教合计',
      dataIndex: 'totalOutput',
      key: 'totalOutput',
      width: 96,
      align: 'right',
      defaultSortOrder: 'descend',
      sorter: (a, b) => a.totalOutput - b.totalOutput,
      render: (v: number) => (
        <Text
          strong
          className="tabular-nums"
          style={{ color: v > 0 ? CSS_PALETTE.brand : CSS_PALETTE.muted }}
        >
          {formatNumber(v)}
        </Text>
      ),
    },
  ]

  return (
    <Drawer
      title={cls ? `${cls.className} · 幼儿保教明细` : '幼儿保教明细'}
      open={Boolean(cls)}
      onClose={onClose}
      width="min(920px, 100vw)"
    >
      <Space direction="vertical" size="middle" style={{ width: '100%' }}>
        <div className="cockpit-telemetry-strip">
          <div className="cockpit-telemetry-pill">
            <span>在班幼儿</span>
            <strong className="tabular-nums">
              <AnimatedNumber value={stats.total} suffix=" 人" />
            </strong>
          </div>
          <div className="cockpit-telemetry-pill">
            <span>已绑定家长</span>
            <strong className="tabular-nums" style={{ color: CSS_PALETTE.teal }}>
              <AnimatedNumber value={stats.bound} suffix=" 人" />
            </strong>
          </div>
          <div className="cockpit-telemetry-pill">
            <span>观察记录覆盖率</span>
            <strong className="tabular-nums" style={{ color: CSS_PALETTE.success }}>
              <AnimatedNumber value={stats.observedRate} suffix="%" />
            </strong>
          </div>
          <div className="cockpit-telemetry-pill">
            <span>周期零记录幼儿</span>
            <strong
              className="tabular-nums"
              style={{ color: stats.unattended > 0 ? CSS_PALETTE.warning : CSS_PALETTE.success }}
            >
              <AnimatedNumber value={stats.unattended} suffix=" 人" />
            </strong>
          </div>
        </div>

        <Space wrap style={{ justifyContent: 'space-between', width: '100%' }}>
          <Input.Search
            allowClear
            placeholder="搜索幼儿姓名"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            style={{ width: '100%', maxWidth: isSmallScreen ? undefined : 220 }}
          />
          <Space wrap size={12}>
            <Space size={6}>
              <Switch size="small" checked={onlyUnattended} onChange={setOnlyUnattended} />
              <Text type="secondary">仅看未观察 / 零记录</Text>
            </Space>
            <Space size={6}>
              <Switch size="small" checked={onlyUnbound} onChange={setOnlyUnbound} />
              <Text type="secondary">仅看未绑定家长</Text>
            </Space>
            <Button
              size="small"
              icon={<CopyOutlined />}
              disabled={rows.length === 0}
              onClick={copyFollowList}
            >
              复制关注名单
            </Button>
            <Button size="small" disabled={rows.length === 0} onClick={exportFollowCsv}>
              导出 CSV
            </Button>
          </Space>
        </Space>

        {error && <Alert type="error" showIcon message={error} />}

        {loading ? (
          <SkeletonRows rows={6} />
        ) : filtered.length === 0 ? (
          <EmptyBlock title="暂无匹配的幼儿记录" compact />
        ) : (
          <Table<ClassStudentStatVO>
            rowKey={(r) => String(r.studentId)}
            size="small"
            columns={columns}
            dataSource={filtered}
            scroll={{ x: 840 }}
            pagination={{ pageSize: 12, showSizeChanger: false, showTotal: (t) => `共 ${t} 名幼儿` }}
          />
        )}
      </Space>
    </Drawer>
  )
}
