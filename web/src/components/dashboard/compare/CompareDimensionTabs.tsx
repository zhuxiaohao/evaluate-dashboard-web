import { useEffect, useMemo, useState } from 'react'
import { Alert, Button, Grid, Input, Segmented, Select, Space, Table, Tag, message } from 'antd'
import { DownloadOutlined } from '@ant-design/icons'
import type { TableProps } from 'antd'
import { fetchOrganComparePage } from '../../../api/statistics'
import type { OrganPeriodCompareRowVO } from '../../../types/compare'
import type {
  CockpitCityItemVO,
  OrganMatrixRowVO,
  OrganModuleStatsQuery,
  SalespersonSummaryVO,
} from '../../../types/statistics'
import type { PeriodPair } from '../../../utils/comparePeriod'
import { computeMetricDelta } from '../../../utils/comparePeriod'
import { asNumber, displayText, formatNumber, messageOf } from '../../../utils/format'
import { downloadCsv, exportFilename } from '../../../utils/download'

type DimTab = 'organ' | 'salesperson' | 'city'

interface CompareDimensionTabsProps {
  queryParams: OrganModuleStatsQuery
  periodPair: PeriodPair
  currSalespersons: SalespersonSummaryVO[]
  prevSalespersons: SalespersonSummaryVO[]
  currCities: CockpitCityItemVO[]
  prevCities: CockpitCityItemVO[]
  refreshKey: number
  onSelectOrgan: (organ: OrganMatrixRowVO) => void
}

interface SalespersonCompareRow {
  salesperson: string
  currActiveOrgans: number
  prevActiveOrgans: number
  currLogin: number
  prevLogin: number
  currProd: number
  prevProd: number
  deltaProd: number
  pctText: string
}

interface CityCompareRow {
  key: string
  province: string
  city: string
  currActiveRate: number
  prevActiveRate: number
  currAvgHealth: number
  prevAvgHealth: number
  currProd: number
  prevProd: number
  deltaProd: number
  pctText: string
}

