import { useCallback, useMemo, useState } from 'react'
import { Popover, Select } from 'antd'
import { QuestionCircleOutlined } from '@ant-design/icons'
import type {
  JncStyleUsageSummaryVO,
  ModuleSemesterCoverageVO,
  OrganModuleStatsQuery,
} from '../../types/statistics'
import { MODULES } from '../../constants/modules'
import { buildSemesterOptions, resolveDefaultSemester } from '../../utils/semester'
import { PanelZoomModal } from '../ui/usePanelZoom'
import CoveredGardensDrawer, { type CoveredModuleKey } from './CoveredGardensDrawer'
import JncStyleUsageCard, { type StyleDimension } from './JncStyleUsageCard'
import ModuleSemesterCoverageCard from './ModuleSemesterCoverageCard'

export type ArchiveVersionFilter = 0 | 1 | 2

interface ContentInsightSectionProps {
  styleUsage: JncStyleUsageSummaryVO | null
  styleUsageLoading?: boolean
  styleUsageError?: string | null
  /** 成长档案版本筛选：0全部/1自定义/2智能，切换会重拉成长档案统计；原型页可不传 */
  archiveVersion?: ArchiveVersionFilter
  onArchiveVersionChange?: (value: ArchiveVersionFilter) => void
  tysgCoverage: ModuleSemesterCoverageVO | null
  tysgCoverageLoading?: boolean
  tysgCoverageError?: string | null
  gcjlCoverage: ModuleSemesterCoverageVO | null
  gcjlCoverageLoading?: boolean
  gcjlCoverageError?: string | null
  scope?: OrganModuleStatsQuery
  studentPageCountGt?: number
}

type ZoomTarget = 'tysg' | 'gcjl' | 'jnc'

/**
 * 内容生产与使用区块：整块套一个 cockpit-panel，标题、三张卡、口径脚注都在框内，
 * 与页面上其他板块保持同一层级；三卡共用一个学期下拉，右上角放大看全量。
 * 各接口只返回「自己表里有数据的学期」，这里取并集做选项，卡片各自落空态，保证一个下拉能控制三张卡。
 */
