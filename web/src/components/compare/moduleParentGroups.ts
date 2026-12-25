import type { CompareMetricRow } from '../../types/compare'
import { buildCompareMetricRow } from '../../utils/comparePeriod'
import { asNumber } from '../../utils/format'
import type { CompareMetricContext, CompareMetricGroup } from './helpers'

export function buildModuleGroup(ctx: CompareMetricContext): CompareMetricRow[] {
  const { calcMode, currDays, prevDays } = ctx
  const cM = ctx.moduleTotals.curr
  const pM = ctx.moduleTotals.prev
  const common = { calcMode, currDays, prevDays }
  const aiCurrRate = cM.prod > 0 ? (cM.ai / cM.prod) * 100 : 0
  const aiPrevRate = pM.prod > 0 ? (pM.ai / pM.prod) * 100 : 0

  return [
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
}

export function buildParentGroup(ctx: CompareMetricContext): CompareMetricRow[] {
  const { calcMode, currDays, prevDays, summaryData } = ctx
  const cP = summaryData?.currParent
  const pP = summaryData?.prevParent
  const common = { calcMode, currDays, prevDays }

  return [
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
}

export function moduleAndParentGroups(ctx: CompareMetricContext): CompareMetricGroup[] {
  return [
    { key: 'modules', name: '三、四大核心业务与 AI 辅教', rows: buildModuleGroup(ctx) },
    { key: 'parent', name: '四、家长参与度', rows: buildParentGroup(ctx) },
  ]
}
