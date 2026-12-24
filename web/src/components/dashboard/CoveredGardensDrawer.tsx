import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Drawer, Input, Segmented, Table, type TableProps } from 'antd'
import { SearchOutlined } from '@ant-design/icons'
import { fetchCoveredGardenClasses, fetchCoveredGardens } from '../../api/statistics'
import type { CoveredGardenClassVO, CoveredGardenVO, OrganModuleStatsQuery } from '../../types/statistics'
import { PALETTE } from '../../constants/theme'
import { useIsSmallScreen } from '../../hooks/useMediaQuery'
import { usePagedDrawerQuery } from '../../hooks/usePagedDrawerQuery'
import { displayText, formatNumber } from '../../utils/format'
import { EmptyBlock, SkeletonRows } from '../ui/StateBlocks'

export type CoveredModuleKey = 'TYSG' | 'GCJL' | 'JNC'

type Columns<T> = NonNullable<TableProps<T>['columns']>
type CoveredSortField = 'recordCount' | 'pageCount' | 'classCount' | 'studentCount' | 'lastRecordDate'
type CoveredSortOrder = 'ascend' | 'descend'

interface CoveredGardensDrawerProps {
  open: boolean
  onClose: () => void
  module: CoveredModuleKey
  semesterLabel: string
  schoolYearId?: number
  semesterType?: number
  scope?: OrganModuleStatsQuery
  archiveVersion?: 0 | 1 | 2
  studentPageCountGt?: number
  /** 初始覆盖状态筛选：covered 已产出园所 / silent 沉默园所（F-03） */
  initialCoverageStatus?: 'covered' | 'silent'
}

const MODULE_NAME: Record<CoveredModuleKey, string> = {
  TYSG: '童影拾光',
  GCJL: '观察记录',
  JNC: '成长档案',
}

const PAGE_SIZE_OPTIONS = ['10', '20', '50']
const DEFAULT_PAGE_SIZE = 20