export default function ContentInsightSection({
  styleUsage,
  styleUsageLoading,
  styleUsageError,
  archiveVersion = 0,
  onArchiveVersionChange,
  tysgCoverage,
  tysgCoverageLoading,
  tysgCoverageError,
  gcjlCoverage,
  gcjlCoverageLoading,
  gcjlCoverageError,
  scope,
  studentPageCountGt,
}: ContentInsightSectionProps) {
  const semesterOptions = useMemo(
    () => [
      { value: 'all', label: '累计（全部学期）' },
      ...buildSemesterOptions([tysgCoverage?.semesters, gcjlCoverage?.semesters, styleUsage?.semesters]),
    ],
    [tysgCoverage, gcjlCoverage, styleUsage],
  )

  const currentKey =
    tysgCoverage?.currentSemesterKey ??
    gcjlCoverage?.currentSemesterKey ??
    styleUsage?.currentSemesterKey ??
    null

  const defaultKey = useMemo(
    () => resolveDefaultSemester(semesterOptions, currentKey),
    [semesterOptions, currentKey],
  )
  const [pickedKey, setPickedKey] = useState<string | null>(null)
  const activeKey =
    pickedKey && semesterOptions.some((item) => item.value === pickedKey) ? pickedKey : defaultKey
  const activeLabel = semesterOptions.find((item) => item.value === activeKey)?.label ?? ''

  // 风格口径提到区块层：摘要卡与放大弹窗是同一份数据的两个实例，口径必须同步，否则放大后数字会跳
  const [styleDim, setStyleDim] = useState<StyleDimension>('records')
  const [zoomed, setZoomed] = useState<ZoomTarget | null>(null)
  const [inspectModule, setInspectModule] = useState<CoveredModuleKey | null>(null)
  const [inspectStatus, setInspectStatus] = useState<'covered' | 'silent'>('covered')

  const openInspect = useCallback((module: CoveredModuleKey, status: 'covered' | 'silent' = 'covered') => {
    setInspectStatus(status)
    setInspectModule(module)
  }, [])

  const parsedSemester = useMemo(() => {
    if (!activeKey || activeKey === 'all') return {}
    const [yearRaw, typeRaw] = activeKey.split('-')
    const schoolYearId = Number(yearRaw)
    const semesterType = Number(typeRaw)
    if (!Number.isFinite(schoolYearId) || !Number.isFinite(semesterType)) return {}
    return { schoolYearId, semesterType }
  }, [activeKey])

  const archiveVersionLabel = { 0: '全部版本', 1: '自定义模式', 2: '智能模式' }[archiveVersion]
  const zoomTitle = {
    tysg: `童影拾光学期覆盖 · ${activeLabel}`,
    gcjl: `观察记录学期覆盖 · ${activeLabel}`,
    jnc: `成长档案风格使用率 · ${activeLabel} · ${archiveVersionLabel}（仅深度使用）`,
  }[zoomed ?? 'tysg']

  return (
    <>
      <div className="cockpit-panel insight-panel">
        <div className="cockpit-panel__header">
          <div>
            <div className="cockpit-panel__title insight-panel__title-row">
              <span>内容生产与使用</span>
              <Popover
                placement="bottomLeft"
                overlayStyle={{ maxWidth: 380 }}
                content={
                  <div className="insight-panel__popover-note">
                    周度趋势按开学第 N 周对齐（上学期 9/1、下学期次年 2/1
                    开学）；渗透率分母为统计范围内园所，班级覆盖率基于本学年在册班级计算。所有指标均实时统计，当天数据可在刷新后更新；点击右上角放大可查看全量风格与逐周明细。
                  </div>
                }
              >
                <button type="button" className="insight-panel__info-btn" aria-label="查看统计口径说明">
                  <QuestionCircleOutlined />
                  <span>口径说明</span>
                </button>
              </Popover>
            </div>
            <div className="cockpit-panel__subtitle">三卡按学期口径联动，不受顶部时间筛选影响</div>
          </div>
          <div className="cockpit-panel__actions">
            <Select
              size="small"
              value={activeKey}
              onChange={(value) => setPickedKey(value)}
              options={semesterOptions}
              style={{ width: '100%', maxWidth: 208 }}
              aria-label="选择统计学期"
            />
          </div>
        </div>

        <div className="insight-grid">
          <ModuleSemesterCoverageCard
            title="童影拾光"
            module="TYSG"
            color={MODULES.tysg.cssColor}
            data={tysgCoverage}
            loading={tysgCoverageLoading}
            error={tysgCoverageError}
            semesterKey={activeKey}
            onExpand={() => setZoomed('tysg')}
            onInspectGardens={(status) => openInspect('TYSG', status)}
          />
          <ModuleSemesterCoverageCard
            title="观察记录"
            module="GCJL"
            color={MODULES.gcjl.cssColor}
            data={gcjlCoverage}
            loading={gcjlCoverageLoading}
            error={gcjlCoverageError}
            semesterKey={activeKey}
            onExpand={() => setZoomed('gcjl')}
            onInspectGardens={(status) => openInspect('GCJL', status)}
          />
          <JncStyleUsageCard
            data={styleUsage}
            loading={styleUsageLoading}
            error={styleUsageError}
            semesterKey={activeKey}
            dim={styleDim}
            onDimChange={setStyleDim}
            archiveVersion={archiveVersion}
            onArchiveVersionChange={onArchiveVersionChange}
            onExpand={() => setZoomed('jnc')}
            onInspectGardens={(status) => openInspect('JNC', status)}
          />
        </div>
      </div>

      <PanelZoomModal open={zoomed !== null} onClose={() => setZoomed(null)} title={zoomTitle}>
        {zoomed === 'tysg' ? (
          <ModuleSemesterCoverageCard
            title="童影拾光"
            module="TYSG"
            color={MODULES.tysg.cssColor}
            data={tysgCoverage}
            loading={tysgCoverageLoading}
            error={tysgCoverageError}
            semesterKey={activeKey}
            expanded
            onInspectGardens={(status) => openInspect('TYSG', status)}
          />
        ) : null}
        {zoomed === 'gcjl' ? (
          <ModuleSemesterCoverageCard
            title="观察记录"
            module="GCJL"
            color={MODULES.gcjl.cssColor}
            data={gcjlCoverage}
            loading={gcjlCoverageLoading}
            error={gcjlCoverageError}
            semesterKey={activeKey}
            expanded
            onInspectGardens={(status) => openInspect('GCJL', status)}
          />
        ) : null}
        {zoomed === 'jnc' ? (
          <JncStyleUsageCard
            data={styleUsage}
            loading={styleUsageLoading}
            error={styleUsageError}
            semesterKey={activeKey}
            dim={styleDim}
            onDimChange={setStyleDim}
            archiveVersion={archiveVersion}
            onArchiveVersionChange={onArchiveVersionChange}
            expanded
            onInspectGardens={(status) => openInspect('JNC', status)}
          />
        ) : null}
      </PanelZoomModal>

      <CoveredGardensDrawer
        open={inspectModule !== null}
        onClose={() => setInspectModule(null)}
        module={inspectModule ?? 'TYSG'}
        semesterLabel={activeLabel || '累计（全部学期）'}
        schoolYearId={parsedSemester.schoolYearId}
        semesterType={parsedSemester.semesterType}
        scope={scope}
        archiveVersion={archiveVersion}
        studentPageCountGt={studentPageCountGt}
        initialCoverageStatus={inspectStatus}
      />
    </>
  )
}