export default function CompareDimensionTabs({
  queryParams,
  periodPair,
  currSalespersons,
  prevSalespersons,
  currCities,
  prevCities,
  refreshKey,
  onSelectOrgan,
}: CompareDimensionTabsProps) {
  const [tab, setTab] = useState<DimTab>('organ')
  const [keyword, setKeyword] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [sortBy, setSortBy] = useState<string>('deltaProdDesc')
  const [pageNum, setPageNum] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [organRows, setOrganRows] = useState<OrganPeriodCompareRowVO[]>([])
  const [organTotal, setOrganTotal] = useState(0)
  const [organLoading, setOrganLoading] = useState(false)
  const [organError, setOrganError] = useState<string | null>(null)
  const [organRetryKey, setOrganRetryKey] = useState(0)
  const screens = Grid.useBreakpoint()
  const isMobile = !screens.md

  useEffect(() => {
    if (tab !== 'organ') return
    const controller = new AbortController()
    let cancelled = false
    setOrganLoading(true)
    setOrganError(null)
    void fetchOrganComparePage(
      {
        ...queryParams,
        currStartDate: periodPair.currStart,
        currEndDate: periodPair.currEnd,
        prevStartDate: periodPair.prevStart,
        prevEndDate: periodPair.prevEnd,
        keyword: keyword || undefined,
        sortBy,
        pageNum,
        pageSize,
      },
      { signal: controller.signal },
    )
      .then((res) => {
        if (cancelled) return
        setOrganRows(Array.isArray(res?.rows) ? res.rows : [])
        setOrganTotal(asNumber(res?.total))
      })
      .catch((err: unknown) => {
        if (cancelled || controller.signal.aborted) return
        const isAbort = err instanceof Error && (err.name === 'AbortError' || err.name === 'CanceledError')
        if (isAbort) return
        setOrganRows([])
        setOrganTotal(0)
        setOrganError(`园所异动榜加载失败：${messageOf(err)}`)
      })
      .finally(() => {
        if (!cancelled) setOrganLoading(false)
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [tab, queryParams, periodPair, keyword, sortBy, pageNum, pageSize, refreshKey, organRetryKey])

  const salespersonRows = useMemo<SalespersonCompareRow[]>(() => {
    const prevMap = new Map(prevSalespersons.map((s) => [s.salesperson || '未分配', s]))
    return currSalespersons
      .map((c) => {
        const key = c.salesperson || '未分配'
        const p = prevMap.get(key)
        const currProd =
          asNumber(c.zhjxCount) + asNumber(c.tysgCount) + asNumber(c.jncCount) + asNumber(c.gcjlCount)
        const prevProd = p
          ? asNumber(p.zhjxCount) + asNumber(p.tysgCount) + asNumber(p.jncCount) + asNumber(p.gcjlCount)
          : 0
        const d = computeMetricDelta(currProd, prevProd, 'count', '')
        return {
          salesperson: key,
          currActiveOrgans: asNumber(c.activeOrgans),
          prevActiveOrgans: asNumber(p?.activeOrgans),
          currLogin: asNumber(c.loginCount),
          prevLogin: asNumber(p?.loginCount),
          currProd,
          prevProd,
          deltaProd: d.delta,
          pctText: d.pctText,
        }
      })
      .sort((a, b) => b.deltaProd - a.deltaProd)
  }, [currSalespersons, prevSalespersons])

  const cityRows = useMemo<CityCompareRow[]>(() => {
    const prevMap = new Map(prevCities.map((c) => [`${c.province || ''}-${c.city}`, c]))
    return currCities
      .map((c) => {
        const key = `${c.province || ''}-${c.city}`
        const p = prevMap.get(key)
        const currTotal = Math.max(1, asNumber(c.total))
        const prevTotal = Math.max(1, asNumber(p?.total))
        const currActiveRate = (asNumber(c.activeCount) / currTotal) * 100
        const prevActiveRate = p ? (asNumber(p.activeCount) / prevTotal) * 100 : 0
        const currProd = asNumber(c.totalDeliverables)
        const prevProd = asNumber(p?.totalDeliverables)
        const d = computeMetricDelta(currProd, prevProd, 'count', '')
        return {
          key,
          province: c.province || '—',
          city: c.city,
          currActiveRate,
          prevActiveRate,
          currAvgHealth: asNumber(c.avgHealth),
          prevAvgHealth: asNumber(p?.avgHealth),
          currProd,
          prevProd,
          deltaProd: d.delta,
          pctText: d.pctText,
        }
      })
      .sort((a, b) => b.deltaProd - a.deltaProd)
  }, [currCities, prevCities])

  const organColumns: NonNullable<TableProps<OrganPeriodCompareRowVO>['columns']> = [
    {
      title: '园所 / 所属机构',
      width: isMobile ? 160 : 240,
      fixed: isMobile ? undefined : 'left',
      render: (_, r) => (
        <div>
          <div className="ui-fw-600 ui-text-ink">{displayText(r.gardenName || r.organName)}</div>
          <div className="ui-text-muted">
            {displayText(r.organName)} · {r.cityName || '-'} · {r.salesperson || '未分配'}
          </div>
        </div>
      ),
    },
    {
      title: '健康分变化',
      align: 'right',
      width: 140,
      render: (_, r) => (
        <Space size={4} className="tabular-nums">
          <span>{r.currHealthScore}</span>
          <span className="ui-text-muted">({r.prevHealthScore})</span>
          <Tag
            bordered={false}
            color={r.deltaHealth > 0 ? 'success' : r.deltaHealth < 0 ? 'error' : 'default'}
          >
            {r.deltaHealth > 0 ? `+${r.deltaHealth}` : r.deltaHealth}
          </Tag>
        </Space>
      ),
    },
    {
      title: '四模块总产出（对比）',
      align: 'right',
      width: 180,
      render: (_, r) => (
        <Space size={4} className="tabular-nums">
          <strong>{formatNumber(r.currProdTotal)}</strong>
          <span className="ui-text-muted">vs {formatNumber(r.prevProdTotal)}</span>
          <Tag bordered={false} color={r.deltaProd > 0 ? 'success' : r.deltaProd < 0 ? 'error' : 'default'}>
            {r.deltaProd > 0 ? `+${formatNumber(r.deltaProd)}` : formatNumber(r.deltaProd)}
            {r.prodDeltaPct !== null && r.prodDeltaPct !== undefined
              ? ` (${r.prodDeltaPct > 0 ? '+' : ''}${r.prodDeltaPct.toFixed(1)}%)`
              : ''}
          </Tag>
        </Space>
      ),
    },
    {
      title: '登录（本期/对比期）',
      align: 'right',
      width: 120,
      render: (_, r) => (
        <span className="tabular-nums">
          {formatNumber(r.currLoginCount)} /{' '}
          <span className="ui-text-muted">{formatNumber(r.prevLoginCount)}</span>
        </span>
      ),
    },
    {
      title: 'AI 辅教（本期/对比期）',
      align: 'right',
      width: 120,
      render: (_, r) => (
        <span className="tabular-nums">
          {formatNumber(r.currAiUseCount)} /{' '}
          <span className="ui-text-muted">{formatNumber(r.prevAiUseCount)}</span>
        </span>
      ),
    },
    {
      title: '操作',
      width: 90,
      align: 'center',
      render: (_, r) => (
        <Button
          type="link"
          size="small"
          onClick={() =>
            onSelectOrgan({
              organId: r.organId,
              gardenId: r.gardenId,
              organName: r.organName || '',
              gardenName: r.gardenName,
              provinceName: r.provinceName || '',
              cityName: r.cityName || '',
              areaName: '',
              createByName: '',
              salesperson: r.salesperson || '',
              branchGardenQuantity: 1,
              teacherCount: r.teacherCount,
              healthScore: r.currHealthScore,
              healthTier: (r.currHealthTier as 'A' | 'B' | 'C' | 'D') || 'D',
              loginCount: r.currLoginCount,
              zhjxCount: r.currZhjxCount,
              tysgRecordCount: r.currTysgRecordCount,
              tysgPhotoCount: 0,
              tysgVideoCount: 0,
              jncPageCount: r.currJncPageCount,
              jncAiCount: 0,
              gcjlCount: r.currGcjlCount,
              aiUseCount: r.currAiUseCount,
            })
          }
        >
          详情
        </Button>
      ),
    },
  ]

  return (
    <div className="cockpit-panel">
      <div className="cockpit-panel__header">
        <div>
          <div className="cockpit-panel__title">维度异动归因分析</div>
          <div className="cockpit-panel__subtitle">
            定位整体涨跌的真实贡献来源：支持按园所、负责人、省/市区域排查
          </div>
        </div>
        <div className={isMobile ? 'compare-dim-controls--mobile' : 'compare-dim-controls'}>
          <Segmented
            size="small"
            block={isMobile}
            value={tab}
            onChange={(val) => setTab(val as DimTab)}
            options={[
              { label: '园所异动榜', value: 'organ' },
              { label: '负责人对比', value: 'salesperson' },
              { label: '省/市对比', value: 'city' },
            ]}
          />
          {tab === 'organ' && (
            <>
              <Input.Search
                size="small"
                allowClear
                placeholder="搜园所 / 所属机构 / 城市 / 负责人"
                className="compare-dim-controls__search"
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value)
                  if (!e.target.value) {
                    setKeyword('')
                    setPageNum(1)
                  }
                }}
                onSearch={(v) => {
                  setKeyword(v.trim())
                  setPageNum(1)
                }}
              />
              <Select
                size="small"
                aria-label="园所异动榜排序方式"
                value={sortBy}
                onChange={(v) => {
                  setSortBy(v)
                  setPageNum(1)
                }}
                className="compare-dim-controls__sort"
                options={[
                  { label: '产出增量最高', value: 'deltaProdDesc' },
                  { label: '产出下滑最多', value: 'deltaProdAsc' },
                  { label: '健康分升幅最高', value: 'deltaHealthDesc' },
                  { label: '健康分降幅最大', value: 'deltaHealthAsc' },
                  { label: '登录增量最高', value: 'deltaLoginDesc' },
                  { label: '登录下滑最多', value: 'deltaLoginAsc' },
                ]}
              />
              <Button
                size="small"
                icon={<DownloadOutlined />}
                disabled={organRows.length === 0}
                onClick={() => {
                  downloadCsv(
                    organRows,
                    [
                      { title: '所属机构', render: (r) => r.organName || `机构#${r.organId}` },
                      { title: '园所', render: (r) => r.gardenName || '' },
                      { title: '负责人', render: (r) => r.salesperson || '未分配' },
                      { title: '城市', render: (r) => r.cityName || '' },
                      { title: '本期健康分', render: (r) => r.currHealthScore },
                      { title: '上期健康分', render: (r) => r.prevHealthScore },
                      { title: '健康分变化', render: (r) => r.deltaHealth },
                      { title: '本期操作量', render: (r) => r.currProdTotal },
                      { title: '上期操作量', render: (r) => r.prevProdTotal },
                      { title: '操作量变化', render: (r) => r.deltaProd },
                      { title: '本期登录次数', render: (r) => r.currLoginCount },
                      { title: '上期登录次数', render: (r) => r.prevLoginCount },
                    ],
                    exportFilename('园所异动榜', 'csv'),
                  )
                  message.success('园所异动榜 CSV 已开始下载')
                }}
              >
                导出当前页
              </Button>
            </>
          )}
        </div>
      </div>

      {tab === 'organ' && organError && (
        <Alert
          className="cockpit-alert"
          type="warning"
          showIcon
          style={{ marginBottom: 12 }}
          message={organError}
          action={
            <Button size="small" onClick={() => setOrganRetryKey((key) => key + 1)}>
              重试
            </Button>
          }
        />
      )}

      {tab === 'organ' && (
        <Table<OrganPeriodCompareRowVO>
          size="small"
          rowKey={(r) => `${r.organId}-${r.gardenId ?? 0}`}
          loading={organLoading}
          dataSource={organRows}
          columns={organColumns}
          scroll={{ x: isMobile ? 820 : 920 }}
          pagination={{
            current: pageNum,
            pageSize,
            total: organTotal,
            simple: isMobile,
            showSizeChanger: !isMobile,
            pageSizeOptions: ['10', '20', '50'],
            onChange: (p, s) => {
              setPageNum(p)
              setPageSize(s)
            },
          }}
        />
      )}

      {tab === 'salesperson' && (
        <Table<SalespersonCompareRow>
          size="small"
          rowKey="salesperson"
          dataSource={salespersonRows}
          pagination={{ pageSize: 10, showSizeChanger: false, simple: isMobile }}
          scroll={{ x: 720 }}
          columns={[
            { title: '负责人', dataIndex: 'salesperson', width: 130 },
            {
              title: '活跃园所（本期/对比期）',
              align: 'right',
              render: (_, r) => (
                <span className="tabular-nums">
                  {formatNumber(r.currActiveOrgans)} /{' '}
                  <span className="ui-text-muted">{formatNumber(r.prevActiveOrgans)}</span>
                </span>
              ),
            },
            {
              title: '登录次数（本期/对比期）',
              align: 'right',
              render: (_, r) => (
                <span className="tabular-nums">
                  {formatNumber(r.currLogin)} /{' '}
                  <span className="ui-text-muted">{formatNumber(r.prevLogin)}</span>
                </span>
              ),
            },
            {
              title: '四模块总产出（本期/对比期）',
              align: 'right',
              render: (_, r) => (
                <span className="tabular-nums">
                  <strong>{formatNumber(r.currProd)}</strong> /{' '}
                  <span className="ui-text-muted">{formatNumber(r.prevProd)}</span>
                </span>
              ),
            },
            {
              title: '产出变化',
              align: 'right',
              render: (_, r) => (
                <Tag
                  bordered={false}
                  color={r.deltaProd > 0 ? 'success' : r.deltaProd < 0 ? 'error' : 'default'}
                  className="tabular-nums"
                >
                  {r.deltaProd > 0 ? `+${formatNumber(r.deltaProd)}` : formatNumber(r.deltaProd)}（{r.pctText}
                  ）
                </Tag>
              ),
            },
          ]}
        />
      )}

      {tab === 'city' && (
        <Table<CityCompareRow>
          size="small"
          rowKey="key"
          dataSource={cityRows}
          pagination={{ pageSize: 10, showSizeChanger: false, simple: isMobile }}
          scroll={{ x: 720 }}
          columns={[
            { title: '省份', dataIndex: 'province', width: 100 },
            { title: '城市', dataIndex: 'city', width: 120 },
            {
              title: '活跃率（本期/对比期）',
              align: 'right',
              render: (_, r) => (
                <span className="tabular-nums">
                  {r.currActiveRate.toFixed(1)}% /{' '}
                  <span className="ui-text-muted">{r.prevActiveRate.toFixed(1)}%</span>
                </span>
              ),
            },
            {
              title: '平均健康分（本期/对比期）',
              align: 'right',
              render: (_, r) => (
                <span className="tabular-nums">
                  {r.currAvgHealth.toFixed(1)} /{' '}
                  <span className="ui-text-muted">{r.prevAvgHealth.toFixed(1)}</span>
                </span>
              ),
            },
            {
              title: '累计产出（本期/对比期）',
              align: 'right',
              render: (_, r) => (
                <span className="tabular-nums">
                  <strong>{formatNumber(r.currProd)}</strong> /{' '}
                  <span className="ui-text-muted">{formatNumber(r.prevProd)}</span>
                </span>
              ),
            },
            {
              title: '产出变化',
              align: 'right',
              render: (_, r) => (
                <Tag
                  bordered={false}
                  color={r.deltaProd > 0 ? 'success' : r.deltaProd < 0 ? 'error' : 'default'}
                  className="tabular-nums"
                >
                  {r.deltaProd > 0 ? `+${formatNumber(r.deltaProd)}` : formatNumber(r.deltaProd)}（{r.pctText}
                  ）
                </Tag>
              ),
            },
          ]}
        />
      )}
    </div>
  )
}
