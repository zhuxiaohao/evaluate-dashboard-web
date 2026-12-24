// 统计看板验收脚本（只读，不修改任何业务数据）
// 用法: node acceptance-verify.mjs [base]
// 默认走前端 Vite 代理 http://10.1.1.66:5173/api/system/organ/statistics
import { writeFileSync } from 'node:fs'

const BASE = process.argv[2] || 'http://10.1.1.66:5173/api/system/organ/statistics'

const endpoints = [
  {
    key: 'salespersonSummary',
    name: '业务员汇总',
    path: 'salespersonSummary/open',
    params: { timeUnit: 'DAY' },
  },
  { key: 'funnel', name: '生命周期漏斗', path: 'funnel/open', params: { timeUnit: 'DAY' } },
  { key: 'trend', name: '模块趋势', path: 'trend/open', params: { timeUnit: 'DAY' } },
  {
    key: 'organMatrix',
    name: '园所矩阵',
    path: 'organMatrix/open',
    params: { timeUnit: 'DAY', pageNum: 1, pageSize: 20, sortBy: 'activeDesc' },
  },
  { key: 'zhjx', name: '智慧教学明细', path: 'zhjx/open', params: { timeUnit: 'DAY' } },
  { key: 'zhjxActivities', name: '智慧教学活动', path: 'zhjxActivities/open', params: { timeUnit: 'DAY' } },
  { key: 'tysg', name: '童影拾光明细', path: 'tysg/open', params: { timeUnit: 'DAY' } },
  { key: 'jnc', name: '成长档案明细', path: 'jnc/open', params: { timeUnit: 'DAY' } },
  { key: 'gcjl', name: '观察记录明细', path: 'gcjl/open', params: { timeUnit: 'DAY' } },
]

const NAME_FIELDS = [
  'organName',
  'className',
  'courseName',
  'name',
  'salesperson',
  'cityName',
  'provinceName',
  'areaName',
  'title',
  'createByName',
]

function isBase64Like(s) {
  return typeof s === 'string' && s.length >= 12 && /^[A-Za-z0-9+/=]+$/.test(s) && !/[\u4e00-\u9fa5]/.test(s)
}
function hasChinese(s) {
  return typeof s === 'string' && /[\u4e00-\u9fa5]/.test(s)
}

function extractRows(payload) {
  if (Array.isArray(payload)) return payload
  if (payload && typeof payload === 'object') {
    if (Array.isArray(payload.rows)) return payload.rows
    if (Array.isArray(payload.data)) return payload.data
  }
  return []
}

function inspectRows(rows) {
  const stat = {
    total: rows.length,
    base64: 0,
    classNameEmpty: 0,
    classNamePlaceholder: 0,
    coursePlaceholder: 0,
    chineseName: 0,
  }
  const samples = []
  for (const r of rows) {
    if (!r || typeof r !== 'object') continue
    for (const f of NAME_FIELDS) {
      const v = r[f]
      if (isBase64Like(v)) {
        stat.base64++
        break
      }
      if (hasChinese(v)) stat.chineseName++
    }
    if ('className' in r) {
      const v = r.className
      if (v === null || v === undefined || String(v).trim() === '') stat.classNameEmpty++
      else if (/^班级#\d+/.test(String(v))) stat.classNamePlaceholder++
    }
    if ('courseName' in r && /^课程#\d+/.test(String(r.courseName ?? ''))) stat.coursePlaceholder++
    if (samples.length < 2) samples.push(r)
  }
  return { stat, samples }
}

async function call(ep, extra = {}) {
  const url = new URL(`${BASE}/${ep.path}`)
  for (const [k, v] of Object.entries({ ...ep.params, ...extra })) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  }
  const t0 = Date.now()
  let status = 0,
    text = '',
    contentType = ''
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(30000),
    })
    status = res.status
    contentType = res.headers.get('content-type') || ''
    text = await res.text()
  } catch (e) {
    return {
      ...ep,
      url: url.toString(),
      status: 'NETWORK_ERROR',
      ms: Date.now() - t0,
      error: String(e.message || e),
    }
  }
  const ms = Date.now() - t0
  let json = null,
    parseError = ''
  try {
    json = JSON.parse(text)
  } catch (e) {
    parseError = e.message
  }
  const code = json?.code
  const msg = json?.msg ?? json?.message
  const data = json && 'data' in json ? json.data : json
  const rows = extractRows(data)
  const inspected = inspectRows(rows)
  const objectSummary =
    data && typeof data === 'object' && !Array.isArray(data)
      ? Object.entries(data)
          .slice(0, 10)
          .map(([k, v]) => `${k}=${typeof v === 'object' ? JSON.stringify(v).slice(0, 40) : v}`)
          .join(', ')
      : undefined
  return {
    ...ep,
    url: url.toString(),
    status,
    ms,
    contentType,
    bytes: text.length,
    code,
    msg,
    parseError,
    objectSummary,
    dataType: Array.isArray(data) ? 'array' : data && typeof data === 'object' ? 'object' : typeof data,
    dataKeys:
      data && typeof data === 'object' && !Array.isArray(data) ? Object.keys(data).slice(0, 20) : undefined,
    total: json && 'total' in json ? json.total : undefined,
    ...inspected,
    rawHead: text.slice(0, 220),
  }
}

