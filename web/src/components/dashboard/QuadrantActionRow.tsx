import { useMemo, useState } from 'react'
import { Button, Col, Progress, Row, Segmented, Switch, message } from 'antd'
import { addOrganFollowUp } from '../../api/statistics'
import { getAuthToken } from '../../api/http'
import {
  CHART_TOOLTIP,
  MODULE_TEXT_HEX,
  PALETTE,
  TIER_HEX,
  TIER_SYMBOL,
  TIER_TEXT_HEX,
  TOOLTIP_INK,
  hexToRgba,
} from '../../constants/theme'
import type {
  CockpitInsightsVO,
  OrganHealthDeltaVO,
  OrganMatrixRowVO,
  SalespersonSummaryVO,
} from '../../types/statistics'
import { asNumber, escapeHtml, formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import { usePanelZoom } from '../ui/usePanelZoom'
import { diagnoseOrganRow, scatterPointsToMatrixRows, type DiagnosedOrgan } from './metrics'
import { useEChart, type EChartOption } from './echarts'

type WorkbenchTab = 'risk' | 'benchmark' | 'delta' | 'salesperson'

interface QuadrantActionRowProps {
  matrix: OrganMatrixRowVO[]
  matrixTotal: number
  insights?: CockpitInsightsVO | null
  healthDelta?: OrganHealthDeltaVO[]
  spList: SalespersonSummaryVO[]
  loading: boolean
  /** 健康度环期接口独立加载态：它是秒级慢查询，不能拖住象限图与其它 tab 的骨架判断 */
  deltaLoading?: boolean
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
}

export default function QuadrantActionRow({
  matrix,
  matrixTotal,
  insights,
  healthDelta = [],
  spList,
  loading,
  deltaLoading,
  onSelectOrgan,
}: QuadrantActionRowProps) {
  const [hideDormant, setHideDormant] = useState(true)
  const [tab, setTab] = useState<WorkbenchTab>('risk')
  const [followUpBusyKey, setFollowUpBusyKey] = useState<string | null>(null)
  const scatterZoom = usePanelZoom('园所健康度分布')
  const listZoom = usePanelZoom('重点园所与标杆清单')

  /** NF-01：健康滑坡一键建跟进，预填归因标签与回访日，复用现有跟进接口 */
  const quickCreateFollowUp = (item: OrganHealthDeltaVO, isSlide: boolean) => {
    if (!getAuthToken()) {
      message.warning('请先登录平台账号后再登记跟进')
      return
    }
    const key = `${item.organId}-${item.gardenId ?? 0}`
    setFollowUpBusyKey(key)
    const nextDate = new Date(Date.now() + 7 * 24 * 3600 * 1000)
    const nextVisit = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}-${String(nextDate.getDate()).padStart(2, '0')}`
    void addOrganFollowUp({
      organId: item.organId,
      gardenId: item.gardenId,
      status: 'PENDING_TRAIN',
      remark: isSlide
        ? `环期健康分 ${item.prevScore} → ${item.currentScore}（${item.deltaScore}），系统巡检自动建单，待核实激活与培训`
        : `环期健康分回升 ${item.deltaScore} 分，跟进确认持续应用`,
      reasonTags: isSlide ? ['重点流失风险'] : undefined,
      nextVisitDate: isSlide ? nextVisit : undefined,
    })
      .then(() => message.success(`已为「${item.gardenName || item.organName || item.organId}」建立跟进单`))
      .catch((err: unknown) => message.error(err instanceof Error ? err.message : '建立跟进单失败'))
      .finally(() => setFollowUpBusyKey(null))
  }

  const scatterSource = useMemo(
    () => (insights?.scatterPoints?.length ? scatterPointsToMatrixRows(insights.scatterPoints) : matrix),
    [insights, matrix],
  )
  const diagnosedList = useMemo(() => scatterSource.map(diagnoseOrganRow), [scatterSource])
  const activeCount = useMemo(
    () => diagnosedList.filter((d) => asNumber(d.row.loginCount) > 0 || d.prodTotal > 0).length,
    [diagnosedList],
  )
  const dormantCount = Math.max(0, diagnosedList.length - activeCount)

  const plottedList = useMemo(() => {
    if (!hideDormant || activeCount === 0) return diagnosedList
    return diagnosedList.filter((d) => asNumber(d.row.loginCount) > 0 || d.prodTotal > 0)
  }, [activeCount, diagnosedList, hideDormant])

  const scatterOption = useMemo<EChartOption | null>(() => {
    if (!plottedList.length) return null

    const maxLogin = Math.max(...plottedList.map((d) => asNumber(d.row.loginCount)), 10)
    const maxScore = Math.max(...plottedList.map((d) => asNumber(d.row.healthScore)), 80)
    const meanLogin = plottedList.reduce((s, d) => s + asNumber(d.row.loginCount), 0) / plottedList.length
    const splitX = Math.max(1, Number(meanLogin.toFixed(1)))
    const splitY = 60
    const xCeil = Math.ceil(maxLogin * 1.15)
    const yCeil = Math.max(110, Math.ceil(maxScore * 1.08))

    const groupedPoints: Record<
      'A' | 'B' | 'C' | 'D',
      Array<{ value: [number, number, number]; diagnosed: DiagnosedOrgan }>
    > = {
      A: [],
      B: [],
      C: [],
      D: [],
    }
    for (const d of plottedList) {
      const tier = (d.row.healthTier ?? 'D') as 'A' | 'B' | 'C' | 'D'
      const bucket = groupedPoints[tier] ?? groupedPoints.D
      bucket.push({
        value: [asNumber(d.row.loginCount), asNumber(d.row.healthScore), asNumber(d.row.teacherCount)],
        diagnosed: d,
      })
    }

    return {
      animation: true,
      animationDuration: 360,
      animationEasing: 'cubicOut',
      tooltip: {
        ...CHART_TOOLTIP,
        trigger: 'item',
        enterable: true,
        axisPointer: { type: 'cross', lineStyle: { color: PALETTE.slate, type: 'dashed' } },
        formatter: (params: unknown) => {
          const item = (params as { data?: { diagnosed?: DiagnosedOrgan } }).data?.diagnosed
          if (!item) return ''
          const r = item.row
          return [
            `<strong>${escapeHtml(item.displayTitle)}</strong>`,
            `健康等级：${escapeHtml(r.healthTier ?? '—')}（${asNumber(r.healthScore)} 分） · ${escapeHtml(item.diagnosisTag)}`,
            `登录：${formatNumber(r.loginCount)} 次 · 教师数：${formatNumber(r.teacherCount)} 人`,
            `产出：教学 ${formatNumber(r.zhjxCount)} · 拾光 ${formatNumber(r.tysgRecordCount)} · 档案 ${formatNumber(r.jncPageCount)} · 观察 ${formatNumber(r.gcjlCount)}`,
            `AI 辅教调用：${formatNumber(item.aiCount)} 次`,
            `<span style="color:${TOOLTIP_INK.blue}">点击气泡查看单园明细 ›</span>`,
          ].join('<br/>')
        },
      },
      legend: {
        type: 'scroll',
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: PALETTE.slate, fontSize: 12 },
      },
      grid: { left: 14, right: 18, top: 38, bottom: 42, containLabel: true },
      dataZoom: [
        { type: 'inside', xAxisIndex: 0, filterMode: 'none' },
        { type: 'inside', yAxisIndex: 0, filterMode: 'none' },
      ],
      xAxis: {
        type: 'value',
        name: '登录次数',
        nameLocation: 'middle',
        nameGap: 25,
        nameTextStyle: { color: PALETTE.muted, fontSize: 11 },
        min: 0,
        max: xCeil,
        minInterval: 1,
        splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
        axisLabel: { color: PALETTE.muted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        name: '健康分',
        nameTextStyle: { color: PALETTE.muted, fontSize: 11 },
        min: 0,
        max: yCeil,
        interval: 20,
        splitLine: { lineStyle: { color: PALETTE.lineSoft, type: 'dashed' } },
        axisLabel: {
          color: PALETTE.muted,
          fontSize: 12,
          formatter: (val: number) => (val <= 100 ? String(val) : ''),
        },
      },
      series: (['A', 'B', 'C', 'D'] as const).map((tier) => ({
        name: `${tier}级`,
        type: 'scatter' as const,
        large: true,
        largeThreshold: 1500,
        symbol: TIER_SYMBOL[tier],
        itemStyle: { color: TIER_HEX[tier], opacity: 0.86 },
        symbolSize: (val: unknown) => {
          const arr = Array.isArray(val) ? val : []
          const teachers = asNumber(arr[2])
          return Math.min(28, Math.max(10, 9 + Math.sqrt(teachers) * 3.2))
        },
        markArea:
          tier === 'A'
            ? {
                silent: true,
                label: {
                  show: true,
                  color: PALETTE.muted,
                  fontSize: 12,
                  distance: 8,
                },
                data: [
                  [
                    {
                      name: '高健康高活跃',
                      xAxis: splitX,
                      yAxis: splitY,
                      label: { position: 'insideTopRight' },
                      itemStyle: { color: hexToRgba(TIER_HEX.A, 0.05) },
                    },
                    { xAxis: xCeil, yAxis: yCeil },
                  ],
                  [
                    {
                      name: '高健康低活跃',
                      xAxis: 0,
                      yAxis: splitY,
                      label: { position: 'insideTopLeft' },
                      itemStyle: { color: hexToRgba(TIER_HEX.B, 0.04) },
                    },
                    { xAxis: splitX, yAxis: yCeil },
                  ],
                  [
                    {
                      name: '低健康高活跃',
                      xAxis: splitX,
                      yAxis: 0,
                      label: { position: 'insideBottomRight' },
                      itemStyle: { color: hexToRgba(TIER_HEX.C, 0.05) },
                    },
                    { xAxis: xCeil, yAxis: splitY },
                  ],
                  [
                    {
                      name: '低健康低活跃',
                      xAxis: 0,
                      yAxis: 0,
                      label: { position: 'insideLeft' },
                      itemStyle: { color: hexToRgba(TIER_HEX.D, 0.03) },
                    },
                    { xAxis: splitX, yAxis: splitY },
                  ],
                ],
              }
            : undefined,
        markLine:
          tier === 'A'
            ? {
                silent: true,
                symbol: ['none', 'none'],
                lineStyle: { color: PALETTE.slate, type: 'dashed', width: 1 },
                label: { color: PALETTE.slate, fontSize: 11 },
                data: [
                  {
                    xAxis: splitX,
                    label: {
                      position: 'insideStartTop',
                      formatter: `可见园所均值登录 ${splitX}`,
                      distance: 6,
                    },
                  },
                  {
                    yAxis: splitY,
                    label: { position: 'insideEndTop', formatter: '健康分界线 60', distance: 6 },
                  },
                ],
              }
            : undefined,
        data: groupedPoints[tier],
      })),
    }
  }, [plottedList])

  const fullRowByKey = useMemo(() => {
    const map = new Map<string, OrganMatrixRowVO>()
    const register = (rows?: OrganMatrixRowVO[]) => {
      if (!rows) return
      for (const r of rows) {
        map.set(`${r.organId}-${r.gardenId ?? 0}`, r)
      }
    }
    register(insights?.riskOrgans)
    register(insights?.benchmarkOrgans)
    register(matrix)
    return map
  }, [insights, matrix])

  const scatterRef = useEChart(scatterOption, (params) => {
    const item = (params as { data?: { diagnosed?: DiagnosedOrgan } }).data?.diagnosed
    if (!item) return
    const key = `${item.row.organId}-${item.row.gardenId ?? 0}`
    onSelectOrgan(fullRowByKey.get(key) ?? item.row)
  })

  // 弹窗里是第二份实例：独立 echarts 容器
  const scatterRefZoom = useEChart(scatterOption, (params) => {
    const item = (params as { data?: { diagnosed?: DiagnosedOrgan } }).data?.diagnosed
    if (!item) return
    const key = `${item.row.organId}-${item.row.gardenId ?? 0}`
    onSelectOrgan(fullRowByKey.get(key) ?? item.row)
  })

  const riskRows = useMemo(() => {
    if (insights?.riskOrgans) {
      return insights.riskOrgans.map(diagnoseOrganRow).slice(0, 15)
    }
    return diagnosedList
      .filter((d) => d.row.healthTier === 'C' || d.row.healthTier === 'D')
      .sort(
        (a, b) =>
          b.priorityWeight - a.priorityWeight || asNumber(a.row.healthScore) - asNumber(b.row.healthScore),
      )
      .slice(0, 12)
  }, [insights, diagnosedList])

  const benchmarkRows = useMemo(() => {
    if (insights?.benchmarkOrgans) {
      return insights.benchmarkOrgans.map(diagnoseOrganRow).slice(0, 15)
    }
    return [...diagnosedList]
      .filter((d) => d.prodTotal > 0)
      .sort((a, b) => asNumber(b.row.healthScore) - asNumber(a.row.healthScore) || b.prodTotal - a.prodTotal)
      .slice(0, 12)
  }, [insights, diagnosedList])

  const sortedSalespeople = useMemo(
    () =>
      [...spList].sort((a, b) => {
        const aProd =
          asNumber(a.zhjxCount) + asNumber(a.tysgCount) + asNumber(a.jncCount) + asNumber(a.gcjlCount)
        const bProd =
          asNumber(b.zhjxCount) + asNumber(b.tysgCount) + asNumber(b.jncCount) + asNumber(b.gcjlCount)
        return asNumber(b.activeOrgans) - asNumber(a.activeOrgans) || bProd - aProd
      }),
    [spList],
  )

  const sampleScopeLabel =
    insights?.scatterPoints?.length && insights?.sampleCount
      ? `全量 ${formatNumber(insights.sampleCount)} 家`
      : matrixTotal > 0 && matrix.length >= matrixTotal
        ? `全量 ${formatNumber(matrix.length)} 家`
        : `前 ${formatNumber(matrix.length)} / ${formatNumber(matrixTotal)} 家`

  return (
    <Row gutter={[14, 14]} align="stretch">
      <Col xs={24} xl={13}>
        {scatterZoom.wrap((expanded) => (
          <div className="cockpit-panel">
            <div className="cockpit-panel__header">
              <div>
                <div className="cockpit-panel__title">园所健康度分布</div>
                <div className="cockpit-panel__subtitle">
                  气泡大小映射教师数 · 点击气泡直接查看单园明细（{sampleScopeLabel}）
                </div>
              </div>
              <div className="cockpit-panel__actions">
                {dormantCount > 0 && activeCount > 0 && (
                  <label className="cockpit-toggle-label">
                    <Switch size="small" checked={hideDormant} onChange={setHideDormant} />
                    <span>隐藏 {dormantCount} 家零登录零产出园所</span>
                  </label>
                )}
                {scatterZoom.zoomButton}
              </div>
            </div>

            {loading && !plottedList.length ? (
              <SkeletonRows rows={6} />
            ) : !plottedList.length ? (
              <EmptyBlock title="暂无象限数据" description="当前筛选范围内没有可绘制的园所" compact />
            ) : (
              <div
                ref={expanded ? scatterRefZoom : scatterRef}
                className="cockpit-zoom-fill"
                style={{ width: '100%', height: 344 }}
              />
            )}
          </div>
        ))}
      </Col>

      <Col xs={24} xl={11}>
        {listZoom.wrap(() => (
          <div className="cockpit-panel">
            <div className="cockpit-panel__header">
              <div>
                <div className="cockpit-panel__title">重点园所与标杆清单</div>
                <div className="cockpit-panel__subtitle">自动识别待提升原因 · 点击园所查看模块明细</div>
              </div>
              <div className="cockpit-panel__actions">
                <Segmented
                  size="small"
                  value={tab}
                  onChange={(val) => setTab(val as WorkbenchTab)}
                  options={[
                    { label: `待跟进（${riskRows.length}）`, value: 'risk' },
                    { label: `标杆（${benchmarkRows.length}）`, value: 'benchmark' },
                    { label: `健康分变动（${healthDelta.length}）`, value: 'delta' },
                    { label: `负责人（${sortedSalespeople.length}）`, value: 'salesperson' },
                  ]}
                />
                {listZoom.zoomButton}
              </div>
            </div>

            <div className="cockpit-workbench-list">
              {tab === 'risk' &&
                (loading && !riskRows.length ? (
                  <SkeletonRows rows={3} />
                ) : !riskRows.length ? (
                  <EmptyBlock
                    title="当前无 C/D 级待跟进园所"
                    description="全部园所健康分层均为 A/B"
                    compact
                  />
                ) : (
                  riskRows.map((item) => (
                    <button
                      key={`${item.row.organId}-${item.row.gardenId ?? 'org'}`}
                      type="button"
                      className="cockpit-workbench-item"
                      onClick={() => onSelectOrgan(item.row)}
                    >
                      <div className="cockpit-workbench-item__main">
                        <div className="cockpit-workbench-item__title">
                          <span
                            className="cockpit-tier-pill"
                            style={{
                              color: TIER_TEXT_HEX[item.row.healthTier ?? 'D'],
                              borderColor: hexToRgba(TIER_HEX[item.row.healthTier ?? 'D'], 0.32),
                              background: hexToRgba(TIER_HEX[item.row.healthTier ?? 'D'], 0.09),
                            }}
                          >
                            {item.row.healthTier ?? 'D'} · {asNumber(item.row.healthScore)}分
                          </span>
                          <span className="cockpit-workbench-item__name" title={item.displayTitle}>
                            {item.displayTitle}
                          </span>
                        </div>
                        <div className="cockpit-workbench-item__meta tabular-nums">
                          {item.subLocation} · 教师 {formatNumber(item.row.teacherCount)} · 登录{' '}
                          {formatNumber(item.row.loginCount)} · 产出 {formatNumber(item.prodTotal)}
                        </div>
                      </div>
                      <div className="cockpit-workbench-item__right">
                        <span
                          className="cockpit-diag-badge"
                          style={{
                            color: item.diagnosisColor,
                            background: hexToRgba(item.diagnosisColor, 0.08),
                          }}
                        >
                          {item.diagnosisTag}
                        </span>
                        <span className="cockpit-drill-link">明细 ›</span>
                      </div>
                    </button>
                  ))
                ))}

              {tab === 'delta' &&
                ((loading || deltaLoading) && !healthDelta.length ? (
                  <SkeletonRows rows={5} />
                ) : !healthDelta.length ? (
                  <EmptyBlock
                    title="暂无显著环期升降园所"
                    description="本期与上期健康分波动均在 ±10 分以内"
                    compact
                  />
                ) : (
                  healthDelta.slice(0, 15).map((item) => {
                    const isSlide = item.trendType === 'SLIDE'
                    const color = isSlide ? PALETTE.dangerStrong : PALETTE.success
                    const borderColor = isSlide ? PALETTE.danger : PALETTE.success
                    const displayTitle = item.gardenName || item.organName || `机构#${item.organId}`
                    const rowKey = `${item.organId}-${item.gardenId ?? 0}`
                    const openDeltaOrgan = () =>
                      onSelectOrgan(
                        fullRowByKey.get(rowKey) ?? {
                          organId: item.organId,
                          gardenId: item.gardenId,
                          organName: item.organName || '',
                          gardenName: item.gardenName || '',
                          provinceName: '',
                          cityName: item.cityName || '',
                          areaName: '',
                          createByName: '',
                          branchGardenQuantity: 1,
                          salesperson: item.salesperson || '',
                          healthScore: item.currentScore,
                          healthTier: item.currentTier ?? 'D',
                          teacherCount: 0,
                          activeTeachers: 0,
                          loginCount: 0,
                          zhjxCount: 0,
                          tysgRecordCount: 0,
                          tysgPhotoCount: 0,
                          tysgVideoCount: 0,
                          jncPageCount: 0,
                          jncAiCount: 0,
                          gcjlCount: 0,
                        },
                      )
                    return (
                      <div
                        key={`delta-${rowKey}`}
                        className="cockpit-workbench-item cockpit-workbench-item--split"
                      >
                        <button
                          type="button"
                          className="cockpit-workbench-item__btn"
                          onClick={openDeltaOrgan}
                        >
                          <div className="cockpit-workbench-item__main">
                            <div className="cockpit-workbench-item__title">
                              <span
                                className="cockpit-tier-pill"
                                style={{
                                  color,
                                  borderColor: hexToRgba(borderColor, 0.32),
                                  background: hexToRgba(borderColor, 0.09),
                                }}
                              >
                                {isSlide ? '下降' : '上升'}{' '}
                                {item.deltaScore > 0 ? `+${item.deltaScore}` : item.deltaScore}
                              </span>
                              <span className="cockpit-workbench-item__name" title={displayTitle}>
                                {displayTitle}
                              </span>
                            </div>
                            <div className="cockpit-workbench-item__meta tabular-nums">
                              {item.cityName || '—'} · {item.prevScore}分 → {item.currentScore}分（
                              {item.salesperson || '未分配'}）
                            </div>
                          </div>
                          <span className="cockpit-drill-link ui-drill-arrow">明细 ›</span>
                        </button>
                        <div className="cockpit-workbench-item__right">
                          <Button
                            size="small"
                            type="link"
                            loading={followUpBusyKey === rowKey}
                            onClick={() => quickCreateFollowUp(item, isSlide)}
                          >
                            建跟进
                          </Button>
                        </div>
                      </div>
                    )
                  })
                ))}

              {tab === 'benchmark' &&
                (loading && !benchmarkRows.length ? (
                  <SkeletonRows rows={5} />
                ) : !benchmarkRows.length ? (
                  <EmptyBlock title="暂无活跃标杆园所" description="当前范围内没有产出大于零的园所" compact />
                ) : (
                  benchmarkRows.map((item, idx) => (
                    <button
                      key={`${item.row.organId}-${item.row.gardenId ?? 'org'}`}
                      type="button"
                      className="cockpit-workbench-item"
                      onClick={() => onSelectOrgan(item.row)}
                    >
                      <div className="cockpit-workbench-item__main">
                        <div className="cockpit-workbench-item__title">
                          <span className="cockpit-rank-dot cockpit-rank-dot--gold">{idx + 1}</span>
                          <span className="cockpit-workbench-item__name" title={item.displayTitle}>
                            {item.displayTitle}
                          </span>
                        </div>
                        <div className="cockpit-workbench-item__meta tabular-nums">
                          <span style={{ color: MODULE_TEXT_HEX.zhjx }}>
                            教 {formatNumber(item.row.zhjxCount)}
                          </span>{' '}
                          ·{' '}
                          <span style={{ color: MODULE_TEXT_HEX.tysg }}>
                            拾 {formatNumber(item.row.tysgRecordCount)}
                          </span>{' '}
                          ·{' '}
                          <span style={{ color: MODULE_TEXT_HEX.jnc }}>
                            档 {formatNumber(item.row.jncPageCount)}
                          </span>{' '}
                          ·{' '}
                          <span style={{ color: MODULE_TEXT_HEX.gcjl }}>
                            观 {formatNumber(item.row.gcjlCount)}
                          </span>{' '}
                          · 辅教 {formatNumber(item.aiCount)}
                        </div>
                      </div>
                      <div className="cockpit-workbench-item__right tabular-nums">
                        <span
                          className="cockpit-tier-pill"
                          style={{
                            color: TIER_TEXT_HEX[item.row.healthTier ?? 'A'],
                            borderColor: hexToRgba(TIER_HEX[item.row.healthTier ?? 'A'], 0.32),
                            background: hexToRgba(TIER_HEX[item.row.healthTier ?? 'A'], 0.09),
                          }}
                        >
                          {item.row.healthTier ?? '—'} · {asNumber(item.row.healthScore)}分
                        </span>
                        <span className="cockpit-drill-link">明细 ›</span>
                      </div>
                    </button>
                  ))
                ))}

              {tab === 'salesperson' &&
                (loading && !sortedSalespeople.length ? (
                  <SkeletonRows rows={5} />
                ) : !sortedSalespeople.length ? (
                  <EmptyBlock title="暂无负责人汇总" description="当前筛选范围内没有负责人归属数据" compact />
                ) : (
                  sortedSalespeople.map((sp, spIdx) => {
                    const total = Math.max(asNumber(sp.totalOrgans), 1)
                    const activePct = (asNumber(sp.activeOrgans) / total) * 100
                    const deliverables =
                      asNumber(sp.zhjxCount) +
                      asNumber(sp.tysgCount) +
                      asNumber(sp.jncCount) +
                      asNumber(sp.gcjlCount)
                    return (
                      <div key={`${sp.salesperson || 'unassigned'}-${spIdx}`} className="cockpit-sp-row">
                        <div className="cockpit-sp-row__top">
                          <strong>{sp.salesperson || '未分配'}</strong>
                          <span className="tabular-nums" style={{ fontSize: 12, color: PALETTE.slate }}>
                            活跃 {formatNumber(sp.activeOrgans)} / {formatNumber(sp.totalOrgans)} 家 · 操作{' '}
                            <strong>{formatNumber(deliverables)}</strong> 次
                          </span>
                        </div>
                        <Progress
                          percent={Number(activePct.toFixed(1))}
                          size="small"
                          strokeColor={PALETTE.info}
                          trailColor={PALETTE.line}
                        />
                        <div className="cockpit-sp-row__tiers tabular-nums">
                          <span style={{ color: TIER_TEXT_HEX.A }}>A {formatNumber(sp.tierA)}</span>
                          <span style={{ color: TIER_TEXT_HEX.B }}>B {formatNumber(sp.tierB)}</span>
                          <span style={{ color: TIER_TEXT_HEX.C }}>C {formatNumber(sp.tierC)}</span>
                          <span style={{ color: TIER_TEXT_HEX.D }}>D {formatNumber(sp.tierD)}</span>
                          <span>登录 {formatNumber(sp.loginCount)} 次</span>
                        </div>
                      </div>
                    )
                  })
                ))}
            </div>
          </div>
        ))}
      </Col>
    </Row>
  )
}
