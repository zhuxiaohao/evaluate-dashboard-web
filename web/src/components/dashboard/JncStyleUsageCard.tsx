import { useMemo } from 'react'
import { Segmented, Select, Tag, Tooltip } from 'antd'
import type { JncStyleUsageSemesterVO, JncStyleUsageSummaryVO, JncStyleUsageVO } from '../../types/statistics'
import { MODULES } from '../../constants/modules'
import { CSS_PALETTE } from '../../constants/theme'
import { asNumber, formatNumber } from '../../utils/format'
import { semesterKeyOf } from '../../utils/semester'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'
import ContentInsightCard, { type InsightMetric, type InsightRow } from './ContentInsightCard'

export type StyleDimension = 'records' | 'classes'

interface JncStyleUsageCardProps {
  data: JncStyleUsageSummaryVO | null
  loading?: boolean
  /** 接口失败原因：与「周期内确实没有档案」区分开，避免把部署缺接口误读成业务空数据 */
  error?: string | null
  /** 区块级共享的学期选择；'all' 表示累计 */
  semesterKey: string
  /** 份额分母口径；提到区块层是为了摘要卡与放大弹窗同步，避免放大后数字跳变 */
  dim: StyleDimension
  onDimChange: (dim: StyleDimension) => void
  /** 档案版本筛选：0全部/1自定义/2智能，切换会重拉数据 */
  archiveVersion: 0 | 1 | 2
  onArchiveVersionChange?: (value: 0 | 1 | 2) => void
  /** 放大后的详版：展示全部风格与份/班/园计数，不再提供放大入口 */
  expanded?: boolean
  onExpand?: () => void
  /** 点击园所指标下钻；可指定 covered（已覆盖，默认）或 silent（沉默园所） */
  onInspectGardens?: (status?: 'covered' | 'silent') => void
}

/** 卡片当前展示的统计口径：累计（全部学期）或某一个学期 */
interface UsageView {
  totalRecords: number
  styledRecords: number
  styledRate: number
  gardenCount: number
  classCount: number
  styledClassCount: number
  studentCount: number
  styleCount: number
  styles: JncStyleUsageVO[]
  accumulated: boolean
  item?: JncStyleUsageSemesterVO
}

/** 档案页与覆盖指标：学期态取学期明细，累计态取汇总字段（覆盖率类指标累计口径不适用） */
interface PageCoverage {
  totalPages: number
  editedPages: number
  aiUsedPages: number
  pagesPerClass: number | null
  completionRate: number | null
  aiRate: number | null
  lastPageDate: string
  penetration: number | null
  classCoverage: number | null
  inSchoolClass: number | null
  zeroClass: number | null
  silentGarden: number | null
}

/** 未设置风格不属于任何风格，固定排在末尾，避免它占据榜首干扰阅读 */
const isUnstyled = (row: JncStyleUsageVO) => row.styleId === null || row.styleId === undefined

/** 摘要态只列前 5 种，其余合并成一行；全量放在放大弹窗里 */
const COMPACT_STYLE_LIMIT = 5

