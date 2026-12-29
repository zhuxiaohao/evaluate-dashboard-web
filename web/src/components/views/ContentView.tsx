import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Alert, Button, Table, Tooltip } from 'antd'
import type { ColumnsType } from 'antd/es/table'
import { ArrowRightOutlined } from '@ant-design/icons'
import {
  fetchCockpitInsights,
  fetchJncStyleUsage,
  fetchModuleSemesterCoverage,
  fetchZhjxOverview,
} from '../../api/statistics'
import type {
  CockpitInsightsVO,
  JncStyleUsageSummaryVO,
  ModuleSemesterCoverageVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  ZhjxOverviewVO,
} from '../../types/statistics'
import { asNumber, displayText, formatNumber, isAbortLikeError, messageOf } from '../../utils/format'
import ContentInsightSection from '../dashboard/ContentInsightSection'
import HealthTierTag from '../ui/HealthTierTag'
import AnimatedNumber from '../ui/AnimatedNumber'
import { EmptyBlock, KpiSkeleton, SkeletonRows } from '../ui/StateBlocks'
import '../../styles/cockpit.css'

const JNC_DEEP_PAGE_GT = 6

/** 四模块全景分析页入参 */
interface ContentViewProps {
  active?: boolean
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  loading: boolean
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
  onSelectCity?: (city: string) => void
  onNavigateView?: (mode: 'zhjx' | 'crossModule' | 'detail') => void
}

