import { useMemo } from 'react'
import type { ModuleSemesterCoverageItemVO, ModuleSemesterCoverageVO } from '../../types/statistics'
import { CSS_PALETTE } from '../../constants/theme'
import { asNumber, formatNumber } from '../../utils/format'
import { semesterKeyOf } from '../../utils/semester'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import ContentInsightCard, { type InsightMetric, type InsightRow } from './ContentInsightCard'

interface ModuleSemesterCoverageCardProps {
  /** 卡片标题：童影拾光 / 观察记录 */
  title: string
  /** TYSG 童影拾光 / GCJL 观察记录 */
  module: 'TYSG' | 'GCJL'
  /** 模块色，用于标题前的色块 */
  color: string
  data: ModuleSemesterCoverageVO | null
  loading?: boolean
  /** 接口失败原因：与「该学期确实没有记录」区分开 */
  error?: string | null
  /** 区块级共享的学期选择；'all' 表示累计 */
  semesterKey: string
  /** 放大后的详版：周度柱标注数值、明细带右侧计数列，不再提供放大入口 */
  expanded?: boolean
  onExpand?: () => void
  /** 点击园所指标下钻；可指定 covered（已覆盖，默认）或 silent（沉默园所） */
  onInspectGardens?: (status?: 'covered' | 'silent') => void
}

/** 卡片当前展示的统计口径：累计（全部学期）或某一个学期 */
interface CoverageView {
  recordCount: number
  gardenCount: number
  classCount: number
  perClassAvg: number
  studentCount: number
  perStudent: number | null
  lastRecordDate: string
  accumulated: boolean
  item?: ModuleSemesterCoverageItemVO
}

/** 分母为 0 时不给 0%，返回 null 让轨道画成虚线（表示该指标没有可比分母） */
const ratioOf = (value: number | null | undefined, base: number | null | undefined) =>
  base != null && base > 0 && value != null ? (value / base) * 100 : null

