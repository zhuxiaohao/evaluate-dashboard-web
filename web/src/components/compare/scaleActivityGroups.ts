import type { CompareMetricRow } from '../../types/compare'
import { buildCompareMetricRow } from '../../utils/comparePeriod'
import { asNumber } from '../../utils/format'
import type { CompareMetricContext, CompareMetricGroup } from './helpers'

export function buildScaleGroup(ctx: CompareMetricContext): CompareMetricRow[] {
  const { calcMode, currDays, prevDays, summaryData } = ctx
  const cF = summaryData?.currFunnel
  const pF = summaryData?.prevFunnel
  const cI = summaryData?.currInsights
  const pI = summaryData?.prevInsights
  const common = { calcMode, currDays, prevDays }

  const l1Curr = asNumber(cF?.l1TotalOrgans)
  const l1Prev = asNumber(pF?.l1TotalOrgans)
  const l3CurrRate = l1Curr > 0 ? (asNumber(cF?.l3LoginOrgans) / l1Curr) * 100 : 0
  const l3PrevRate = l1Prev > 0 ? (asNumber(pF?.l3LoginOrgans) / l1Prev) * 100 : 0
  const l5CurrRate = l1Curr > 0 ? (asNumber(cF?.l5DeepOrgans) / l1Curr) * 100 : 0
  const l5PrevRate = l1Prev > 0 ? (asNumber(pF?.l5DeepOrgans) / l1Prev) * 100 : 0

  return [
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
}

export function buildActivityGroup(ctx: CompareMetricContext): CompareMetricRow[] {
  const { calcMode, currDays, prevDays, currActSummary, prevActSummary, currRetention, prevRetention } = ctx
  const cM = ctx.moduleTotals.curr
  const pM = ctx.moduleTotals.prev
  const common = { calcMode, currDays, prevDays }

  return [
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
        ctx.prevActTrendLength > 0 && pM.avgDur === 0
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
}

export function scaleAndActivityGroups(ctx: CompareMetricContext): CompareMetricGroup[] {
  return [
    { key: 'scale', name: '一、规模与健康结构', rows: buildScaleGroup(ctx) },
    { key: 'activity', name: '二、用户活跃与留存', rows: buildActivityGroup(ctx) },
  ]
}