/** 内容生产与使用模块：覆盖园所明细抽屉（支持行展开查看各班级孩子数与记录数） */
export default function CoveredGardensDrawer({
  open,
  onClose,
  module,
  semesterLabel,
  schoolYearId,
  semesterType,
  scope,
  archiveVersion,
  studentPageCountGt,
  initialCoverageStatus = 'covered',
}: CoveredGardensDrawerProps) {
  const [coverageStatus, setCoverageStatus] = useState<'covered' | 'silent'>(initialCoverageStatus)
  const [sortField, setSortField] = useState<CoveredSortField | null>(null)
  const [sortOrder, setSortOrder] = useState<CoveredSortOrder | null>(null)
  const [expandedRowKeys, setExpandedRowKeys] = useState<string[]>([])
  const [classMap, setClassMap] = useState<Record<number, CoveredGardenClassVO[]>>({})
  const [classLoadingMap, setClassLoadingMap] = useState<Record<number, boolean>>({})
  const [classErrorMap, setClassErrorMap] = useState<Record<number, string>>({})
  const classAbortRef = useRef<AbortController | null>(null)
  const isSmallScreen = useIsSmallScreen()

  const scopeKey = useMemo(() => JSON.stringify(scope ?? {}), [scope])

  useEffect(() => {
    setCoverageStatus(initialCoverageStatus)
  }, [open, initialCoverageStatus])

  useEffect(() => {
    setSortField(null)
    setSortOrder(null)
    setExpandedRowKeys([])
    setClassMap({})
    setClassLoadingMap({})
    setClassErrorMap({})
  }, [module, schoolYearId, semesterType, archiveVersion, scopeKey, coverageStatus])

  const {
    keywordInput,
    setKeywordInput,
    keyword,
    page,
    setPage,
    pageSize,
    setPageSize,
    rows,
    total,
    loading,
    loaded,
    error,
  } = usePagedDrawerQuery<CoveredGardenVO>(
    ({ pageNum, pageSize: size, keyword, signal }) => {
      const parsedScope = JSON.parse(scopeKey) as OrganModuleStatsQuery
      return fetchCoveredGardens(
        {
          ...parsedScope,
          module,
          schoolYearId,
          semesterType,
          ...(module === 'JNC' && studentPageCountGt != null ? { studentPageCountGt } : {}),
          ...(module === 'JNC' && archiveVersion ? { archiveVersion } : {}),
          coverageStatus,
          keyword: keyword || undefined,
          pageNum,
          pageSize: size,
          orderByColumn: sortField ?? undefined,
          isAsc: sortOrder === 'ascend' ? 'asc' : sortOrder === 'descend' ? 'desc' : undefined,
        },
        { signal },
      )
    },
    {
      defaultPageSize: DEFAULT_PAGE_SIZE,
      enabled: open,
      resetKey: `${module}|${schoolYearId}|${semesterType}|${archiveVersion}|${scopeKey}|${coverageStatus}`,
      queryKey: `${module}|${schoolYearId}|${semesterType}|${archiveVersion}|${studentPageCountGt}|${scopeKey}|${coverageStatus}|${sortField}|${sortOrder}`,
    },
  )

  useEffect(() => {
    if (!open) classAbortRef.current?.abort()
  }, [open])

  const loadClasses = useCallback(
    (gardenId: number) => {
      if (classMap[gardenId] || classLoadingMap[gardenId]) return
      classAbortRef.current?.abort()
      const controller = new AbortController()
      classAbortRef.current = controller
      const parsedScope = JSON.parse(scopeKey) as OrganModuleStatsQuery
      setClassLoadingMap((prev) => ({ ...prev, [gardenId]: true }))
      setClassErrorMap((prev) => {
        const next = { ...prev }
        delete next[gardenId]
        return next
      })
      fetchCoveredGardenClasses(
        {
          ...parsedScope,
          module,
          gardenId,
          schoolYearId,
          semesterType,
          ...(module === 'JNC' && studentPageCountGt != null ? { studentPageCountGt } : {}),
          ...(module === 'JNC' && archiveVersion ? { archiveVersion } : {}),
        },
        { signal: controller.signal },
      )
        .then((list) => {
          if (controller.signal.aborted) return
          setClassMap((prev) => ({ ...prev, [gardenId]: Array.isArray(list) ? list : [] }))
        })
        .catch((err: unknown) => {
          if (controller.signal.aborted) return
          const message = err instanceof Error ? err.message : '班级明细加载失败'
          setClassErrorMap((prev) => ({ ...prev, [gardenId]: message }))
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setClassLoadingMap((prev) => ({ ...prev, [gardenId]: false }))
          }
        })
    },
    [
      classMap,
      classLoadingMap,
      scopeKey,
      module,
      schoolYearId,
      semesterType,
      studentPageCountGt,
      archiveVersion,
    ],
  )

  const columns = useMemo<Columns<CoveredGardenVO>>(() => {
    const isJnc = module === 'JNC'
    const usageTitle = module === 'TYSG' ? '记录次数' : module === 'GCJL' ? '观察条数' : '档案页数'
    const usageUnit = module === 'TYSG' ? '次' : module === 'GCJL' ? '条' : '页'

    if (coverageStatus === 'silent') {
      return [
        {
          title: '园所名称',
          dataIndex: 'gardenName',
          width: isSmallScreen ? 180 : 240,
          render: (value: string, row) => (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
              <span style={{ color: PALETTE.ink, fontWeight: 600 }}>{displayText(value)}</span>
              {row.organName ? (
                <span style={{ fontSize: 12, color: PALETTE.muted }}>{row.organName}</span>
              ) : null}
            </div>
          ),
        },
        {
          title: '城市',
          dataIndex: 'cityName',
          width: 100,
          render: (value: string) => <span style={{ color: PALETTE.muted }}>{displayText(value)}</span>,
        },
        {
          title: '负责人',
          dataIndex: 'salesperson',
          width: 110,
          render: (value: string) => <span style={{ color: PALETTE.muted }}>{displayText(value)}</span>,
        },
        {
          title: '状态',
          key: 'silentFlag',
          width: 96,
          render: () => <span style={{ color: PALETTE.warningStrong, fontWeight: 600 }}>零产出</span>,
        },
      ]
    }

    const base: Columns<CoveredGardenVO> = [
      {
        title: '园所名称',
        dataIndex: 'gardenName',
        width: isSmallScreen ? 150 : 210,
        render: (value: string, row) => (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            <span
              style={{
                color: PALETTE.ink,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {displayText(value)}
            </span>
            {row.organName ? (
              <span style={{ fontSize: 12, color: PALETTE.muted }}>
                {row.organName}
                {isSmallScreen && row.cityName ? ` · ${row.cityName}` : ''}
              </span>
            ) : null}
          </div>
        ),
      },
      {
        title: usageTitle,
        dataIndex: isJnc ? 'pageCount' : 'recordCount',
        width: isSmallScreen ? 86 : 108,
        align: 'right',
        sorter: true,
        sortDirections: ['descend', 'ascend'],
        sortOrder: sortField === (isJnc ? 'pageCount' : 'recordCount') ? sortOrder : null,
        render: (value: number) => (
          <span className="tabular-nums">
            {formatNumber(value)} {usageUnit}
          </span>
        ),
      },
      {
        title: isSmallScreen ? '班级' : '覆盖班级',
        dataIndex: 'classCount',
        width: isSmallScreen ? 70 : 96,
        align: 'right',
        sorter: true,
        sortDirections: ['descend', 'ascend'],
        sortOrder: sortField === 'classCount' ? sortOrder : null,
        render: (value: number) => <span className="tabular-nums">{formatNumber(value)} 班</span>,
      },
      {
        title: isSmallScreen ? '孩子' : '覆盖孩子',
        dataIndex: 'studentCount',
        width: isSmallScreen ? 70 : 96,
        align: 'right',
        sorter: true,
        sortDirections: ['descend', 'ascend'],
        sortOrder: sortField === 'studentCount' ? sortOrder : null,
        render: (value: number) => <span className="tabular-nums">{formatNumber(value)} 人</span>,
      },
    ]

    if (isSmallScreen) return base

    return [
      ...base,
      {
        title: '城市',
        dataIndex: 'cityName',
        width: 100,
        render: (value: string) => <span>{displayText(value)}</span>,
      },
      {
        title: '负责人',
        dataIndex: 'salesperson',
        width: 100,
        render: (value: string) => <span>{displayText(value)}</span>,
      },
      {
        title: '最近记录',
        dataIndex: 'lastRecordDate',
        width: 110,
        sorter: true,
        sortDirections: ['descend', 'ascend'],
        sortOrder: sortField === 'lastRecordDate' ? sortOrder : null,
        render: (value: string) => <span className="tabular-nums">{displayText(value)}</span>,
      },
    ]
  }, [module, isSmallScreen, sortField, sortOrder, coverageStatus])

  const classColumns = useMemo<Columns<CoveredGardenClassVO>>(() => {
    const isJnc = module === 'JNC'
    const usageTitle = module === 'TYSG' ? '记录次数' : module === 'GCJL' ? '观察条数' : '档案页数'
    const usageUnit = module === 'TYSG' ? '次' : module === 'GCJL' ? '条' : '页'
    return [
      {
        title: '班级名称',
        dataIndex: 'className',
        width: 160,
        render: (value: string) => <span style={{ color: PALETTE.ink }}>{displayText(value)}</span>,
      },
      {
        title: '覆盖孩子',
        dataIndex: 'studentCount',
        width: 100,
        align: 'right',
        render: (value: number) => <span className="tabular-nums">{formatNumber(value)} 人</span>,
      },
      {
        title: usageTitle,
        dataIndex: isJnc ? 'pageCount' : 'recordCount',
        width: 110,
        align: 'right',
        render: (value: number) => (
          <span className="tabular-nums">
            {formatNumber(value)} {usageUnit}
          </span>
        ),
      },
      {
        title: '最近记录',
        dataIndex: 'lastRecordDate',
        width: 120,
        render: (value: string) => <span className="tabular-nums">{displayText(value)}</span>,
      },
    ]
  }, [module])

  const versionHint =
    module === 'JNC' && archiveVersion ? ` · ${archiveVersion === 1 ? '自定义模式' : '智能模式'}` : ''
  const showSkeleton = loading && !loaded && rows.length === 0

  return (
    <Drawer
      width="min(940px, 100vw)"
      open={open}
      title={`${MODULE_NAME[module]}${coverageStatus === 'silent' ? '沉默园所' : '覆盖园所'}明细 · ${semesterLabel}${versionHint}`}
      styles={{ body: { padding: '16px 20px 24px' } }}
      onClose={onClose}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          flexWrap: 'wrap',
        }}
      >
        <Segmented<'covered' | 'silent'>
          size="small"
          value={coverageStatus}
          onChange={(value) => setCoverageStatus(value)}
          options={[
            { label: '已覆盖园所', value: 'covered' },
            { label: '沉默园所', value: 'silent' },
          ]}
          aria-label="园所覆盖状态筛选"
        />
        <span style={{ fontSize: 12, color: PALETTE.muted }}>
          {coverageStatus === 'silent'
            ? `共 ${formatNumber(total)} 个在册但零产出园所 · 按机构与园所排序`
            : `共 ${formatNumber(total)} 个覆盖园所 · 按使用量降序排列 · 展开行可看各班孩子与记录数`}
        </span>
        <Input
          allowClear
          size="small"
          prefix={<SearchOutlined />}
          placeholder="搜索园所 / 机构 / 城市 / 负责人"
          value={keywordInput}
          onChange={(event) => setKeywordInput(event.target.value)}
          aria-label="搜索覆盖园所"
          style={{ width: isSmallScreen ? '100%' : 240 }}
        />
      </div>

      {error ? (
        <div style={{ marginTop: 16 }}>
          <EmptyBlock title="覆盖园所明细加载失败" description={error} compact />
        </div>
      ) : showSkeleton ? (
        <div style={{ marginTop: 16 }}>
          <SkeletonRows rows={5} />
        </div>
      ) : total === 0 && !loading ? (
        <div style={{ marginTop: 16 }}>
          <EmptyBlock
            title={
              keyword
                ? '未找到匹配的园所'
                : coverageStatus === 'silent'
                  ? '当前口径下没有沉默园所'
                  : '当前口径下暂无覆盖园所'
            }
            description={
              keyword
                ? '试试其他园所名称、城市或负责人关键字'
                : coverageStatus === 'silent'
                  ? '该学期在册园所均有对应模块产出'
                  : '该学期暂无对应模块使用记录'
            }
            compact
          />
        </div>
      ) : (
        <div style={{ marginTop: 12 }}>
          <Table<CoveredGardenVO>
            rowKey={(row) => String(row.gardenId)}
            size="small"
            loading={loading}
            dataSource={rows}
            columns={columns}
            scroll={{ x: isSmallScreen ? 'max-content' : 840 }}
            onChange={(_, __, sorter) => {
              const single = Array.isArray(sorter) ? sorter[0] : sorter
              const f = single?.field
              const field: CoveredSortField | null =
                f === 'recordCount' ||
                f === 'pageCount' ||
                f === 'classCount' ||
                f === 'studentCount' ||
                f === 'lastRecordDate'
                  ? f
                  : null
              const order = single?.order === 'ascend' || single?.order === 'descend' ? single.order : null
              if (field !== sortField || order !== sortOrder) {
                setSortField(order ? field : null)
                setSortOrder(order)
                setPage(1)
              }
            }}
            expandable={
              coverageStatus === 'covered'
                ? {
                    expandedRowKeys,
                    onExpand: (expanded, record) => {
                      const key = String(record.gardenId)
                      setExpandedRowKeys((prev) =>
                        expanded
                          ? prev.includes(key)
                            ? prev
                            : [...prev, key]
                          : prev.filter((k) => k !== key),
                      )
                      if (expanded) {
                        loadClasses(record.gardenId)
                      }
                    },
                    expandedRowRender: (record) => {
                      const gid = record.gardenId
                      const cErr = classErrorMap[gid]
                      const cLoading = Boolean(classLoadingMap[gid])
                      const cRows = classMap[gid] ?? []
                      if (cErr) {
                        return <EmptyBlock title="班级明细加载失败" description={cErr} compact />
                      }
                      if (cLoading && cRows.length === 0) {
                        return <SkeletonRows rows={3} />
                      }
                      if (!cLoading && cRows.length === 0) {
                        return <EmptyBlock title="暂无班级明细" description="该园所暂无班级级记录" compact />
                      }
                      return (
                        <Table<CoveredGardenClassVO>
                          rowKey={(item) => String(item.classId)}
                          size="small"
                          pagination={false}
                          loading={cLoading}
                          dataSource={cRows}
                          columns={classColumns}
                          scroll={{ x: 'max-content' }}
                        />
                      )
                    },
                  }
                : undefined
            }
            pagination={{
              current: page,
              pageSize,
              total,
              size: isSmallScreen ? 'small' : 'default',
              showSizeChanger: true,
              pageSizeOptions: PAGE_SIZE_OPTIONS,
              showTotal: (value) => `共 ${formatNumber(value)} 园`,
              onChange: (nextPage, nextPageSize) => {
                setPage(nextPage)
                setPageSize(nextPageSize)
              },
            }}
          />
        </div>
      )}
    </Drawer>
  )
}