/** 童影拾光/观察记录学期覆盖：这学期有多少园所、多少班级产生了记录、记录多少次 */
export default function ModuleSemesterCoverageCard({
  title,
  module,
  color,
  data,
  loading,
  error,
  semesterKey,
  expanded,
  onExpand,
  onInspectGardens,
}: ModuleSemesterCoverageCardProps) {
  const matched = useMemo(
    () =>
      semesterKey === 'all'
        ? undefined
        : (data?.semesters ?? []).find((item) => semesterKeyOf(item) === semesterKey),
    [data, semesterKey],
  )

  const view: CoverageView = useMemo(() => {
    if (matched) {
      return {
        recordCount: asNumber(matched.recordCount),
        gardenCount: asNumber(matched.gardenCount),
        classCount: asNumber(matched.classCount),
        perClassAvg: matched.perClassAvg ?? 0,
        studentCount: asNumber(matched.studentCount),
        perStudent: matched.perStudent ?? null,
        lastRecordDate: matched.lastRecordDate ?? '',
        accumulated: false,
        item: matched,
      }
    }
    return {
      recordCount: asNumber(data?.recordCount),
      gardenCount: asNumber(data?.gardenCount),
      classCount: asNumber(data?.classCount),
      perClassAvg: data?.perClassAvg ?? 0,
      studentCount: asNumber(data?.studentCount),
      perStudent: data?.perStudent ?? null,
      lastRecordDate: data?.lastRecordDate ?? '',
      accumulated: true,
    }
  }, [data, matched])

  const {
    recordCount,
    gardenCount,
    classCount,
    perClassAvg,
    studentCount,
    perStudent,
    lastRecordDate,
    item,
  } = view
  const hasData = recordCount > 0
  const isTysg = module === 'TYSG'
  /** 渗透率分母（全平台园所数）：学期态才有比率，累计态不适用 */
  const gardenBase = asNumber(data?.totalGardenCount)
  /** 观察记录按观察明细条数统计，童影拾光按记录次数统计，单位随之切换 */
  const unit = isTysg ? '次' : '条'
  const semesterMissing = Boolean(data) && semesterKey !== 'all' && !matched

  // 标题已含「记录」二字（观察记录）时不再拼「记录」，避免出现「观察记录记录」
  const recordSuffix = title.endsWith('记录') ? '' : '记录'

  const metrics: InsightMetric[] = [
    {
      label: isTysg ? '记录次数' : '观察条数',
      value: `${formatNumber(recordCount)} ${unit}`,
      sub: view.accumulated
        ? '全部学期去重'
        : item?.prevPeriodRecordCount != null
          ? `上学期同期 ${formatNumber(item.prevPeriodRecordCount)} ${unit}`
          : '无上学期同期数据',
    },
    {
      label: '覆盖园所',
      value: `${formatNumber(gardenCount)} 园`,
      // 带出渗透率分母，否则单看「24.1%」无法判断覆盖范围是否被收窄
      sub:
        item?.penetrationRate != null
          ? `渗透率 ${item.penetrationRate.toFixed(1)}%${gardenBase > 0 ? `（全平台 ${formatNumber(gardenBase)} 园）` : ''}`
          : '累计口径不适用',
      onClick: gardenCount > 0 && onInspectGardens ? () => onInspectGardens('covered') : undefined,
      clickHint: '点击查看覆盖园所明细',
    },
    {
      label: '覆盖班级',
      value: `${formatNumber(classCount)} 班`,
      // 分母口径随模块不同：童影拾光按本学年全平台，观察记录按该学期有效园所
      sub:
        item?.classCoverageRate != null
          ? item.inSchoolClassCount != null
            ? `在册 ${formatNumber(item.inSchoolClassCount)} 班 · 覆盖 ${item.classCoverageRate.toFixed(1)}%`
            : `本学年在册 ${item.classCoverageRate.toFixed(1)}%`
          : '累计口径不适用',
    },
    {
      label: '覆盖幼儿',
      value: studentCount > 0 ? `${formatNumber(studentCount)} 人` : '—',
      sub:
        studentCount > 0
          ? view.accumulated
            ? '全部学期去重'
            : isTysg
              ? '按素材圈定的幼儿'
              : '按观察明细关联的幼儿'
          : '暂无幼儿关联数据',
    },
    {
      label: isTysg ? '班均次数' : '班均条数',
      value: `${perClassAvg.toFixed(1)} ${unit}`,
      sub: item?.prevPerClassAvg != null ? `上学期同期 ${item.prevPerClassAvg.toFixed(1)} ${unit}` : null,
    },
    {
      label: isTysg ? '生均次数' : '生均条数',
      value: perStudent != null ? `${perStudent.toFixed(1)} ${unit}` : '—',
      // 分子分母都摊开，避免「1.8 条」被当成某个孩子的最大值
      sub:
        perStudent != null ? `${formatNumber(recordCount)} ${unit} ÷ ${formatNumber(studentCount)} 人` : null,
    },
  ]

  const rows: InsightRow[] = useMemo(() => {
    if (!item) {
      return []
    }
    const mediaCount = asNumber(item.mediaCount)
    const silent = item.silentGardenCount
    const zero = item.zeroClassCount
    // 风险项在该学期没有值时给「—」，不把缺失显示成 0，否则会被读成「没有沉默园所」
    const riskRows: InsightRow[] = [
      {
        label: '沉默园所',
        value: silent == null ? '—' : `${formatNumber(silent)} 园`,
        ratio: null,
        warn: (silent ?? 0) > 0,
        onClick:
          silent != null && silent > 0 && onInspectGardens ? () => onInspectGardens('silent') : undefined,
        clickHint: '查看沉默园所名单',
      },
      {
        label: '零记录班级',
        value: zero == null ? '—' : formatNumber(zero),
        // 放大态补出分母，避免「2」被读成绝对规模而看不出占在册班级的比重
        meta:
          zero != null && item.inSchoolClassCount != null
            ? `占在册 ${formatNumber(item.inSchoolClassCount)} 班`
            : undefined,
        ratio: null,
        warn: (zero ?? 0) > 0,
      },
    ]

    if (isTysg) {
      const inGarden = item.inGardenRate ?? 0
      const inGardenCount = asNumber(item.inGardenCount)
      const homeCount = asNumber(item.homeCount)
      const shareTotal = inGardenCount + homeCount
      // 悬浮提示只给条数：行尾已经是百分比，提示再重复份额没有信息量
      const shareTip = `在园 ${formatNumber(inGardenCount)} 次 · 在家 ${formatNumber(homeCount)} 次 · 合计 ${formatNumber(shareTotal)} 次`
      return [
        { label: '在园分享', value: `${inGarden.toFixed(1)}%`, ratio: inGarden, barTip: shareTip },
        {
          label: '在家分享',
          value: `${Math.max(0, 100 - inGarden).toFixed(1)}%`,
          ratio: 100 - inGarden,
          tone: CSS_PALETTE.lineStrong,
          barTip: shareTip,
        },
        {
          label: '照片',
          value: formatNumber(asNumber(item.photoCount)),
          ratio: ratioOf(item.photoCount, mediaCount),
          barTip: `照片 ${formatNumber(asNumber(item.photoCount))} 张 · 素材合计 ${formatNumber(mediaCount)} 个`,
        },
        {
          label: '视频',
          value: formatNumber(asNumber(item.videoCount)),
          ratio: ratioOf(item.videoCount, mediaCount),
          tone: CSS_PALETTE.lineStrong,
          barTip: `视频 ${formatNumber(asNumber(item.videoCount))} 个 · 素材合计 ${formatNumber(mediaCount)} 个`,
        },
        { label: '每条媒体', value: `${(item.mediaPerRecord ?? 0).toFixed(1)} 个`, ratio: null },
        { label: '参与教师', value: `${formatNumber(asNumber(item.teacherCount))} 人`, ratio: null },
        ...riskRows,
      ]
    }

    return [
      {
        label: '家长可见',
        value: item.parentVisibleRate != null ? `${item.parentVisibleRate.toFixed(1)}%` : '—',
        ratio: item.parentVisibleRate ?? null,
        barTip: `家长可见 ${formatNumber(asNumber(item.parentVisibleCount))} 条 · 观察明细 ${formatNumber(recordCount)} 条`,
      },
      {
        label: 'AI 采用',
        value: item.aiAdoptionRate != null ? `${item.aiAdoptionRate.toFixed(1)}%` : '—',
        ratio: item.aiAdoptionRate ?? null,
        barTip: `AI 已生成 ${formatNumber(asNumber(item.aiAdoptionCount))} 条 · 观察明细 ${formatNumber(recordCount)} 条`,
      },
      {
        label: '策略完整',
        value: item.strategyRate != null ? `${item.strategyRate.toFixed(1)}%` : '—',
        ratio: item.strategyRate ?? null,
        barTip: `策略完整 ${formatNumber(asNumber(item.strategyFullCount))} 条 · 观察明细 ${formatNumber(recordCount)} 条`,
      },
      ...riskRows,
    ]
  }, [item, isTysg, recordCount, onInspectGardens])

  const empty =
    loading && !data ? (
      <SkeletonRows rows={3} />
    ) : !data && error ? (
      <EmptyBlock
        title={`${title}学期覆盖加载失败`}
        description={`${error}｜该统计数据暂未同步，请联系管理员检查`}
        compact
      />
    ) : semesterMissing || !hasData ? (
      <EmptyBlock
        title={semesterMissing ? `选定学期暂无${title}${recordSuffix}` : `暂无${title}${recordSuffix}`}
        description={
          semesterMissing
            ? '该学期没有园所或班级产生记录，可在上方切换其他学期或累计查看'
            : '统计范围内没有记录，可调整筛选条件或切换学期'
        }
        compact
      />
    ) : undefined

  return (
    <ContentInsightCard
      title={`${title}学期覆盖`}
      color={color}
      sub={`按学期统计产生过${title}${recordSuffix}的园所与班级`}
      delta={item?.recordDelta ?? null}
      deltaHint={
        item?.prevPeriodRecordCount != null
          ? `按开学第 N 周对齐对比：本学期全期累计 ${formatNumber(recordCount)} ${unit}；近 8 周涨跌幅对比上学期同 8 周（${formatNumber(item.prevPeriodRecordCount)} ${unit}）`
          : undefined
      }
      metrics={metrics}
      trendTitle={
        isTysg
          ? expanded
            ? '最近 8 周记录数'
            : '近 8 周记录数'
          : expanded
            ? '最近 8 周观察条数'
            : '近 8 周观察数'
      }
      weekly={item?.weeklyRecordCounts}
      prevWeekly={item?.prevWeeklyRecordCounts}
      unit={unit}
      listTitle={isTysg ? '内容构成与媒体产出' : '质量与覆盖'}
      rows={rows}
      note={
        view.accumulated
          ? '累计为全部学期去重口径，不是各学期相加；渗透率、班级覆盖率与沉默园所按学期才有意义。'
          : undefined
      }
      footLeft={`最近一次记录 ${lastRecordDate || '—'}`}
      expanded={expanded}
      onExpand={onExpand}
      empty={empty}
    />
  )
}