/** 成长档案：风格份额是这张卡的主语，覆盖广度与档案页产出是同一学期下的旁证 */
export default function JncStyleUsageCard({
  data,
  loading,
  error,
  semesterKey,
  dim,
  onDimChange,
  archiveVersion,
  onArchiveVersionChange,
  expanded,
  onExpand,
  onInspectGardens,
}: JncStyleUsageCardProps) {
  const compact = !expanded

  const matched = useMemo(
    () =>
      semesterKey === 'all'
        ? undefined
        : (data?.semesters ?? []).find((item) => semesterKeyOf(item) === semesterKey),
    [data, semesterKey],
  )

  const view: UsageView = useMemo(() => {
    if (matched) {
      return {
        totalRecords: asNumber(matched.totalRecords),
        styledRecords: asNumber(matched.styledRecords),
        styledRate: matched.styledRate ?? 0,
        gardenCount: asNumber(matched.gardenCount),
        classCount: asNumber(matched.classCount),
        styledClassCount: asNumber(matched.styledClassCount),
        studentCount: asNumber(matched.studentCount),
        styleCount: asNumber(matched.styleCount),
        styles: matched.styles ?? [],
        accumulated: false,
        item: matched,
      }
    }
    return {
      totalRecords: asNumber(data?.totalRecords),
      styledRecords: asNumber(data?.styledRecords),
      styledRate: data?.styledRate ?? 0,
      gardenCount: asNumber(data?.gardenCount),
      classCount: asNumber(data?.classCount),
      styledClassCount: asNumber(data?.styledClassCount),
      studentCount: asNumber(data?.studentCount),
      styleCount: asNumber(data?.styleCount),
      styles: data?.styles ?? [],
      accumulated: true,
    }
  }, [data, matched])

  const { totalRecords, styledRecords, styledRate, gardenCount, classCount, styledClassCount, styles } = view

  const coverage: PageCoverage = useMemo(() => {
    if (view.item) {
      const item = view.item
      return {
        totalPages: asNumber(item.totalPages),
        editedPages: asNumber(item.editedPages),
        aiUsedPages: asNumber(item.aiUsedPages),
        pagesPerClass: item.pagesPerClass ?? null,
        completionRate: item.pageCompletionRate ?? null,
        aiRate: item.aiPageRate ?? null,
        lastPageDate: item.lastPageDate ?? '',
        penetration: item.penetrationRate ?? null,
        classCoverage: item.classCoverageRate ?? null,
        inSchoolClass: item.inSchoolClassCount ?? null,
        zeroClass: item.zeroClassCount ?? null,
        silentGarden: item.silentGardenCount ?? null,
      }
    }
    const base = asNumber(data?.totalGardenCount)
    return {
      totalPages: asNumber(data?.totalPages),
      editedPages: asNumber(data?.editedPages),
      aiUsedPages: asNumber(data?.aiUsedPages),
      pagesPerClass: data?.pagesPerClass ?? null,
      completionRate: data?.pageCompletionRate ?? null,
      aiRate: data?.aiPageRate ?? null,
      lastPageDate: data?.lastPageDate ?? '',
      penetration: base > 0 ? (asNumber(data?.gardenCount) * 100) / base : null,
      classCoverage: null,
      inSchoolClass: null,
      zeroClass: null,
      silentGarden: null,
    }
  }, [data, view.item])

  /** 人均篇数（档案页）：覆盖幼儿数缺失时给 null，显示「—」而不是 0 */
  const perStudentPages = view.studentCount > 0 ? coverage.totalPages / view.studentCount : null

  const styledRows = useMemo(
    () =>
      styles
        .filter((row) => !isUnstyled(row))
        .sort((a, b) =>
          dim === 'records'
            ? asNumber(b.recordCount) - asNumber(a.recordCount)
            : asNumber(b.classCount) - asNumber(a.classCount),
        ),
    [styles, dim],
  )

  // HHI 固定按档案份数计算：班级口径下小班会把份额拉平，失去「是否被少数风格霸占」的判断力
  // 榜首份额不单列指标，第 1 行就是它
  const hhi =
    totalRecords > 0
      ? styledRows.reduce((sum, row) => {
          const share = asNumber(row.recordCount) / totalRecords
          return sum + share * share
        }, 0)
      : 0

  const rows: InsightRow[] = useMemo(() => {
    if (styledRows.length === 0 && totalRecords === 0) {
      return []
    }
    const total = dim === 'records' ? totalRecords : classCount
    const shareOf = (value: number) => (total > 0 ? (value / total) * 100 : 0)
    const valueOf = (row: JncStyleUsageVO) =>
      dim === 'records' ? asNumber(row.recordCount) : asNumber(row.classCount)
    const nameOf = (row: JncStyleUsageVO) => {
      // 同一风格名（style_name）下可有多套模板，别名（style_another_name）+ 序号（style_another_ord）才是完整标识
      const alias = row.styleAnotherName?.trim() ?? ''
      return `${row.styleName ?? '未设置风格'}${alias ? ` ${alias}${row.styleAnotherOrd ?? ''}` : ''}`
    }
    const metaOf = (row: JncStyleUsageVO) =>
      `${formatNumber(asNumber(row.gardenCount))} 园 · ${formatNumber(asNumber(row.classCount))} 班 · ${formatNumber(asNumber(row.studentCount))} 孩子`

    const head: InsightRow[] = styledRows
      .slice(0, compact ? COMPACT_STYLE_LIMIT : styledRows.length)
      .map((row, index) => {
        const value = valueOf(row)
        return {
          index: String(index + 1),
          label: nameOf(row),
          value: `${shareOf(value).toFixed(1)}%`,
          ratio: shareOf(value),
          tone: CSS_PALETTE.violet,
          meta: compact ? undefined : metaOf(row),
          // 悬浮给具体份数，不给百分比：行尾已是份额，提示要回答「到底多少」
          barTip: metaOf(row),
        }
      })

    const rest = compact ? styledRows.slice(COMPACT_STYLE_LIMIT) : []
    if (rest.length > 0) {
      const value = rest.reduce((sum, row) => sum + valueOf(row), 0)
      head.push({
        index: '…',
        label: `其余 ${rest.length} 种`,
        value: `${shareOf(value).toFixed(1)}%`,
        ratio: shareOf(value),
        tone: CSS_PALETTE.lineStrong,
        barTip: `${formatNumber(rest.reduce((sum, row) => sum + asNumber(row.gardenCount), 0))} 园 · ${formatNumber(rest.reduce((sum, row) => sum + asNumber(row.classCount), 0))} 班 · ${formatNumber(rest.reduce((sum, row) => sum + asNumber(row.studentCount), 0))} 孩子`,
      })
    }

    const unsetRow = styles.find((row) => isUnstyled(row))
    const unsetClasses = Math.max(0, classCount - styledClassCount)
    const unsetRecords = Math.max(0, totalRecords - styledRecords)
    const unsetValue = dim === 'records' ? unsetRecords : unsetClasses
    const unsetTip = unsetRow ? metaOf(unsetRow) : `0 园 · ${formatNumber(unsetClasses)} 班 · 0 孩子`
    head.push({
      index: '—',
      label: '未设置风格',
      value: `${shareOf(unsetValue).toFixed(1)}%`,
      ratio: shareOf(unsetValue),
      tone: CSS_PALETTE.lineStrong,
      meta: compact ? undefined : unsetTip,
      barTip: unsetTip,
    })

    // 覆盖与风险项只按学期有口径：沉默园所＝上学期有档案、该学期 0 份
    if (!view.accumulated) {
      head.push(
        {
          index: '',
          label: '沉默园所',
          value: coverage.silentGarden == null ? '—' : `${formatNumber(coverage.silentGarden)} 园`,
          ratio: null,
          warn: (coverage.silentGarden ?? 0) > 0,
          onClick:
            coverage.silentGarden != null && coverage.silentGarden > 0 && onInspectGardens
              ? () => onInspectGardens('silent')
              : undefined,
          clickHint: '查看沉默园所名单',
        },
        {
          index: '',
          label: '未达标(≤6页)班级',
          value: coverage.zeroClass == null ? '—' : formatNumber(coverage.zeroClass),
          ratio: null,
          warn: (coverage.zeroClass ?? 0) > 0,
        },
      )
    }
    return head
  }, [
    styles,
    styledRows,
    compact,
    dim,
    totalRecords,
    classCount,
    styledRecords,
    styledClassCount,
    coverage,
    view.accumulated,
    onInspectGardens,
  ])

  const metrics: InsightMetric[] = [
    {
      label: '档案页数',
      value: `${formatNumber(coverage.totalPages)} 页`,
      sub: `${formatNumber(totalRecords)} 份档案 · 设置率 ${styledRate.toFixed(1)}%`,
    },
    {
      label: '覆盖园所',
      value: `${formatNumber(gardenCount)} 园`,
      sub: coverage.penetration != null ? `渗透率 ${coverage.penetration.toFixed(1)}%` : '累计口径不适用',
      onClick: gardenCount > 0 && onInspectGardens ? () => onInspectGardens('covered') : undefined,
      clickHint: '点击查看覆盖园所明细',
    },
    {
      label: '覆盖班级',
      value: `${formatNumber(classCount)} 班`,
      sub:
        coverage.classCoverage != null
          ? `本学年在册 ${coverage.classCoverage.toFixed(1)}%`
          : '累计口径不适用',
    },
    {
      label: '覆盖幼儿',
      value: view.studentCount > 0 ? `${formatNumber(view.studentCount)} 人` : '—',
      sub:
        view.studentCount > 0 ? (view.accumulated ? '全部学期去重' : '有档案页的幼儿') : '暂无幼儿关联数据',
    },
    {
      label: '班均页数',
      value: coverage.pagesPerClass != null ? `${coverage.pagesPerClass.toFixed(1)} 页` : '—',
      sub:
        coverage.completionRate != null
          ? `已编辑 ${coverage.completionRate.toFixed(1)}% · 风格集中度 ${hhi.toFixed(3)}`
          : `风格集中度 ${hhi.toFixed(3)}`,
    },
    {
      label: '生均页数',
      value: perStudentPages != null ? `${perStudentPages.toFixed(1)} 页` : '—',
      sub:
        perStudentPages != null
          ? `${formatNumber(coverage.totalPages)} 页 ÷ ${formatNumber(view.studentCount)} 人`
          : null,
    },
  ]

  const hasData = totalRecords > 0 && styles.length > 0
  const semesterMissing = Boolean(data) && semesterKey !== 'all' && !matched

  const empty =
    loading && !data ? (
      <SkeletonRows rows={4} />
    ) : !data && error ? (
      <EmptyBlock
        title="成长档案风格使用率加载失败"
        description={`${error}｜该统计数据暂未同步，请联系管理员检查`}
        compact
      />
    ) : semesterMissing || !hasData ? (
      <EmptyBlock
        title={semesterMissing ? '选定学期暂无成长档案风格数据' : '暂无成长档案风格数据'}
        description={
          semesterMissing
            ? '该学期没有产生过档案页面的班级档案，可在上方切换其他学期或累计查看'
            : '统计范围内没有产生过档案页面，可调整筛选条件'
        }
        compact
      />
    ) : undefined

  return (
    <ContentInsightCard
      title="成长档案风格使用率"
      color={MODULES.jnc.cssColor}
      sub={
        compact
          ? `风格份额 + 覆盖广度 + 档案页产出，共 ${styledRows.length} 种在用风格`
          : '名称后的 A1/A2 为风格别名与序号，同一风格名下可有多套模板'
      }
      delta={view.item?.pageDelta ?? null}
      deltaHint={
        view.item?.prevPeriodPageCount != null
          ? `按开学第 N 周对齐对比：本学期全期累计 ${formatNumber(coverage.totalPages)} 页；近 8 周涨跌幅对比上学期同 8 周（${formatNumber(view.item.prevPeriodPageCount)} 页）`
          : undefined
      }
      metrics={metrics}
      trendTitle={expanded ? '最近 8 周档案页产出' : '近 8 周档案页'}
      weekly={view.item?.weeklyPageCounts}
      prevWeekly={view.item?.prevWeeklyPageCounts}
      unit="页"
      listTitle={
        <span className="insight-list-title--with-filter">
          {compact ? '风格份额' : `风格份额（Top ${styledRows.length}）`}
          <Tooltip title="仅统计存在孩子正文页超过 6 页的档案（排除只有初始 6 页、未继续使用的档案）">
            <Tag
              className={`insight-filter-tag${compact ? ' insight-filter-tag--compact' : ''}`}
              color="processing"
            >
              深度使用
            </Tag>
          </Tooltip>
        </span>
      }
      listActions={
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: compact ? 4 : 6,
            maxWidth: '100%',
            alignItems: 'center',
          }}
        >
          <Select<0 | 1 | 2>
            size="small"
            value={archiveVersion}
            onChange={(value) => onArchiveVersionChange?.(value)}
            style={{ width: compact ? 80 : 112, maxWidth: '100%' }}
            aria-label="成长档案版本筛选"
            options={
              compact
                ? [
                    { label: '全部', value: 0 },
                    { label: '自定义', value: 1 },
                    { label: '智能', value: 2 },
                  ]
                : [
                    { label: '全部版本', value: 0 },
                    { label: '自定义模式', value: 1 },
                    { label: '智能模式', value: 2 },
                  ]
            }
          />
          <Segmented
            size="small"
            value={dim}
            onChange={(value) => onDimChange(value as StyleDimension)}
            options={
              compact
                ? [
                    { label: '份数', value: 'records' },
                    { label: '班级', value: 'classes' },
                  ]
                : [
                    { label: '按档案份数', value: 'records' },
                    { label: '按班级数', value: 'classes' },
                  ]
            }
          />
        </div>
      }
      rows={rows}
      note={
        view.accumulated
          ? '累计为全部学期去重口径，不是各学期相加；覆盖率、沉默园所与周度趋势按学期才有意义。'
          : expanded
            ? '未设置风格的档案计入分母但不计入风格设置率；同一班级在不同学期分别计为一份档案。'
            : undefined
      }
      footLeft={`最近一页档案 ${coverage.lastPageDate || '—'}`}
      expanded={expanded}
      onExpand={onExpand}
      empty={empty}
    />
  )
}