/** 四模块全景分析视图：学期覆盖三卡 + 智慧教学快捷概况 + 分园四模块产出对比矩阵 */
export default function ContentView({
  active = true,
  matrix,
  matrixTotal,
  loading,
  queryParams,
  refreshKey = 0,
  onSelectOrgan,
  onNavigateView,
}: ContentViewProps) {
  const [reloadKey, setReloadKey] = useState(0)
  const [insights, setInsights] = useState<CockpitInsightsVO | null>(null)
  const [insightsError, setInsightsError] = useState<string | null>(null)
  const [zhjxOverview, setZhjxOverview] = useState<ZhjxOverviewVO | null>(null)
  const [zhjxOverviewLoading, setZhjxOverviewLoading] = useState(active)
  const [styleUsage, setStyleUsage] = useState<JncStyleUsageSummaryVO | null>(null)
  const [styleUsageLoading, setStyleUsageLoading] = useState(false)
  const [styleUsageError, setStyleUsageError] = useState<string | null>(null)
  const [archiveVersion, setArchiveVersion] = useState<0 | 1 | 2>(0)
  const [tysgCoverage, setTysgCoverage] = useState<ModuleSemesterCoverageVO | null>(null)
  const [tysgCoverageLoading, setTysgCoverageLoading] = useState(false)
  const [tysgCoverageError, setTysgCoverageError] = useState<string | null>(null)
  const [gcjlCoverage, setGcjlCoverage] = useState<ModuleSemesterCoverageVO | null>(null)
  const [gcjlCoverageLoading, setGcjlCoverageLoading] = useState(false)
  const [gcjlCoverageError, setGcjlCoverageError] = useState<string | null>(null)
  const lastInsightsKeyRef = useRef('')
  const lastZhjxKeyRef = useRef('')
  const lastStyleKeyRef = useRef('')
  const lastTysgKeyRef = useRef('')
  const lastGcjlKeyRef = useRef('')

  const semesterQueryParams = useMemo<OrganModuleStatsQuery>(
    () => ({
      organId: queryParams.organId,
      gardenId: queryParams.gardenId,
      salesperson: queryParams.salesperson,
      cityName: queryParams.cityName,
      organName: queryParams.organName,
      gardenName: queryParams.gardenName,
    }),
    [
      queryParams.organId,
      queryParams.gardenId,
      queryParams.salesperson,
      queryParams.cityName,
      queryParams.organName,
      queryParams.gardenName,
    ],
  )

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}|${reloadKey}`
    if (lastInsightsKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    fetchCockpitInsights({ ...queryParams, includeScatter: false }, { signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        lastInsightsKeyRef.current = key
        setInsights(res ?? null)
        setInsightsError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setInsightsError(`全量聚合统计：${messageOf(err)}`)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [active, queryParams, refreshKey, reloadKey])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(queryParams)}|${refreshKey}|${reloadKey}`
    if (lastZhjxKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setZhjxOverviewLoading(true)
    fetchZhjxOverview(queryParams, { signal: controller.signal })
      .then((res) => {
        if (cancelled) return
        lastZhjxKeyRef.current = key
        setZhjxOverview(res ?? null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted || isAbortLikeError(err)) return
        setInsightsError((prev) => prev || `智慧教学总览加载失败：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setZhjxOverviewLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [active, queryParams, refreshKey, reloadKey])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(semesterQueryParams)}|${refreshKey}|${reloadKey}|v${archiveVersion}`
    if (lastStyleKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setStyleUsageLoading(true)
    fetchJncStyleUsage(
      {
        ...semesterQueryParams,
        studentPageCountGt: JNC_DEEP_PAGE_GT,
        ...(archiveVersion ? { archiveVersion } : {}),
      },
      { signal: controller.signal },
    )
      .then((data) => {
        if (cancelled) return
        lastStyleKeyRef.current = key
        setStyleUsage(data ?? null)
        setStyleUsageError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setStyleUsageError(`成长档案风格使用率：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setStyleUsageLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setStyleUsageLoading(false)
    }
  }, [active, semesterQueryParams, refreshKey, reloadKey, archiveVersion])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(semesterQueryParams)}|${refreshKey}|${reloadKey}`
    if (lastTysgKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setTysgCoverageLoading(true)
    fetchModuleSemesterCoverage('TYSG', semesterQueryParams, { signal: controller.signal })
      .then((data) => {
        if (cancelled) return
        lastTysgKeyRef.current = key
        setTysgCoverage(data ?? null)
        setTysgCoverageError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setTysgCoverageError(`童影拾光学期覆盖：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setTysgCoverageLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setTysgCoverageLoading(false)
    }
  }, [active, semesterQueryParams, refreshKey, reloadKey])

  useEffect(() => {
    if (!active) return
    const key = `${JSON.stringify(semesterQueryParams)}|${refreshKey}|${reloadKey}`
    if (lastGcjlKeyRef.current === key) return
    const controller = new AbortController()
    let cancelled = false
    setGcjlCoverageLoading(true)
    fetchModuleSemesterCoverage('GCJL', semesterQueryParams, { signal: controller.signal })
      .then((data) => {
        if (cancelled) return
        lastGcjlKeyRef.current = key
        setGcjlCoverage(data ?? null)
        setGcjlCoverageError(null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setGcjlCoverageError(`观察记录学期覆盖：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setGcjlCoverageLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
      setGcjlCoverageLoading(false)
    }
  }, [active, semesterQueryParams, refreshKey, reloadKey])

  const mergedError =
    [insightsError, styleUsageError, tysgCoverageError, gcjlCoverageError].filter(Boolean).join('；') || null

  const compareColumns = useMemo<ColumnsType<OrganMatrixRowVO>>(
    () => [
      {
        title: '园所 / 所属机构',
        key: 'name',
        width: 220,
        ellipsis: true,
        render: (_, r) => {
          const fullText = displayText(r.gardenName || r.organName)
          return (
            <Tooltip title={fullText}>
              <Button
                type="link"
                size="small"
                aria-label={fullText}
                className="table-link-btn"
                onClick={() => onSelectOrgan(r)}
              >
                {fullText}
              </Button>
            </Tooltip>
          )
        },
      },
      { title: '城市', dataIndex: 'cityName', width: 100, render: (v?: string) => v || '—' },
      {
        title: '健康等级',
        dataIndex: 'healthTier',
        width: 90,
        align: 'center',
        render: (t: OrganMatrixRowVO['healthTier'], r) => (
          <HealthTierTag tier={t}>
            {t} · {Math.round(asNumber(r.healthScore))}
          </HealthTierTag>
        ),
      },
      {
        title: '童影拾光',
        dataIndex: 'tysgRecordCount',
        width: 100,
        align: 'right',
        sorter: (a, b) => asNumber(a.tysgRecordCount) - asNumber(b.tysgRecordCount),
        render: (v?: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '观察记录',
        dataIndex: 'gcjlCount',
        width: 100,
        align: 'right',
        sorter: (a, b) => asNumber(a.gcjlCount) - asNumber(b.gcjlCount),
        render: (v?: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '成长档案',
        dataIndex: 'jncPageCount',
        width: 100,
        align: 'right',
        sorter: (a, b) => asNumber(a.jncPageCount) - asNumber(b.jncPageCount),
        render: (v?: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '智慧教学',
        dataIndex: 'zhjxCount',
        width: 100,
        align: 'right',
        sorter: (a, b) => asNumber(a.zhjxCount) - asNumber(b.zhjxCount),
        render: (v?: number) => <span className="tabular-nums">{formatNumber(v)}</span>,
      },
      {
        title: '合计操作',
        key: 'totalOps',
        width: 105,
        align: 'right',
        sorter: (a, b) =>
          asNumber(a.tysgRecordCount) +
          asNumber(a.gcjlCount) +
          asNumber(a.jncPageCount) +
          asNumber(a.zhjxCount) -
          (asNumber(b.tysgRecordCount) +
            asNumber(b.gcjlCount) +
            asNumber(b.jncPageCount) +
            asNumber(b.zhjxCount)),
        render: (_, r) => (
          <strong className="tabular-nums">
            {formatNumber(
              asNumber(r.tysgRecordCount) +
                asNumber(r.gcjlCount) +
                asNumber(r.jncPageCount) +
                asNumber(r.zhjxCount),
            )}
          </strong>
        ),
      },
    ],
    [onSelectOrgan],
  )

  return (
    <div className="cockpit-shell">
      <div className="view-intro-bar">
        <div className="view-intro-bar__text">
          <span className="view-intro-bar__desc">
            聚焦童影拾光、观察记录、成长档案学期覆盖与分园四模块产出对比；智慧教学深钻已拆为独立视图
          </span>
        </div>
        {onNavigateView && (
          <div className="view-intro-bar__actions">
            <Button size="small" type="primary" ghost onClick={() => onNavigateView('zhjx')}>
              智慧教学分析 <ArrowRightOutlined />
            </Button>
            <Button size="small" onClick={() => onNavigateView('crossModule')}>
              四模块交叉渗透
            </Button>
          </div>
        )}
      </div>

      {mergedError && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          closable
          message="部分内容统计加载异常"
          description={mergedError}
          action={
            <Button
              size="small"
              onClick={() => {
                if (insightsError) lastInsightsKeyRef.current = ''
                if (insightsError?.includes('智慧教学')) lastZhjxKeyRef.current = ''
                if (styleUsageError) lastStyleKeyRef.current = ''
                if (tysgCoverageError) lastTysgKeyRef.current = ''
                if (gcjlCoverageError) lastGcjlKeyRef.current = ''
                setReloadKey((k) => k + 1)
              }}
            >
              重试
            </Button>
          }
        />
      )}

      <ContentInsightSection
        styleUsage={styleUsage}
        styleUsageLoading={styleUsageLoading}
        styleUsageError={styleUsageError}
        archiveVersion={archiveVersion}
        onArchiveVersionChange={setArchiveVersion}
        tysgCoverage={tysgCoverage}
        tysgCoverageLoading={tysgCoverageLoading}
        tysgCoverageError={tysgCoverageError}
        gcjlCoverage={gcjlCoverage}
        gcjlCoverageLoading={gcjlCoverageLoading}
        gcjlCoverageError={gcjlCoverageError}
        scope={semesterQueryParams}
        studentPageCountGt={JNC_DEEP_PAGE_GT}
      />

      <div className="cockpit-panel lux-card panel-stagger-in" style={{ '--stagger-i': 1 } as CSSProperties}>
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">智慧教学周期概况（独立下钻入口）</div>
            <div className="cockpit-panel__subtitle">
              跟随顶部时间区间统计；点击右侧进入完整课程/主题/活动三级下钻、热榜与六维能力雷达
            </div>
          </div>
          {onNavigateView && (
            <Button size="small" type="link" onClick={() => onNavigateView('zhjx')}>
              打开智慧教学分析 <ArrowRightOutlined />
            </Button>
          )}
        </div>
        <div className="module-summary-strip tabular-nums">
          <div
            className="module-summary-strip__item stagger-in"
            style={{ '--stagger-i': 0 } as CSSProperties}
          >
            <span className="module-summary-strip__label">总点击 / 操作</span>
            <strong>
              {zhjxOverviewLoading && !zhjxOverview ? (
                <KpiSkeleton />
              ) : (
                <AnimatedNumber value={zhjxOverview?.totalClicks ?? 0} />
              )}
            </strong>
          </div>
          <div
            className="module-summary-strip__item stagger-in"
            style={{ '--stagger-i': 1 } as CSSProperties}
          >
            <span className="module-summary-strip__label">覆盖园所</span>
            <strong>
              {zhjxOverviewLoading && !zhjxOverview ? (
                <KpiSkeleton />
              ) : (
                <AnimatedNumber value={zhjxOverview?.coveredGardens ?? 0} suffix=" 园" />
              )}
            </strong>
          </div>
          <div
            className="module-summary-strip__item stagger-in"
            style={{ '--stagger-i': 2 } as CSSProperties}
          >
            <span className="module-summary-strip__label">活跃教师</span>
            <strong>
              {zhjxOverviewLoading && !zhjxOverview ? (
                <KpiSkeleton />
              ) : (
                <AnimatedNumber value={zhjxOverview?.activeTeachers ?? 0} suffix=" 人" />
              )}
            </strong>
          </div>
          <div
            className="module-summary-strip__item stagger-in"
            style={{ '--stagger-i': 3 } as CSSProperties}
          >
            <span className="module-summary-strip__label">全盘样本园</span>
            <strong>
              <AnimatedNumber value={insights?.sampleCount ?? matrixTotal} suffix=" 园" />
            </strong>
          </div>
        </div>
      </div>

      <div className="cockpit-panel panel-stagger-in" style={{ '--stagger-i': 2 } as CSSProperties}>
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">分园四模块产出对比矩阵</div>
            <div className="cockpit-panel__subtitle">
              展示当前筛选样本前 {formatNumber(matrix.length)} 所（共 {formatNumber(matrixTotal)}{' '}
              所）园所四模块操作量，点击园所名查看详情抽屉
            </div>
          </div>
          {onNavigateView && (
            <Button size="small" onClick={() => onNavigateView('detail')}>
              查看全量园所明细
            </Button>
          )}
        </div>
        {loading && matrix.length === 0 ? (
          <SkeletonRows rows={6} />
        ) : matrix.length === 0 ? (
          <EmptyBlock title="当前筛选范围暂无分园产出数据" compact />
        ) : (
          <Table<OrganMatrixRowVO>
            size="small"
            rowKey={(r) => `${r.organId}-${r.gardenId ?? 0}`}
            columns={compareColumns}
            dataSource={matrix}
            pagination={{ pageSize: 10, showSizeChanger: false }}
            scroll={{ x: 860 }}
          />
        )}
      </div>
    </div>
  )
}
