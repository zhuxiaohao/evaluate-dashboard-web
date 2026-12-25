import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Tag, message } from 'antd'
import {
  exportPeriodCompare,
  fetchJncStyleUsage,
  fetchModuleSemesterCoverage,
  fetchPeriodCompare,
} from '../api/statistics'
import { getAuthToken } from '../api/http'
import { downloadBlob, exportFilename } from '../utils/download'
import type { CompareBaselineMode, CompareCalcMode, PeriodCompareSummaryVO } from '../types/compare'
import type {
  JncStyleUsageSummaryVO,
  ModuleSemesterCoverageVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  OrganModuleTrendVO,
  TimeUnit,
  UserActivityRetentionVO,
  UserActivitySummaryVO,
  UserActivityTrendVO,
} from '../types/statistics'
import { buildCompareMetricRow, resolveComparePeriodPair } from '../utils/comparePeriod'
import { PALETTE } from '../constants/theme'
import { asNumber, formatNumber, messageOf } from '../utils/format'
import CompareControlBar from './dashboard/compare/CompareControlBar'
import CompareDimensionTabs from './dashboard/compare/CompareDimensionTabs'
import CompareKpiStrip from './dashboard/compare/CompareKpiStrip'
import CompareModuleTable from './dashboard/compare/CompareModuleTable'
import CompareTrendChart from './dashboard/compare/CompareTrendChart'
import '../styles/cockpit.css'

interface CompareDashboardViewProps {
  active?: boolean
  dateRange: [string, string] | null
  timeUnit: TimeUnit
  queryParams: OrganModuleStatsQuery
  refreshKey?: number
  onRefresh?: () => void
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
}