function line(r) {
  const ok = r.status === 200 && !r.parseError && (r.code === undefined || r.code === 200)
  const flag = ok ? 'PASS' : 'FAIL'
  const size =
    r.dataType === 'array'
      ? `${r.stat?.total ?? 0} 行`
      : r.dataType === 'object'
        ? `object{${r.objectSummary ?? ''}}`
        : String(r.dataType)
  const q = []
  if (r.stat?.base64) q.push(`Base64疑似${r.stat.base64}`)
  if (r.stat?.classNameEmpty) q.push(`班级空${r.stat.classNameEmpty}`)
  if (r.stat?.classNamePlaceholder) q.push(`班级占位${r.stat.classNamePlaceholder}`)
  if (r.stat?.coursePlaceholder) q.push(`课程占位${r.stat.coursePlaceholder}`)
  return [
    `[${flag}] ${r.name.padEnd(8, ' ')} ${String(r.status).padEnd(3)} ${String(r.ms).padStart(5)}ms`,
    `code=${r.code ?? '-'} msg=${r.msg ?? '-'}`,
    `data=${size}`,
    q.length ? `⚠ ${q.join(' / ')}` : '',
    r.parseError ? `⚠ JSON解析失败: ${r.parseError}` : '',
  ]
    .filter(Boolean)
    .join(' | ')
}

const results = []
function sampleLine(r) {
  if (r.dataType === 'object') return `       对象字段: ${r.objectSummary}`
  const s = r.samples?.[0]
  if (!s) return '       无数据行'
  return (
    '       样例: ' +
    Object.keys(s)
      .slice(0, 14)
      .map((k) => `${k}=${String(s[k] ?? '').slice(0, 36)}`)
      .join(' | ')
  )
}

for (const ep of endpoints) {
  const r = await call(ep)
  results.push(r)
  console.log(line(r))
  console.log(sampleLine(r))
  if (r.error) console.log(`        ${r.error}`)
}

// 抽屉明细：带上真实 organId 复验（页面点击园所时的请求）
console.log('\n--- 抽屉明细（带 organId，模拟点击园所）---')
const matrix = results.find((r) => r.key === 'organMatrix')
const first = matrix?.samples?.[0]
const organId = first?.organId ?? first?.organ_id
if (organId) {
  for (const key of ['zhjx', 'zhjxActivities', 'tysg', 'jnc', 'gcjl']) {
    const ep = endpoints.find((e) => e.key === key)
    const r = await call(ep, { organId })
    results.push({ ...r, scoped: true })
    console.log(line(r) + `  [organId=${organId}]`)
    console.log(sampleLine(r))
  }
} else {
  console.log('无法从园所矩阵取得 organId，跳过')
}

// 参数变体：时间粒度 / 日期范围 / 筛选
console.log('\n--- 参数变体（主看板核心接口）---')
const variants = [
  { label: 'timeUnit=MONTH', extra: { timeUnit: 'MONTH' } },
  { label: 'timeUnit=YEAR', extra: { timeUnit: 'YEAR' } },
  { label: '日期范围 2026-10-28~2026-11-27', extra: { startDate: '2026-10-28', endDate: '2026-11-27' } },
  { label: '无 timeUnit', extra: { timeUnit: undefined }, clear: true },
]
for (const key of ['salespersonSummary', 'funnel', 'trend', 'organMatrix']) {
  const ep = endpoints.find((e) => e.key === key)
  for (const v of variants) {
    const r = await call({ ...ep, params: v.clear ? {} : { ...ep.params, ...v.extra } })
    results.push({ ...r, variant: v.label })
    console.log(`  ${v.label.padEnd(34, ' ')} ${key.padEnd(20, ' ')} ${line(r)}`)
  }
}

// 免登录校验：确认请求不带任何 Token 也能通过
console.log('\n--- 免登录校验 ---')
const openOk = results.filter((r) => !r.scoped && !r.variant && r.status === 200).length
console.log(`不带 Cookie / Authorization 的 /open 请求：${openOk}/${endpoints.length} 返回 200`)

writeFileSync(new URL('./acceptance-result.json', import.meta.url), JSON.stringify(results, null, 2), 'utf8')
console.log('\n详细结果已写入 scripts/acceptance-result.json')