export default function CompareDashboardView({
  active = true,
  dateRange,
  timeUnit,
  queryParams,
  refreshKey = 0,
  onRefresh,
  onSelectOrgan,
}: CompareDashboardViewProps) {
  const [baselineMode, setBaselineMode] = useState<CompareBaselineMode>('pop')
  const [calcMode, setCalcMode] = useState<CompareCalcMode>('total')
  const [customCompareRange, setCustomCompareRange] = useState<[string, string] | null>(null)

  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [summaryData, setSummaryData] = useState<PeriodCompareSummaryVO | null>(null)
  const [currTrend, setCurrTrend] = useState<OrganModuleTrendVO[]>([])
  const [prevTrend, setPrevTrend] = useState<OrganModuleTrendVO[]>([])
  const [currActTrend, setCurrActTrend] = useState<UserActivityTrendVO[]>([])
  const [prevActTrend, setPrevActTrend] = useState<UserActivityTrendVO[]>([])
  const [currActSummary, setCurrActSummary] = useState<UserActivitySummaryVO | null>(null)
  const [prevActSummary, setPrevActSummary] = useState<UserActivitySummaryVO | null>(null)
  const [currRetention, setCurrRetention] = useState<UserActivityRetentionVO | null>(null)
  const [prevRetention, setPrevRetention] = useState<UserActivityRetentionVO | null>(null)
  const [jncStyle, setJncStyle] = useState<JncStyleUsageSummaryVO | null>(null)
  const [tysgSem, setTysgSem] = useState<ModuleSemesterCoverageVO | null>(null)
  const [gcjlSem, setGcjlSem] = useState<ModuleSemesterCoverageVO | null>(null)
  const [semesterError, setSemesterError] = useState<string | null>(null)
  const [semesterRetryKey, setSemesterRetryKey] = useState(0)
  const [exportingCompare, setExportingCompare] = useState(false)

  const handleExportCompare = () => {
    if (!getAuthToken()) {
      message.warning('导出周期对比分析需登录正式账号')
      return
    }
    setExportingCompare(true)
    void exportPeriodCompare({
      ...baseScope,
      timeUnit,
      currStartDate: periodPair.currStart,
      currEndDate: periodPair.currEnd,
      prevStartDate: periodPair.prevStart,
      prevEndDate: periodPair.prevEnd,
    })
      .then((blob) => downloadBlob(blob, exportFilename('周期对比分析', 'xlsx')))
      .then(() => message.success('周期对比分析 Excel 已开始下载'))
      .catch((err: unknown) => message.error(messageOf(err) || '导出周期对比分析失败'))
      .finally(() => setExportingCompare(false))
  }

  const periodPair = useMemo(
    () => resolveComparePeriodPair(dateRange, baselineMode, timeUnit, customCompareRange),
    [dateRange, baselineMode, timeUnit, customCompareRange],
  )

  const baseScope = useMemo<OrganModuleStatsQuery>(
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

  const baseScopeKey = useMemo(() => JSON.stringify(baseScope), [baseScope])

  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    let cancelled = false
    setLoading(true)
    setError(null)

    const reqCfg = { signal: controller.signal }

    void fetchPeriodCompare(
      {
        ...baseScope,
        timeUnit,
        currStartDate: periodPair.currStart,
        currEndDate: periodPair.currEnd,
        prevStartDate: periodPair.prevStart,
        prevEndDate: periodPair.prevEnd,
      },
      reqCfg,
    )
      .then((res) => {
        if (cancelled) return
        setSummaryData(res ?? null)
        setCurrTrend(Array.isArray(res?.currTrend) ? res.currTrend : [])
        setPrevTrend(Array.isArray(res?.prevTrend) ? res.prevTrend : [])
        setCurrActTrend(Array.isArray(res?.currActTrend) ? res.currActTrend : [])
        setPrevActTrend(Array.isArray(res?.prevActTrend) ? res.prevActTrend : [])
        setCurrActSummary(res?.currActSummary ?? null)
        setPrevActSummary(res?.prevActSummary ?? null)
        setCurrRetention(res?.currRetention ?? null)
        setPrevRetention(res?.prevRetention ?? null)
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        setError(messageOf(err))
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })

    return () => {
      cancelled = true
      controller.abort()
    }
  }, [active, baseScope, periodPair, timeUnit, refreshKey])

  // 学期口径接口独立加载，切换对比周期或时间粒度时不重复拉取
  useEffect(() => {
    if (!active) return
    const controller = new AbortController()
    let cancelled = false
    const reqCfg = { signal: controller.signal }
    setSemesterError(null)
    void Promise.allSettled([
      fetchJncStyleUsage({ ...baseScope, studentPageCountGt: 6 }, reqCfg),
      fetchModuleSemesterCoverage('TYSG', baseScope, reqCfg),
      fetchModuleSemesterCoverage('GCJL', baseScope, reqCfg),
    ]).then(([jncRes, tysgRes, gcjlRes]) => {
      if (cancelled) return
      setJncStyle(jncRes.status === 'fulfilled' ? jncRes.value : null)
      setTysgSem(tysgRes.status === 'fulfilled' ? tysgRes.value : null)
      setGcjlSem(gcjlRes.status === 'fulfilled' ? gcjlRes.value : null)
      const failed = [
        jncRes.status === 'rejected' ? '成长档案' : '',
        tysgRes.status === 'rejected' ? '童影拾光' : '',
        gcjlRes.status === 'rejected' ? '观察记录' : '',
      ].filter(Boolean)
      setSemesterError(failed.length ? `${failed.join('、')}学期口径数据加载失败` : null)
    })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [active, baseScopeKey, baseScope, refreshKey, semesterRetryKey])

  const moduleTotals = useMemo(() => {
    const sum = (rows: OrganModuleTrendVO[], actRows: UserActivityTrendVO[]) => {
      const loginCount = rows.reduce((s, r) => s + asNumber(r.loginCount), 0)
      const activeTeachers = rows.reduce((s, r) => s + asNumber(r.activeTeachers), 0)
      const zhjx = rows.reduce((s, r) => s + asNumber(r.zhjxCount), 0)
      const tysgRecord = rows.reduce((s, r) => s + asNumber(r.tysgRecordCount), 0)
      const tysgPhoto = rows.reduce((s, r) => s + asNumber(r.tysgPhotoCount), 0)
      const tysgVideo = rows.reduce((s, r) => s + asNumber(r.tysgVideoCount), 0)
      const jnc = rows.reduce((s, r) => s + asNumber(r.jncPageCount), 0)
      const gcjl = rows.reduce((s, r) => s + asNumber(r.gcjlCount), 0)
      const ai = rows.reduce((s, r) => s + asNumber(r.aiUseCount), 0)
      const prod = zhjx + tysgRecord + jnc + gcjl
      const actUsers = actRows.reduce((s, r) => s + asNumber(r.activeUsers), 0)
      const validDur = actRows.filter((r) => asNumber(r.avgDurationMinutes) > 0)
      // 按每日活跃人数加权平均；缺少人数口径时退回算术平均并标记口径提示（issues/125 B-02）
      const totalWeight = validDur.reduce((s, r) => s + asNumber(r.activeUsers), 0)
      const avgDur =
        totalWeight > 0
          ? validDur.reduce((s, r) => s + asNumber(r.avgDurationMinutes) * asNumber(r.activeUsers), 0) /
            totalWeight
          : validDur.length > 0
            ? validDur.reduce((s, r) => s + asNumber(r.avgDurationMinutes), 0) / validDur.length
            : 0
      return {
        loginCount,
        activeTeachers,
        zhjx,
        tysgRecord,
        tysgPhoto,
        tysgVideo,
        jnc,
        gcjl,
        ai,
        prod,
        actUsers,
        avgDur,
        avgDurWeighted: totalWeight > 0,
      }
    }
    return {
      curr: sum(currTrend, currActTrend),
      prev: sum(prevTrend, prevActTrend),
    }
  }, [currTrend, prevTrend, currActTrend, prevActTrend])

  const metricGroups = useMemo(() => {
    const cF = summaryData?.currFunnel
    const pF = summaryData?.prevFunnel
    const cI = summaryData?.currInsights
    const pI = summaryData?.prevInsights
    const cP = summaryData?.currParent
    const pP = summaryData?.prevParent
    const cM = moduleTotals.curr
    const pM = moduleTotals.prev
    const common = { calcMode, currDays: periodPair.currDays, prevDays: periodPair.prevDays }

    const l1Curr = asNumber(cF?.l1TotalOrgans)
    const l1Prev = asNumber(pF?.l1TotalOrgans)
    const l3CurrRate = l1Curr > 0 ? (asNumber(cF?.l3LoginOrgans) / l1Curr) * 100 : 0
    const l3PrevRate = l1Prev > 0 ? (asNumber(pF?.l3LoginOrgans) / l1Prev) * 100 : 0
    const l5CurrRate = l1Curr > 0 ? (asNumber(cF?.l5DeepOrgans) / l1Curr) * 100 : 0
    const l5PrevRate = l1Prev > 0 ? (asNumber(pF?.l5DeepOrgans) / l1Prev) * 100 : 0

    const aiCurrRate = cM.prod > 0 ? (cM.ai / cM.prod) * 100 : 0
    const aiPrevRate = pM.prod > 0 ? (pM.ai / pM.prod) * 100 : 0

    const scaleGroup = [
      buildCompareMetricRow({
        ...common,
        key: 'l1',
        groupKey: 'scale',
        name: '建档园所总数 (L1)',
        unit: '家',
        kind: 'count',
        scaleToDaily: false,
        curr: l1Curr,
        prev: l1Prev,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'activeOrgans',
        groupKey: 'scale',
        name: '有产出活跃园所 (L4)',
        unit: '家',
        kind: 'count',
        scaleToDaily: false,
        curr: asNumber(cI?.activeOrgans ?? cF?.l4ActiveOrgans),
        prev: asNumber(pI?.activeOrgans ?? pF?.l4ActiveOrgans),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'l3Rate',
        groupKey: 'scale',
        name: '登录激活率 (L3/L1)',
        unit: '%',
        kind: 'rate',
        curr: l3CurrRate,
        prev: l3PrevRate,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'l5Rate',
        groupKey: 'scale',
        name: '深度使用率 (L5/L1)',
        unit: '%',
        kind: 'rate',
        curr: l5CurrRate,
        prev: l5PrevRate,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'healthAvg',
        groupKey: 'scale',
        name: '全盘平均健康分',
        unit: '分',
        kind: 'avg',
        curr: asNumber(cI?.globalHealthAvg),
        prev: asNumber(pI?.globalHealthAvg),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'healthySample',
        groupKey: 'scale',
        name: '健康园所 (A/B 级)',
        unit: '家',
        kind: 'count',
        scaleToDaily: false,
        curr: asNumber(cI?.healthySampleSize),
        prev: asNumber(pI?.healthySampleSize),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'riskSample',
        groupKey: 'scale',
        name: '预警园所 (C/D 级)',
        unit: '家',
        kind: 'count',
        scaleToDaily: false,
        inverse: true,
        curr: asNumber(cI?.riskSampleSize),
        prev: asNumber(pI?.riskSampleSize),
      }),
    ]

    const activityGroup = [
      buildCompareMetricRow({
        ...common,
        key: 'dau',
        groupKey: 'activity',
        name: '日活用户（DAU）',
        unit: '人',
        kind: 'count',
        scaleToDaily: false,
        curr: asNumber(currActSummary?.dau),
        prev: asNumber(prevActSummary?.dau),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'mau',
        groupKey: 'activity',
        name: '月活用户（MAU）',
        unit: '人',
        kind: 'count',
        scaleToDaily: false,
        curr: asNumber(currActSummary?.mau),
        prev: asNumber(prevActSummary?.mau),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'teacherActiveRate',
        groupKey: 'activity',
        name: '教师日活跃率',
        unit: '%',
        kind: 'rate',
        curr: asNumber(currActSummary?.teacherActiveRate),
        prev: asNumber(prevActSummary?.teacherActiveRate),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'parentActiveRate',
        groupKey: 'activity',
        name: '家长日活跃率',
        unit: '%',
        kind: 'rate',
        curr: asNumber(currActSummary?.parentActiveRate),
        prev: asNumber(prevActSummary?.parentActiveRate),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'nextDayRet',
        groupKey: 'activity',
        name: '次日留存率',
        unit: '%',
        kind: 'rate',
        curr: asNumber(currRetention?.nextDayRate),
        prev: asNumber(prevRetention?.nextDayRate),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'day7Ret',
        groupKey: 'activity',
        name: '7 日留存率',
        unit: '%',
        kind: 'rate',
        curr: asNumber(currRetention?.day7Rate),
        prev: asNumber(prevRetention?.day7Rate),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'avgDur',
        groupKey: 'activity',
        name: '实测人均活跃时长',
        unit: '分钟',
        kind: 'avg',
        trackingHint:
          asNumber(prevActTrend.length) > 0 && pM.avgDur === 0
            ? '对比期暂未采集实测时长'
            : !cM.avgDurWeighted
              ? '部分日期缺少活跃人数，按日均值口径估算'
              : undefined,
        curr: cM.avgDur,
        prev: pM.avgDur,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'loginCount',
        groupKey: 'activity',
        name: '教师登录总次数',
        unit: '次',
        kind: 'count',
        curr: cM.loginCount,
        prev: pM.loginCount,
      }),
    ]

    const moduleGroup = [
      buildCompareMetricRow({
        ...common,
        key: 'prodTotal',
        groupKey: 'modules',
        name: '四模块操作量（混合口径）',
        unit: '次操作',
        kind: 'count',
        curr: cM.prod,
        prev: pM.prod,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'zhjx',
        groupKey: 'modules',
        name: '智慧教学操作',
        unit: '次',
        kind: 'count',
        curr: cM.zhjx,
        prev: pM.zhjx,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'tysg',
        groupKey: 'modules',
        name: '童影拾光动态',
        unit: '条',
        kind: 'count',
        curr: cM.tysgRecord,
        prev: pM.tysgRecord,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'tysgPhoto',
        groupKey: 'modules',
        name: '童影拾光照片',
        unit: '张',
        kind: 'count',
        curr: cM.tysgPhoto,
        prev: pM.tysgPhoto,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'tysgVideo',
        groupKey: 'modules',
        name: '童影拾光视频',
        unit: '条',
        kind: 'count',
        curr: cM.tysgVideo,
        prev: pM.tysgVideo,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'jnc',
        groupKey: 'modules',
        name: '成长档案正文页数',
        unit: '页',
        kind: 'count',
        curr: cM.jnc,
        prev: pM.jnc,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'gcjl',
        groupKey: 'modules',
        name: '观察记录篇数',
        unit: '篇',
        kind: 'count',
        curr: cM.gcjl,
        prev: pM.gcjl,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'ai',
        groupKey: 'modules',
        name: 'AI 辅教调用次数',
        unit: '次',
        kind: 'count',
        curr: cM.ai,
        prev: pM.ai,
      }),
      buildCompareMetricRow({
        ...common,
        key: 'aiRate',
        groupKey: 'modules',
        name: 'AI 调用强度',
        unit: '次/百次操作',
        kind: 'rate',
        curr: aiCurrRate,
        prev: aiPrevRate,
      }),
    ]

    const parentGroup = [
      buildCompareMetricRow({
        ...common,
        key: 'bindRate',
        groupKey: 'parent',
        name: '家长绑定率',
        unit: '%',
        kind: 'rate',
        curr: asNumber(cP?.bindRate),
        prev: asNumber(pP?.bindRate),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'parentVisible',
        groupKey: 'parent',
        name: '家长可见观察记录',
        unit: '条',
        kind: 'count',
        curr: asNumber(cP?.parentVisibleRecordCount),
        prev: asNumber(pP?.parentVisibleRecordCount),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'publishedPage',
        groupKey: 'parent',
        name: '已发布成长档案页',
        unit: '页',
        kind: 'count',
        curr: asNumber(cP?.publishedPageCount),
        prev: asNumber(pP?.publishedPageCount),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'homeShare',
        groupKey: 'parent',
        name: '家园分享记录数',
        unit: '条',
        kind: 'count',
        curr: asNumber(cP?.homeShareCount),
        prev: asNumber(pP?.homeShareCount),
      }),
      buildCompareMetricRow({
        ...common,
        key: 'parentMau',
        groupKey: 'parent',
        name: '家长 MAU',
        unit: '人',
        kind: 'count',
        scaleToDaily: false,
        trackingHint: cP?.dataStatus === 'PENDING_TRACKING' ? '数据采集接入中' : undefined,
        curr: asNumber(cP?.parentMau),
        prev: asNumber(pP?.parentMau),
      }),
    ]

    return [
      { key: 'scale', name: '一、规模与健康结构', rows: scaleGroup },
      { key: 'activity', name: '二、用户活跃与留存', rows: activityGroup },
      { key: 'modules', name: '三、四大核心业务与 AI 辅教', rows: moduleGroup },
      { key: 'parent', name: '四、家长参与度', rows: parentGroup },
    ]
  }, [
    summaryData,
    moduleTotals,
    currActSummary,
    prevActSummary,
    currRetention,
    prevRetention,
    calcMode,
    periodPair,
    prevActTrend.length,
  ])

  const kpiItems = useMemo(() => {
    const flat = metricGroups.flatMap((g) => g.rows)
    const keys = ['activeOrgans', 'healthAvg', 'dau', 'loginCount', 'prodTotal', 'zhjx', 'ai', 'bindRate']
    return keys
      .map((k) => flat.find((r) => r.key === k))
      .filter((r): r is NonNullable<typeof r> => Boolean(r))
  }, [metricGroups])

  const semesterCards = useMemo(() => {
    const curTysg = tysgSem?.semesters?.find((s) => s.current) ?? tysgSem?.semesters?.[0]
    const curGcjl = gcjlSem?.semesters?.find((s) => s.current) ?? gcjlSem?.semesters?.[0]
    const curJnc = jncStyle?.semesters?.find((s) => s.current) ?? jncStyle?.semesters?.[0]
    return [
      {
        title: '童影拾光 · 学期同周对比',
        label: curTysg?.semesterLabel ?? '当前学期',
        curr: asNumber(curTysg?.recordCount),
        prev: curTysg?.prevPeriodRecordCount,
        delta: curTysg?.recordDelta,
        unit: '条',
        extra: `覆盖 ${formatNumber(curTysg?.gardenCount)} 园 · 沉默 ${formatNumber(curTysg?.silentGardenCount)} 园`,
      },
      {
        title: '观察记录 · 学期同周对比',
        label: curGcjl?.semesterLabel ?? '当前学期',
        curr: asNumber(curGcjl?.recordCount),
        prev: curGcjl?.prevPeriodRecordCount,
        delta: curGcjl?.recordDelta,
        unit: '篇',
        extra: `覆盖 ${formatNumber(curGcjl?.gardenCount)} 园 · 沉默 ${formatNumber(curGcjl?.silentGardenCount)} 园`,
      },
      {
        title: '成长档案 · 学期同周对比',
        label: curJnc?.semesterLabel ?? '当前学期',
        curr: asNumber(curJnc?.totalPages),
        prev: curJnc?.prevPeriodPageCount,
        delta: curJnc?.pageDelta,
        unit: '页',
        extra: `覆盖 ${formatNumber(curJnc?.gardenCount)} 园 · 沉默 ${formatNumber(curJnc?.silentGardenCount)} 园`,
      },
    ]
  }, [tysgSem, gcjlSem, jncStyle])

  return (
    <div>
      <CompareControlBar
        baselineMode={baselineMode}
        onBaselineModeChange={setBaselineMode}
        calcMode={calcMode}
        onCalcModeChange={setCalcMode}
        customCompareRange={customCompareRange}
        onCustomCompareRangeChange={setCustomCompareRange}
        periodPair={periodPair}
        canExport={Boolean(getAuthToken())}
        exporting={exportingCompare}
        onExportExcel={handleExportCompare}
        loading={loading}
      />

      {error && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 14 }}
          message={`部分对比汇总数据加载异常：${error}`}
          action={
            <Button size="small" onClick={() => onRefresh?.()}>
              重试
            </Button>
          }
        />
      )}

      <CompareKpiStrip items={kpiItems} />

      <CompareTrendChart
        currTrend={currTrend}
        prevTrend={prevTrend}
        currActivityTrend={currActTrend}
        prevActivityTrend={prevActTrend}
        periodPair={periodPair}
        timeUnit={timeUnit}
        loading={loading}
      />

      <CompareModuleTable groups={metricGroups} loading={loading} />

      <div className="cockpit-panel" style={{ marginBottom: 14 }}>
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title">内容生产与使用 · 学期同周窗口对比</div>
            <div className="cockpit-panel__subtitle">
              按开学第 N 周对齐对比上学期同期（独立于顶部日历区间，按学期口径统计）
            </div>
          </div>
        </div>
        {semesterError && (
          <Alert
            type="warning"
            showIcon
            style={{ marginBottom: 12 }}
            message={semesterError}
            action={
              <Button size="small" onClick={() => setSemesterRetryKey((k) => k + 1)}>
                重试
              </Button>
            }
          />
        )}
        <div className="compare-semester-grid">
          {semesterCards.map((c) => (
            <div key={c.title} className="cockpit-signal-card">
                <div className="cockpit-signal-card__head">
                  <span className="cockpit-signal-card__label">
                    {c.title} · <span style={{ fontWeight: 400 }}>{c.label}</span>
                  </span>
                </div>
                <div className="cockpit-signal-card__value tabular-nums">
                  {formatNumber(c.curr)}
                  <span className="cockpit-signal-card__unit">{c.unit}</span>
                </div>
                <div className="cockpit-signal-card__foot">
                  <span>
                    上学期同期：{c.prev !== null && c.prev !== undefined ? formatNumber(c.prev) : '—'}
                  </span>
                  {c.delta !== null && c.delta !== undefined ? (
                    <Tag color={c.delta >= 0 ? 'success' : 'error'} bordered={false} className="tabular-nums">
                      {c.delta >= 0 ? '▲ +' : '▼ '}
                      {c.delta.toFixed(1)}%
                    </Tag>
                  ) : (
                    <Tag bordered={false}>暂无同期</Tag>
                  )}
                </div>
                <div style={{ fontSize: 12, color: PALETTE.muted }}>{c.extra}</div>
              </div>
          ))}
        </div>
      </div>

      <CompareDimensionTabs
        queryParams={baseScope}
        periodPair={periodPair}
        currSalespersons={summaryData?.currSalespersons ?? []}
        prevSalespersons={summaryData?.prevSalespersons ?? []}
        currCities={summaryData?.currInsights?.cities ?? []}
        prevCities={summaryData?.prevInsights?.cities ?? []}
        refreshKey={refreshKey}
        onSelectOrgan={onSelectOrgan}
      />
    </div>
  )
}
